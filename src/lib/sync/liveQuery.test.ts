import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REBUILD_DELAY_MS, WATCHDOG_INTERVAL_MS } from './keepAlive'
import {
  BlockingError,
  BURST_MS,
  createLiveQuery,
  type Feed,
  type LiveQuery,
  type LiveQuerySpec,
} from './liveQuery'

/** Des changements en mémoire, dont on coupe et rétablit le réseau à la main. */
function memoryFeed() {
  const channels: { tables: string[]; healthy: boolean; change: () => void; lost: () => void }[] =
    []
  const wakers = new Set<() => void>()
  const feed: Feed = {
    watch: (tables, on) => {
      const channel = { tables, healthy: feedState.online, ...on }
      channels.push(channel)
      feedState.opened += 1
      return {
        healthy: () => channel.healthy,
        close: () => {
          channels.splice(channels.indexOf(channel), 1)
          // Comme Supabase : fermer un canal annonce sa fermeture.
          on.lost()
        },
      }
    },
    onWake: (callback) => {
      wakers.add(callback)
      return () => wakers.delete(callback)
    },
  }
  const feedState = {
    feed,
    channels,
    wakers,
    online: true,
    opened: 0,
    change: () => {
      for (const c of [...channels]) c.change()
    },
    /** Le canal tombe ; `silent` : sans que personne ne le dise. */
    cut: (silent = false) => {
      feedState.online = false
      for (const c of [...channels]) {
        c.healthy = false
        if (!silent) c.lost()
      }
    },
    wake: () => {
      for (const w of [...wakers]) w()
    },
  }
  return feedState
}

/** Une base dont on décide quand et comment elle répond. */
function slowLoad() {
  const calls: { resolve: (value: string) => void; reject: (cause: Error) => void }[] = []
  const load = () => new Promise<string>((resolve, reject) => calls.push({ resolve, reject }))
  return { load, calls }
}

const settle = () => vi.advanceTimersByTimeAsync(0)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

let net: ReturnType<typeof memoryFeed>
let stops: (() => void)[]

function run<T>(spec: Omit<LiveQuerySpec<T>, 'tables'>): LiveQuery<T> {
  const query = createLiveQuery<T>(net.feed, { tables: ['sessions'], ...spec })
  stops.push(query.subscribe(() => {}))
  return query
}

beforeEach(() => {
  vi.useFakeTimers()
  net = memoryFeed()
  stops = []
})
afterEach(() => {
  for (const stop of stops) stop()
  vi.useRealTimers()
})

describe('lecture', () => {
  it('ne demande rien tant que personne n’écoute', async () => {
    const load = vi.fn(async () => 'a')
    createLiveQuery(net.feed, { tables: ['sessions'], load })
    await settle()
    expect(load).not.toHaveBeenCalled()
    expect(net.opened).toBe(0)
  })

  it('charge à l’ouverture, puis à chaque changement de ses tables', async () => {
    let n = 0
    const query = run({ load: async () => `v${++n}` })
    expect(query.getSnapshot()).toEqual({ data: null, error: null })
    await settle()
    expect(query.getSnapshot().data).toBe('v1')
    expect(net.channels[0].tables).toEqual(['sessions'])
    net.change()
    await wait(BURST_MS)
    expect(query.getSnapshot().data).toBe('v2')
  })

  it('relit une seule fois pour une partie enregistrée en quatre lignes', async () => {
    const load = vi.fn(async () => 'a')
    run({ load })
    await settle()
    for (let i = 0; i < 4; i++) net.change()
    await wait(BURST_MS * 3)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('n’écrase pas une réponse fraîche par une plus ancienne arrivée après', async () => {
    const { load, calls } = slowLoad()
    const query = run({ load })
    void query.reload()
    calls[1].resolve('récente')
    await settle()
    calls[0].resolve('ancienne')
    await settle()
    expect(query.getSnapshot().data).toBe('récente')
  })

  it('montre une réponse arrivée avant une plus récente encore en route', async () => {
    const { load, calls } = slowLoad()
    const query = run({ load })
    void query.reload()
    calls[0].resolve('première')
    await settle()
    expect(query.getSnapshot().data).toBe('première')
    calls[1].resolve('seconde')
    await settle()
    expect(query.getSnapshot().data).toBe('seconde')
  })

  it('tient sa promesse de relecture une fois la réponse affichée', async () => {
    let n = 0
    const query = run({ load: async () => ++n })
    await settle()
    await query.reload()
    expect(query.getSnapshot().data).toBe(2)
  })
})

describe('échec', () => {
  it('montre l’erreur si rien n’a jamais été chargé, puis se rétablit seul', async () => {
    let down = true
    const query = run({
      load: async () => {
        if (down) throw new Error('panne')
        return 'ok'
      },
    })
    await settle()
    expect(query.getSnapshot()).toEqual({ data: null, error: 'panne' })
    down = false
    await wait(WATCHDOG_INTERVAL_MS)
    expect(query.getSnapshot()).toEqual({ data: 'ok', error: null })
  })

  it('garde les données affichées quand une relecture échoue', async () => {
    let down = false
    const query = run({
      load: async () => {
        if (down) throw new Error('panne')
        return 'ok'
      },
    })
    await settle()
    down = true
    await query.reload()
    expect(query.getSnapshot()).toEqual({ data: 'ok', error: null })
  })

  it('montre une erreur bloquante même par-dessus des données', async () => {
    let outdated = false
    const query = run({
      load: async () => {
        if (outdated) throw new BlockingError('base pas à jour')
        return 'ok'
      },
    })
    await settle()
    outdated = true
    await query.reload()
    expect(query.getSnapshot()).toEqual({ data: 'ok', error: 'base pas à jour' })
    outdated = false
    await query.reload()
    expect(query.getSnapshot().error).toBeNull()
  })

  it('ignore l’échec d’une lecture que la suivante a déjà remplacée', async () => {
    const { load, calls } = slowLoad()
    const query = run({ load })
    void query.reload()
    calls[0].reject(new Error('panne'))
    await settle()
    expect(query.getSnapshot().error).toBeNull()
    calls[1].resolve('ok')
    await settle()
    expect(query.getSnapshot().data).toBe('ok')
  })
})

describe('cache', () => {
  it('affiche les dernières données connues, puis celles du réseau', async () => {
    const write = vi.fn()
    const { load, calls } = slowLoad()
    const query = run({ load, cache: { read: () => 'hier', write } })
    expect(query.getSnapshot().data).toBe('hier')
    calls[0].resolve('aujourd’hui')
    await settle()
    expect(query.getSnapshot().data).toBe('aujourd’hui')
    expect(write).toHaveBeenCalledExactlyOnceWith('aujourd’hui')
  })

  it('reste sur le cache si le réseau est absent', async () => {
    const query = run({
      load: () => Promise.reject(new Error('panne')),
      cache: { read: () => 'hier', write: () => {} },
    })
    await settle()
    expect(query.getSnapshot()).toEqual({ data: 'hier', error: null })
  })
})

describe('coupure', () => {
  it('reconstruit le canal et rattrape ce qui a changé entre-temps', async () => {
    let base = 'avant'
    const query = run({ load: async () => base })
    await settle()
    net.cut()
    base = 'après'
    net.online = true
    await wait(REBUILD_DELAY_MS)
    expect(net.channels).toHaveLength(1)
    expect(net.channels[0].healthy).toBe(true)
    expect(query.getSnapshot().data).toBe('après')
  })

  it('repère un canal mort en silence', async () => {
    run({ load: async () => 'a' })
    await settle()
    net.cut(true)
    net.online = true
    await wait(WATCHDOG_INTERVAL_MS)
    expect(net.channels[0].healthy).toBe(true)
  })

  it('n’insiste pas tant que le réseau reste coupé', async () => {
    run({ load: async () => 'a' })
    await settle()
    net.cut()
    const before = net.opened
    for (let s = 0; s < 60; s++) {
      await wait(1000)
      for (const c of [...net.channels]) c.lost()
    }
    // Une reconstruction rapide, puis une par tour du chien de garde.
    expect(net.opened - before).toBeLessThanOrEqual(5)
    expect(net.channels).toHaveLength(1)
  })

  it('ouvre un canal neuf au réveil, même si l’ancien se dit sain', async () => {
    const load = vi.fn(async () => 'a')
    run({ load })
    await settle()
    net.wake()
    await settle()
    expect(net.opened).toBe(2)
    expect(net.channels).toHaveLength(1)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('laisse un canal sain tranquille', async () => {
    const load = vi.fn(async () => 'a')
    run({ load })
    await wait(WATCHDOG_INTERVAL_MS * 10)
    expect(net.opened).toBe(1)
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe('abonnés', () => {
  it('partage un canal entre abonnés et ferme tout au départ du dernier', async () => {
    const load = vi.fn(async () => 'a')
    const query = createLiveQuery(net.feed, { tables: ['sessions'], load })
    const first = query.subscribe(() => {})
    const second = query.subscribe(() => {})
    await settle()
    expect(net.opened).toBe(1)
    net.change()
    first()
    expect(net.channels).toHaveLength(1)
    second()
    expect(net.channels).toHaveLength(0)
    expect(net.wakers.size).toBe(0)
    await wait(WATCHDOG_INTERVAL_MS * 3)
    expect(load).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('reprend là où il en était si un abonné revient', async () => {
    let n = 0
    const query = createLiveQuery(net.feed, { tables: ['sessions'], load: async () => ++n })
    query.subscribe(() => {})()
    await settle()
    const stop = query.subscribe(() => {})
    await settle()
    expect(query.getSnapshot().data).toBe(2)
    expect(net.channels).toHaveLength(1)
    stop()
  })

  it('ne relance pas une lecture ratée après le départ du dernier', async () => {
    const load = vi.fn(() => Promise.reject(new Error('panne')))
    const query = createLiveQuery(net.feed, { tables: ['sessions'], load })
    query.subscribe(() => {})()
    await wait(WATCHDOG_INTERVAL_MS * 3)
    expect(load).toHaveBeenCalledTimes(1)
  })
})
