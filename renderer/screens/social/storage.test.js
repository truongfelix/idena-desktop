import {SOCIAL_CONTRACT, V12_CONTRACT} from './contract'
import {CACHE_VERSION, emptyCache, readCache} from './scan'
import {loadSocialCache, saveSocialCache} from './storage'

/** A database as subDb gives it (get throws notFound), its values kept as JSON. */
function fakeDb(values = {}) {
  const kept = new Map(
    Object.entries(values).map(([k, v]) => [k, JSON.stringify(v)])
  )
  return {
    kept,
    get: async (key) => {
      if (!kept.has(key))
        throw Object.assign(new Error('not found'), {notFound: true})
      return JSON.parse(kept.get(key))
    },
    put: async (key, value) => {
      kept.set(key, JSON.stringify(value))
    },
  }
}

// A scan of v12 as builds before v7 save it (version 3, v12 the current contract).
const v12Scan = {
  ...emptyCache(11690000),
  contract: V12_CONTRACT,
  version: 3,
  low: 11000000,
}

describe('the scan kept on this computer', () => {
  it('leaves the scan of v12 where an older build reads it', async () => {
    const db = fakeDb({cache: v12Scan})
    const read = await loadSocialCache(db)
    expect(read).toMatchObject({
      contract: SOCIAL_CONTRACT,
      version: CACHE_VERSION,
    })
    await saveSocialCache(read, db)
    // A downgraded build finds its scan as it left it (another contract's would make it read the whole history).
    expect(JSON.parse(db.kept.get('cache'))).toEqual(v12Scan)
    // This build reads its own from then on.
    expect(await loadSocialCache(db)).toEqual(read)
  })

  it('reads its own scan before the older one, and the older one when its own is unreadable', async () => {
    const own = {...emptyCache(11700000), low: 11692747}
    const db = fakeDb({cache: v12Scan, cacheV17: own})
    expect(await loadSocialCache(db)).toEqual(readCache(own))
    await db.put('cacheV17', {...own, version: CACHE_VERSION + 1})
    expect(await loadSocialCache(db)).toMatchObject({v12High: v12Scan.high})
    expect(await loadSocialCache(fakeDb())).toBeNull()
  })
})
