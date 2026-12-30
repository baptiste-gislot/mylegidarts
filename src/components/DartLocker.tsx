'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { Studio } from '@/lib/board3d/studio'
import type { Collection } from '@/lib/collection'
import {
  BARRELS,
  type DartSkin,
  FLIGHT_COLORS,
  ownModel,
  PRESTIGE,
  type RareModel,
  readSkin,
  SAGAS,
  SHAPES,
  skinColor,
  stockSkin,
} from '@/lib/dartSkins'
import { useLeagueContext } from '@/lib/LeagueProvider'
import { givenTo, hasWon, howTo, OFFERED } from '@/lib/rewards'
import { useDartPhotos } from '@/lib/useDartPhotos'
import type { PlayerRow } from '@/lib/useLeague'
import { useToast } from './Toaster'

/** L'ancre de la section, pour y mener depuis la page Joueurs. */
export const LOCKER_ID = 'flechettes'

const same = (a: DartSkin, b: DartSkin) =>
  a.shape === b.shape && a.color === b.color && a.barrel === b.barrel && a.rare === b.rare

/**
 * L'atelier des fléchettes d'un joueur : forme, couleur et fût au choix, et les
 * modèles rares, dont le sien s'il en a un. Un modèle à gagner s'essaie sous les projecteurs, sans pouvoir
 * être enregistré ; un secret ne montre rien.
 */
export function DartLocker({ player, collection }: { player: PlayerRow; collection: Collection }) {
  const { setDart } = useLeagueContext()
  const toast = useToast()
  const saved = readSkin(player)
  const [draft, setDraft] = useState<DartSkin>(saved ?? stockSkin(0))
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const studioRef = useRef<Studio | null>(null)
  const draftRef = useRef(draft)
  const [seen, setSeen] = useState(false)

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

  // Les photos attendent que l'atelier approche de l'écran.
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true)
      },
      { rootMargin: '300px' },
    )
    watcher.observe(section)
    return () => watcher.disconnect()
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

  const own = ownModel(player.name)
  const shelves = [
    ...(own ? [{ label: 'Son modèle exclusif', models: [own] }] : []),
    ...SAGAS,
    { label: 'Prestige', models: PRESTIGE },
  ]
  const models = shelves.flatMap((shelf) => shelf.models)

  const { badges } = collection
  const given = givenTo(player)
  /** Un trophée précis, ou toute la collection pour les fléchettes en diamant. */
  const priceOf = ({ badge }: RareModel) => (badge ? { badge } : { percent: 100 })
  const badgeOf = (model: RareModel) => badges.find(({ id }) => id === model.badge)
  // Un modèle déjà choisi reste au joueur, même si la partie qui l'a gagné est supprimée.
  const isOpen = (model: RareModel) =>
    model === own ||
    !!model.saga ||
    hasWon({ key: `dart:${model.id}`, by: priceOf(model) }, collection, given) ||
    saved?.rare === model.id
  const isHidden = (model: RareModel) => !isOpen(model) && !!badgeOf(model)?.secret
  const shown = models.filter((model) => !isHidden(model))
  const photoOf = useDartPhotos(seen ? shown.map(({ id }) => id) : [])

  const rare = models.find(({ id }) => id === draft.rare)
  const locked = rare && !isOpen(rare) ? rare : undefined
  const trophy = locked && badgeOf(locked)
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
          {shelves.map(({ label, models }) => (
            <Choice
              key={label}
              label={label}
              count={
                models === PRESTIGE ? `${models.filter(isOpen).length}/${models.length}` : undefined
              }
              className="locker__set locker__set--rares"
            >
              {models.map((model) => {
                const badge = badgeOf(model)
                const open = isOpen(model)
                const hidden = isHidden(model)
                const photo = hidden ? undefined : photoOf(model.id)
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.rare === model.id}
                    className={`rare${open ? '' : ' rare--locked'}`}
                    style={hidden ? undefined : ({ '--rare': model.color } as CSSProperties)}
                    disabled={hidden}
                    onClick={() => pick({ rare: model.id })}
                  >
                    <span className="rare__photo" aria-hidden="true">
                      {/* biome-ignore lint/performance/noImgElement: photo prise sur place, en blob */}
                      {photo && <img src={photo} alt="" />}
                      {hidden && '?'}
                    </span>
                    <span className="rare__name">{hidden ? '???' : model.label}</span>
                    <span className="rare__how">
                      {model === own
                        ? `Réservé à ${player.name}`
                        : model.saga
                          ? OFFERED
                          : open && badge
                            ? badge.label
                            : howTo(priceOf(model), badges)}
                    </span>
                  </button>
                )
              })}
            </Choice>
          ))}
        </div>
        {failure && (
          <p className="notice notice--error" role="alert">
            Les fléchettes n’ont pas été enregistrées : {failure}
          </p>
        )}
        {locked && (
          <p className="locker__missing">
            {trophy ? (
              <>
                À débloquer avec le trophée <strong>{trophy.label}</strong> : {trophy.description}
              </>
            ) : (
              <>
                À débloquer en réunissant <strong>toute la collection</strong>.
              </>
            )}
          </p>
        )}
        <div className="locker__actions">
          <button
            type="button"
            className="button-primary"
            disabled={saving || !!locked || (saved !== null && same(saved, draft))}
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

function Choice({
  label,
  count,
  className = 'locker__set',
  children,
}: {
  label: string
  count?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className="locker__choice">
      <p className="locker__label">
        {label}
        {count && <span className="locker__count">{count}</span>}
      </p>
      <div className={className} role="radiogroup" aria-label={label}>
        {children}
      </div>
    </div>
  )
}
