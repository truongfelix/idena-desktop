const fs = require('fs')
const os = require('os')
const path = require('path')
const leveldown = require('leveldown')
const levelup = require('levelup')
const sub = require('subleveldown')
const {createDatabaseBridge} = require('./database-bridge')

describe('database bridge with LevelDB', () => {
  let bridge
  let tempDirectory

  beforeEach(() => {
    tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'idena-leveldb-'))
    bridge = createDatabaseBridge({
      leveldown,
      levelup,
      sub,
      dbPath: (name) => path.join(tempDirectory, name),
      allowedDatabaseNames: ['integration'],
    })
  })

  afterEach(async () => {
    await bridge.close({name: 'integration'})
    fs.rmSync(tempDirectory, {force: true, recursive: true})
  })

  it('persists JSON sublevel values across close and reopen', async () => {
    const descriptor = {
      name: 'integration',
      prefixes: [{name: 'records', options: {valueEncoding: 'json'}}],
    }

    await expect(
      bridge.put(descriptor, 'first', {enabled: true})
    ).resolves.toEqual({ok: true, value: null})
    await expect(bridge.close(descriptor)).resolves.toEqual({
      ok: true,
      value: null,
    })

    await expect(bridge.get(descriptor, 'first')).resolves.toEqual({
      ok: true,
      value: {enabled: true},
    })
  })

  it('executes a persisted batch', async () => {
    const descriptor = {name: 'integration'}

    await expect(
      bridge.batch(descriptor, [
        {type: 'put', key: 'first', value: 'one'},
        {type: 'put', key: 'second', value: 'two'},
        {type: 'del', key: 'first'},
      ])
    ).resolves.toEqual({ok: true, value: null})
    await expect(bridge.get(descriptor, 'second')).resolves.toEqual({
      ok: true,
      value: {type: 'buffer', base64: Buffer.from('two').toString('base64')},
    })
    await expect(bridge.get(descriptor, 'first')).resolves.toMatchObject({
      ok: false,
      error: {notFound: true},
    })
  })

  it('finishes what was asked before closing, and does what is asked meanwhile', async () => {
    const descriptor = {
      name: 'integration',
      prefixes: [{name: 'records', options: {valueEncoding: 'json'}}],
    }
    await bridge.put(descriptor, 'first', 1)
    const done = {ok: true, value: null}

    const before = bridge.put(descriptor, 'before', 2)
    const closed = bridge.close(descriptor)
    const during = bridge.put(descriptor, 'during', 3)
    await expect(Promise.all([before, closed, during])).resolves.toEqual([
      done,
      done,
      done,
    ])

    await expect(bridge.get(descriptor, 'before')).resolves.toMatchObject({
      value: 2,
    })
    await expect(bridge.get(descriptor, 'during')).resolves.toMatchObject({
      value: 3,
    })
  })

  it('waits for a page being left to let go of the files', async () => {
    const descriptor = {name: 'integration'}
    await bridge.put(descriptor, 'first', 'one')
    // The page that replaces it, in a bridge of its own.
    const next = createDatabaseBridge({
      leveldown,
      levelup,
      sub,
      dbPath: (name) => path.join(tempDirectory, name),
      allowedDatabaseNames: ['integration'],
    })
    const read = next.get(descriptor, 'first')
    await new Promise((resolve) => {
      setTimeout(resolve, 200)
    })
    await bridge.close(descriptor)

    await expect(read).resolves.toEqual({
      ok: true,
      value: {type: 'buffer', base64: Buffer.from('one').toString('base64')},
    })
    await next.close(descriptor)
  })
})
