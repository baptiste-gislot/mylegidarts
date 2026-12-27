'use client'

import { useEffect } from 'react'
import { isRetro, setRetro } from '@/lib/retro'
import { tune } from '@/lib/sound'
import { useToast } from './Toaster'

const KONAMI = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
]

/** Coups pour décrocher le logo, et le répit au-delà duquel il se remet. */
const LOGO_CLICKS = 10
const LOGO_RESPITE_MS = 900
/** À partir de ce coup, il commence à trembler. */
const LOGO_WOBBLES_AT = 4

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Les gestes cachés, partout dans l'app : le code Konami et le logo qu'on martèle. */
export function Secrets() {
  const toast = useToast()

  useEffect(() => {
    let typed: string[] = []
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      typed = [...typed, key].slice(-KONAMI.length)
      if (typed.join() !== KONAMI.join()) return
      typed = []
      const on = !isRetro()
      setRetro(on)
      tune({
        notes: on ? [330, 392, 659, 523, 587, 784] : [784, 587, 523, 392, 330],
        wave: 'square',
        step: 0.09,
      })
      toast(on ? 'Mode 8 bits. Le même code pour en sortir.' : 'Retour en haute définition')
    }

    let clicks = 0
    let last = 0
    let falling = false
    const onClick = (event: MouseEvent) => {
      const logo =
        event.target instanceof Element && event.target.closest<HTMLElement>('.masthead__title')
      if (!logo || falling) return
      clicks = event.timeStamp - last < LOGO_RESPITE_MS ? clicks + 1 : 1
      last = event.timeStamp
      if (clicks < LOGO_WOBBLES_AT) return
      if (clicks < LOGO_CLICKS) {
        if (!calm()) wobble(logo, clicks)
        return
      }
      clicks = 0
      toast('Bravo. Il tenait depuis le début de la saison.')
      if (calm()) return
      falling = true
      void fall(logo).finally(() => {
        falling = false
      })
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('click', onClick)
    }
  }, [toast])

  return null
}

function wobble(logo: HTMLElement, force: number) {
  const lean = force * 0.7
  logo.animate(
    [
      { transform: 'none' },
      { transform: `rotate(${lean}deg)` },
      { transform: `rotate(${-lean * 0.6}deg)` },
      { transform: 'none' },
    ],
    { duration: 220, easing: 'ease-out' },
  )
}

/** Il pend par un coin, tombe au bas de l'écran, rebondit, et remonte à sa place. */
function fall(logo: HTMLElement): Promise<Animation> {
  const drop = window.innerHeight - logo.getBoundingClientRect().bottom - 8
  const hang = { transformOrigin: '0 0' }
  const animation = logo.animate(
    [
      { ...hang, transform: 'none', easing: 'ease-in' },
      { ...hang, transform: 'rotate(34deg)', offset: 0.08, easing: 'ease-in-out' },
      { ...hang, transform: 'rotate(18deg)', offset: 0.15, easing: 'ease-in-out' },
      { ...hang, transform: 'rotate(27deg)', offset: 0.22, easing: 'cubic-bezier(0.5, 0, 1, 0.6)' },
      {
        ...hang,
        transform: `translateY(${drop}px) rotate(0deg)`,
        offset: 0.36,
        easing: 'ease-out',
      },
      {
        ...hang,
        transform: `translateY(${drop - 90}px) rotate(-7deg)`,
        offset: 0.44,
        easing: 'ease-in',
      },
      { ...hang, transform: `translateY(${drop}px) rotate(0deg)`, offset: 0.52 },
      {
        ...hang,
        transform: `translateY(${drop}px) rotate(0deg)`,
        offset: 0.76,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      { ...hang, transform: 'none' },
    ],
    { duration: 3600 },
  )
  // Pendant la chute, il passe devant la page et la barre d'onglets.
  logo.style.position = 'relative'
  logo.style.zIndex = '20'
  return animation.finished.finally(() => {
    logo.style.position = ''
    logo.style.zIndex = ''
  })
}
