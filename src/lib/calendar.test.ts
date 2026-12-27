import { describe, expect, it } from 'vitest'
import { birthdayLabel, isBirthday, moodOf, parseBirthday } from './calendar'

const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour)

describe('moodOf', () => {
  it('habille le plateau aux bonnes dates', () => {
    expect(moodOf(at(2026, 12, 25))).toBe('noel')
    expect(moodOf(at(2026, 12, 27))).toBeNull()
    expect(moodOf(at(2026, 10, 31))).toBe('halloween')
    expect(moodOf(at(2027, 4, 1))).toBe('poisson')
    expect(moodOf(at(2026, 11, 13))).toBe('vendredi-13')
  })

  it('attend 17 h le vendredi', () => {
    expect(moodOf(at(2026, 11, 20, 16))).toBeNull()
    expect(moodOf(at(2026, 11, 20, 17))).toBe('vendredi-soir')
    expect(moodOf(at(2026, 11, 19, 18))).toBeNull()
  })
})

describe('anniversaires', () => {
  it('lit un jour et un mois, et refuse les dates impossibles', () => {
    expect(parseBirthday('27/12')).toBe('12-27')
    expect(parseBirthday(' 3-4 ')).toBe('04-03')
    expect(parseBirthday('31/02')).toBeNull()
    expect(parseBirthday('12/27')).toBeNull()
    expect(parseBirthday('27/12/1990')).toBeNull()
    expect(birthdayLabel('12-27')).toBe('27/12')
  })

  it('fête le jour même, et le 28 février les années ordinaires', () => {
    expect(isBirthday('12-27', at(2026, 12, 27))).toBe(true)
    expect(isBirthday('12-27', at(2026, 12, 28))).toBe(false)
    expect(isBirthday('02-29', at(2027, 2, 28))).toBe(true)
    expect(isBirthday('02-29', at(2028, 2, 28))).toBe(false)
    expect(isBirthday(null, at(2026, 12, 27))).toBe(false)
  })
})
