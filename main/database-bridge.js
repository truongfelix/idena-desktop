const SAFE_DATABASE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u
const MAX_PREFIX_DEPTH = 8
const MAX_BATCH_OPERATIONS = 10_000
const DEFAULT_DATABASE_NAMES = ['db']
const LOCK_RETRY_MS = 50
const LOCK_RETRIES = 100

function normalizeName(value, label) {
  if (typeof value !== 'string' || !SAFE_DATABASE_NAME.test(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

function normalizeOptions(value) {
  if (value == null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid database options')
  }

  const keys = Object.keys(value)
  if (keys.some((key) => key !== 'valueEncoding')) {
    throw new Error('Unsupported database option')
  }
  if (
    value.valueEncoding !== undefined &&
    !['json', 'utf8'].includes(value.valueEncoding)
  ) {
    throw new Error('Unsupported database value encoding')
  }
  return value.valueEncoding ? {valueEncoding: value.valueEncoding} : {}
}

function normalizeDescriptor(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid database descriptor')
  }

  const prefixes = value.prefixes || []
  if (!Array.isArray(prefixes) || prefixes.length > MAX_PREFIX_DEPTH) {
    throw new Error('Invalid database prefix chain')
  }

  return {
    name: normalizeName(value.name, 'database name'),
    prefixes: prefixes.map((prefix) => {
      if (!prefix || typeof prefix !== 'object' || Array.isArray(prefix)) {
        throw new Error('Invalid database prefix')
      }
      return {
        name: normalizeName(prefix.name, 'database prefix'),
        options: normalizeOptions(prefix.options),
      }
    }),
  }
}

function errorResult(error) {
  return {
    ok: false,
    error: {
      message: String(error?.message || error || 'Database operation failed'),
      code: typeof error?.code === 'string' ? error.code : null,
      notFound: Boolean(error?.notFound),
    },
  }
}

async function runOperation(operation) {
  try {
    const value = await operation()
    if (Buffer.isBuffer(value)) {
      return {
        ok: true,
        value: {type: 'buffer', base64: value.toString('base64')},
      }
    }
    return {ok: true, value: value === undefined ? null : value}
  } catch (error) {
    return errorResult(error)
  }
}

/**
 * `store` (leveldown), opened again for up to 5 seconds while another page holds its files: when the window loads
 * again, the new page may ask before the old one has let go. Without this, nothing saved could be read in that page.
 */
function waitingForLock(store) {
  if (typeof store?._open !== 'function') return store
  const open = store._open
  store._open = (options, callback) => {
    const attempt = (left) =>
      open.call(store, options, (error) => {
        if (error && left > 0 && /lock/iu.test(error.message))
          setTimeout(attempt, LOCK_RETRY_MS, left - 1)
        else callback(error)
      })
    attempt(LOCK_RETRIES)
  }
  return store
}

function createDatabaseBridge({
  levelup,
  leveldown,
  sub,
  dbPath,
  allowedDatabaseNames = DEFAULT_DATABASE_NAMES,
}) {
  const roots = new Map()
  // By database name: the operations under way, and the close under way.
  const running = new Map()
  const closing = new Map()
  const allowedNames = new Set(allowedDatabaseNames)

  function validatedDescriptor(value) {
    const descriptor = normalizeDescriptor(value)
    if (!allowedNames.has(descriptor.name)) {
      throw new Error('Unsupported database name')
    }
    return descriptor
  }

  function rootDatabase(name) {
    const normalizedName = normalizeName(name, 'database name')
    if (!roots.has(normalizedName)) {
      roots.set(
        normalizedName,
        levelup(waitingForLock(leveldown(dbPath(normalizedName))))
      )
    }
    return roots.get(normalizedName)
  }

  function database(value) {
    const descriptor = validatedDescriptor(value)
    return descriptor.prefixes.reduce(
      (current, prefix) => sub(current, prefix.name, prefix.options),
      rootDatabase(descriptor.name)
    )
  }

  /**
   * Runs an operation on the database of `descriptor`. One asked while it closes waits, then opens it again: a page being
   * left still saves what it had to.
   */
  const run = (descriptor, operation) =>
    runOperation(async () => {
      const {name} = validatedDescriptor(descriptor)
      // eslint-disable-next-line no-await-in-loop
      while (closing.has(name)) await closing.get(name)
      const result = Promise.resolve(operation())
      if (!running.has(name)) running.set(name, new Set())
      const operations = running.get(name)
      operations.add(result)
      try {
        return await result
      } finally {
        operations.delete(result)
      }
    })

  return Object.freeze({
    get: (descriptor, key) =>
      run(descriptor, () => database(descriptor).get(key)),
    put: (descriptor, key, value) =>
      run(descriptor, () => database(descriptor).put(key, value)),
    delete: (descriptor, key) =>
      run(descriptor, () => database(descriptor).del(key)),
    clear: (descriptor) => run(descriptor, () => database(descriptor).clear()),
    batch: (descriptor, operations) =>
      run(descriptor, () => {
        if (
          !Array.isArray(operations) ||
          operations.length > MAX_BATCH_OPERATIONS
        ) {
          throw new Error('Invalid database batch')
        }

        let batch = database(descriptor).batch()
        for (const operation of operations) {
          if (!operation || typeof operation !== 'object') {
            throw new Error('Invalid database batch operation')
          }
          if (operation.type === 'put') {
            batch = batch.put(operation.key, operation.value)
          } else if (operation.type === 'del') {
            batch = batch.del(operation.key)
          } else {
            throw new Error('Invalid database batch operation')
          }
        }
        return batch.write()
      }),
    isOpen(descriptor) {
      const {name} = validatedDescriptor(descriptor)
      return Boolean(roots.get(name)?.isOpen())
    },
    close(descriptor) {
      const {name} = validatedDescriptor(descriptor)
      const root = roots.get(name)
      if (!root) return Promise.resolve({ok: true, value: null})
      if (closing.has(name)) return closing.get(name)
      const closed = runOperation(async () => {
        await Promise.allSettled([...(running.get(name) ?? [])])
        await root.close()
        roots.delete(name)
      }).finally(() => closing.delete(name))
      closing.set(name, closed)
      return closed
    },
  })
}

module.exports = {
  createDatabaseBridge,
  normalizeDescriptor,
}
