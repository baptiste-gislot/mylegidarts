'use client'

// Le mode 8 bits, caché derrière le code Konami. Il vit sur <html> le temps de
// la page : un rechargement ou l'écran d'attente rendent l'habillage normal.

const EVENT = 'mylegidarts-retro'

export const isRetro = () => document.documentElement.dataset.retro !== undefined

export function setRetro(on: boolean): void {
  if (on === isRetro()) return
  if (on) document.documentElement.dataset.retro = ''
  else delete document.documentElement.dataset.retro
  window.dispatchEvent(new Event(EVENT))
}

export function subscribeRetro(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}
