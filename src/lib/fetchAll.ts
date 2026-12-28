/** Taille de page : Supabase plafonne une réponse à 1000 lignes par défaut. */
const PAGE_SIZE = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/**
 * Lit toutes les lignes d'une requête, page par page, pour ne jamais
 * tronquer en silence au plafond de lignes de Supabase. La requête doit
 * avoir un ordre stable pour que les pages ne se chevauchent pas.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => Page<T>,
): Promise<{ data: T[]; error: string | null }> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: all, error: error.message }
    const rows = data ?? []
    all.push(...rows)
    if (rows.length < PAGE_SIZE) return { data: all, error: null }
  }
}

/** Rend les données d'une réponse Supabase, ou lève son erreur. */
export function unwrap<T>({
  data,
  error,
}: {
  data: T | null
  error: { message: string } | string | null
}): T {
  if (error) throw new Error(typeof error === 'string' ? error : error.message)
  return data as T
}

/** Nombre de parties par joueur, tous jeux confondus : une session = une partie. */
export function countGames(rows: { player_id: string }[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const row of rows) counts[row.player_id] = (counts[row.player_id] ?? 0) + 1
  return counts
}
