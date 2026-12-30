/** « Aloïs » → « alois » : le nom de la ligue, sans accents ni casse. */
export const playerKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
