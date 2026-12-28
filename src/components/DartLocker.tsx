'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { Badge } from '@/lib/badges'
import type { Studio } from '@/lib/board3d/studio'
import {
  BARRELS,
  type DartSkin,
  FLIGHT_COLORS,
  RARES,
  readSkin,
  SHAPES,
  skinColor,
  stockSkin,
} from '@/lib/dartSkins'
import { useLeagueContext } from '@/lib/LeagueProvider'
import type { PlayerRow } from '@/lib/useLeague'
import { useToast } from './Toaster'

/** L'ancre de la section, pour y mener depuis la page Joueurs. */
export const LOCKER_ID = 'flechettes'

const same = (a: DartSkin, b: DartSkin) =>
  a.shape === b.shape && a.color === b.color && a.barrel === b.barrel && a.rare === b.rare

/**
 * L'atelier des fléchettes d'un joueur : forme, couleur et fût au choix, et les
 * modèles rares que ses trophées ont débloqués.
 */
export function DartLocker({ player, badges }: { player: PlayerRow; badges: Badge[] }) {
  const { setDart } = useLeagueContext()
  const toast = useToast()
  const saved = readSkin(player.dart)
  const [draft, setDraft] = useState<DartSkin>(saved ?? stockSkin(0))
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const studioRef = useRef<Studio | null>(null)
  const draftRef = useRef(draft)

  useEffect(() => {
    const container = stageRef.current
    if (!container) return
    let cancelled = false
    let studio: Studio | null = null
    const start = async () => {
      const { createStudio } = await import('@/lib/board3d/studio')
      if (cancelled) return
      studio = createStudio(container, () => container.replaceChildren())
      studio.show(draftRef.current)
      studioRef.current = studio
    }
    // Sans 3D, les réglages restent là : seul l'aperçu manque.
    void start().catch(() => {})
    return () => {
      cancelled = true
      studio?.dispose()
      studioRef.current = null
    }
  }, [])

  // La page se remplit après coup : le navigateur a déjà renoncé à l'ancre.
  useEffect(() => {
    if (window.location.hash === `#${LOCKER_ID}`) sectionRef.current?.scrollIntoView()
  }, [])

  function pick(change: Partial<DartSkin>) {
    const next = { ...draft, ...change }
    setDraft(next)
    draftRef.current = next
    studioRef.current?.show(next)
  }

  async function save(skin: DartSkin | null) {
    setSaving(true)
    const error = await setDart(player.id, skin)
    setSaving(false)
    setFailure(error)
    if (error) return
    if (skin === null) pick(stockSkin(0))
    toast(
      skin ? `${player.name} a ses fléchettes` : `${player.name} reprend les fléchettes de série`,
      'success',
    )
  }

  const rare = RARES.find(({ id }) => id === draft.rare)
  return (
    <section ref={sectionRef} id={LOCKER_ID}>
      <h2 className="section-title">Ses fléchettes</h2>
      <div className="locker" style={{ '--skin': skinColor(draft) } as CSSProperties}>
        <div className="locker__stage" ref={stageRef} aria-hidden="true" />
        <div className="locker__options">
          <Choice label="Ailettes">
            {SHAPES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={draft.shape === id}
                className={draft.shape === id ? 'chip chip--on' : 'chip'}
                onClick={() => pick({ shape: id })}
              >
                {label}
              </button>
            ))}
          </Choice>
          <Choice label="Couleur">
            {FLIGHT_COLORS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={!rare && draft.color === value}
                aria-label={label}
                title={label}
                className="swatch"
                style={{ '--swatch': value } as CSSProperties}
                onClick={() => pick({ color: value, rare: null })}
              />
            ))}
          </Choice>
          <Choice label="Fût">
            {BARRELS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={!rare && draft.barrel === id}
                className={!rare && draft.barrel === id ? 'chip chip--on' : 'chip'}
                onClick={() => pick({ barrel: id, rare: null })}
              >
                {label}
              </button>
            ))}
          </Choice>
          <Choice label="Modèles rares">
            {RARES.map(({ id, label, badge: badgeId }) => {
              const badge = badges.find((b) => b.id === badgeId)
              // Un modèle déjà choisi reste au joueur, même si la partie qui l'a gagné est supprimée.
              const open = badge?.earned || saved?.rare === id
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={draft.rare === id}
                  className={`rare rare--${id}${open ? '' : ' rare--locked'}`}
                  disabled={!open}
                  onClick={() => pick({ rare: id })}
                >
                  <span className="rare__name">{open || !badge?.secret ? label : '???'}</span>
                  <span className="rare__how">
                    {open ? badge?.label : badge?.secret ? 'Trophée secret' : badge?.description}
                  </span>
                </button>
              )
            })}
          </Choice>
        </div>
        {failure && (
          <p className="notice notice--error" role="alert">
            Les fléchettes n’ont pas été enregistrées : {failure}
          </p>
        )}
        <div className="locker__actions">
          <button
            type="button"
            className="button-primary"
            disabled={saving || (saved !== null && same(saved, draft))}
            onClick={() => void save(draft)}
          >
            {saving ? 'Enregistrement…' : 'Enregistrer ses fléchettes'}
          </button>
          {saved && (
            <button
              type="button"
              className="button-ghost"
              disabled={saving}
              onClick={() => void save(null)}
            >
              Revenir aux fléchettes de série
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="locker__choice">
      <p className="locker__label">{label}</p>
      <div className="locker__set" role="radiogroup" aria-label={label}>
        {children}
      </div>
    </div>
  )
}
