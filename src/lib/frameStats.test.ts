import { describe, expect, it } from 'vitest'
import { frameReport } from './frameStats'

const frames = (count: number, ms: number) => Array.from({ length: count }, () => ms)

describe('frameReport', () => {
  it('juge fluide un 60 images/s régulier', () => {
    expect(frameReport(frames(200, 16.7))).toEqual({
      fps: 60,
      lowFps: 60,
      slowShare: 0,
      smoothness: 'fluide',
    })
  })

  it('tolère quelques à-coups isolés', () => {
    expect(frameReport([...frames(197, 16.7), ...frames(3, 60)])?.smoothness).toBe('fluide')
  })

  it('ne juge pas fluide une bonne médiane percée d’à-coups', () => {
    const report = frameReport([...frames(170, 16.7), ...frames(30, 50)])
    expect(report?.fps).toBe(60)
    expect(report?.lowFps).toBe(20)
    expect(report?.smoothness).toBe('juste')
  })

  it('juge saccadé un 30 images/s', () => {
    expect(frameReport(frames(100, 33.3))?.smoothness).toBe('saccadé')
  })

  it('refuse de conclure sur trop peu d’images', () => {
    expect(frameReport(frames(10, 16.7))).toBeNull()
  })
})
