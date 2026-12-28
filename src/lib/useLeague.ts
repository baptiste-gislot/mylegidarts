'use client'

import type { DartSkin } from './dartSkins'
import { countGames, fetchAll, unwrap } from './fetchAll'
import type { SessionFletanque } from './fletanque'
import type { TurnGameId } from './gameCatalog'
import type { SessionPowers } from './powers'
import type { Gear } from './rewards'
import type { Dart } from './scoring'
import { removeSignatureFile, uploadSignature } from './signatures'
import { supabase } from './supabaseClient'
import { BlockingError } from './sync/liveQuery'
import { useLiveQuery } from './sync/useLiveQuery'
import type { Punchline } from './trashTalk'

const SNAPSHOT_KEY = 'mylegidarts-cache-v5'

/** Version de schéma attendue en base (table schema_version). */
export const EXPECTED_SCHEMA_VERSION = 12

const OUTDATED_MESSAGE =
  'La base de données n’est pas à jour : exécutez les fichiers de supabase/migrations/ dans le SQL Editor de Supabase.'

export type GameMode = 'volees' | '301' | 'fletanque' | TurnGameId

/** La rencontre de tournoi à laquelle une partie est rattachée. */
export interface TournamentLink {
  id: string
  slot: string
}

export interface PlayerRow {
  id: string
  name: string
  nickname: string | null
  /** Chemin du MP3 de signature dans le bucket storage « signatures ». */
  signature_path: string | null
  /** « MM-JJ », sans l'année. Absent tant que la migration v13 n'est pas passée. */
  birthday?: string | null
  /** Ses fléchettes (voir dartSkins.ts). Absent tant que la migration v14 n'est pas passée. */
  dart?: unknown
  /** Sa panoplie (voir rewards.ts). Absente, comme les deux suivantes, sans la migration v16. */
  gear?: unknown
  /** Les récompenses déjà remises. */
  rewards?: unknown
  /** Le jour où il a réuni toute la collection. */
  legend_at?: string | null
  created_at: string
}

/** Ligne complète de la table sessions (darts inclus) — chargée à la demande. */
export interface SessionRow {
  id: string
  player_id: string
  match_id: string | null
  darts: Dart[]
  total: number
  mode: GameMode
  won: boolean | null
  powers: SessionPowers | null
  /** Null hors flétanque. En flétanque, `total` porte le score de l'équipe. */
  fletanque: SessionFletanque | null
  created_at: string
}

/** Ligne de la vue session_stats : la session sans le détail des fléchettes. */
export interface SessionStatRow {
  id: string
  player_id: string
  match_id: string | null
  total: number
  created_at: string
  best_volley: number
  count_180: number
  mode: GameMode
  won: boolean | null
  powers: SessionPowers | null
  fletanque: SessionFletanque | null
}

/** Ligne de la vue duel_stats : bilan face-à-face entre deux joueurs. */
export interface DuelStatRow {
  player_id: string
  opponent_id: string
  played: number
  wins: number
  losses: number
}

/** Ligne de la vue player_month_stats (month au format 'YYYY-MM', Europe/Paris). */
export interface PlayerMonthStats {
  player_id: string
  month: string
  sessions_count: number
  best_total: number
  worst_total: number
  sum_total: number
  best_volley: number
  count_180: number
}

/** Ligne de la table punchlines : une punchline maison et son seuil. */
export interface PunchlineRow extends Punchline {
  id: string
  created_at: string
}

/** Clé 'YYYY-MM' d'une date, pour comparer avec player_month_stats.month. */
export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Ce qu'une partie remet à un joueur : toutes ses récompenses, les anciennes comprises. */
export interface Award {
  playerId: string
  rewards: string[]
  /** Vrai quand il vient de réunir toute la collection. */
  legend: boolean
}

export interface LeagueData {
  players: PlayerRow[]
  stats: PlayerMonthStats[]
  /** Parties jouées par joueur, tous jeux confondus (id du joueur → nombre). */
  gameCounts: Record<string, number>
  punchlines: PunchlineRow[]
  loading: boolean
  error: string | null
  configured: boolean
  addPlayer: (name: string) => Promise<string | null>
  removePlayer: (playerId: string, code: string) => Promise<string | null>
  setNickname: (playerId: string, nickname: string) => Promise<string | null>
  setSignature: (playerId: string, file: File | null) => Promise<string | null>
  /** Enregistre (« MM-JJ ») ou efface (null) l'anniversaire d'un joueur. */
  setBirthday: (playerId: string, birthday: string | null) => Promise<string | null>
  /** Enregistre les fléchettes d'un joueur ; null lui rend celles de série. */
  setDart: (playerId: string, dart: DartSkin | null) => Promise<string | null>
  /** Enregistre ce que porte un joueur. */
  setGear: (playerId: string, gear: Gear) => Promise<string | null>
  /** Note les récompenses remises à chacun, et l'entrée au mur des légendes. */
  award: (awards: Award[]) => Promise<string | null>
  addPunchline: (punchline: Punchline) => Promise<string | null>
  updatePunchline: (id: string, text: string, threshold: number) => Promise<string | null>
  removePunchline: (id: string) => Promise<string | null>
  saveSessions: (
    entries: {
      playerId: string
      darts: Dart[]
      total: number
      won?: boolean | null
      powers?: SessionPowers | null
      fletanque?: SessionFletanque | null
    }[],
    matchId?: string | null,
    mode?: GameMode,
    tournament?: TournamentLink | null,
  ) => Promise<string | null>
  removeMatch: (sessionIds: string[], code: string) => Promise<string | null>
}

function deleteErrorMessage(message: string): string {
  return message.includes('code invalide') ? 'Code de suppression incorrect.' : message
}

/** Ce que toute l'app partage, lu d'un bloc. */
type League = Pick<LeagueData, 'players' | 'stats' | 'gameCounts' | 'punchlines'>

/** Codes d'une table absente, selon que PostgREST ou Postgres s'en aperçoit. */
const MISSING_TABLE = ['PGRST205', '42P01']

async function loadLeague(): Promise<League> {
  const client = supabase!
  const [players, stats, sessions, punchlines, schema] = await Promise.all([
    client.from('players').select('*').order('name'),
    client.from('player_month_stats').select('*'),
    fetchAll<{ player_id: string }>((from, to) =>
      client.from('sessions').select('player_id').order('id').range(from, to),
    ),
    client.from('punchlines').select('*').order('created_at'),
    client.from('schema_version').select('version').eq('id', 1).maybeSingle(),
  ])
  // Garde-fou : base pas migrée → message clair plutôt qu'erreurs cryptiques.
  // Une panne de réseau, elle, reste une erreur ordinaire.
  const unversioned = schema.error !== null && MISSING_TABLE.includes(schema.error.code)
  if (!unversioned) unwrap(schema)
  if ((schema.data?.version ?? 0) < EXPECTED_SCHEMA_VERSION)
    throw new BlockingError(OUTDATED_MESSAGE)
  return {
    players: unwrap(players) as PlayerRow[],
    stats: unwrap(stats) as PlayerMonthStats[],
    gameCounts: countGames(unwrap(sessions)),
    punchlines: unwrap(punchlines) as PunchlineRow[],
  }
}

/** Dernier instantané de la ligue, pour un affichage immédiat au lancement. */
const snapshotCache = {
  read(): League | null {
    try {
      const cached = JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? 'null') as League | null
      return cached &&
        Array.isArray(cached.players) &&
        Array.isArray(cached.stats) &&
        Array.isArray(cached.punchlines)
        ? { ...cached, gameCounts: cached.gameCounts ?? {} }
        : null
    } catch {
      return null // instantané corrompu : on attend simplement le réseau
    }
  },
  write(league: League) {
    try {
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(league))
    } catch {
      // stockage plein : tant pis pour le cache, l'app fonctionne sans
    }
  },
}

const NO_LEAGUE: League = { players: [], stats: [], gameCounts: {}, punchlines: [] }

/**
 * Données partagées de la ligue : joueurs + agrégats par joueur/mois.
 * Le détail des sessions (fléchettes) n'est jamais chargé ici — les pages
 * qui en ont besoin (historique, profil, partie) le chargent à la demande
 * via les hooks de useSessions.ts.
 */
export function useLeague(): LeagueData {
  const {
    data,
    error,
    reload: refetch,
  } = useLiveQuery('ligue', {
    tables: ['players', 'sessions', 'punchlines'],
    load: loadLeague,
    cache: snapshotCache,
  })
  const loading = supabase !== null && data === null && error === null
  const league = data ?? NO_LEAGUE

  async function addPlayer(name: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const trimmed = name.trim()
    if (!trimmed) return 'Le nom est vide.'
    const { error: err } = await supabase.from('players').insert({ name: trimmed })
    if (err) {
      return err.code === '23505' ? 'Ce nom est déjà pris. Choisissez-en un autre.' : err.message
    }
    await refetch()
    return null
  }

  async function removePlayer(playerId: string, code: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const signaturePath = league.players.find((p) => p.id === playerId)?.signature_path ?? null
    const { error: err } = await supabase.rpc('delete_player', { pid: playerId, code })
    if (err) return deleteErrorMessage(err.message)
    // Le joueur parti, sa signature sonore n'a plus de raison d'encombrer le bucket.
    if (signaturePath !== null) removeSignatureFile(signaturePath)
    await refetch()
    return null
  }

  async function setNickname(playerId: string, nickname: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase
      .from('players')
      .update({ nickname: nickname.trim() || null })
      .eq('id', playerId)
    if (err) return err.message
    await refetch()
    return null
  }

  async function setBirthday(playerId: string, birthday: string | null): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.from('players').update({ birthday }).eq('id', playerId)
    if (err) return err.message
    await refetch()
    return null
  }

  async function setDart(playerId: string, dart: DartSkin | null): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.from('players').update({ dart }).eq('id', playerId)
    if (err) return err.message
    await refetch()
    return null
  }

  async function setGear(playerId: string, gear: Gear): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.from('players').update({ gear }).eq('id', playerId)
    if (err) return err.message
    await refetch()
    return null
  }

  async function award(awards: Award[]): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const client = supabase
    const legend_at = new Date().toISOString()
    const results = await Promise.all(
      awards.map(({ playerId, rewards, legend }) =>
        client
          .from('players')
          .update(legend ? { rewards, legend_at } : { rewards })
          .eq('id', playerId),
      ),
    )
    await refetch()
    return results.find(({ error: err }) => err)?.error?.message ?? null
  }

  /** Dépose (file) ou retire (null) la signature sonore d'un joueur. */
  async function setSignature(playerId: string, file: File | null): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const previous = league.players.find((p) => p.id === playerId)?.signature_path ?? null
    let path: string | null = null
    if (file !== null) {
      const uploaded = await uploadSignature(playerId, file)
      if ('error' in uploaded) return uploaded.error
      path = uploaded.path
    }
    const { error: err } = await supabase
      .from('players')
      .update({ signature_path: path })
      .eq('id', playerId)
    if (err) {
      if (path !== null) removeSignatureFile(path) // ne pas laisser un fichier orphelin
      return err.message
    }
    if (previous !== null && previous !== path) removeSignatureFile(previous)
    await refetch()
    return null
  }

  function punchlineIssue(text: string, threshold: number): string | null {
    if (!text) return 'La punchline est vide.'
    if (text.length > 200) return 'Punchline trop longue (200 caractères max).'
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 180) {
      return 'Le seuil doit être un nombre entier entre 0 et 180.'
    }
    return null
  }

  async function addPunchline({ kind, text, threshold }: Punchline): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const trimmed = text.trim()
    const issue = punchlineIssue(trimmed, threshold)
    if (issue) return issue
    const { error: err } = await supabase
      .from('punchlines')
      .insert({ kind, text: trimmed, threshold })
    if (err) return err.message
    await refetch()
    return null
  }

  async function updatePunchline(
    id: string,
    text: string,
    threshold: number,
  ): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const trimmed = text.trim()
    const issue = punchlineIssue(trimmed, threshold)
    if (issue) return issue
    const { error: err } = await supabase
      .from('punchlines')
      .update({ text: trimmed, threshold })
      .eq('id', id)
    if (err) return err.message
    await refetch()
    return null
  }

  async function removePunchline(id: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.from('punchlines').delete().eq('id', id)
    if (err) return err.message
    await refetch()
    return null
  }

  async function saveSessions(
    entries: {
      playerId: string
      darts: Dart[]
      total: number
      won?: boolean | null
      powers?: SessionPowers | null
      fletanque?: SessionFletanque | null
    }[],
    matchId: string | null = null,
    mode: GameMode = 'volees',
    tournament: TournamentLink | null = null,
  ): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const rows = entries.map((e) => ({
      player_id: e.playerId,
      match_id: matchId,
      darts: e.darts,
      total: e.total,
      mode,
      won: e.won ?? null,
      powers: e.powers ?? null,
      fletanque: e.fletanque ?? null,
      tournament_id: tournament?.id ?? null,
      tournament_slot: tournament?.slot ?? null,
    }))
    const { error: err } = await supabase.from('sessions').insert(rows)
    if (err) return err.message
    await refetch()
    return null
  }

  async function removeMatch(sessionIds: string[], code: string): Promise<string | null> {
    if (!supabase) return 'Supabase n’est pas configuré.'
    const { error: err } = await supabase.rpc('delete_sessions', { ids: sessionIds, code })
    if (err) return deleteErrorMessage(err.message)
    await refetch()
    return null
  }

  return {
    ...league,
    loading,
    error,
    configured: supabase !== null,
    addPlayer,
    removePlayer,
    setNickname,
    setSignature,
    setBirthday,
    setDart,
    setGear,
    award,
    addPunchline,
    updatePunchline,
    removePunchline,
    saveSessions,
    removeMatch,
  }
}
