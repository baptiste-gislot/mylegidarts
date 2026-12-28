/** Fréquence du chien de garde : la reprise sans interaction est garantie sous ce délai. */
export const WATCHDOG_INTERVAL_MS = 15_000

/** Reconstruction rapide d'un canal qui vient de tomber, sans attendre le chien de garde. */
export const REBUILD_DELAY_MS = 3_000

/** Un canal ouvert. */
export interface Link {
  /** Vrai tant que le canal reçoit bien ce qu'il écoute. */
  healthy: () => boolean
  close: () => void
}

interface KeepAliveOptions {
  /** Ouvre un canal neuf ; `lost` signale qu'il est tombé. */
  open: (lost: () => void) => Link
  /** S'abonne aux signaux de réveil de l'appareil ; rend de quoi se désabonner. */
  onWake: (callback: () => void) => () => void
  /** Un canal neuf vient de s'ouvrir : ce qui a changé pendant la coupure est à relire. */
  onOpen?: () => void
}

/**
 * Garde un canal temps réel ouvert malgré les coupures. Trois mécanismes, du
 * plus réactif au plus infaillible :
 * 1. le réveil de l'appareil (premier plan, réseau) ouvre un canal neuf, même
 *    si l'ancien se dit sain : un socket gelé par iOS ment ;
 * 2. un canal qui tombe est reconstruit après 3 s ; s'il retombe sans s'être
 *    rétabli, on laisse faire le chien de garde plutôt que d'insister ;
 * 3. le chien de garde rattrape tout ce que 1 et 2 ont manqué.
 *
 * Rend la fonction qui arrête tout.
 */
export function keepAlive({ open, onWake, onOpen }: KeepAliveOptions): () => void {
  let link: Link | null = null
  let rebuildTimer: ReturnType<typeof setTimeout> | null = null
  /** Numéro du canal courant : un canal remplacé n'a plus rien à dire. */
  let current = 0
  /** Le canal est tombé et n'a pas encore été revu en bonne santé. */
  let struggling = false

  const close = () => {
    if (rebuildTimer !== null) clearTimeout(rebuildTimer)
    rebuildTimer = null
    // Déclassé avant d'être fermé : la fermeture voulue n'est pas une panne.
    current += 1
    link?.close()
    link = null
  }

  const rebuild = () => {
    close()
    const mine = current
    link = open(() => {
      if (mine !== current || struggling) return
      struggling = true
      rebuildTimer = setTimeout(rebuild, REBUILD_DELAY_MS)
    })
    onOpen?.()
  }

  rebuild()
  const stopWake = onWake(() => {
    struggling = false
    rebuild()
  })
  const watchdog = setInterval(() => {
    if (link?.healthy()) struggling = false
    else rebuild()
  }, WATCHDOG_INTERVAL_MS)

  return () => {
    stopWake()
    clearInterval(watchdog)
    close()
  }
}
