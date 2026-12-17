import {
  customTemplates,
  isPresetId,
  isTagKey,
  libraryTags,
  orderedTemplates,
  presetChanges,
  tagOrderKeys,
  templateKey,
  templateList,
  userTemplates
} from './library.ts'
import { validPickerShortcut } from './shortcuts.ts'
import type {
  ImportResult,
  LibraryChangeRequest,
  LibrarySettings,
  TemplateRecord
} from './protocol.ts'

export function validTemplate(template: unknown): template is TemplateRecord {
  if (!template || typeof template !== 'object') return false
  const t = template as Record<string, unknown>
  return (
    typeof t.id === 'string' &&
    (/^custom:[a-f0-9-]{32,36}$/.test(t.id) || isPresetId(t.id)) &&
    typeof t.title === 'string' &&
    t.title.trim().length > 0 &&
    t.title.length <= 100 &&
    typeof t.tags === 'string' &&
    t.tags.length <= 180 &&
    typeof t.body === 'string' &&
    t.body.trim().length > 0 &&
    t.body.length <= 20000
  )
}

function matches(a: TemplateRecord | undefined, b: TemplateRecord | undefined): boolean {
  return Boolean(a && b && a.id === b.id && a.title === b.title && a.tags === b.tags && a.body === b.body)
}

function currentTemplate(
  settings: LibrarySettings,
  id: string,
  locale?: string
): TemplateRecord | undefined {
  if (isPresetId(id)) {
    if (typeof locale !== 'string' || locale.length > 100) throw new Error('Invalid locale')
    return orderedTemplates(settings, locale).find((template) => template.id === id)
  }
  return customTemplates(settings).find((template) => template.id === id)
}

function changePreset(
  settings: LibrarySettings,
  template: TemplateRecord,
  deleted: boolean
): LibrarySettings {
  const { id, title, tags, body } = template
  const changes = presetChanges(settings)
  const previous = changes.find((item) => item.id === id)
  return {
    ...settings,
    presetChanges: [
      ...changes
        .filter((item) => item.id !== id)
        .map(({ id, title, tags, body, deleted, wasModified }) => ({
          id,
          title,
          tags,
          body,
          deleted: deleted === true,
          ...(typeof wasModified === 'boolean' && { wasModified })
        })),
      {
        id,
        title,
        tags,
        body,
        deleted,
        ...(deleted && { wasModified: Boolean(previous && previous.deleted !== true) })
      }
    ]
  }
}

function reorder(
  settings: LibrarySettings,
  request: Extract<LibraryChangeRequest, { action: 'reorder' }>
): string[] | undefined {
  const { fromId, toId, position, locale, query, tag = '' } = request
  if (
    typeof locale !== 'string' ||
    typeof query !== 'string' ||
    typeof tag !== 'string' ||
    (position !== 'before' && position !== 'after')
  ) {
    throw new Error('Invalid template order')
  }

  const current = templateList(settings, locale, query, tag).map(({ id }) => id)
  if (!current.includes(fromId) || !current.includes(toId) || fromId === toId) return undefined
  const moved = current.filter((id) => id !== fromId)
  const target = moved.indexOf(toId) + (position === 'after' ? 1 : 0)
  moved.splice(target, 0, fromId)

  const visible = new Set(current)
  let index = 0
  return orderedTemplates(settings, locale).map(({ id }) => (visible.has(id) ? moved[index++] : id))
}

function reorderTags(
  settings: LibrarySettings,
  request: Extract<LibraryChangeRequest, { action: 'reorderTags' }>
): string[] | undefined {
  const { fromKey, toKey, position, previous, locale } = request
  if (
    !isTagKey(fromKey) ||
    !isTagKey(toKey) ||
    typeof locale !== 'string' ||
    locale.length > 100 ||
    !['before', 'after'].includes(position) ||
    !Array.isArray(previous) ||
    previous.length > 10000 ||
    !previous.every(isTagKey) ||
    new Set(previous).size !== previous.length
  ) {
    throw new Error('Invalid tag order')
  }
  const current = libraryTags(settings, locale).map(({ key }) => key)
  if (
    JSON.stringify(current) !== JSON.stringify(previous) ||
    !current.includes(fromKey) ||
    !current.includes(toKey) ||
    fromKey === toKey
  ) {
    return undefined
  }
  const moved = current.filter((key) => key !== fromKey)
  moved.splice(moved.indexOf(toKey) + (position === 'after' ? 1 : 0), 0, fromKey)
  if (JSON.stringify(current) === JSON.stringify(moved)) return undefined
  const order = tagOrderKeys(settings.tagOrder)
  const known = new Set(order)
  for (const { key } of libraryTags(settings, locale, true)) {
    if (!known.has(key)) {
      order.push(key)
      known.add(key)
    }
  }
  if (order.length > 10000) throw new Error('Invalid tag order')
  const visible = new Set(current)
  let index = 0
  return order.map((key) => (visible.has(key) ? moved[index++] : key))
}

export interface LibraryStoreBackend {
  readSettings(): Promise<LibrarySettings>
  writeSettings(next: LibrarySettings): Promise<void>
}

export function createLibraryController(backend: LibraryStoreBackend) {
  let pending: Promise<unknown> = Promise.resolve()

  function changeLibrary(request: LibraryChangeRequest): Promise<boolean | ImportResult> {
    const result = pending.then(async (): Promise<boolean | ImportResult> => {
      const settings = (await backend.readSettings()) ?? {}
      switch (request?.action) {
        case 'presets': {
          if (typeof request.showPresets !== 'boolean') throw new Error('Invalid template preference')
          await backend.writeSettings({ ...settings, showPresets: request.showPresets })
          return true
        }
        case 'shortcut': {
          if (!validPickerShortcut(request.pickerShortcut)) throw new Error('Invalid shortcut')
          await backend.writeSettings({ ...settings, pickerShortcut: request.pickerShortcut })
          return true
        }
        case 'reorder': {
          const templateOrder = reorder(settings, request)
          if (!templateOrder) return false
          await backend.writeSettings({ ...settings, templateOrder })
          return true
        }
        case 'reorderTags': {
          const tagOrder = reorderTags(settings, request)
          if (!tagOrder) return false
          await backend.writeSettings({ ...settings, tagOrder })
          return true
        }
        case 'save': {
          const { previous } = request
          if (!validTemplate(request.template)) throw new Error('Invalid template')
          const { id, title, tags, body } = request.template
          const template: TemplateRecord = { id, title, tags, body }
          const templates = customTemplates(settings)
          const existing = currentTemplate(settings, template.id, request.locale)
          if (isPresetId(template.id)) {
            if (!existing || !previous) return false
            if (matches(existing, template)) return true
            if (!matches(existing, previous)) return false
            await backend.writeSettings(changePreset(settings, template, false))
            return true
          }
          if (matches(existing, template)) return true
          if (!previous && existing) return false
          if (previous && !matches(existing, previous)) return false
          const next = existing
            ? templates.map((item) => (item.id === template.id ? template : item))
            : [template, ...templates]
          const values: LibrarySettings = { ...settings, templates: next }
          if (!existing && Array.isArray(settings.templateOrder)) {
            values.templateOrder = [template.id, ...settings.templateOrder]
          }
          await backend.writeSettings(values)
          return true
        }
        case 'remove': {
          const { previous } = request
          if (!validTemplate(previous)) throw new Error('Invalid template')
          const templates = customTemplates(settings)
          if (!matches(currentTemplate(settings, previous.id, request.locale), previous)) return false
          const values: LibrarySettings = isPresetId(previous.id)
            ? changePreset(settings, previous, true)
            : { ...settings, templates: templates.filter(({ id }) => id !== previous.id) }
          if (Array.isArray(settings.templateOrder)) {
            values.templateOrder = settings.templateOrder.filter((id) => id !== previous.id)
          }
          await backend.writeSettings(values)
          return true
        }
        case 'restore': {
          const { template, index } = request
          if (!validTemplate(template) || !Number.isInteger(index) || index < 0 || index > 100000) {
            throw new Error('Invalid template')
          }
          const templates = customTemplates(settings)
          const preset = isPresetId(template.id)
          const deleted = preset
            ? presetChanges(settings).find(({ id }) => id === template.id)
            : undefined
          if (preset) {
            if (!deleted || deleted.deleted !== true || !matches(deleted, template)) return false
          } else if (templates.some(({ id }) => id === template.id)) {
            return false
          }
          const templateOrder = orderedTemplates(settings, 'en').map(({ id }) => id)
          templateOrder.splice(Math.min(index, templateOrder.length), 0, template.id)
          const { id, title, tags, body } = template
          const values: LibrarySettings = preset
            ? deleted?.wasModified === false
              ? {
                  ...settings,
                  presetChanges: presetChanges(settings).filter((item) => item.id !== id)
                }
              : changePreset(settings, template, false)
            : { ...settings, templates: [{ id, title, tags, body }, ...templates] }
          await backend.writeSettings({ ...values, templateOrder })
          return true
        }
        case 'import': {
          const { templates } = request
          if (
            !Array.isArray(templates) ||
            templates.length > 1000 ||
            !templates.every((template) => validTemplate(template) && !isPresetId(template.id))
          ) {
            throw new Error('Invalid templates')
          }
          const existing = customTemplates(settings)
          const ids = new Set(existing.map(({ id }) => id))
          const keys = new Set(userTemplates(settings, request.locale).map(templateKey))
          const added: TemplateRecord[] = []
          for (const { id, title, tags, body } of templates) {
            const key = templateKey({ title, tags, body })
            if (ids.has(id) || keys.has(key)) continue
            ids.add(id)
            keys.add(key)
            added.push({ id, title, tags, body })
          }
          if (added.length) {
            const values: LibrarySettings = { ...settings, templates: [...added, ...existing] }
            if (Array.isArray(settings.templateOrder)) {
              values.templateOrder = [...added.map(({ id }) => id), ...settings.templateOrder]
            }
            await backend.writeSettings(values)
          }
          return { added: added.length, skipped: templates.length - added.length }
        }
        default:
          throw new Error('Unknown template action')
      }
    })
    pending = result.catch(() => {})
    return result
  }

  return { changeLibrary }
}
