import { execFile, execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { OrcaWorkerApi } from 'orca/worker'
import type {
  ChatTarget,
  DeliverPromptRequest,
  DeliverPromptResponse,
  LibrarySettings,
  TargetsResponse
} from './protocol.ts'
import { createLibraryController } from './store.ts'
import { orderedTemplates } from './library.ts'

const execFileAsync = promisify(execFile)
const STORAGE_KEY = 'library'

function resolveOrcaCliBin(): string {
  if (process.platform === 'win32') {
    const siblingCli = join(dirname(process.execPath), 'resources', 'bin', 'orca.exe')
    if (existsSync(siblingCli)) return siblingCli
    for (const dir of (process.env.PATH ?? '').split(delimiter)) {
      if (!dir) continue
      const candidate = join(dir, 'orca.exe')
      if (existsSync(candidate) && /resources[\\/]bin/i.test(candidate)) return candidate
    }
    return 'orca.exe'
  }
  const unixSibling = join(dirname(process.execPath), 'resources', 'bin', 'orca')
  if (existsSync(unixSibling)) return unixSibling
  return 'orca'
}

const ORCA_BIN = resolveOrcaCliBin()
const WORKER_DIR = dirname(fileURLToPath(import.meta.url))
const CHAT_INSERT_SRC = join(WORKER_DIR, '..', 'scripts', 'chat-insert.cs')
let cachedHelperBin: string | null = null

function findDotNetCsc(): { csc: string; wpfDir: string } | null {
  const winDir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  for (const arch of ['Framework64', 'Framework']) {
    const base = join(winDir, 'Microsoft.NET', arch, 'v4.0.30319')
    const csc = join(base, 'csc.exe')
    const wpfDir = join(base, 'WPF')
    if (existsSync(csc) && existsSync(wpfDir)) return { csc, wpfDir }
  }
  return null
}

function resolveRunnableHelper(): string | null {
  if (process.platform !== 'win32' || !existsSync(CHAT_INSERT_SRC)) return null
  if (cachedHelperBin && existsSync(cachedHelperBin)) return cachedHelperBin
  try {
    const hash = createHash('sha256')
      .update(readFileSync(CHAT_INSERT_SRC))
      .digest('hex')
      .slice(0, 12)
    const dir = join(tmpdir(), 'orca-prompt-templates')
    mkdirSync(dir, { recursive: true })
    const dest = join(dir, `chat-insert-${hash}.exe`)
    if (existsSync(dest)) {
      cachedHelperBin = dest
      return dest
    }
    const toolchain = findDotNetCsc()
    if (!toolchain) return null
    const part = join(dir, `chat-insert-${hash}.${process.pid}.tmp.exe`)
    try {
      execFileSync(
        toolchain.csc,
        [
          '/nologo',
          '/optimize+',
          '/platform:x64',
          `/lib:${toolchain.wpfDir}`,
          `/out:${part}`,
          '/r:UIAutomationClient.dll',
          '/r:UIAutomationTypes.dll',
          '/r:WindowsBase.dll',
          CHAT_INSERT_SRC
        ],
        { timeout: 15000, windowsHide: true, env: childEnv() }
      )
      if (!existsSync(dest)) {
        renameSync(part, dest)
      } else {
        try { unlinkSync(part) } catch {}
      }
      cachedHelperBin = dest
      return dest
    } catch {
      try { unlinkSync(part) } catch {}
      return null
    }
  } catch {
    return null
  }
}

function childEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  return env
}

interface ChatInsertResult {
  ok: boolean
  reason?: string
  focusedBy?: string
  composerName?: string
  attempts?: number
}

let helperBusy = false
let lastWarmUpAt = 0

async function runChatHelper(
  mode: 'insert' | 'send' | 'wake' | 'check',
  text = ''
): Promise<ChatInsertResult> {
  const helperBin = resolveRunnableHelper()
  if (!helperBin) {
    return { ok: false, reason: 'helper_unavailable' }
  }
  if (mode === 'wake') {
    const now = Date.now()
    if (helperBusy || now - lastWarmUpAt < 1200) return { ok: true, reason: 'throttled' }
    lastWarmUpAt = now
  } else {
    helperBusy = true
  }
  return new Promise((resolve) => {
    try {
      const args = ['--ppid', String(process.ppid)]
      if (mode === 'check') args.push('--check-focus')
      else if (mode === 'wake') args.push('--wake-only')
      else if (mode === 'send') args.push('--submit')
      const child = spawn(helperBin, args, {
        windowsHide: true,
        env: childEnv(),
        stdio: ['pipe', 'pipe', 'pipe']
      })
      let out = ''
      let errOut = ''
      let settled = false
      const done = (res: ChatInsertResult) => {
        if (settled) return
        settled = true
        if (mode !== 'wake') helperBusy = false
        resolve(res)
      }
      const timer = setTimeout(() => {
        try {
          child.kill()
        } catch {}
        done({ ok: false, reason: 'timeout' })
      }, mode === 'wake' ? 2500 : 7000)
      child.stdout.on('data', (chunk: Buffer) => {
        out += chunk.toString('utf8')
      })
      child.stderr.on('data', (chunk: Buffer) => {
        errOut += chunk.toString('utf8')
      })
      child.on('error', (err) => {
        clearTimeout(timer)
        done({ ok: false, reason: err.message })
      })
      child.on('close', () => {
        clearTimeout(timer)
        const line = out.trim().split(/\r?\n/).pop() ?? ''
        try {
          const parsed = JSON.parse(line) as ChatInsertResult
          done(parsed)
        } catch {
          done({ ok: false, reason: errOut.trim() || line || 'invalid_helper_output' })
        }
      })
      if (mode === 'insert' || mode === 'send') {
        child.stdin.end(text, 'utf8')
      } else {
        child.stdin.end()
      }
    } catch (err) {
      if (mode !== 'wake') helperBusy = false
      resolve({ ok: false, reason: err instanceof Error ? err.message : String(err) })
    }
  })
}

function normalizePathKey(value: string | null | undefined): string {
  return (value ?? '').replace(/\\/g, '/').toLowerCase()
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

async function runOrcaCli(args: string[], timeoutMs = 8000): Promise<Record<string, unknown>> {
  const { stdout } = await execFileAsync(ORCA_BIN, args, {
    timeout: timeoutMs,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    env: childEnv()
  })
  const trimmed = stdout.trim()
  if (!trimmed) return {}
  return JSON.parse(trimmed) as Record<string, unknown>
}

async function copyToSystemClipboard(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      let cmd: string
      let args: string[]
      if (process.platform === 'win32') {
        cmd = 'powershell.exe'
        args = [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '[Console]::InputEncoding = [System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())'
        ]
      } else if (process.platform === 'darwin') {
        cmd = 'pbcopy'
        args = []
      } else {
        cmd = 'xclip'
        args = ['-selection', 'clipboard']
      }
      const child = spawn(cmd, args, {
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'ignore']
      })
      let settled = false
      const done = (ok: boolean) => {
        if (settled) return
        settled = true
        resolve(ok)
      }
      const timer = setTimeout(() => {
        try {
          child.kill()
        } catch {}
        done(false)
      }, 4000)
      child.on('error', () => {
        clearTimeout(timer)
        done(false)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        done(code === 0)
      })
      child.stdin.end(text, 'utf8')
    } catch {
      resolve(false)
    }
  })
}

export default async function activate(orca: OrcaWorkerApi) {
  let cachedPluginKey: string | null = null

  async function readSettings(): Promise<LibrarySettings> {
    const raw = await orca.storage.get(STORAGE_KEY)
    return isObject(raw) ? (raw as LibrarySettings) : {}
  }

  async function writeSettings(next: LibrarySettings): Promise<void> {
    await orca.storage.set(STORAGE_KEY, next as unknown as Parameters<typeof orca.storage.set>[1])
    orca.panels.post('library.changed', next)
    void refreshStatusBar(next)
  }

  async function refreshStatusBar(settings?: LibrarySettings): Promise<void> {
    if (!orca.host.has('statusBar.update')) return
    try {
      const data = settings ?? (await readSettings())
      const count = orderedTemplates(data, 'zh').filter(
        (item) => !(item.preset && data.showPresets === false)
      ).length
      await orca.host.call('statusBar.update', {
        id: 'prompt-templates-bar',
        text: count > 0 ? `提示词 (${count})` : '提示词',
        tooltip: '打开提示词模板 (Alt+P)'
      })
    } catch {
      // Non-fatal in headless/test hosts
    }
  }

  async function resolveSelfPluginKey(): Promise<string> {
    if (cachedPluginKey) return cachedPluginKey
    try {
      const data = await runOrcaCli(['plugin', 'list', '--json'], 5000)
      const result = isObject(data.result) ? data.result : data
      const plugins = Array.isArray(result.plugins) ? result.plugins : []
      for (const item of plugins) {
        if (!isObject(item)) continue
        const key = typeof item.key === 'string' ? item.key : typeof item.id === 'string' ? item.id : ''
        if (key === 'local.prompt-templates' || key.endsWith('.prompt-templates')) {
          cachedPluginKey = key
          return key
        }
      }
    } catch {
      // Fall back to default local key
    }
    return 'local.prompt-templates'
  }

  async function listTargets(): Promise<TargetsResponse> {
    let workspaceId: string | null = null
    let workspaceName: string | null = null
    let workspaceTerminals: { id: string; title?: string }[] = []

    if (orca.host.has('workspace.readContext')) {
      try {
        const ctx = await orca.host.call('workspace.readContext')
        if (ctx) {
          workspaceId = ctx.workspaceId ?? null
          workspaceName = ctx.displayName || ctx.branch || null
          workspaceTerminals = Array.isArray(ctx.terminals) ? ctx.terminals : []
        }
      } catch (err) {
        orca.log(`workspace.readContext error: ${String(err)}`)
      }
    }

    const targets: ChatTarget[] = []
    let cliError: string | undefined
    const normFocused = normalizePathKey(workspaceId)

    try {
      const data = await runOrcaCli(['agent', 'list', '--json'], 6000)
      const result = isObject(data.result) ? data.result : data
      const agents = Array.isArray(result.agents) ? result.agents : []
      for (const item of agents) {
        if (!isObject(item)) continue
        if (item.kind !== 'chat') continue
        const id = typeof item.orcaSessionId === 'string' ? item.orcaSessionId : ''
        if (!id) continue
        const wt = typeof item.worktreeId === 'string' ? item.worktreeId : ''
        const isCurrent = Boolean(normFocused && wt && normalizePathKey(wt) === normFocused)
        targets.push({
          id,
          kind: 'chat',
          agent: typeof item.agent === 'string' ? item.agent : 'chat',
          state: typeof item.state === 'string' ? item.state : 'done',
          title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : (typeof item.agent === 'string' ? item.agent : 'Chat'),
          workspace: typeof item.workspace === 'string' ? item.workspace : typeof item.repo === 'string' ? item.repo : '',
          worktreeId: wt,
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
          isCurrentWorkspace: isCurrent
        })
      }
    } catch (err) {
      cliError = err instanceof Error ? err.message : String(err)
      orca.log(`orca agent list error: ${cliError}`)
    }

    for (const term of workspaceTerminals) {
      targets.push({
        id: term.id,
        kind: 'terminal',
        agent: 'terminal',
        state: 'ready',
        title: term.title?.trim() || term.id,
        workspace: workspaceName ?? '',
        worktreeId: workspaceId ?? '',
        updatedAt: 0,
        isCurrentWorkspace: true
      })
    }

    targets.sort((a, b) => {
      if (a.isCurrentWorkspace !== b.isCurrentWorkspace) return a.isCurrentWorkspace ? -1 : 1
      if (a.kind !== b.kind) return a.kind === 'chat' ? -1 : 1
      return b.updatedAt - a.updatedAt
    })

    return { workspaceId, workspaceName, targets, ...(cliError ? { cliError } : {}) }
  }

  async function deliverPrompt(req: DeliverPromptRequest): Promise<DeliverPromptResponse> {
    const text = typeof req?.text === 'string' ? req.text : ''
    if (!text.trim()) {
      return { ok: false, method: 'clipboard', code: 'failed', message: 'Empty prompt' }
    }

    // 1. Always target the currently open visible Orca Chat composer first
    const helperMode = req.mode === 'send' ? 'send' : 'insert'
    const direct = await runChatHelper(helperMode, text)
    if (direct.ok) {
      return { ok: true, method: req.mode === 'send' ? 'chat-send' : 'chat-insert' }
    }
    if (direct.reason && direct.reason !== 'helper_unavailable') {
      orca.log(`chat-${helperMode} fallback (${direct.reason})`)
    }

    // 2. Fallback: active terminal in focused workspace (when user is on a terminal tab)
    if (orca.host.has('workspace.readContext') && orca.host.has('terminal.sendText')) {
      try {
        const ctx = await orca.host.call('workspace.readContext')
        const termId = ctx?.terminals?.[0]?.id
        if (termId) {
          const res = await orca.host.call('terminal.sendText', {
            terminalId: termId,
            text,
            enter: req.mode === 'send'
          })
          if (res.accepted) return { ok: true, method: 'terminal-send' }
        }
      } catch (err) {
        orca.log(`terminal.sendText fallback error: ${String(err)}`)
      }
    }

    // 3. Fallback for send: latest Chat session in focused workspace via Orca CLI
    if (req.mode === 'send') {
      try {
        const listed = await listTargets()
        const chatTarget =
          listed.targets.find((item) => item.isCurrentWorkspace && item.kind === 'chat') ??
          listed.targets.find((item) => item.kind === 'chat')
        if (chatTarget) {
          const args = ['agent', 'send', `orca_session_id:${chatTarget.id}`, text]
          if (req.steer) args.push('--now')
          args.push('--json')
          const res = await runOrcaCli(args, 12000)
          if (res.ok !== false) {
            return { ok: true, method: 'chat-send' }
          }
        }
      } catch (err) {
        orca.log(`orca agent send fallback error: ${String(err)}`)
      }
    }

    // 4. Final fallback: copy to clipboard so the user never loses the prompt
    const copied = await copyToSystemClipboard(text)
    return {
      ok: req.mode === 'insert' ? copied : false,
      method: 'clipboard',
      ...(copied ? { message: direct.reason } : { code: 'failed', message: direct.reason ?? 'Clipboard copy failed' })
    }
  }

  const controller = createLibraryController({ readSettings, writeSettings })

  orca.panels.handle('library.get', async () => readSettings())
  orca.panels.handle('library.change', async (req) => controller.changeLibrary(req))
  orca.panels.handle('prompt.deliver', async (req) => deliverPrompt(req))
  orca.panels.handle('chat.warmUp', async () => {
    const res = await runChatHelper('wake')
    return { ok: res.ok }
  })
  orca.panels.handle('clipboard.copy', async (req) => ({
    ok: await copyToSystemClipboard(req?.text ?? '')
  }))
  orca.panels.handle('prompt.checkComposer', async () => runChatHelper('check'))

  orca.commands.register('prompt-templates.open', async () => {
    try {
      const key = await resolveSelfPluginKey()
      await runOrcaCli(['plugin', 'open', key, '--panel', 'prompt-templates', '--json'], 5000)
    } catch (err) {
      orca.log(`plugin open command error: ${String(err)}`)
    }
    orca.panels.post('panel.focus', { mode: 'picker' })
    void runChatHelper('wake')
    return 'ok'
  })

  if (orca.events) {
    orca.storage.onDidChange(({ key }) => {
      if (key === STORAGE_KEY) {
        void readSettings().then((data) => {
          orca.panels.post('library.changed', data)
          void refreshStatusBar(data)
        })
      }
    })
  }

  void refreshStatusBar()
}
