import { describe, expect, it } from 'vitest'
import { spokenCheckout, suggestCheckout } from './checkout'
import { type Dart, dartLabel, dartValue } from './scoring'

const labels = (combo: Dart[] | null) => combo?.map(dartLabel) ?? null

describe('suggestCheckout', () => {
  it('finit en une fléchette dès que possible, en simple de préférence', () => {
    expect(labels(suggestCheckout(20))).toEqual(['S20'])
    expect(labels(suggestCheckout(25))).toEqual(['25'])
    expect(labels(suggestCheckout(60))).toEqual(['T20'])
    expect(labels(suggestCheckout(50))).toEqual(['BULL'])
  })

  it('vise le triple 20 avant de compléter', () => {
    expect(labels(suggestCheckout(70))).toEqual(['T20', 'S10'])
    expect(labels(suggestCheckout(180))).toEqual(['T20', 'T20', 'T20'])
    expect(labels(suggestCheckout(121))).toEqual(['T20', 'T20', 'S1'])
  })

  it('tient compte des fléchettes qui restent dans la volée', () => {
    expect(suggestCheckout(70, 1)).toBeNull()
    expect(labels(suggestCheckout(15, 1))).toEqual(['S15'])
  })

  it('ne propose rien au-delà de 180 ou sans points à faire', () => {
    expect(suggestCheckout(181)).toBeNull()
    expect(suggestCheckout(0)).toBeNull()
  })

  it('trouve un finish exact pour chaque score faisable de 1 à 180', () => {
    // Scores qu'aucune volée de trois fléchettes ne peut faire.
    const impossible = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179])
    for (let remaining = 1; remaining <= 180; remaining++) {
      const combo = suggestCheckout(remaining)
      if (impossible.has(remaining)) {
        expect(combo, `pas de finish pour ${remaining}`).toBeNull()
        continue
      }
      expect(combo, `finish pour ${remaining}`).not.toBeNull()
      expect(combo!.reduce((sum, d) => sum + dartValue(d), 0)).toBe(remaining)
    }
  })
})

describe('spokenCheckout', () => {
  it('se dit comme à la télé', () => {
    expect(spokenCheckout(70)).toBe('Il reste 70 : triple 20, 10.')
    expect(spokenCheckout(200)).toBeNull()
  })
})
