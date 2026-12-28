import { keepAlive, type Link, WATCHDOG_INTERVAL_MS } from './keepAlive'

/** D'où viennent les changements : Supabase dans l'app, la mémoire dans les tests. */
export interface Feed {
  /** Écoute toute modification de ces tables. */
  watch: (tables: string[], on: { change: () => void; lost: () => void }) => Link
  /** S'abonne aux signaux de réveil de l'appareil ; rend de quoi se désabonner. */
  onWake: (callback: () => void) => () => void
}

/** Une erreur à montrer même quand des données sont déjà à l'écran. */
export class BlockingError extends Error {}

/** Ce qu'on affiche. L'erreur ne remplace jamais des données, sauf si elle est bloquante. */
export interface Snapshot<T> {
  data: T | null
  error: string | null
}

export interface LiveQuerySpec<T> {
  /** Les tables dont dépend la requête. */
  tables: string[]
  /** La requête elle-même ; lève une erreur si elle échoue. */
  load: () => Promise<T>
  /** Dernières données connues de l'appareil, affichées en attendant le réseau. */
  cache?: { read: () => T | null; write: (data: T) => void }
}

export interface LiveQuery<T> {
  getSnapshot: () => Snapshot<T>
  /** Démarre avec le premier abonné, s'arrête avec le dernier. */
  subscribe: (listener: () => void) => () => void
  /** Relit tout de suite ; tenue une fois la réponse arrivée, bonne ou mauvaise. */
  reload: () => Promise<void>
}

export const EMPTY: Snapshot<never> = { data: null, error: null }

/** Une partie enregistrée arrive en plusieurs lignes : une seule relecture pour la salve. */
export const BURST_MS = 100

/**
 * Une requête tenue à jour : relue à chaque changement de ses tables, au
 * réveil de l'appareil et après une coupure. Une réponse lente n'écrase
 * jamais une plus fraîche, et une lecture ratée est retentée toute seule.
 */
export function createLiveQuery<T>(
  feed: Feed,
  { tables, load, cache }: LiveQuerySpec<T>,
): LiveQuery<T> {
  let snapshot: Snapshot<T> = EMPTY
  const listeners = new Set<() => void>()
  let stopLink: (() => void) | null = null
  let burst: ReturnType<typeof setTimeout> | null = null
  let retry: ReturnType<typeof setTimeout> | null = null
  /** Numéro de la dernière lecture lancée, et de celle qui est à l'écran. */
  let asked = 0
  let shown = 0

  const show = (next: Snapshot<T>) => {
    snapshot = next
    for (const listener of listeners) listener()
  }

  const clearTimers = () => {
    if (burst !== null) clearTimeout(burst)
    if (retry !== null) clearTimeout(retry)
    burst = null
    retry = null
  }

  const reload = async () => {
    clearTimers()
    const ticket = ++asked
    try {
      const data = await load()
      if (ticket < shown) return
      shown = ticket
      show({ data, error: null })
      cache?.write(data)
    } catch (cause) {
      // Une lecture plus récente est partie ou arrivée : c'est elle qui compte.
      if (ticket < asked) return
      const blocking = cause instanceof BlockingError
      if (blocking || snapshot.data === null) {
        const message = cause instanceof Error ? cause.message : String(cause)
        show({ data: snapshot.data, error: message })
      }
      if (listeners.size > 0) retry = setTimeout(reload, WATCHDOG_INTERVAL_MS)
    }
  }

  const start = () => {
    const known = snapshot.data === null ? cache?.read() : null
    if (known) show({ data: known, error: null })
    stopLink = keepAlive({
      open: (lost) =>
        feed.watch(tables, {
          lost,
          change: () => {
            burst ??= setTimeout(reload, BURST_MS)
          },
        }),
      onWake: feed.onWake,
      onOpen: () => void reload(),
    })
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      if (listeners.size === 1) start()
      return () => {
        listeners.delete(listener)
        if (listeners.size > 0) return
        stopLink?.()
        stopLink = null
        clearTimers()
      }
    },
    reload,
  }
}
