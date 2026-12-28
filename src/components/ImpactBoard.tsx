'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Relief, ReliefView } from '@/lib/board3d/relief'
import { HEAT_LEVELS, heatKey, heatmapCounts } from '@/lib/heatmap'
import type { Impact } from '@/lib/realBoard'
import { type Dart, dartLabel } from '@/lib/scoring'
import { DartHeatmap } from './DartHeatmap'

/** Une fléchette saisie sur la cible 3D garde son point d'impact ; au pavé, seul le segment est connu. */
const exact = (dart: Dart): dart is Impact => dart.x !== undefined && dart.y !== undefined

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`

/**
 * La carte des impacts d'un joueur sur une cible 3D : en relief, ou point par
 * point pour les fléchettes dont on connaît l'endroit exact. Sans 3D, la
 * carte à plat la remplace.
 */
export function ImpactBoard({ darts }: { darts: Dart[] }) {
  const sceneRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLParagraphElement>(null)
  const reliefRef = useRef<Relief | null>(null)
  const [state, setState] = useState<'charge' | 'prete' | 'panne'>('charge')
  const [view, setView] = useState<ReliefView>('relief')

  const heat = useMemo(() => heatmapCounts(darts), [darts])
  const impacts = useMemo(() => darts.filter(exact), [darts])
  const heatRef = useRef(heat)
  useEffect(() => {
    heatRef.current = heat
  }, [heat])

  useEffect(() => {
    const container = sceneRef.current
    if (!container) return
    let cancelled = false
    let relief: Relief | null = null
    const fail = () => {
      if (!cancelled) setState('panne')
    }
    const start = async () => {
      const [{ createRelief }] = await Promise.all([
        import('@/lib/board3d/relief'),
        document.fonts.ready,
      ])
      if (cancelled) return
      relief = createRelief({
        container,
        onAim: (dart, x, y) => {
          const tip = tipRef.current
          if (!tip) return
          tip.hidden = dart === null
          if (!dart) return
          const { hits, onTarget } = heatRef.current
          const count = hits.get(heatKey(dart.sector, dart.mult)) ?? 0
          const share = onTarget > 0 ? Math.round((count / onTarget) * 100) : 0
          tip.textContent = `${dartLabel(dart)} : ${plural(count, 'impact')}${count > 0 ? ` (${share} %)` : ''}`
          // L'étiquette reste dans le cadre.
          const half = tip.offsetWidth / 2 + 4
          const at = Math.min(Math.max(x, half), container.clientWidth - half)
          tip.style.transform = `translate(${at}px, ${Math.max(y - 44, 4)}px) translateX(-50%)`
        },
        onLost: fail,
      })
      reliefRef.current = relief
      setState('prete')
    }
    void start().catch(fail)
    return () => {
      cancelled = true
      relief?.dispose()
      reliefRef.current = null
    }
  }, [])

  const shown = impacts.length > 0 ? view : 'relief'
  useEffect(() => {
    if (state !== 'prete') return
    reliefRef.current?.setHeat(heat)
    reliefRef.current?.setImpacts(impacts)
    reliefRef.current?.setView(shown)
  }, [state, heat, impacts, shown])

  if (state === 'panne') return <DartHeatmap darts={darts} />

  return (
    <figure className="impacts">
      {impacts.length > 0 && (
        <div className="chips impacts__views" role="radiogroup" aria-label="Affichage de la cible">
          {(
            [
              ['relief', 'En relief'],
              ['impacts', 'Point par point'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={shown === id}
              className={shown === id ? 'chip chip--on' : 'chip'}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div
        ref={sceneRef}
        className="impacts__scene"
        role="img"
        aria-label={`Répartition de ${plural(heat.onTarget, 'fléchette')} sur la cible`}
      >
        <p ref={tipRef} className="impacts__tip" hidden />
        {state === 'charge' && <p className="impacts__loading">La cible se prépare…</p>}
      </div>
      {shown === 'relief' ? (
        <div className="heatmap__legend" aria-hidden="true">
          <span>0</span>
          <span className="heatmap__steps">
            {Array.from({ length: HEAT_LEVELS }, (_, i) => (
              <span key={i} className={`heatmap__step heatmap__seg--l${i + 1}`} />
            ))}
          </span>
          <span>{plural(heat.max, 'impact')}</span>
        </div>
      ) : (
        <p className="impacts__key">
          <span className="impacts__dot impacts__dot--strong">Triples et centre</span>
          <span className="impacts__dot">Autres segments</span>
          <span className="impacts__dot impacts__dot--miss">Hors des points</span>
        </p>
      )}
      <figcaption className="chart__caption">
        <span>
          {shown === 'relief'
            ? `${plural(heat.onTarget, 'fléchette')} sur la cible`
            : `${plural(impacts.length, 'impact')} au point exact`}
        </span>
        <span>
          {shown === 'relief'
            ? plural(heat.misses, 'raté')
            : 'Seules les fléchettes saisies sur la cible 3D'}
        </span>
      </figcaption>
    </figure>
  )
}
