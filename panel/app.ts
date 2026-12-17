import {
  language,
  libraryTags,
  newTemplateId,
  orderedTemplates,
  sortTags,
  templateKey,
  templateList,
  templateTags,
  userTemplates
} from '../src/library.ts'
import {
  appendNumber,
  matchesShortcut,
  numberMergeMs,
  pickerShortcut,
  shortcutFromEvent,
  shortcutLabel,
  templateNumbers,
  validPickerShortcut
} from '../src/shortcuts.ts'
import type {
  ImportResult,
  LibraryChangeRequest,
  LibrarySettings,
  TemplateItem,
  TemplateRecord
} from '../src/protocol.ts'
import { icon } from './icons.ts'
import { keepLineBreaksOnPaste, type ListenFn } from './paste.ts'
import { bindReorder, type TemplateMove } from './reorder.ts'
import { bindTagPicker } from './tag-picker.ts'
import { bindTagReorder, type TagMove } from './tag-reorder.ts'
import { maxWorkbookBytes, readWorkbook, writeWorkbookBytes } from './xlsx.ts'

const copy = {
  zh: {
    title: '提示词模板',
    tabPicker: '快捷选用',
    tabManage: '模板管理',
    new: '新建模板',
    export: '导出 Excel',
    import: '导入 Excel',
    settings: '设置',
    shortcut: '打开“选择提示词”的快捷键',
    shortcutHelp: '在面板内按下快捷键快速切回选用并聚焦搜索；全局快捷键默认 Alt+P（可在 Orca 快捷键设置修改）。',
    shortcutRecord: '修改快捷键',
    shortcutRecording: '请按下新的快捷键',
    shortcutSave: '保存快捷键',
    shortcutSaved: '快捷键已保存',
    shortcutInvalid: '请使用 Control、Alt 或 Command 组合字母、数字或 F1–F12',
    search: '搜索提示词',
    searchPlaceholder: '搜索名称、标签或正文',
    searchKey: '按 / 键搜索',
    presets: '显示内置模板',
    tagFilters: '按标签筛选',
    allTags: '全部',
    builtin: '内置',
    newTitle: '新建模板',
    editTitle: '编辑模板',
    name: '名称',
    tags: '标签',
    body: '提示词正文',
    tagHelp: '选填，可在下拉框中多选，或搜索并新建标签',
    save: '保存',
    cancel: '取消',
    close: '关闭',
    saveHint: '{key} 保存，Esc 取消',
    edit: '编辑「{title}」',
    editShort: '编辑模板',
    insert: '插入到 Chat 输入框',
    insertTerminal: '插入终端（不回车）',
    send: '直接发送到 Chat',
    sendTerminal: '直接发送到终端',
    remove: '删除「{title}」',
    move: '调整「{title}」的顺序',
    moveHint: '拖动排序，聚焦后也可以用 ↑ ↓ 键移动',
    tagMoveHint: '长按拖动排序；聚焦后按 Alt + ← / → 调整',
    tagOrderSaved: '标签顺序已保存',
    tagOrderConflict: '标签已在其他端更新，请重新拖动',
    requiredName: '请填写名称',
    requiredBody: '请填写提示词正文',
    loading: '正在读取模板…',
    loadErrorTitle: '模板没能读出来',
    loadErrorText: '插件 Worker 暂时没有响应，稍后点重试。',
    retry: '重试',
    emptyTitle: '还没有模板',
    emptyText: '新建第一条模板，或从 Excel 导入你常用的提示词。',
    noResultTitle: '没有找到“{query}”',
    noTagResultTitle: '这个标签下没有模板',
    noResultText: '换个关键词，或者清除筛选再试试。',
    clearFilters: '清除筛选',
    saved: '已保存',
    created: '已新建模板',
    deleted: '已删除「{title}」',
    undo: '撤销',
    restored: '已恢复「{title}」',
    orderSaved: '顺序已保存',
    presetsOn: '已显示内置模板',
    presetsOff: '已隐藏内置模板',
    exported: '已导出 {count} 条模板',
    imported: '已导入 {added} 条，跳过 {skipped} 条',
    fileName: '提示词模板',
    writeError: '保存失败，请重试',
    orderConflict: '列表已在其他端更新，请重新拖动',
    removeConflict: '这条模板已在其他端修改，列表已刷新，请核对后再删除',
    restoreError: '没能恢复，这条模板可能已在其他端重新创建',
    conflict: '这条模板已在其他端修改。请核对后再保存，不会静默覆盖。',
    loadLatest: '载入最新内容（替换当前草稿）',
    conflictDeleted: '这条模板已在其他端删除。可以把当前内容另存为新模板。',
    saveAsNew: '改为新建模板',
    importReadError: '无法读取这个文件，请选择 .xlsx 格式的 Excel 文件',
    importHeaderError: '第一行需要包含「名称」和「正文」列，请改好表头后重新导入',
    importEmpty: '表格里没有模板，请填好后再导入',
    importLimit: '单次最多导入 1,000 条，请拆分文件后再导入',
    importTooLarge: '文件超过 10 MB，请拆分后再导入',
    numberHint: '直接输入序号 + 回车即可发送到 Chat；相邻数字 5 秒内自动合并',
    numberPending: '已输入序号 {digits}，按回车直接发送',
    numberMissing: '当前列表没有第 {number} 条提示词',
    sentChat: '已发送到当前对话',
    insertedChat: '已插入当前对话输入框',
    sentTerminal: '已发送到当前终端',
    insertedTerminal: '已插入当前终端',
    copiedForChat: '未定位到 Chat 输入框，已复制到剪贴板',
    sendFailedCopied: '直接发送失败，已复制到剪贴板',
    sendFailed: '发送失败：{reason}'
  },
  en: {
    title: 'Prompt templates',
    tabPicker: 'Picker',
    tabManage: 'Manage',
    new: 'New template',
    export: 'Export Excel',
    import: 'Import Excel',
    settings: 'Settings',
    shortcut: 'Shortcut to open Prompt templates',
    shortcutHelp: 'Press inside panel to jump to picker; global Orca shortcut defaults to Alt+P.',
    shortcutRecord: 'Change shortcut',
    shortcutRecording: 'Press a new shortcut',
    shortcutSave: 'Save shortcut',
    shortcutSaved: 'Shortcut saved',
    shortcutInvalid: 'Use Control, Alt, or Command with a letter, number, or F1–F12',
    search: 'Search prompts',
    searchPlaceholder: 'Search names, tags, or text',
    searchKey: 'Press / to search',
    presets: 'Show built-in templates',
    tagFilters: 'Filter by tag',
    allTags: 'All',
    builtin: 'Built-in',
    newTitle: 'New template',
    editTitle: 'Edit template',
    name: 'Name',
    tags: 'Tags',
    body: 'Prompt text',
    tagHelp: 'Optional. Select multiple tags, or search and create a new tag.',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    saveHint: '{key} to save, Esc to cancel',
    edit: 'Edit “{title}”',
    editShort: 'Edit template',
    insert: 'Insert into Chat input',
    insertTerminal: 'Insert into terminal',
    send: 'Send directly to Chat',
    sendTerminal: 'Send to terminal',
    remove: 'Delete “{title}”',
    move: 'Reorder “{title}”',
    moveHint: 'Drag to reorder, or focus and use the ↑ ↓ keys',
    tagMoveHint: 'Hold and drag to reorder; focus and press Alt + ← / → to move',
    tagOrderSaved: 'Tag order saved',
    tagOrderConflict: 'Tags changed elsewhere. Drag again',
    requiredName: 'Enter a name',
    requiredBody: 'Enter the prompt text',
    loading: 'Loading templates…',
    loadErrorTitle: 'Templates did not load',
    loadErrorText: 'The plugin worker did not respond. Try again.',
    retry: 'Retry',
    emptyTitle: 'No templates yet',
    emptyText: 'Create your first template or import prompts from Excel.',
    noResultTitle: 'Nothing matches “{query}”',
    noTagResultTitle: 'No templates with this tag',
    noResultText: 'Try another keyword, or clear the filters.',
    clearFilters: 'Clear filters',
    saved: 'Saved',
    created: 'Template created',
    deleted: 'Deleted “{title}”',
    undo: 'Undo',
    restored: 'Restored “{title}”',
    orderSaved: 'Order saved',
    presetsOn: 'Built-in templates shown',
    presetsOff: 'Built-in templates hidden',
    exported: 'Exported {count} templates',
    imported: 'Imported {added}, skipped {skipped}',
    fileName: 'prompt-templates',
    writeError: 'Could not save. Try again',
    orderConflict: 'The list changed elsewhere. Move the template again',
    removeConflict: 'This template changed elsewhere. Review it before deleting',
    restoreError: 'Could not restore. It may have been recreated elsewhere',
    conflict: 'This template changed elsewhere. Review before saving.',
    loadLatest: 'Load the latest version (replaces your draft)',
    conflictDeleted: 'This template was deleted elsewhere. Save your draft as a new template.',
    saveAsNew: 'Save as a new template',
    importReadError: 'Could not read this file. Choose an .xlsx Excel file',
    importHeaderError: 'The first row needs Name and Prompt text columns.',
    importEmpty: 'The sheet has no templates.',
    importLimit: 'Import up to 1,000 templates at a time.',
    importTooLarge: 'The file is larger than 10 MB.',
    numberHint: 'Type a number + Enter to send directly; digits < 5s apart combine',
    numberPending: '{digits} entered. Press Enter to send directly',
    numberMissing: 'The current list has no prompt number {number}',
    sentChat: 'Sent to current Chat',
    insertedChat: 'Inserted into current Chat input',
    sentTerminal: 'Sent to current terminal',
    insertedTerminal: 'Inserted into current terminal',
    copiedForChat: 'Chat input not found — copied to clipboard',
    sendFailedCopied: 'Direct send failed — copied to clipboard instead',
    sendFailed: 'Send failed: {reason}'
  }
}

type CopyKey = keyof typeof copy.zh
const toastDuration = { success: 3000, error: 5000, undo: 6000 }

const importColumns = {
  title: ['名称', '标题', 'name', 'title'],
  tags: ['标签', 'tags', 'tag'],
  body: ['正文', '内容', '提示词正文', '提示词', 'prompt text', 'prompt', 'body', 'content']
}

function importedTemplates(
  rows: string[][],
  existing: TemplateItem[]
): CopyKey | { templates: TemplateRecord[]; skipped: number } {
  const header = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase())
  const column = {
    title: header.findIndex((name) => importColumns.title.includes(name)),
    tags: header.findIndex((name) => importColumns.tags.includes(name)),
    body: header.findIndex((name) => importColumns.body.includes(name))
  }
  if (column.title < 0 || column.body < 0) return rows.length ? 'importHeaderError' : 'importEmpty'
  const seen = new Set(existing.map(templateKey))
  const templates: TemplateRecord[] = []
  let skipped = 0
  for (const row of rows.slice(1)) {
    if (row.every((cell) => !cell.trim())) continue
    const title = (row[column.title] ?? '').trim()
    const tags = (column.tags >= 0 ? row[column.tags] ?? '' : '').trim()
    const body = (row[column.body] ?? '').trim()
    const key = templateKey({ title, tags, body })
    if (!title || !body || title.length > 100 || tags.length > 180 || body.length > 20000 || seen.has(key)) {
      skipped++
      continue
    }
    seen.add(key)
    templates.push({ id: newTemplateId(), title, tags, body })
  }
  return templates.length > 1000 ? 'importLimit' : { templates, skipped }
}

const isEditable = (element: Element | null) =>
  Boolean(element?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false])'))

async function copyTextFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to execCommand / worker copy
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    if (ok) return true
  } catch {
    // Fall through to worker clipboard
  }
  try {
    const res = await window.orca.plugin.request('clipboard.copy', { text })
    return Boolean(res?.ok)
  } catch {
    return false
  }
}

function mount(root: HTMLElement) {
  const api = window.orca
  const doc = root.ownerDocument
  const win = doc.defaultView ?? window
  const events = new AbortController()
  const listen: ListenFn = (node, type, handler, options = {}) =>
    node.addEventListener(type, handler, { ...options, signal: events.signal })
  const mac = /mac|iphone|ipad/i.test(
    (win.navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      win.navigator.platform ??
      ''
  )

  let locale = api?.locale || 'zh-CN'
  let mode: 'picker' | 'manage' = 'picker'
  let settings: LibrarySettings | undefined
  let loadFailed = false
  let writing = false
  let reading = false
  let sending = false
  let lastWarmUpMs = 0
  let activeTag = ''
  let editing: TemplateItem | undefined
  let returnFocus: HTMLElement | undefined
  let attempted = false
  let recordedShortcut = ''
  let numberBuffer = ''
  let lastDigitAt: number | undefined
  let numberTimer = 0
  let numberKind: 'info' | 'error' = 'info'
  let numberMessage = ''
  let toastTimer = 0
  let toastRun: (() => void) | undefined
  let toastMs = 0

  const lang = () => language(locale)
  const formatVal = (value: string | number | undefined) =>
    typeof value === 'number' ? value.toLocaleString(lang() === 'zh' ? 'zh-CN' : 'en') : value ?? ''
  const t = (key: CopyKey, values: Record<string, string | number> = {}) =>
    copy[lang()][key].replace(/\{(\w+)\}/g, (match, name) =>
      name in values ? String(formatVal(values[name])) : match
    )

  const main = doc.createElement('section')
  main.className = 'pt-root'
  main.tabIndex = -1
  main.innerHTML = `
    <header class="pt-topbar">
      <div class="pt-tabs" role="tablist">
        <button type="button" class="pt-tab" role="tab" data-mode="picker" aria-selected="true" data-copy="tabPicker"></button>
        <button type="button" class="pt-tab" role="tab" data-mode="manage" aria-selected="false" data-copy="tabManage"></button>
      </div>
      <div class="pt-topbar-actions">
        <button type="button" class="pt-icon-btn" data-settings>${icon('settings')}</button>
      </div>
    </header>

    <div class="pt-view" data-view="picker">
      <div class="pt-controls">
        <div class="pt-search-row">
          <label class="pt-search">
            ${icon('search')}
            <input class="pt-input" type="search" autocomplete="off" data-picker-search>
          </label>
          <button type="button" class="pt-btn pt-btn--secondary" data-picker-new>${icon('plus')}</button>
        </div>
      </div>
      <div class="pt-tag-row" role="group" data-picker-tags hidden></div>
      <p class="pt-number-status" role="status" data-number-status hidden></p>
      <p class="pt-picker-hint" data-copy="numberHint"></p>
      <p class="pt-message" role="status" data-picker-message></p>
      <div class="pt-scroll">
        <ul class="pt-results" data-picker-results></ul>
      </div>
    </div>

    <div class="pt-view" data-view="manage" hidden>
      <div class="pt-controls">
        <div class="pt-manage-toolbar">
          <button type="button" class="pt-btn pt-btn--primary" data-new>${icon('plus')}<span data-copy="new"></span></button>
          <button type="button" class="pt-btn pt-btn--secondary" data-export>${icon('download')}<span data-copy="export"></span></button>
          <button type="button" class="pt-btn pt-btn--secondary" data-import>${icon('upload')}<span data-copy="import"></span></button>
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden data-import-file>
        </div>
        <label class="pt-search">
          ${icon('search')}
          <input class="pt-input" type="search" autocomplete="off" aria-keyshortcuts="/" data-manage-search>
          <kbd class="pt-kbd" aria-hidden="true">/</kbd>
        </label>
      </div>
      <div class="pt-chips" role="group" data-manage-chips hidden></div>
      <div class="pt-scroll" data-manage-scroll>
        <div class="pt-error" data-error hidden>
          <p class="pt-error-title" data-copy="loadErrorTitle"></p>
          <p class="pt-error-text" data-copy="loadErrorText"></p>
          <button class="pt-btn pt-btn--secondary pt-btn--sm" type="button" data-retry data-copy="retry"></button>
        </div>
        <div class="pt-empty" data-empty hidden>
          <p class="pt-empty-title" data-empty-title></p>
          <p class="pt-empty-text" data-empty-text></p>
          <button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" data-empty-action></button>
        </div>
        <ul class="pt-list" data-manage-list></ul>
      </div>
    </div>

    <dialog class="pt-dialog" data-edit-dialog aria-labelledby="pt-dialog-title">
      <form novalidate>
        <div class="pt-dialog-head">
          <h2 class="pt-dialog-title" id="pt-dialog-title"></h2>
          <button class="pt-icon-btn" type="button" data-close>${icon('x')}</button>
        </div>
        <div class="pt-dialog-body">
          <div class="pt-conflict" role="alert" data-conflict hidden>
            <p></p>
            <button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" data-resolve></button>
          </div>
          <div class="pt-field">
            <label class="pt-label" for="pt-field-title"><span data-copy="name"></span><span class="pt-required" aria-hidden="true">*</span></label>
            <input class="pt-input" id="pt-field-title" name="title" maxlength="100" required autocomplete="off" aria-describedby="pt-error-title">
            <p class="pt-field-error" id="pt-error-title" role="alert"></p>
          </div>
          <div class="pt-field">
            <label class="pt-label" for="pt-field-tags" data-copy="tags"></label>
            <input class="pt-input" id="pt-field-tags" name="tags" maxlength="180" autocomplete="off" aria-describedby="pt-help-tags">
            <p class="pt-help" id="pt-help-tags" data-copy="tagHelp"></p>
          </div>
          <div class="pt-field">
            <label class="pt-label" for="pt-field-body"><span data-copy="body"></span><span class="pt-required" aria-hidden="true">*</span></label>
            <textarea class="pt-input" id="pt-field-body" name="body" rows="8" maxlength="20000" required aria-describedby="pt-error-body"></textarea>
            <p class="pt-field-error" id="pt-error-body" role="alert"></p>
          </div>
        </div>
        <div class="pt-dialog-foot">
          <span class="pt-dialog-hint" data-dialog-hint></span>
          <button class="pt-btn pt-btn--secondary" type="button" data-cancel data-copy="cancel"></button>
          <button class="pt-btn pt-btn--primary" type="submit" data-save>${icon('loader')}<span data-copy="save"></span></button>
        </div>
      </form>
    </dialog>

    <dialog class="pt-dialog" data-settings-dialog aria-labelledby="pt-settings-title">
      <div class="pt-dialog-head">
        <h2 class="pt-dialog-title" id="pt-settings-title" data-copy="settings"></h2>
        <button class="pt-icon-btn" type="button" data-settings-close>${icon('x')}</button>
      </div>
      <div class="pt-dialog-body">
        <button class="pt-switch-row" type="button" role="switch" data-presets>
          <span class="pt-switch" aria-hidden="true"></span>
          <span data-copy="presets"></span>
        </button>
        <div class="pt-shortcut-field">
          <span class="pt-label" id="pt-shortcut-label" data-copy="shortcut"></span>
          <button class="pt-shortcut" type="button" data-shortcut aria-labelledby="pt-shortcut-label pt-shortcut-value"><kbd id="pt-shortcut-value"></kbd></button>
          <p class="pt-help" data-copy="shortcutHelp"></p>
          <p class="pt-field-error" data-shortcut-error role="alert"></p>
          <button class="pt-btn pt-btn--primary pt-btn--sm" type="button" data-shortcut-save hidden data-copy="shortcutSave"></button>
        </div>
      </div>
    </dialog>

    <div class="pt-toast" popover="manual" role="status" data-toast>
      <span class="pt-toast-icon"></span>
      <span class="pt-toast-text"></span>
      <button class="pt-toast-action" type="button" hidden></button>
    </div>
  `
  root.replaceChildren(main)

  const q = <T extends Element>(selector: string) => main.querySelector<T>(selector)!
  const tabPicker = q<HTMLButtonElement>('[data-mode="picker"]')
  const tabManage = q<HTMLButtonElement>('[data-mode="manage"]')
  const viewPicker = q<HTMLDivElement>('[data-view="picker"]')
  const viewManage = q<HTMLDivElement>('[data-view="manage"]')
  const settingsBtn = q<HTMLButtonElement>('[data-settings]')

  const pickerSearch = q<HTMLInputElement>('[data-picker-search]')
  const pickerNewBtn = q<HTMLButtonElement>('[data-picker-new]')
  const pickerTags = q<HTMLDivElement>('[data-picker-tags]')
  const numberStatus = q<HTMLParagraphElement>('[data-number-status]')
  const pickerMessage = q<HTMLParagraphElement>('[data-picker-message]')
  const pickerResults = q<HTMLUListElement>('[data-picker-results]')

  const manageNewBtn = q<HTMLButtonElement>('[data-new]')
  const exportBtn = q<HTMLButtonElement>('[data-export]')
  const importBtn = q<HTMLButtonElement>('[data-import]')
  const importFile = q<HTMLInputElement>('[data-import-file]')
  const manageSearch = q<HTMLInputElement>('[data-manage-search]')
  const manageChips = q<HTMLDivElement>('[data-manage-chips]')
  const errorBlock = q<HTMLDivElement>('[data-error]')
  const emptyBlock = q<HTMLDivElement>('[data-empty]')
  const emptyTitle = q<HTMLParagraphElement>('[data-empty-title]')
  const emptyText = q<HTMLParagraphElement>('[data-empty-text]')
  const emptyAction = q<HTMLButtonElement>('[data-empty-action]')
  const manageList = q<HTMLUListElement>('[data-manage-list]')

  const editDialog = q<HTMLDialogElement>('[data-edit-dialog]')
  const editForm = editDialog.querySelector<HTMLFormElement>('form')!
  const field = (name: 'title' | 'tags' | 'body') =>
    editForm.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement
  const saveBtn = q<HTMLButtonElement>('[data-save]')
  const conflictBox = q<HTMLDivElement>('[data-conflict]')
  const resolveBtn = q<HTMLButtonElement>('[data-resolve]')

  const settingsDialog = q<HTMLDialogElement>('[data-settings-dialog]')
  const presetsSwitch = q<HTMLButtonElement>('[data-presets]')
  const shortcutBtn = q<HTMLButtonElement>('[data-shortcut]')
  const shortcutSaveBtn = q<HTMLButtonElement>('[data-shortcut-save]')
  const shortcutError = q<HTMLParagraphElement>('[data-shortcut-error]')

  const toast = q<HTMLDivElement>('[data-toast]')
  const toastAction = toast.querySelector<HTMLButtonElement>('.pt-toast-action')!

  const renderTagChoices = bindTagPicker(
    field('tags') as HTMLInputElement,
    listen,
    () => (settings ? templateList(settings, locale) : []),
    () => locale,
    () => settings?.tagOrder
  )

  const cancelReorder = bindReorder(manageList, events.signal, moveTemplate)
  const cancelTagReorder = bindTagReorder(
    manageChips,
    events.signal,
    moveTags,
    () => Boolean(settings) && !writing
  )

  function triggerWarmUp(force = false) {
    const now = win.performance.now()
    if (!force && now - lastWarmUpMs < 1500) return
    lastWarmUpMs = now
    void api.plugin.request('chat.warmUp', undefined).catch(() => {})
  }

  function hideToast() {
    win.clearTimeout(toastTimer)
    toastTimer = 0
    toastRun = undefined
    if (toast.matches(':popover-open')) toast.hidePopover()
  }

  function armToast() {
    win.clearTimeout(toastTimer)
    toastTimer = win.setTimeout(hideToast, toastMs)
  }

  function showToast(message: string, kind: 'success' | 'error' = 'success', action?: { label: string; run: () => void }) {
    hideToast()
    toast.querySelector('.pt-toast-icon')!.innerHTML = icon(kind === 'error' ? 'alert' : 'check')
    toast.querySelector('.pt-toast-text')!.textContent = message
    toast.setAttribute('role', kind === 'error' ? 'alert' : 'status')
    toastAction.hidden = !action
    toastAction.textContent = action?.label ?? ''
    toastRun = action?.run
    toastMs = action ? toastDuration.undo : toastDuration[kind]
    toast.showPopover()
    armToast()
  }

  listen(toastAction, 'click', () => {
    const run = toastRun
    hideToast()
    run?.()
  })
  for (const type of ['pointerenter', 'focusin']) listen(toast, type, () => win.clearTimeout(toastTimer))
  for (const type of ['pointerleave', 'focusout']) listen(toast, type, armToast)

  function clearNumberInput() {
    win.clearTimeout(numberTimer)
    numberTimer = 0
    numberBuffer = ''
    lastDigitAt = undefined
    numberMessage = ''
    renderNumberStatus()
  }

  function showNumberStatus(text: string, kind: 'info' | 'error' = 'info') {
    numberMessage = text
    numberKind = kind
    renderNumberStatus()
  }

  function renderNumberStatus() {
    numberStatus.hidden = !numberMessage
    numberStatus.dataset.kind = numberKind
    numberStatus.textContent = numberMessage
  }

  function tagButton(className: string, key: string, label: string, movable = false) {
    const control = doc.createElement('button')
    control.type = 'button'
    control.className = className
    control.dataset.templateTag = key
    control.title = movable && key ? `${label} · ${t('tagMoveHint')}` : label
    if (movable && key) {
      control.setAttribute('aria-keyshortcuts', 'Alt+ArrowLeft Alt+ArrowRight')
      control.setAttribute('aria-description', t('tagMoveHint'))
    }
    control.setAttribute('aria-pressed', String(key === activeTag))
    control.textContent = label
    return control
  }

  function renderTagBars() {
    cancelTagReorder()
    const sorted = settings ? libraryTags(settings, locale) : []
    const validKeys = new Set(sorted.map((item) => item.key))
    if (activeTag && !validKeys.has(activeTag)) activeTag = ''

    const hasTags = sorted.length > 0
    pickerTags.hidden = !hasTags
    manageChips.hidden = !hasTags
    pickerTags.setAttribute('aria-label', t('tagFilters'))
    manageChips.setAttribute('aria-label', t('tagFilters'))

    if (!hasTags) {
      pickerTags.replaceChildren()
      manageChips.replaceChildren()
      return
    }

    pickerTags.replaceChildren(
      tagButton('pt-chip', '', t('allTags')),
      ...sorted.map(({ key, label }) => tagButton('pt-chip', key, label))
    )

    const focusedChip = manageChips.querySelector<HTMLButtonElement>('button:focus')?.dataset.templateTag
    const chips = [
      tagButton('pt-chip', '', t('allTags')),
      ...sorted.map(({ key, label }) => tagButton('pt-chip', key, label, true))
    ]
    manageChips.replaceChildren(...chips)
    if (focusedChip !== undefined) {
      ;(chips.find((c) => c.dataset.templateTag === focusedChip) ?? chips[0])?.focus()
    }
  }

  async function deliver(template: TemplateItem, deliverMode: 'send' | 'insert') {
    if (sending) return
    sending = true
    renderPickerList()
    try {
      const res = await api.plugin.request('prompt.deliver', {
        text: template.body,
        mode: deliverMode
      })
      if (res.ok) {
        if (res.method === 'chat-send') showToast(t('sentChat'))
        else if (res.method === 'chat-insert') showToast(t('insertedChat'))
        else if (res.method === 'terminal-send') {
          showToast(t(deliverMode === 'send' ? 'sentTerminal' : 'insertedTerminal'))
        } else {
          showToast(t('copiedForChat'))
        }
      } else {
        const copied = await copyTextFallback(template.body)
        showToast(
          copied ? t('sendFailedCopied') : t('sendFailed', { reason: res.message ?? res.code ?? 'error' }),
          copied ? 'success' : 'error'
        )
      }
    } catch (err) {
      const copied = await copyTextFallback(template.body)
      showToast(
        copied
          ? t('sendFailedCopied')
          : t('sendFailed', { reason: err instanceof Error ? err.message : String(err) }),
        copied ? 'success' : 'error'
      )
    } finally {
      sending = false
      if (!events.signal.aborted) renderPickerList()
    }
  }

  function renderPickerList() {
    const ready = Boolean(settings)
    const templates = ready ? templateList(settings, locale, pickerSearch.value, activeTag) : []
    const numbers = ready ? templateNumbers(settings, locale, orderedTemplates) : new Map<string, number>()

    if (!ready) {
      pickerMessage.textContent = loadFailed ? t('loadErrorTitle') : t('loading')
      pickerResults.replaceChildren()
      return
    }
    if (!templates.length) {
      const qStr = pickerSearch.value.trim()
      pickerMessage.textContent = qStr
        ? t('noResultTitle', { query: qStr })
        : activeTag
          ? t('noTagResultTitle')
          : t('emptyTitle')
      pickerResults.replaceChildren()
      return
    }

    pickerMessage.textContent = ''
    const items = templates.map((template) => {
      const li = doc.createElement('li')
      li.className = 'pt-result-row'

      const titleBtn = doc.createElement('button')
      titleBtn.type = 'button'
      titleBtn.className = 'pt-result-title'
      titleBtn.disabled = sending
      const numSpan = doc.createElement('span')
      numSpan.className = 'pt-result-number'
      numSpan.textContent = String(numbers.get(template.id) ?? '')
      const nameSpan = doc.createElement('span')
      nameSpan.className = 'pt-result-name'
      nameSpan.textContent = template.title
      titleBtn.append(numSpan, nameSpan)
      titleBtn.title = `${template.title}\n\n${template.body.slice(0, 200)}`
      titleBtn.addEventListener('click', () => void deliver(template, 'insert'))

      const actions = doc.createElement('div')
      actions.className = 'pt-result-actions'

      const editBtn = doc.createElement('button')
      editBtn.type = 'button'
      editBtn.className = 'pt-icon-btn'
      editBtn.innerHTML = icon('pencil')
      editBtn.title = t('editShort')
      editBtn.setAttribute('aria-label', t('edit', { title: template.title }))
      editBtn.disabled = sending
      editBtn.addEventListener('click', () => openDialog(template, editBtn))

      const insertBtn = doc.createElement('button')
      insertBtn.type = 'button'
      insertBtn.className = 'pt-icon-btn'
      insertBtn.innerHTML = icon('insert')
      insertBtn.title = t('insert')
      insertBtn.setAttribute('aria-label', `${insertBtn.title} ${template.title}`)
      insertBtn.disabled = sending
      insertBtn.addEventListener('click', () => void deliver(template, 'insert'))

      const sendBtn = doc.createElement('button')
      sendBtn.type = 'button'
      sendBtn.className = 'pt-icon-btn pt-icon-btn--primary'
      sendBtn.innerHTML = icon('send')
      sendBtn.title = t('send')
      sendBtn.setAttribute('aria-label', `${sendBtn.title} ${template.title}`)
      sendBtn.disabled = sending
      sendBtn.addEventListener('click', () => void deliver(template, 'send'))

      actions.append(editBtn, insertBtn, sendBtn)
      li.append(titleBtn, actions)
      return li
    })
    pickerResults.replaceChildren(...items)
  }

  function focusedManageControl() {
    const focused = manageList.querySelector<HTMLElement>(':focus')
    const id = focused?.closest<HTMLLIElement>('li')?.dataset.templateId
    if (!id || !focused) return undefined
    if (focused.matches('[data-reorder-handle]')) return { id, selector: '[data-reorder-handle]:enabled' }
    if (focused.matches('[data-edit]')) return { id, selector: '[data-edit]' }
    if (focused.matches('[data-remove]')) return { id, selector: '[data-remove]' }
    if (focused.matches('[data-template-tag]')) {
      return { id, selector: `[data-template-tag="${CSS.escape(focused.dataset.templateTag ?? '')}"]` }
    }
    return undefined
  }

  function focusManageRow(id: string, selector: string) {
    const row = [...manageList.children].find((item) => (item as HTMLElement).dataset.templateId === id)
    const target = row?.querySelector<HTMLElement>(selector)
    target?.focus()
    return Boolean(target)
  }

  function renderManageList() {
    const focused = focusedManageControl()
    cancelReorder()
    const ready = Boolean(settings)
    errorBlock.hidden = ready || !loadFailed
    if (!ready) {
      emptyBlock.hidden = true
      manageList.replaceChildren()
      return
    }
    const qStr = manageSearch.value.trim()
    const templates = templateList(settings, locale, manageSearch.value, activeTag)
    const numbers = templateNumbers(settings, locale, orderedTemplates)
    emptyBlock.hidden = templates.length > 0
    if (!templates.length) {
      const filtered = Boolean(qStr || activeTag)
      emptyTitle.textContent = !filtered
        ? t('emptyTitle')
        : qStr
          ? t('noResultTitle', { query: qStr })
          : t('noTagResultTitle')
      emptyText.textContent = filtered ? t('noResultText') : t('emptyText')
      emptyAction.textContent = filtered ? t('clearFilters') : t('new')
      emptyAction.dataset.action = filtered ? 'clear' : 'new'
      manageList.replaceChildren()
      return
    }

    const rows = templates.map((template) => {
      const row = doc.createElement('li')
      row.className = 'pt-card'
      row.dataset.templateId = template.id

      const handle = doc.createElement('button')
      handle.type = 'button'
      handle.className = 'pt-drag'
      handle.innerHTML = icon('grip')
      handle.dataset.reorderHandle = ''
      handle.disabled = writing || templates.length < 2
      handle.title = t('moveHint')
      handle.setAttribute('aria-label', t('move', { title: template.title }))
      handle.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown')

      const bodyCol = doc.createElement('div')
      bodyCol.className = 'pt-card-main'

      const head = doc.createElement('div')
      head.className = 'pt-card-head'
      const num = doc.createElement('span')
      num.className = 'pt-card-number'
      num.textContent = String(numbers.get(template.id) ?? '')
      const title = doc.createElement('h3')
      title.className = 'pt-card-title'
      title.textContent = template.title
      title.title = template.title
      head.append(num, title)
      if (template.preset) {
        const badge = doc.createElement('span')
        badge.className = 'pt-tag pt-tag--static'
        badge.textContent = t('builtin')
        head.append(badge)
      }
      bodyCol.append(head)

      const tags = sortTags(templateTags(template.tags), settings?.tagOrder, locale)
      if (tags.length) {
        const meta = doc.createElement('div')
        meta.className = 'pt-card-tags'
        meta.append(...tags.map(({ key, label }) => tagButton('pt-tag', key, label)))
        bodyCol.append(meta)
      }

      const preview = doc.createElement('p')
      preview.className = 'pt-card-body'
      preview.textContent = template.body
      bodyCol.append(preview)

      const actions = doc.createElement('div')
      actions.className = 'pt-card-actions'
      const edit = doc.createElement('button')
      edit.type = 'button'
      edit.className = 'pt-icon-btn'
      edit.dataset.edit = ''
      edit.innerHTML = icon('pencil')
      edit.title = t('edit', { title: template.title })
      edit.setAttribute('aria-label', edit.title)

      const remove = doc.createElement('button')
      remove.type = 'button'
      remove.className = 'pt-icon-btn pt-icon-btn--danger'
      remove.dataset.remove = ''
      remove.innerHTML = icon('trash')
      remove.title = t('remove', { title: template.title })
      remove.setAttribute('aria-label', remove.title)

      actions.append(edit, remove)
      row.append(handle, bodyCol, actions)
      return row
    })
    manageList.replaceChildren(...rows)
    if (focused) focusManageRow(focused.id, focused.selector)
  }

  function render() {
    main.lang = lang() === 'zh' ? 'zh-CN' : 'en'
    tabPicker.setAttribute('aria-selected', String(mode === 'picker'))
    tabManage.setAttribute('aria-selected', String(mode === 'manage'))
    viewPicker.hidden = mode !== 'picker'
    viewManage.hidden = mode !== 'manage'

    for (const el of main.querySelectorAll<HTMLElement>('[data-copy]')) {
      const key = el.dataset.copy as CopyKey | undefined
      if (key && key in copy[lang()]) el.textContent = t(key)
    }

    pickerSearch.placeholder = t('search')
    pickerSearch.setAttribute('aria-label', t('search'))
    pickerNewBtn.title = t('new')
    pickerNewBtn.setAttribute('aria-label', t('new'))
    settingsBtn.title = t('settings')
    settingsBtn.setAttribute('aria-label', t('settings'))

    manageSearch.placeholder = t('searchPlaceholder')
    manageSearch.setAttribute('aria-label', t('search'))
    manageSearch.title = t('searchKey')

    const ready = Boolean(settings)
    pickerNewBtn.disabled = !ready || sending
    manageNewBtn.disabled = !ready
    exportBtn.disabled = !ready || reading
    importBtn.disabled = !ready || reading
    importBtn.setAttribute('aria-busy', String(reading))
    const impSvg = importBtn.querySelector('.pt-svg')
    if (impSvg) impSvg.outerHTML = icon(reading ? 'loader' : 'upload')

    presetsSwitch.disabled = !ready
    if (presetsSwitch.dataset.pending === undefined) {
      presetsSwitch.setAttribute('aria-checked', String(settings?.showPresets !== false))
    }

    const curShortcut = recordedShortcut || pickerShortcut(settings)
    q('#pt-shortcut-value').textContent = shortcutLabel(curShortcut, mac, lang())
    shortcutBtn.title = recordedShortcut ? t('shortcutRecording') : t('shortcutRecord')
    shortcutBtn.dataset.recording = String(Boolean(recordedShortcut))
    shortcutSaveBtn.hidden = !recordedShortcut
    shortcutSaveBtn.disabled = writing

    q('.pt-dialog-title').textContent = t(editing ? 'editTitle' : 'newTitle')
    q('[data-dialog-hint]').textContent = t('saveHint', { key: mac ? '⌘ Enter' : 'Ctrl + Enter' })

    renderTagChoices()
    renderTagBars()
    renderNumberStatus()
    renderPickerList()
    renderManageList()
  }

  async function write(change: LibraryChangeRequest): Promise<boolean | ImportResult | undefined> {
    if (writing || !settings) return undefined
    writing = true
    renderManageList()
    try {
      const result = await api.plugin.request('library.change', change)
      if (result) {
        settings = await api.plugin.request('library.get', undefined).catch(() => settings)
      }
      return result
    } catch {
      if (!events.signal.aborted) showToast(t('writeError'), 'error')
      return undefined
    } finally {
      writing = false
      if (!events.signal.aborted) render()
    }
  }

  async function removeTemplate(template: TemplateItem) {
    if (!settings) return
    const index = orderedTemplates(settings, locale).findIndex(({ id }) => id === template.id)
    const rows = [...manageList.children] as HTMLLIElement[]
    const pos = rows.findIndex((row) => row.dataset.templateId === template.id)
    const neighbor = (rows[pos + 1] ?? rows[pos - 1])?.dataset.templateId
    const result = await write({
      action: 'remove',
      locale,
      previous: { id: template.id, title: template.title, tags: template.tags, body: template.body }
    })
    if (events.signal.aborted || result === undefined) return
    if (!result) {
      showToast(t('removeConflict'), 'error')
      return
    }
    if (!main.querySelector(':focus') && !(neighbor && focusManageRow(neighbor, '[data-edit], [data-reorder-handle]:enabled'))) {
      manageSearch.focus()
    }
    showToast(t('deleted', { title: template.title }), 'success', {
      label: t('undo'),
      run: () => void restoreTemplate(template, Math.max(0, index))
    })
  }

  async function restoreTemplate(template: TemplateItem, index: number) {
    const { id, title, tags, body } = template
    const result = await write({ action: 'restore', locale, template: { id, title, tags, body }, index })
    if (events.signal.aborted || result === undefined) return
    showToast(result ? t('restored', { title }) : t('restoreError'), result ? 'success' : 'error')
  }

  async function moveTemplate(move: TemplateMove, keyboard: boolean) {
    const result = await write({
      action: 'reorder',
      ...move,
      query: manageSearch.value,
      tag: activeTag,
      locale
    })
    if (events.signal.aborted || result === undefined) return
    showToast(t(result ? 'orderSaved' : 'orderConflict'), result ? 'success' : 'error')
    if (keyboard) focusManageRow(move.fromId, '[data-reorder-handle]:enabled')
  }

  async function moveTags(move: TagMove, keyboard: boolean) {
    const result = await write({ action: 'reorderTags', ...move, locale })
    if (events.signal.aborted || result === undefined) return
    showToast(t(result ? 'tagOrderSaved' : 'tagOrderConflict'), result ? 'success' : 'error')
    if (keyboard) {
      manageChips.querySelector<HTMLButtonElement>(`[data-template-tag="${CSS.escape(move.fromKey)}"]`)?.focus()
    }
  }

  async function togglePresets() {
    if (presetsSwitch.dataset.pending !== undefined) return
    const next = presetsSwitch.getAttribute('aria-checked') !== 'true'
    presetsSwitch.dataset.pending = ''
    presetsSwitch.setAttribute('aria-checked', String(next))
    const result = await write({ action: 'presets', showPresets: next, locale })
    delete presetsSwitch.dataset.pending
    if (events.signal.aborted) return
    render()
    if (result) showToast(t(next ? 'presetsOn' : 'presetsOff'))
  }

  function resetShortcut() {
    recordedShortcut = ''
    shortcutError.textContent = ''
  }

  function openSettings() {
    resetShortcut()
    render()
    settingsDialog.showModal()
    presetsSwitch.focus()
  }

  function closeSettings() {
    if (settingsDialog.open) settingsDialog.close()
    resetShortcut()
    render()
    settingsBtn.focus()
  }

  async function saveShortcut() {
    if (!recordedShortcut || writing) return
    const next = recordedShortcut
    const result = await write({ action: 'shortcut', pickerShortcut: next, locale })
    if (events.signal.aborted || result === undefined) return
    resetShortcut()
    render()
    showToast(t('shortcutSaved'))
    shortcutBtn.focus()
  }

  function fieldError(name: 'title' | 'body', key: CopyKey | '') {
    const input = field(name)
    const msg = q(`#pt-error-${name}`)
    input.setAttribute('aria-invalid', String(Boolean(key)))
    msg.innerHTML = key ? icon('alert') : ''
    if (key) msg.append(t(key))
  }

  function validateField(name: 'title' | 'body') {
    const req: CopyKey = name === 'title' ? 'requiredName' : 'requiredBody'
    const valid = field(name).value.trim().length > 0
    fieldError(name, valid ? '' : req)
    return valid
  }

  function setConflict(kind?: 'deleted' | 'changed') {
    conflictBox.hidden = !kind
    conflictBox.dataset.kind = kind ?? ''
    if (!kind) return
    conflictBox.querySelector('p')!.textContent = t(kind === 'deleted' ? 'conflictDeleted' : 'conflict')
    resolveBtn.textContent = t(kind === 'deleted' ? 'saveAsNew' : 'loadLatest')
  }

  function fillForm(template?: TemplateItem) {
    field('title').value = template?.title ?? ''
    field('tags').value = template?.tags ?? ''
    field('body').value = template?.body ?? ''
  }

  function openDialog(template?: TemplateItem, opener?: HTMLElement) {
    if (editDialog.open) return
    clearNumberInput()
    editing = template
    returnFocus = opener
    attempted = false
    fillForm(template)
    fieldError('title', '')
    fieldError('body', '')
    setConflict(undefined)
    render()
    editDialog.showModal()
    field('title').focus()
  }

  function closeDialog() {
    if (writing || !editDialog.open) return
    renderTagChoices.close()
    editDialog.close()
    if (returnFocus?.isConnected) returnFocus.focus()
    else (mode === 'picker' ? pickerSearch : manageSearch).focus()
    returnFocus = undefined
  }

  async function submitDialog() {
    if (writing) return
    attempted = true
    const invalid = (['title', 'body'] as const).filter((name) => !validateField(name))
    if (invalid.length) {
      field(invalid[0]).focus()
      return
    }
    const previous = editing
    const template: TemplateRecord = {
      id: previous?.id ?? newTemplateId(),
      title: field('title').value.trim(),
      tags: field('tags').value.trim(),
      body: field('body').value
    }
    saveBtn.setAttribute('aria-busy', 'true')
    const result = await write({
      action: 'save',
      locale,
      template,
      ...(previous
        ? { previous: { id: previous.id, title: previous.title, tags: previous.tags, body: previous.body } }
        : {})
    })
    saveBtn.removeAttribute('aria-busy')
    if (events.signal.aborted || result === undefined) return
    if (!result) {
      const latest = previous && orderedTemplates(settings, locale).find(({ id }) => id === previous.id)
      setConflict(previous && !latest ? 'deleted' : 'changed')
      saveBtn.focus()
      return
    }
    closeDialog()
    showToast(t(previous ? 'saved' : 'created'))
  }

  async function exportTemplates() {
    if (!settings) return
    const templates = userTemplates(settings, locale)
    const bytes = writeWorkbookBytes({
      sheetName: t('title'),
      header: [t('name'), t('tags'), t('body')],
      rows: templates.map(({ title, tags, body }) => [title, tags, body]),
      widths: [24, 20, 80]
    })
    const now = new Date()
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-')
    const suggestedName = `${t('fileName')}-${date}.xlsx`
    const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

    if (api.files?.saveAs) {
      try {
        const res = await api.files.saveAs({ suggestedName, mimeType, data: bytes })
        if (res.status === 'saved') showToast(t('exported', { count: templates.length }))
        return
      } catch {
        // Fall through to anchor download
      }
    }
    const blob = new Blob([bytes], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = doc.createElement('a')
    link.href = url
    link.download = suggestedName
    link.hidden = true
    main.append(link)
    link.click()
    link.remove()
    win.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    showToast(t('exported', { count: templates.length }))
  }

  async function importTemplates(file: File | undefined) {
    if (!file || reading || writing || !settings) return
    reading = true
    render()
    let parsed: CopyKey | { templates: TemplateRecord[]; skipped: number }
    try {
      parsed =
        file.size > maxWorkbookBytes
          ? 'importTooLarge'
          : importedTemplates(await readWorkbook(file), userTemplates(settings, locale))
    } catch {
      parsed = 'importReadError'
    } finally {
      reading = false
    }
    if (events.signal.aborted) return
    render()
    if (typeof parsed === 'string') {
      showToast(t(parsed), 'error')
      return
    }
    if (!parsed.templates.length) {
      showToast(
        parsed.skipped ? t('imported', { added: 0, skipped: parsed.skipped }) : t('importEmpty'),
        parsed.skipped ? 'success' : 'error'
      )
      return
    }
    const result = await write({ action: 'import', locale, templates: parsed.templates })
    if (events.signal.aborted || !result || typeof result === 'boolean') return
    showToast(
      t('imported', {
        added: result.added,
        skipped: parsed.skipped + result.skipped
      })
    )
  }

  async function loadLibrary() {
    loadFailed = false
    try {
      settings = await api.plugin.request('library.get', undefined)
    } catch {
      loadFailed = true
    }
    if (!events.signal.aborted) render()
  }

  function switchMode(next: 'picker' | 'manage', focusSearch = false) {
    clearNumberInput()
    mode = next
    render()
    if (focusSearch) {
      ;(next === 'picker' ? pickerSearch : manageSearch).focus({ preventScroll: true })
    }
    if (next === 'picker') triggerWarmUp()
  }

  // Event bindings
  listen(tabPicker, 'click', () => switchMode('picker', true))
  listen(tabManage, 'click', () => switchMode('manage'))
  listen(pickerNewBtn, 'click', () => openDialog(undefined, pickerNewBtn))
  listen(manageNewBtn, 'click', () => openDialog(undefined, manageNewBtn))
  listen(settingsBtn, 'click', openSettings)
  listen(q('[data-settings-close]'), 'click', closeSettings)
  listen(settingsDialog, 'cancel', (event) => {
    event.preventDefault()
    closeSettings()
  })
  listen(presetsSwitch, 'click', () => void togglePresets())

  listen(shortcutBtn, 'click', () => {
    shortcutError.textContent = ''
    recordedShortcut = pickerShortcut(settings)
    render()
    shortcutBtn.focus()
  })
  listen(shortcutBtn, 'keydown', (e) => {
    const event = e as KeyboardEvent
    if (event.key === 'Escape' || event.isComposing || event.repeat) return
    event.preventDefault()
    event.stopPropagation()
    const next = shortcutFromEvent(event)
    if (!next || !validPickerShortcut(next)) {
      shortcutError.textContent = t('shortcutInvalid')
      return
    }
    recordedShortcut = next
    shortcutError.textContent = ''
    render()
    shortcutBtn.focus()
  })
  listen(shortcutSaveBtn, 'click', () => void saveShortcut())

  listen(pickerSearch, 'input', () => {
    clearNumberInput()
    renderPickerList()
  })
  listen(manageSearch, 'input', () => renderManageList())

  const handleTagClick = (event: Event) => {
    const btn = (event.target as Element | null)?.closest<HTMLButtonElement>('[data-template-tag]')
    if (!btn) return
    activeTag = btn.dataset.templateTag ?? ''
    clearNumberInput()
    renderTagBars()
    renderPickerList()
    renderManageList()
  }
  listen(pickerTags, 'click', handleTagClick)
  listen(manageChips, 'click', handleTagClick)
  listen(
    pickerTags,
    'wheel',
    (e) => {
      const event = e as WheelEvent
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || pickerTags.scrollWidth <= pickerTags.clientWidth) {
        return
      }
      event.preventDefault()
      pickerTags.scrollLeft += event.deltaY
    },
    { passive: false }
  )

  listen(manageList, 'click', (event) => {
    const target = event.target as Element | null
    const tagBtn = target?.closest<HTMLButtonElement>('[data-template-tag]')
    if (tagBtn) {
      activeTag = tagBtn.dataset.templateTag === activeTag ? '' : (tagBtn.dataset.templateTag ?? '')
      renderTagBars()
      renderManageList()
      return
    }
    const row = target?.closest<HTMLLIElement>('li')
    const template = row && settings ? orderedTemplates(settings, locale).find((item) => item.id === row.dataset.templateId) : undefined
    if (!template) return
    const editBtn = target?.closest<HTMLButtonElement>('[data-edit]')
    if (editBtn) {
      openDialog(template, editBtn)
      return
    }
    if (target?.closest('[data-remove]')) void removeTemplate(template)
  })

  listen(q('[data-retry]'), 'click', () => void loadLibrary())
  listen(emptyAction, 'click', () => {
    if (emptyAction.dataset.action === 'clear') {
      manageSearch.value = ''
      activeTag = ''
      render()
      manageSearch.focus()
    } else {
      openDialog(undefined, manageNewBtn)
    }
  })

  listen(exportBtn, 'click', () => void exportTemplates())
  listen(importBtn, 'click', () => {
    importFile.value = ''
    importFile.click()
  })
  listen(importFile, 'change', () => {
    const file = importFile.files?.[0]
    importFile.value = ''
    void importTemplates(file)
  })

  // Edit dialog events
  listen(resolveBtn, 'click', () => {
    if (conflictBox.dataset.kind === 'deleted') {
      editing = undefined
    } else {
      editing = orderedTemplates(settings, locale).find(({ id }) => id === editing?.id)
      fillForm(editing)
    }
    setConflict(undefined)
    render()
    field('title').focus()
  })
  listen(editForm, 'submit', (event) => {
    event.preventDefault()
    void submitDialog()
  })
  listen(editForm, 'keydown', (e) => {
    const event = e as KeyboardEvent
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing) {
      event.preventDefault()
      void submitDialog()
    }
  })
  for (const name of ['title', 'body'] as const) {
    listen(field(name), 'blur', () => {
      if (attempted || field(name).value) validateField(name)
    })
    listen(field(name), 'input', () => {
      if (field(name).getAttribute('aria-invalid') === 'true') validateField(name)
    })
  }
  listen(editDialog, 'cancel', (event) => {
    event.preventDefault()
    closeDialog()
  })
  listen(q('[data-close]'), 'click', closeDialog)
  listen(q('[data-cancel]'), 'click', closeDialog)
  keepLineBreaksOnPaste(field('body') as HTMLTextAreaElement, listen)

  // Global keyboard inside panel: number direct-send in picker, ↑↓ navigation, `/` search in manage, custom shortcut
  listen(
    doc,
    'keydown',
    (e) => {
      const event = e as KeyboardEvent
      if (event.isComposing) return
      if (editDialog.open || settingsDialog.open) return

      if (settings && !event.repeat && matchesShortcut(event, pickerShortcut(settings))) {
        event.preventDefault()
        event.stopPropagation()
        switchMode('picker', true)
        return
      }

      if (mode === 'manage') {
        if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditable(doc.activeElement)) {
          event.preventDefault()
          manageSearch.focus()
          manageSearch.select()
        }
        return
      }

      // Picker mode: capture digits (0-9) for 5s merge direct-send
      if (!sending && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (/^[0-9]$/.test(event.key)) {
          event.preventDefault()
          event.stopPropagation()
          const next = appendNumber(numberBuffer, event.key, win.performance.now(), lastDigitAt)
          numberBuffer = next.buffer
          lastDigitAt = next.lastDigitAt
          win.clearTimeout(numberTimer)
          numberTimer = win.setTimeout(clearNumberInput, numberMergeMs)
          showNumberStatus(t('numberPending', { digits: numberBuffer }), 'info')
          return
        }
        if (event.key === 'Enter' && numberBuffer) {
          event.preventDefault()
          event.stopPropagation()
          const selectedNum = Number(numberBuffer)
          clearNumberInput()
          if (!settings) return
          const numbers = templateNumbers(settings, locale, orderedTemplates)
          const matched = templateList(settings, locale, pickerSearch.value, activeTag).find(
            (item) => numbers.get(item.id) === selectedNum
          )
          if (!matched) {
            showNumberStatus(t('numberMissing', { number: selectedNum }), 'error')
            numberTimer = win.setTimeout(clearNumberInput, 3500)
            return
          }
          void deliver(matched, 'send')
          return
        }
      }

      if (event.key === 'Escape') {
        if (numberBuffer || numberMessage) {
          event.preventDefault()
          clearNumberInput()
        } else if (pickerSearch.value) {
          event.preventDefault()
          pickerSearch.value = ''
          renderPickerList()
        }
        return
      }

      const titles = [...pickerResults.querySelectorAll<HTMLButtonElement>('.pt-result-title:enabled')]
      const currentRow = titles.indexOf((event.target as Element | null)?.closest('.pt-result-title') as HTMLButtonElement)
      if (currentRow >= 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault()
        const next = event.key === 'ArrowDown' ? titles[currentRow + 1] : currentRow ? titles[currentRow - 1] : pickerSearch
        next?.focus()
        return
      }

      if (event.target === pickerSearch && titles.length) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          titles[0].focus()
        } else if (event.key === 'Enter') {
          event.preventDefault()
          titles[0].click()
        }
      }
    },
    { capture: true }
  )

  // Orca host events
  const subs = [
    api.on('theme', ({ colorScheme }) => {
      doc.documentElement.classList.toggle('dark', colorScheme === 'dark')
      doc.documentElement.classList.toggle('light', colorScheme !== 'dark')
    }),
    api.plugin.on('library.changed', (next) => {
      settings = next
      render()
    }),
    api.plugin.on('panel.focus', ({ mode: targetMode }) => {
      switchMode(targetMode ?? 'picker', true)
    })
  ]

  if (api.host.has('workspace.readContext')) {
    subs.push(api.on('workspace.changed', () => triggerWarmUp(true)))
  }

  listen(doc, 'visibilitychange', () => {
    if (doc.visibilityState === 'visible') triggerWarmUp(true)
  })
  listen(win, 'focus', () => triggerWarmUp())
  listen(main, 'pointerenter', () => triggerWarmUp())

  render()
  void loadLibrary()
  triggerWarmUp(true)

  win.addEventListener(
    'unload',
    () => {
      events.abort()
      for (const s of subs) s.dispose()
    },
    { once: true }
  )
}

const root = document.getElementById('root')
if (root) mount(root)
