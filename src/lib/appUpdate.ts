// Mise à jour du kiosque sans clavier.
//
// Le kiosque reste sur la même page toute la journée : le navigateur ne
// cherche alors une nouvelle version du service worker qu'à de rares
// occasions. On le lui demande régulièrement ; le service worker
// (skipWaiting + clientsClaim) prend la main dès qu'il est installé, ce qui
// déclenche « controllerchange ». La page, elle, tourne toujours sur
// l'ancien code : on note qu'un rechargement est dû, et l'écran d'attente
// recharge au moment où personne ne joue.

/** Fréquence de vérification d'une nouvelle version. */
const CHECK_EVERY_MS = 10 * 60 * 1000

let reloadDue = false
let watching = false

/** true quand une nouvelle version est installée et attend un rechargement. */
export function updateReady(): boolean {
  return reloadDue
}

/** Démarre la surveillance (une seule fois par page) ; renvoie de quoi l'arrêter. */
export function watchForUpdates(): () => void {
  if (watching || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {}
  }
  watching = true
  const container = navigator.serviceWorker
  // Au tout premier chargement, le service worker prend la main sans que le
  // code ait changé : ce n'est pas une mise à jour.
  const hadController = container.controller !== null
  const onControllerChange = () => {
    if (hadController) reloadDue = true
  }
  container.addEventListener('controllerchange', onControllerChange)

  const check = () => {
    void container
      .getRegistration()
      .then((registration) => registration?.update())
      .catch(() => {
        // hors ligne ou serveur injoignable : on retentera au prochain tour
      })
  }
  const timer = setInterval(check, CHECK_EVERY_MS)

  return () => {
    watching = false
    clearInterval(timer)
    container.removeEventListener('controllerchange', onControllerChange)
  }
}
