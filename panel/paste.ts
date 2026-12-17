const BLOCK_TAGS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIV', 'DL', 'DT',
  'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY',
  'TABLE', 'TBODY', 'TFOOT', 'THEAD', 'TR', 'UL'
])
const SKIPPED_TAGS = new Set(['HEAD', 'META', 'NOSCRIPT', 'SCRIPT', 'STYLE', 'TEMPLATE', 'TITLE'])
const LIST_MARKER = /^\s*(\d+[.)、．]|[-*•·▪◦])/

export type ListenFn = (
  node: EventTarget,
  type: string,
  handler: EventListenerOrEventListenerObject,
  options?: AddEventListenerOptions
) => void

export function keepLineBreaksOnPaste(textarea: HTMLTextAreaElement, listen: ListenFn): void {
  listen(textarea, 'paste', (event) => {
    const pasteEvent = event as ClipboardEvent
    const text = textFromClipboard(pasteEvent.clipboardData, textarea.ownerDocument)
    if (text === undefined) return
    pasteEvent.preventDefault()
    insertText(textarea, text)
  })
}

function textFromClipboard(data: DataTransfer | null, doc: Document): string | undefined {
  if (!data) return undefined
  const plain = data.getData('text/plain').replace(/\r\n?/g, '\n')
  if (plain.includes('\n')) return undefined
  const html = data.getData('text/html')
  if (!html) return undefined
  const text = htmlToText(html, doc)
  if (!text) return undefined
  if (plain && !text.includes('\n')) return undefined
  return text
}

function htmlToText(html: string, doc: Document): string {
  const win = doc.defaultView ?? window
  const body = new win.DOMParser().parseFromString(html, 'text/html').body
  let text = ''
  let pendingBreaks = 0
  let preDepth = 0

  const requireBreaks = (count: number) => {
    pendingBreaks = Math.max(pendingBreaks, count)
  }
  const write = (chunk: string) => {
    if (!chunk) return
    if (text && pendingBreaks) {
      const trailingBreaks = text.length - text.replace(/\n+$/, '').length
      text += '\n'.repeat(Math.max(0, pendingBreaks - trailingBreaks))
    }
    pendingBreaks = 0
    text += chunk
  }
  const writeText = (data: string) => {
    if (preDepth) {
      write(data.replace(/\r\n?/g, '\n'))
      return
    }
    let chunk = data.replace(/[\t\n\r\f ]+/g, ' ')
    const atLineStart = !text || pendingBreaks > 0 || /[\n ]$/.test(text)
    if (atLineStart) chunk = chunk.replace(/^ /, '')
    write(chunk)
  }
  const listMarker = (item: Element) => {
    const list = item.parentElement
    if (LIST_MARKER.test((item.textContent ?? '').replace(/\u00a0/g, ' '))) return ''
    if (list?.tagName === 'UL') return '- '
    if (list?.tagName !== 'OL') return ''
    const start = Number.parseInt(list.getAttribute('start') ?? '', 10) || 1
    const position = [...list.children].filter((child) => child.tagName === 'LI').indexOf(item)
    return `${start + position}. `
  }
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      writeText((node as Text).data)
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    if (SKIPPED_TAGS.has(el.tagName)) return
    if (el.tagName === 'BR') {
      write('\n')
      return
    }
    const block = BLOCK_TAGS.has(el.tagName)
    const breaks = el.tagName === 'P' ? 2 : 1
    if (block) requireBreaks(breaks)
    if (el.tagName === 'LI') write(listMarker(el))
    if ((el.tagName === 'TD' || el.tagName === 'TH') && el.previousElementSibling) write('\t')
    if (el.tagName === 'PRE') preDepth += 1
    el.childNodes.forEach(visit)
    if (el.tagName === 'PRE') preDepth -= 1
    if (block) requireBreaks(breaks)
  }

  visit(body)
  return text
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function insertText(textarea: HTMLTextAreaElement, text: string): void {
  textarea.focus()
  const doc = textarea.ownerDocument
  if (doc.execCommand?.('insertText', false, text)) return
  const { selectionStart: start, selectionEnd: end, maxLength } = textarea
  const room = maxLength < 0 ? text.length : maxLength - textarea.value.length + (end - start)
  textarea.setRangeText(text.slice(0, Math.max(0, room)), start, end, 'end')
  textarea.dispatchEvent(new (doc.defaultView ?? window).Event('input', { bubbles: true }))
}
