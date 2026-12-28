'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { BenchLine, Level, Stage } from '@/lib/board3d/stage'
import { stockSkin } from '@/lib/dartSkins'
import type { FrameReport } from '@/lib/frameStats'
import type { Impact } from '@/lib/realBoard'
import { BOARDS, type BoardId, IMPACTS, type ImpactId } from '@/lib/rewards'
import { DARTS_PER_VOLLEY, dartLabel, dartValue, PERFECT_VOLLEY, sessionTotal } from '@/lib/scoring'
import { thock } from '@/lib/sound'
import './cible-3d.css'

const LEVELS: { id: Level; label: string }[] = [
  { id: 'complet', label: 'Complet' },
  { id: 'allégé', label: 'Allégé' },
  { id: 'minimal', label: 'Minimal' },
]
const SKIN = stockSkin(0)
/** Sans carte graphique, Chromium calcule la 3D au processeur : inutilisable en partie. */
const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i

type Status = 'chargement' | 'prête' | 'indisponible'

/** Un lancer de la volée : un impact sur la cible, ou null pour un raté au mur. */
type Throw = Impact | null

/**
 * Prototype de la cible 3D : une page de test, hors navigation, qui n'écrit
 * rien en base. Elle sert à juger la saisie à la souris et à mesurer la
 * fluidité sur le kiosque avant de toucher aux vraies parties.
 */
export default function Cible3DPage() {
  const plateauRef = useRef<HTMLDivElement>(null)
  const regionRef = useRef<HTMLDivElement>(null)
  const aimRef = useRef<HTMLParagraphElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const throwsRef = useRef<Throw[]>([])

  const [status, setStatus] = useState<Status>('chargement')
  const [throws, setThrows] = useState<Throw[]>([])
  const [level, setLevel] = useState<Level>('complet')
  const [board, setBoard] = useState<BoardId | null>(null)
  const [replaying, setReplaying] = useState(false)
  const [fps, setFps] = useState(0)
  const [benchLevel, setBenchLevel] = useState<Level | null>(null)
  const [report, setReport] = useState<BenchLine[] | 'interrompu' | null>(null)
  const [machine, setMachine] = useState({ gpu: '', resolution: '' })

  const impactRef = useRef<ImpactId | null>(null)

  function record(next: Throw[]) {
    throwsRef.current = next
    setThrows(next)
    stageRef.current?.show(
      next.flatMap((entry) => entry ?? []),
      { skin: SKIN, impact: impactRef.current },
    )
  }

  /** Ajoute un lancer ; une volée pleine se retire de la cible au lancer suivant. */
  function addThrow(entry: Throw) {
    const full = throwsRef.current.length === DARTS_PER_VOLLEY
    if (full) stageRef.current?.show([], { skin: SKIN })
    if (!entry) thock('miss')
    record([...(full ? [] : throwsRef.current), entry])
  }

  function undo() {
    record(throwsRef.current.slice(0, -1))
  }

  const addThrowRef = useRef(addThrow)
  useEffect(() => {
    addThrowRef.current = addThrow
  })

  useEffect(() => {
    const container = plateauRef.current
    const region = regionRef.current
    if (!container || !region) return
    let cancelled = false
    let stage: Stage | null = null
    let encore: ReturnType<typeof setTimeout>

    const start = async () => {
      const [{ createStage }] = await Promise.all([
        import('@/lib/board3d/stage'),
        // Les numéros de la cible sont peints dans la fonte d'affichage.
        document.fonts.ready,
      ])
      if (cancelled) return
      try {
        stage = createStage({
          container,
          region,
          onAim: (dart, x, y) => {
            const label = aimRef.current
            if (!label) return
            label.hidden = dart === null
            if (!dart) return
            label.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`
            label.textContent =
              dart.sector === 0 ? 'Raté' : `${dartLabel(dart)} · ${dartValue(dart)} pts`
          },
          onPick: (impact) => addThrowRef.current(impact),
          onHit: (dart) => {
            thock(
              dart.sector === 0
                ? 'miss'
                : dart.sector === 25 && dart.mult === 2
                  ? 'bull'
                  : 'normal',
            )
            const volley = throwsRef.current.flatMap((entry) => entry ?? [])
            if (sessionTotal(volley) === PERFECT_VOLLEY && !replayed) {
              replayed = true
              encore = setTimeout(() => stage?.replay(), 500)
            } else if (volley.length < DARTS_PER_VOLLEY) replayed = false
          },
          onReplay: setReplaying,
          onLost: () => setStatus('indisponible'),
        })
      } catch {
        setStatus('indisponible')
        return
      }
      stageRef.current = stage
      setMachine({ gpu: stage.gpu, resolution: stage.resolution() })
      setStatus('prête')
    }
    // Le ralenti d'un 180 replante sa dernière fléchette : une seule fois par volée.
    let replayed = false
    void start().catch(() => setStatus('indisponible'))

    const meter = setInterval(() => setFps(stage?.fps() ?? 0), 500)
    return () => {
      cancelled = true
      clearInterval(meter)
      clearTimeout(encore)
      stage?.dispose()
      stageRef.current = null
    }
  }, [])

  function chooseLevel(next: Level) {
    setLevel(next)
    stageRef.current?.setLevel(next)
  }

  /** Passe la main à un joueur qui porte cette cible, comme en partie. */
  async function chooseBoard(next: BoardId | null) {
    setBoard(next)
    record([])
    if (next) await stageRef.current?.prepare([{ board: next }])
    stageRef.current?.handOver({ skin: SKIN, board: next, impact: null })
  }

  async function runBench() {
    const stage = stageRef.current
    if (!stage) return
    setReport(null)
    record([])
    const lines = await stage.bench(setBenchLevel)
    if (stageRef.current !== stage) return
    setBenchLevel(null)
    setMachine({ gpu: stage.gpu, resolution: stage.resolution() })
    setReport(lines ?? 'interrompu')
  }

  const total = sessionTotal(throws.flatMap((entry) => entry ?? []))
  const busy = benchLevel !== null
  const ready = status === 'prête'
  const software = SOFTWARE_GPU.test(machine.gpu)

  return (
    <div className="plateau">
      <div ref={plateauRef} className="plateau__scene" />
      <div ref={regionRef} className="plateau__region" />
      <p ref={aimRef} className="plateau__aim" hidden />

      {status === 'chargement' && <p className="plateau__notice">Le plateau s’allume…</p>}
      {status === 'indisponible' && (
        <div className="plateau__notice">
          <p className="plateau__notice-title">La 3D ne démarre pas sur ce poste</p>
          <p>
            Vérifiez l’accélération matérielle dans <code>chrome://gpu</code>. En partie, la saisie
            passerait au pavé.
          </p>
        </div>
      )}

      <header className="plateau__top">
        <div>
          <h2 className="plateau__title">Cible 3D</h2>
          <p className="plateau__sub">Page de test, rien n’est enregistré</p>
        </div>
        <div className="plateau__tools">
          <output className="plateau__fps" aria-label="Images par seconde">
            <strong>{fps}</strong> img/s
          </output>
          <fieldset className="plateau__levels" disabled={!ready || busy}>
            <legend>Décor</legend>
            {LEVELS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={(benchLevel ?? level) === id}
                onClick={() => chooseLevel(id)}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <label className="plateau__pick">
            Cible
            <select
              value={board ?? ''}
              disabled={!ready || busy}
              onChange={(e) =>
                void chooseBoard(BOARDS.find(({ id }) => id === e.target.value)?.id ?? null)
              }
            >
              <option value="">Plateau</option>
              {BOARDS.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="plateau__pick">
            Impact
            <select
              disabled={!ready || busy}
              onChange={(e) => {
                const impact = IMPACTS.find(({ id }) => id === e.target.value)?.id ?? null
                impactRef.current = impact
                void stageRef.current?.prepare([{ impact }])
              }}
            >
              <option value="">Sans effet</option>
              {IMPACTS.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Link href="/" className="plateau__quit">
            Quitter
          </Link>
        </div>
      </header>

      <footer className={`plateau__bar${replaying || busy ? ' plateau__bar--away' : ''}`}>
        <div className="plateau__side">
          <button type="button" disabled={!ready || busy} onClick={() => addThrow(null)}>
            Raté
          </button>
          <button type="button" disabled={!ready || busy || throws.length === 0} onClick={undo}>
            Annuler
          </button>
        </div>
        <div className="plateau__score">
          <ol className="plateau__slots">
            {Array.from({ length: DARTS_PER_VOLLEY }, (_, i) => {
              const entry = throws[i]
              return (
                <li key={i} className={entry === undefined ? undefined : 'plateau__slot--on'}>
                  {entry === undefined ? i + 1 : entry ? dartLabel(entry) : '✕'}
                </li>
              )
            })}
          </ol>
          <p className="plateau__total" aria-live="polite">
            {total}
          </p>
        </div>
        <div className="plateau__side plateau__side--end">
          <button
            type="button"
            disabled={!ready || busy || !throws.at(-1)}
            onClick={() => stageRef.current?.replay()}
          >
            Voir le ralenti
          </button>
          <button
            type="button"
            className="plateau__go"
            disabled={!ready || busy}
            onClick={() => void runBench()}
          >
            Tester la fluidité
          </button>
        </div>
      </footer>

      {replaying && <p className="plateau__live">Ralenti · cliquez pour couper</p>}
      {benchLevel && (
        <p className="plateau__live">
          Test en cours, décor {benchLevel} · ne touchez à rien pendant 40 secondes
        </p>
      )}

      {report && (
        <section className="plateau__report" aria-label="Résultat du test">
          <h3>{report === 'interrompu' ? 'Test interrompu' : verdict(report, software)}</h3>
          {report === 'interrompu' ? (
            <p>La page a été masquée pendant la mesure. Gardez-la au premier plan et relancez.</p>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Décor</th>
                    <th scope="col">Saisie</th>
                    <th scope="col">Ralenti</th>
                    <th scope="col">Changement</th>
                  </tr>
                </thead>
                <tbody>
                  {report.map((line) => (
                    <tr key={line.level}>
                      <th scope="row">{line.level}</th>
                      <td>
                        <Measure value={line.aiming} />
                      </td>
                      <td>
                        <Measure value={line.replay} />
                      </td>
                      <td>
                        <Measure value={line.change} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="plateau__machine">
                {machine.gpu}
                <br />
                {machine.resolution} pixels
              </p>
            </>
          )}
          <button type="button" onClick={() => setReport(null)}>
            Fermer
          </button>
        </section>
      )}
    </div>
  )
}

function Measure({ value }: { value: FrameReport | null }) {
  if (!value) return <span className="plateau__none">pas de mesure</span>
  return (
    <span className={`plateau__measure plateau__measure--${value.smoothness}`}>
      <strong>{value.fps}</strong> img/s, {value.smoothness}
      <small>
        au pire {value.lowFps} · {Math.round(value.slowShare * 100)} % d’images en retard
      </small>
    </span>
  )
}

/** La conclusion en une phrase : le décor le plus riche qui reste fluide. */
function verdict(lines: BenchLine[], software: boolean): string {
  if (software) return 'Pas de carte graphique active : la 3D est calculée au processeur'
  const best = lines.find(
    (line) =>
      line.aiming?.smoothness === 'fluide' &&
      line.replay?.smoothness === 'fluide' &&
      line.change?.smoothness === 'fluide',
  )
  if (best) return `Fluide avec le décor ${best.level}`
  const playable = lines.find((line) => line.aiming?.smoothness === 'fluide')
  if (playable)
    return `Saisie fluide en décor ${playable.level}, ralentis et changements de cible à alléger`
  return 'Pas assez fluide sur ce poste'
}
