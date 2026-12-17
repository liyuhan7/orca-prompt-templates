import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker.ts'
import {
  libraryTags,
  newTemplateId,
  orderedTemplates,
  templateList,
  userTemplates
} from './library.ts'
import {
  appendNumber,
  numberMergeMs,
  shortcutLabel,
  templateNumbers,
  validPickerShortcut
} from './shortcuts.ts'
import type { LibrarySettings } from './protocol.ts'

test('saves, edits, detects conflict, deletes and restores a custom template', async () => {
  const host = mockHost({ storage: {} })
  const worker = await mountWorker(main, { host })

  const t1 = { id: newTemplateId(), title: '代码评审', tags: '开发, 代码', body: '请审查代码改动。' }
  assert.equal(
    await worker.request('library.change', { action: 'save', locale: 'zh-CN', template: t1 }),
    true
  )

  const afterCreate = (await worker.request('library.get')) as LibrarySettings
  assert.equal(afterCreate.templates?.length, 1)
  assert.equal(worker.posts.at(-1)?.event, 'library.changed')

  // Edit succeeds with matching previous
  const t1Edited = { ...t1, title: '严格代码评审' }
  assert.equal(
    await worker.request('library.change', {
      action: 'save',
      locale: 'zh-CN',
      template: t1Edited,
      previous: t1
    }),
    true
  )

  // Stale edit is rejected (conflict)
  assert.equal(
    await worker.request('library.change', {
      action: 'save',
      locale: 'zh-CN',
      template: { ...t1, title: '旧端覆盖' },
      previous: t1
    }),
    false
  )

  // Remove and restore at original index
  assert.equal(
    await worker.request('library.change', { action: 'remove', locale: 'zh-CN', previous: t1Edited }),
    true
  )
  const afterRemove = (await worker.request('library.get')) as LibrarySettings
  assert.equal(afterRemove.templates?.length, 0)

  assert.equal(
    await worker.request('library.change', { action: 'restore', template: t1Edited, index: 0 }),
    true
  )
  const afterRestore = (await worker.request('library.get')) as LibrarySettings
  assert.equal(afterRestore.templates?.length, 1)
  assert.equal(orderedTemplates(afterRestore, 'zh-CN')[0]?.id, t1Edited.id)

  await worker.deactivate()
})

test('edits, deletes, and restores built-in presets while preserving modifications', async () => {
  const host = mockHost({ storage: {} })
  const worker = await mountWorker(main, { host })

  const initial = (await worker.request('library.get')) as LibrarySettings
  const firstPreset = orderedTemplates(initial, 'zh-CN').find((item) => item.id === 'preset:review')!
  assert.ok(firstPreset)

  const edited = {
    id: firstPreset.id,
    title: '我的审查模板',
    tags: firstPreset.tags,
    body: '自定义审查正文'
  }
  assert.equal(
    await worker.request('library.change', {
      action: 'save',
      locale: 'zh-CN',
      template: edited,
      previous: {
        id: firstPreset.id,
        title: firstPreset.title,
        tags: firstPreset.tags,
        body: firstPreset.body
      }
    }),
    true
  )

  const afterEdit = (await worker.request('library.get')) as LibrarySettings
  // Modified preset appears in userTemplates (Excel export)
  assert.equal(userTemplates(afterEdit, 'zh-CN').some((item) => item.id === 'preset:review'), true)

  // Delete then restore keeps modified state
  assert.equal(
    await worker.request('library.change', { action: 'remove', locale: 'zh-CN', previous: edited }),
    true
  )
  const afterDelete = (await worker.request('library.get')) as LibrarySettings
  assert.equal(orderedTemplates(afterDelete, 'zh-CN').some((item) => item.id === 'preset:review'), false)

  assert.equal(
    await worker.request('library.change', { action: 'restore', template: edited, index: 0 }),
    true
  )
  const afterRestore = (await worker.request('library.get')) as LibrarySettings
  const restored = orderedTemplates(afterRestore, 'zh-CN').find((item) => item.id === 'preset:review')
  assert.equal(restored?.title, '我的审查模板')
  assert.equal(restored?.modified, true)

  await worker.deactivate()
})

test('reorders templates and tags with concurrency checks', async () => {
  const host = mockHost({ storage: {} })
  const worker = await mountWorker(main, { host })

  const a = { id: newTemplateId(), title: 'A', tags: '标签甲', body: 'Body A' }
  const b = { id: newTemplateId(), title: 'B', tags: '标签乙', body: 'Body B' }
  await worker.request('library.change', { action: 'save', locale: 'zh-CN', template: a })
  await worker.request('library.change', { action: 'save', locale: 'zh-CN', template: b })

  // Move A before B
  assert.equal(
    await worker.request('library.change', {
      action: 'reorder',
      fromId: a.id,
      toId: b.id,
      position: 'before',
      locale: 'zh-CN',
      query: ''
    }),
    true
  )
  const s1 = (await worker.request('library.get')) as LibrarySettings
  assert.equal(orderedTemplates(s1, 'zh-CN')[0]?.id, a.id)

  // Reorder tags
  const tagsBefore = libraryTags(s1, 'zh-CN').map((t) => t.key)
  const moved = await worker.request('library.change', {
    action: 'reorderTags',
    fromKey: tagsBefore[1],
    toKey: tagsBefore[0],
    position: 'before',
    previous: tagsBefore,
    locale: 'zh-CN'
  })
  assert.equal(moved, true)

  const s2 = (await worker.request('library.get')) as LibrarySettings
  assert.equal(libraryTags(s2, 'zh-CN')[0]?.key, tagsBefore[1])

  // Stale tag order fails
  const stale = await worker.request('library.change', {
    action: 'reorderTags',
    fromKey: tagsBefore[1],
    toKey: tagsBefore[0],
    position: 'before',
    previous: tagsBefore,
    locale: 'zh-CN'
  })
  assert.equal(stale, false)

  await worker.deactivate()
})

test('imports templates with dedup and prepends in order', async () => {
  const host = mockHost({ storage: {} })
  const worker = await mountWorker(main, { host })

  const t1 = { id: newTemplateId(), title: '模板一', tags: '效率', body: '正文一' }
  const t2 = { id: newTemplateId(), title: '模板二', tags: '效率', body: '正文二' }
  const dup = { id: newTemplateId(), title: '模板一', tags: '效率', body: '正文一' }

  const res = await worker.request('library.change', {
    action: 'import',
    locale: 'zh-CN',
    templates: [t1, t2, dup]
  })
  assert.deepEqual(res, { added: 2, skipped: 1 })

  const settings = (await worker.request('library.get')) as LibrarySettings
  const list = templateList(settings, 'zh-CN')
  assert.equal(list[0]?.title, '模板一')
  assert.equal(list[1]?.title, '模板二')

  await worker.deactivate()
})

test('handles shortcuts, stable numbers, and 5-second number merge', async () => {
  assert.equal(validPickerShortcut('Alt+KeyP'), true)
  assert.equal(validPickerShortcut('Control+Shift+F5'), true)
  assert.equal(validPickerShortcut('KeyP'), false)
  assert.equal(shortcutLabel('Alt+KeyP', false, 'zh'), 'Alt + P')

  const n1 = appendNumber('', '1', 1000, undefined)
  assert.deepEqual(n1, { buffer: '1', lastDigitAt: 1000 })
  const n2 = appendNumber(n1.buffer, '2', 1000 + numberMergeMs - 100, n1.lastDigitAt)
  assert.equal(n2.buffer, '12')
  const n3 = appendNumber(n2.buffer, '3', n2.lastDigitAt + numberMergeMs + 1, n2.lastDigitAt)
  assert.equal(n3.buffer, '3')

  const settings: LibrarySettings = {
    templates: [
      { id: newTemplateId(), title: 'Alpha', tags: 'x', body: 'body a' },
      { id: newTemplateId(), title: 'Beta', tags: 'y', body: 'body b' }
    ]
  }
  const nums = templateNumbers(settings, 'zh-CN', orderedTemplates)
  assert.equal(nums.get(settings.templates![0].id), 1)
  assert.equal(nums.get(settings.templates![1].id), 2)
})
