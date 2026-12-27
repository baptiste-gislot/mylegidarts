// Les jours où le plateau s'habille, et les anniversaires.

export type Mood = 'noel' | 'halloween' | 'poisson' | 'vendredi-13' | 'vendredi-soir'

/** L'habillage du moment, à l'heure du poste ; null un jour ordinaire. */
export function moodOf(now: Date): Mood | null {
  const month = now.getMonth() + 1
  const day = now.getDate()
  if (month === 12 && day >= 18 && day <= 26) return 'noel'
  if (month === 10 && day >= 25) return 'halloween'
  if (month === 4 && day === 1) return 'poisson'
  if (now.getDay() !== 5) return null
  if (day === 13) return 'vendredi-13'
  return now.getHours() >= 17 ? 'vendredi-soir' : null
}

/** Ce que l'annonceur glisse avant le coup d'envoi. */
export const MOOD_GREETING: Record<Mood, string> = {
  noel: 'Joyeux Noël !',
  halloween: 'Bouh !',
  poisson: 'Attention, la cible sent le poisson.',
  'vendredi-13': 'Vendredi 13. Bonne chance.',
  'vendredi-soir': 'C’est vendredi soir !',
}

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** « 27/12 », « 27-12 » ou « 27 12 » → « 12-27 », comme en base ; null si ce jour n'existe pas. */
export function parseBirthday(text: string): string | null {
  const match = text.trim().match(/^(\d{1,2})[\s/.-](\d{1,2})$/)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > DAYS[month - 1]) return null
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** « 12-27 » → « 27/12 ». */
export const birthdayLabel = (birthday: string) => birthday.split('-').reverse().join('/')

/** Né un 29 février, on le fête le 28 les années ordinaires. */
export function isBirthday(birthday: string | null | undefined, now: Date): boolean {
  if (!birthday) return false
  const [month, day] = birthday.split('-').map(Number)
  const lastDay = new Date(now.getFullYear(), month, 0).getDate()
  return now.getMonth() + 1 === month && now.getDate() === Math.min(day, lastDay)
}
