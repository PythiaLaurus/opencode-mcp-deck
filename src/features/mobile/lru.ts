export type EvictionReason = 'evict' | 'set' | 'delete' | 'clear'

export type BoundedLruOptions<K, V> = {
  max: number
  maxSize: number
  sizeCalculation: (value: V, key: K) => number
  dispose?: (value: V, key: K, reason: EvictionReason) => void
}

type Entry<V> = { value: V; size: number }

// Bounded LRU adapted from lru-cache for rebuildable/ephemeral state only.
// Never store one-time authorization tickets or active grants in an evicting cache.
export class BoundedLru<K, V> {
  readonly #entries = new Map<K, Entry<V>>()
  readonly #max: number
  readonly #maxSize: number
  readonly #sizeCalculation: (value: V, key: K) => number
  readonly #dispose?: (value: V, key: K, reason: EvictionReason) => void
  #calculatedSize = 0
  #highWaterEntries = 0
  #highWaterBytes = 0

  constructor(options: BoundedLruOptions<K, V>) {
    if (!Number.isSafeInteger(options.max) || options.max <= 0) throw new RangeError('max must be a positive integer')

    if (!Number.isSafeInteger(options.maxSize) || options.maxSize <= 0)
      throw new RangeError('maxSize must be a positive integer')

    this.#max = options.max
    this.#maxSize = options.maxSize
    this.#sizeCalculation = options.sizeCalculation
    this.#dispose = options.dispose
  }

  get size() {
    return this.#entries.size
  }

  get calculatedSize() {
    return this.#calculatedSize
  }

  get highWaterEntries() {
    return this.#highWaterEntries
  }

  get highWaterBytes() {
    return this.#highWaterBytes
  }

  has(key: K) {
    return this.#entries.has(key)
  }

  peek(key: K) {
    return this.#entries.get(key)?.value
  }

  get(key: K) {
    const entry = this.#entries.get(key)

    if (!entry) return

    this.#entries.delete(key)
    this.#entries.set(key, entry)

    return entry.value
  }

  set(key: K, value: V) {
    const raw = this.#sizeCalculation(value, key)
    const size = Number.isFinite(raw) ? Math.max(1, Math.ceil(raw)) : 1
    const existing = this.#entries.get(key)

    if (existing) {
      this.#entries.delete(key)
      this.#calculatedSize -= existing.size
      this.#dispose?.(existing.value, key, 'set')
    }

    if (size > this.#maxSize) {
      this.#dispose?.(value, key, 'evict')

      return false
    }

    while (this.#entries.size >= this.#max || this.#calculatedSize + size > this.#maxSize) {
      const oldest = this.#entries.entries().next().value

      if (!oldest) break

      const [evictedKey, evicted] = oldest

      this.#entries.delete(evictedKey)
      this.#calculatedSize -= evicted.size
      this.#dispose?.(evicted.value, evictedKey, 'evict')
    }

    this.#entries.set(key, { value, size })
    this.#calculatedSize += size

    if (this.#entries.size > this.#highWaterEntries) this.#highWaterEntries = this.#entries.size

    if (this.#calculatedSize > this.#highWaterBytes) this.#highWaterBytes = this.#calculatedSize

    return true
  }

  delete(key: K) {
    const existing = this.#entries.get(key)

    if (!existing) return false

    this.#entries.delete(key)
    this.#calculatedSize -= existing.size
    this.#dispose?.(existing.value, key, 'delete')

    return true
  }

  clear() {
    if (this.#dispose) {
      for (const [key, entry] of this.#entries) this.#dispose(entry.value, key, 'clear')
    }

    this.#entries.clear()
    this.#calculatedSize = 0
  }
}
