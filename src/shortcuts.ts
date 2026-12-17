import type { LibrarySettings, TemplateItem } from './protocol.ts'

export const defaultPickerShortcut = 'Alt+KeyP'
export const numberMergeMs = 5000

const namedKeys: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  Backspace: 'Backspace',
  Delete: 'Delete',
  End: 'End',
  Enter: 'Enter',
  Escape: 'Escape',
  Home: 'Home',
  PageDown: 'PageDown',
  PageUp: 'PageUp',
  Tab: 'Tab'
}

const modifierCodes = new Set([
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'ShiftLeft',
  'ShiftRight'
])

export interface KeyEventLike {
  code: string
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
}

export function shortcutFromEvent(event: KeyEventLike): string {
  if (modifierCodes.has(event.code) || ['Alt', 'Control', 'Meta', 'Shift'].includes(event.key)) {
    return ''
  }
  let key = namedKeys[event.key]
  if (!key && /^[a-z]$/i.test(event.key)) key = `Key${event.key.toUpperCase()}`
  if (!key && /^Digit[0-9]$/.test(event.code)) key = event.code
  if (!key && /^F(?:[1-9]|1[0-2])$/.test(event.key)) key = event.key
  if (!key || !event.code) return ''
  if ((key.startsWith('Key') && event.code !== key) || (key.startsWith('Digit') && event.code !== key)) {
    return ''
  }
  return `${event.metaKey ? 'Meta+' : ''}${event.ctrlKey ? 'Control+' : ''}${event.altKey ? 'Alt+' : ''}${event.shiftKey ? 'Shift+' : ''}${key}`
}

export function validPickerShortcut(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 80 &&
    /^(?=(?:Meta|Control|Alt)\+)(?:(?:Meta|Control|Alt|Shift)\+)*(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-2])|Space|Enter|Tab|Escape|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(?:Up|Down|Left|Right))$/.test(
      value
    )
  )
}

export function pickerShortcut(settings: LibrarySettings | undefined): string {
  return validPickerShortcut(settings?.pickerShortcut)
    ? settings.pickerShortcut
    : defaultPickerShortcut
}

export function matchesShortcut(event: KeyEventLike, shortcut: string): boolean {
  return shortcutFromEvent(event) === shortcut
}

export function shortcutLabel(shortcut: string, mac: boolean, locale: 'zh' | 'en'): string {
  const names: Record<string, string> = mac
    ? { Meta: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧' }
    : { Meta: 'Win', Control: 'Ctrl', Alt: 'Alt', Shift: 'Shift' }
  const parts = shortcut.split('+')
  const key = parts.pop() ?? ''
  const keyLabels: Record<string, string> =
    locale === 'zh'
      ? { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: '空格', Escape: 'Esc' }
      : { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Escape: 'Esc' }
  const label = keyLabels[key] ?? key.replace(/^Key/, '').replace(/^Digit/, '')
  return [...parts.map((part) => names[part] ?? part), label].join(mac ? ' ' : ' + ')
}

export function templateNumbers(
  settings: LibrarySettings | undefined,
  locale: string | undefined,
  getOrdered: (s: LibrarySettings | undefined, l?: string) => TemplateItem[]
): Map<string, number> {
  return new Map(getOrdered(settings, locale).map(({ id }, index) => [id, index + 1]))
}

export function appendNumber(
  buffer: string,
  digit: string,
  now: number,
  lastDigitAt: number | undefined
): { buffer: string; lastDigitAt: number } {
  const previous =
    typeof lastDigitAt === 'number' && now >= lastDigitAt && now - lastDigitAt < numberMergeMs
      ? buffer
      : ''
  return { buffer: previous.length < 6 ? previous + digit : previous, lastDigitAt: now }
}
