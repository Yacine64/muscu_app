import { describe, expect, it } from 'vitest'
import { chronoStatus } from './stopwatch'

describe('chronomètre des exercices en secondes', () => {
  const c = { startedAt: 0, targetSec: 45 }
  it('décompte jusqu’à la durée cible', () => {
    expect(chronoStatus(c, 0)).toEqual({ elapsed: 0, remaining: 45, over: 0, reached: false })
    expect(chronoStatus(c, 30_400)).toEqual({ elapsed: 30, remaining: 15, over: 0, reached: false })
  })
  it('atteint la cible puis continue de compter au-delà', () => {
    expect(chronoStatus(c, 45_000)).toMatchObject({ elapsed: 45, remaining: 0, reached: true })
    expect(chronoStatus(c, 52_900)).toMatchObject({ elapsed: 52, over: 7, reached: true })
  })
  it('arrêt avant la cible : durée réellement tenue', () => {
    expect(chronoStatus(c, 38_000).elapsed).toBe(38)
  })
})
