'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { Collection } from '@/lib/collection'
import { readSkin, skinColor, stockSkin } from '@/lib/dartSkins'
import { useLeagueContext } from '@/lib/LeagueProvider'
import {
  BOARDS,
  type Condition,
  type Gear,
  gearOf,
  givenTo,
  hasWon,
  howTo,
  SLOTS,
  type Slot,
  TITLES,
} from '@/lib/rewards'
import { useBoardPhotos } from '@/lib/useBoardPhotos'
import { useDesk } from '@/lib/useDesk'
import type { PlayerRow } from '@/lib/useLeague'
import { FittingRoom, type FittingRoomHandle } from './FittingRoom'
import { useToast } from './Toaster'

interface Option {
  id: string
  label: string
  by: Condition
}

const same = (a: Gear, b: Gear) => SLOTS.every(({ id }) => a[id] === b[id])

/**
 * La panoplie d'un joueur : titre, cible, effet d'impact, entrée et sacre. Tout
 * s'essaie dans la cabine ; seul ce qui est gagné s'enregistre.
 */
export function GearLocker({ player, collection }: { player: PlayerRow; collection: Collection }) {
  const { setGear } = useLeagueContext()
  const toast = useToast()
  const saved = gearOf(player)
  const [draft, setDraft] = useState<Gear>(saved)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [seen, setSeen] = useState(false)
  const [flat, setFlat] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const roomRef = useRef<FittingRoomHandle>(null)
  const desk = useDesk()
  const live = desk && seen && !flat
  const photoOf = useBoardPhotos(seen ? ['plateau', ...BOARDS.map(({ id }) => id)] : [])

  // Le plateau et les photos attendent que la panoplie approche de l'écran.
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

  const { badges } = collection
  const given = givenTo(player)
  const isWon = (slot: Slot, { id, by }: Option) =>
    hasWon({ key: `${slot}:${id}`, by }, collection, given)
  /** Une récompense que donne un trophée secret ne dit rien avant l'heure. */
  const isHidden = (slot: Slot, option: Option) => {
    const { by } = option
    return (
      by !== 'offert' &&
      !isWon(slot, option) &&
      'badge' in by &&
      !!badges.find(({ id }) => id === by.badge)?.secret
    )
  }

  /** La pièce à montrer dans la cabine, une fois le choix affiché. */
  const [tried, setTried] = useState<{ slot: Slot; count: number } | null>(null)
  useEffect(() => {
    const room = roomRef.current
    if (!tried || !room) return
    if (tried.slot === 'board') room.board()
    if (tried.slot === 'impact') room.impact()
    if (tried.slot === 'entrance') room.ceremony('entree')
    if (tried.slot === 'crown') room.ceremony('sacre')
  }, [tried])

  function pick(slot: Slot, id: string | null) {
    setDraft({ ...draft, [slot]: id } as Gear)
    setTried((last) => ({ slot, count: (last?.count ?? 0) + 1 }))
  }

  async function save() {
    setSaving(true)
    const error = await setGear(player.id, draft)
    setSaving(false)
    setFailure(error)
    if (!error) toast(`${player.name} a sa panoplie`, 'success')
  }

  /** Ce qu'il essaie sans l'avoir gagné. */
  const missing = SLOTS.flatMap(({ id: slot, rewards }) => {
    const option = (rewards as readonly Option[]).find(({ id }) => id === draft[slot])
    return option && draft[slot] !== saved[slot] && !isWon(slot, option) ? [option] : []
  })
  const skin = readSkin(player) ?? stockSkin(0)
  const title = TITLES.find(({ id }) => id === draft.title)?.label
  const still = photoOf(draft.board ?? 'plateau')
  const plain = photoOf('plateau')
  return (
    <section ref={sectionRef} id="panoplie">
      <h2 className="section-title">Sa panoplie</h2>
      <div className="locker gear" style={{ '--skin': skinColor(skin) } as CSSProperties}>
        <div className="gear__stage">
          {live ? (
            <FittingRoom ref={roomRef} skin={skin} gear={draft} onLost={() => setFlat(true)} />
          ) : (
            // biome-ignore lint/performance/noImgElement: photo prise sur place, en blob
            still && <img className="gear__still" src={still} alt="" />
          )}
          <p className="gear__who">
            <span className="gear__name">{player.name}</span>
            {title && <span className="gear__title">{title}</span>}
          </p>
          {live && <p className="gear__hint">Cliquez sur la cible pour lancer</p>}
        </div>
        <div className="locker__options">
          {SLOTS.map(({ id: slot, label, none, rewards }) => {
            const options = rewards as readonly Option[]
            const won = options.filter((option) => isWon(slot, option)).length
            return (
              <div key={slot} className="locker__choice">
                <p className="locker__label">
                  {label}
                  <span className="locker__count">
                    {won}/{options.length}
                  </span>
                </p>
                <div
                  className={slot === 'board' ? 'gear__boards' : 'gear__pieces'}
                  role="radiogroup"
                  aria-label={label}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={draft[slot] === null}
                    className="piece"
                    onClick={() => pick(slot, null)}
                  >
                    {slot === 'board' && (
                      <span className="piece__photo" aria-hidden="true">
                        {/* biome-ignore lint/performance/noImgElement: photo prise sur place, en blob */}
                        {plain && <img src={plain} alt="" />}
                      </span>
                    )}
                    <span className="piece__name">{none}</span>
                  </button>
                  {options.map((option) => {
                    const open = isWon(slot, option)
                    const hidden = isHidden(slot, option)
                    const board = slot === 'board' && BOARDS.find(({ id }) => id === option.id)
                    const photo = board && photoOf(board.id)
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={draft[slot] === option.id}
                        className={open ? 'piece' : 'piece piece--locked'}
                        disabled={hidden}
                        onClick={() => pick(slot, option.id)}
                      >
                        {board && (
                          <span className="piece__photo" aria-hidden="true">
                            {/* biome-ignore lint/performance/noImgElement: photo prise sur place, en blob */}
                            {photo && <img src={photo} alt="" />}
                          </span>
                        )}
                        <span className="piece__name">{hidden ? '???' : option.label}</span>
                        <span className="piece__how">
                          {open && option.by !== 'offert' ? 'Gagné' : howTo(option.by, badges)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        {failure && (
          <p className="notice notice--error" role="alert">
            La panoplie n’a pas été enregistrée : {failure}
          </p>
        )}
        {missing.length > 0 && (
          <p className="locker__missing" role="status">
            À l’essai, encore à gagner :{' '}
            {missing.map(({ id, label, by }, i) => (
              <span key={id}>
                {i > 0 && ', '}
                <strong>{label}</strong> ({howTo(by, badges).toLowerCase()})
              </span>
            ))}
          </p>
        )}
        <div className="locker__actions">
          <button
            type="button"
            className="button-primary"
            disabled={saving || missing.length > 0 || same(saved, draft)}
            onClick={() => void save()}
          >
            {saving ? 'Enregistrement…' : 'Enregistrer sa panoplie'}
          </button>
        </div>
      </div>
    </section>
  )
}
