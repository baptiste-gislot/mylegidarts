import { describe, expect, it } from 'vitest'
import { type Badge, computeBadges } from './badges'
import { METALS, medalOf, metalOf, RARER } from './medals'

const badges = computeBadges([], [])
const find = (id: string) => badges.find((badge) => badge.id === id) as Badge

describe('metalOf', () => {
  it('ne range que des trophées qui existent, une seule fois chacun', () => {
    const ranked = Object.values(RARER).flat()
    expect(new Set(ranked).size).toBe(ranked.length)
    for (const id of ranked) expect(find(id), id).toBeDefined()
  })

  it('donne le bronze aux courants, le platine au 180 et la nuit aux secrets', () => {
    expect(metalOf(find('bull'))).toBe('bronze')
    expect(metalOf(find('total-300'))).toBe('argent')
    expect(metalOf(find('big'))).toBe('or')
    expect(metalOf(find('180'))).toBe('platine')
    expect(metalOf(find('secret-42'))).toBe('nuit')
    expect(METALS.platine.rank).toBeGreaterThan(METALS.or.rank)
  })
})

describe('medalOf', () => {
  it('donne une médaille différente à chaque trophée gagné', () => {
    const looks = badges.map((badge) => medalOf({ ...badge, earned: true }))
    expect(new Set(looks.map((look) => look.key)).size).toBe(badges.length)
    expect(new Set(looks.map((look) => look.icon)).size).toBe(badges.length)
  })

  it('ne trahit rien d’un secret à gagner', () => {
    const secret = find('secret-42')
    const look = medalOf(secret)
    expect(JSON.stringify(look)).not.toContain(secret.label)
    expect(JSON.stringify(look)).not.toContain(secret.icon)
    expect(look.key).toBe(medalOf(find('secret-69')).key)
    expect(medalOf({ ...secret, earned: true }).label).toBe(secret.label)
  })
})
