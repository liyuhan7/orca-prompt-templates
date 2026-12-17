export interface TemplateRecord {
  id: string
  title: string
  tags: string
  body: string
}

export interface PresetChangeRecord extends TemplateRecord {
  deleted: boolean
  wasModified?: boolean
}

export interface TemplateItem extends TemplateRecord {
  preset?: boolean
  modified?: boolean
}

export interface LibrarySettings {
  templates?: TemplateRecord[]
  presetChanges?: PresetChangeRecord[]
  templateOrder?: string[]
  tagOrder?: string[]
  showPresets?: boolean
  pickerShortcut?: string
}

export interface ChatTarget {
  id: string
  kind: 'chat' | 'terminal'
  agent: string
  state: string
  title: string
  workspace: string
  worktreeId: string
  updatedAt: number
  isCurrentWorkspace: boolean
}

export interface TargetsResponse {
  workspaceId: string | null
  workspaceName: string | null
  targets: ChatTarget[]
  cliError?: string
}

export type LibraryChangeRequest =
  | { action: 'presets'; showPresets: boolean; locale?: string }
  | { action: 'shortcut'; pickerShortcut: string; locale?: string }
  | {
      action: 'reorder'
      fromId: string
      toId: string
      position: 'before' | 'after'
      locale: string
      query: string
      tag?: string
    }
  | {
      action: 'reorderTags'
      fromKey: string
      toKey: string
      position: 'before' | 'after'
      previous: string[]
      locale: string
    }
  | {
      action: 'save'
      locale: string
      template: TemplateRecord
      previous?: TemplateRecord
    }
  | {
      action: 'remove'
      locale: string
      previous: TemplateRecord
    }
  | {
      action: 'restore'
      locale?: string
      template: TemplateRecord
      index: number
    }
  | {
      action: 'import'
      locale: string
      templates: TemplateRecord[]
    }

export interface ImportResult {
  added: number
  skipped: number
}

export interface DeliverPromptRequest {
  text: string
  mode: 'send' | 'insert'
  steer?: boolean
}

export interface DeliverPromptResponse {
  ok: boolean
  method: 'chat-send' | 'chat-insert' | 'terminal-send' | 'clipboard'
  code?: 'busy' | 'no-target' | 'failed'
  message?: string
}

declare module 'orca' {
  interface PluginRequests {
    'library.get': { input: undefined; output: LibrarySettings }
    'library.change': { input: LibraryChangeRequest; output: boolean | ImportResult }
    'prompt.deliver': { input: DeliverPromptRequest; output: DeliverPromptResponse }
    'chat.warmUp': { input: undefined; output: { ok: boolean } }
    'clipboard.copy': { input: { text: string }; output: { ok: boolean } }
  }
  interface PluginPanelEvents {
    'library.changed': LibrarySettings
    'panel.focus': { mode?: 'picker' | 'manage' }
  }
}
