import {latestSaver, packMedia, unpackMedia} from './draft-storage'
import {loadDraft, loadDraftMedia, saveDraft, saveDraftMedia} from './storage'

const small = new Uint8Array([1, 2, 3])
const large = Uint8Array.from({length: 100000}, (_, i) => i % 256)
const cover = new Uint8Array([9])

const picture = {
  sides: [
    {side: 320, bytes: small},
    {side: 480, bytes: large},
  ],
  side: 480,
  bytes: large,
  type: 'image/webp',
  stillInstead: 0,
  key: 1,
}
const video = {asIs: true, type: 'video/webm', bytes: large, cover, key: 2}

const throughJson = (value) => JSON.parse(JSON.stringify(value))

describe('the media of a draft', () => {
  it('come back as they were', () => {
    expect(unpackMedia(throughJson(packMedia([picture, video])))).toEqual([
      picture,
      video,
    ])
  })

  it('that are not whole are left out', () => {
    const [saved] = throughJson(packMedia([video]))
    expect(
      unpackMedia([
        null,
        {},
        {...saved, bytes: ''},
        {...saved, bytes: '*'},
        {...saved, type: 5},
        {type: 'image/webp', side: 480, sides: []},
      ])
    ).toEqual([])
    expect(unpackMedia(null)).toEqual([])
  })
})

it('the draft is empty before one is saved, and cleaned when read', async () => {
  const kept = new Map()
  const db = {
    get: async (key) => {
      if (!kept.has(key))
        throw Object.assign(new Error('not found'), {notFound: true})
      return kept.get(key)
    },
    put: async (key, value) => kept.set(key, value),
  }
  const empty = {text: '', topic: '', textOnIpfs: false, selfHosted: false}
  expect(await loadDraft(db)).toEqual(empty)
  expect(await loadDraftMedia(db)).toEqual([])
  const draft = {
    text: 'Hello',
    topic: 'idena',
    textOnIpfs: true,
    selfHosted: false,
  }
  await saveDraft(draft, db)
  await saveDraftMedia([1], db)
  expect(await loadDraft(db)).toEqual(draft)
  expect(await loadDraftMedia(db)).toEqual([1])
  await saveDraft({text: 5, topic: null, textOnIpfs: 'yes'}, db)
  expect(await loadDraft(db)).toEqual(empty)
})

it('each change is saved at once, the last one after a slow write or a failed one', async () => {
  const saved = []
  let end
  const save = latestSaver((value) => {
    saved.push(value)
    return new Promise((resolve, reject) => {
      end = value === 'a' ? reject : resolve
    })
  })
  save('a')
  save('ab')
  save('abc')
  expect(saved).toEqual(['a'])
  end(new Error('disk'))
  await Promise.resolve()
  await Promise.resolve()
  expect(saved).toEqual(['a', 'abc'])
})
