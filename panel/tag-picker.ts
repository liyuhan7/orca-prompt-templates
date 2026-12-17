import { language, sortTags, templateTags } from '../src/library.ts'
import type { TemplateItem } from '../src/protocol.ts'
import { icon } from './icons.ts'
import type { ListenFn } from './paste.ts'

const copy = {
  zh: {
    choices: '选择标签',
    search: '搜索或新建标签',
    create: '新建“{tag}”',
    empty: '没有匹配的标签',
    limit: '标签总长度最多 180 个字符'
  },
  en: {
    choices: 'Choose tags',
    search: 'Search or create a tag',
    create: 'Create “{tag}”',
    empty: 'No matching tags',
    limit: 'Tags can contain up to 180 characters in total'
  }
}

export interface TagPickerHandle {
  (): void
  close(focus?: boolean): void
}

export function bindTagPicker(
  input: HTMLInputElement,
  listen: ListenFn,
  getTemplates: () => TemplateItem[],
  getLocale: () => string,
  getTagOrder: () => string[] | undefined = () => []
): TagPickerHandle {
  const doc = input.ownerDocument
  const win = doc.defaultView ?? window
  const wrapper = doc.createElement('div')
  wrapper.className = 'pt-tag-picker'
  wrapper.innerHTML = `
    <button type="button" class="pt-tag-trigger" aria-haspopup="listbox" aria-expanded="false"><span></span>${icon('chevronDown')}</button>
    <div class="pt-tag-popup" popover="manual">
      <input type="search" class="pt-tag-search" autocomplete="off" maxlength="180" role="combobox" aria-autocomplete="list" aria-expanded="true">
      <div class="pt-tag-options" role="listbox" aria-multiselectable="true"></div>
      <p class="pt-tag-empty" role="status"></p>
    </div>`
  input.before(wrapper)
  input.type = 'hidden'
  const trigger = wrapper.querySelector<HTMLButtonElement>('button')!
  const summary = trigger.querySelector<HTMLSpanElement>('span')!
  const popup = wrapper.querySelector<HTMLDivElement>('.pt-tag-popup')!
  const search = wrapper.querySelector<HTMLInputElement>('input')!
  const list = wrapper.querySelector<HTMLDivElement>('.pt-tag-options')!
  const empty = wrapper.querySelector<HTMLParagraphElement>('p')!
  const id = input.id || 'pt-tags'
  trigger.id = `${id}-trigger`
  list.id = `${id}-options`
  trigger.setAttribute('aria-controls', list.id)
  search.setAttribute('aria-controls', list.id)
  const label = doc.querySelector<HTMLLabelElement>(`label[for="${id}"]`)
  if (label) label.htmlFor = trigger.id
  const describedBy = input.getAttribute('aria-describedby')
  if (describedBy) trigger.setAttribute('aria-describedby', describedBy)
  let open = false
  const text = () => copy[language(getLocale())]

  function position() {
    if (!open) return
    const rect = trigger.getBoundingClientRect()
    const viewport = win.visualViewport
    const left = viewport?.offsetLeft ?? 0
    const top = viewport?.offsetTop ?? 0
    const width = viewport?.width ?? win.innerWidth
    const height = viewport?.height ?? win.innerHeight
    const below = top + height - rect.bottom - 8
    const above = rect.top - top - 8
    const useBelow = below >= 180 || below >= above
    const available = Math.max(0, useBelow ? below : above)
    const popupWidth = Math.min(Math.max(rect.width, 200), width - 16)
    popup.style.setProperty('--pt-tag-width', `${popupWidth}px`)
    popup.style.setProperty(
      '--pt-tag-left',
      `${Math.max(left + 8, Math.min(rect.left, left + width - popupWidth - 8))}px`
    )
    popup.style.setProperty('--pt-tag-top', useBelow ? `${rect.bottom + 4}px` : 'auto')
    popup.style.setProperty('--pt-tag-bottom', useBelow ? 'auto' : `${win.innerHeight - rect.top + 4}px`)
    popup.style.setProperty('--pt-tag-height', `${Math.min(280, available)}px`)
  }

  function close(focus = false) {
    if (!open) return
    open = false
    if (popup.matches(':popover-open')) popup.hidePopover()
    trigger.setAttribute('aria-expanded', 'false')
    search.removeAttribute('aria-activedescendant')
    if (focus) trigger.focus({ preventScroll: true })
  }

  function render() {
    const t = text()
    const selected = sortTags(templateTags(input.value), getTagOrder(), getLocale())
    const tags = new Map<string, { key: string; label: string; create?: boolean }>()
    for (const template of getTemplates()) {
      for (const tag of templateTags(template.tags)) if (!tags.has(tag.key)) tags.set(tag.key, tag)
    }
    for (const tag of selected) if (!tags.has(tag.key)) tags.set(tag.key, tag)
    summary.textContent = selected.length ? selected.map((tag) => tag.label).join(', ') : t.choices
    trigger.title = summary.textContent
    trigger.setAttribute(
      'aria-label',
      `${t.choices}${selected.length ? `: ${summary.textContent}` : ''}`
    )
    trigger.disabled = input.disabled
    trigger.dataset.empty = String(!selected.length)
    search.placeholder = t.search
    search.setAttribute('aria-label', t.search)
    list.setAttribute('aria-label', t.choices)
    const query = search.value.trim()
    const key = query.toLowerCase().normalize('NFC')
    const matches: { key: string; label: string; create?: boolean }[] = sortTags(
      [...tags.values()].filter((tag) => tag.key.includes(key)),
      getTagOrder(),
      getLocale()
    )
    if (query && !tags.has(key) && templateTags(query).length === 1) {
      matches.push({ key, label: query, create: true })
    }
    const focused = list.querySelector<HTMLButtonElement>(':focus')?.dataset.tagChoice
    const scroll = list.scrollTop
    const controls = matches.map(({ key: choiceKey, label: choiceLabel, create }, index) => {
      const button = doc.createElement('button')
      const on = selected.some((tag) => tag.key === choiceKey)
      button.id = `${id}-option-${index}`
      button.type = 'button'
      button.tabIndex = -1
      button.className = 'pt-tag-option'
      button.dataset.tagChoice = choiceKey
      button.dataset.label = choiceLabel
      button.dataset.create = String(Boolean(create))
      button.setAttribute('role', 'option')
      button.setAttribute('aria-selected', String(on))
      const disabled =
        input.disabled ||
        (!on && [...selected.map((tag) => tag.label), choiceLabel].join(', ').length > input.maxLength)
      button.disabled = disabled
      button.setAttribute('aria-disabled', String(disabled))
      button.innerHTML = icon(create ? 'plus' : 'check')
      const span = doc.createElement('span')
      span.textContent = create ? t.create.replace('{tag}', choiceLabel) : choiceLabel
      button.append(span)
      button.title = disabled && !input.disabled ? t.limit : span.textContent
      return button
    })
    list.replaceChildren(...controls)
    empty.textContent = controls.length ? '' : t.empty
    empty.hidden = Boolean(controls.length)
    if (focused !== undefined) {
      ;(
        controls.find((button) => button.dataset.tagChoice === focused && !button.disabled) ?? search
      ).focus({ preventScroll: true })
    }
    list.scrollTop = scroll
    position()
  }

  function show() {
    if (input.disabled || open) return
    search.value = ''
    open = true
    render()
    popup.showPopover()
    trigger.setAttribute('aria-expanded', 'true')
    search.focus({ preventScroll: true })
    list.scrollTop = 0
  }

  listen(trigger, 'click', () => (open ? close() : show()))
  listen(input, 'input', render)
  listen(search, 'input', render)
  listen(list, 'click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button[data-tag-choice]')
    if (!button || button.disabled) return
    const choiceKey = button.dataset.tagChoice ?? ''
    const choiceLabel = button.dataset.label ?? ''
    const selected = templateTags(input.value)
    const next = selected.some((tag) => tag.key === choiceKey)
      ? selected.filter((tag) => tag.key !== choiceKey)
      : [...selected, { key: choiceKey, label: choiceLabel }]
    input.value = next.map((tag) => tag.label).join(', ')
    search.value = ''
    search.focus({ preventScroll: true })
    input.dispatchEvent(new win.Event('input', { bubbles: true }))
  })
  listen(wrapper, 'keydown', (e) => {
    const event = e as KeyboardEvent
    if (event.isComposing) return
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key === 'Tab' && open) {
      close(true)
      return
    }
    if (event.target === trigger && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      show()
      return
    }
    if (!open) return
    if (event.key === 'Enter') {
      event.stopPropagation()
      if (event.target === search) {
        event.preventDefault()
        list.querySelector<HTMLButtonElement>('button:enabled')?.click()
      }
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    if (event.target === search && ['Home', 'End'].includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    const options = [...list.querySelectorAll<HTMLButtonElement>('button:enabled')]
    const current = options.indexOf(event.target as HTMLButtonElement)
    const index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? options.length - 1
          : current < 0
            ? event.key === 'ArrowUp'
              ? options.length - 1
              : 0
            : Math.max(0, Math.min(options.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)))
    options[index]?.focus()
  })
  listen(
    doc,
    'pointerdown',
    (event) => {
      if (!event.composedPath().includes(wrapper)) close()
    },
    { capture: true }
  )
  listen(doc, 'focusin', (event) => {
    if (!event.composedPath().includes(wrapper)) close()
  })
  listen(doc, 'scroll', position, { capture: true, passive: true })
  listen(win, 'resize', position)
  if (win.visualViewport) {
    listen(win.visualViewport, 'resize', position)
    listen(win.visualViewport, 'scroll', position)
  }

  const handle = render as TagPickerHandle
  handle.close = close
  return handle
}
