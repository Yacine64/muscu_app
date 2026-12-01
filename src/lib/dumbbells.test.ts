import { describe, expect, it } from 'vitest'
import type { SessionEntry, WorkoutSession } from '../db/types'
import { dumbbellReview, halveDumbbellWeights, kgUnit } from './dumbbells'
import { entryVolume } from './session'

const done = (weightKg: number, reps: number, d = true) => ({ weightKg, reps, done: d })
const target = { repsMin: 10, repsMax: 12, restSeconds: 60 }
const s = (id: string, startedAt: string, entries: SessionEntry[]): WorkoutSession => ({ id, startedAt, endedAt: startedAt, entries })

describe('poids par haltère', () => {
  it('libellés : « kg / haltère », « kg total (barre comprise) », sinon « kg »', () => {
    expect(kgUnit('halteres')).toBe('kg / haltère')
    expect(kgUnit('barre')).toBe('kg total (barre comprise)')
    expect(kgUnit('machine')).toBe('kg')
    expect(kgUnit(undefined)).toBe('kg')
  })

  it('volume : × 2 aux haltères, × 2 « par bras », jamais × 4', () => {
    expect(entryVolume({ exerciseId: 'curl', equipment: 'halteres', target, sets: [done(10, 10)] })).toBe(200)
    expect(entryVolume({ exerciseId: 'row', equipment: 'halteres', target: { ...target, perSide: true }, sets: [done(20, 10)] })).toBe(400)
    expect(entryVolume({ exerciseId: 'dc', equipment: 'barre', target, sets: [done(60, 10)] })).toBe(600)
    expect(entryVolume({ exerciseId: 'dc', equipment: 'machine', target, sets: [done(60, 10), done(60, 8, false)] })).toBe(600)
  })
})

describe('vérification des anciennes séances aux haltères', () => {
  const cutoff = '2026-11-15T12:00:00Z'
  const sessions = [
    s('a', '2026-11-03T10:00:00Z', [
      { exerciseId: 'curl', equipment: 'halteres', target, sets: [done(20, 10), done(20, 9)] },
      { exerciseId: 'dc', equipment: 'barre', target, sets: [done(60, 10)] },
    ]),
    s('b', '2026-11-10T10:00:00Z', [
      { exerciseId: 'curl', equipment: 'halteres', target, sets: [done(22, 10)] },
      { exerciseId: 'dc', equipment: 'halteres', target, sets: [done(40, 10)] },
    ]),
    s('apres', '2026-11-16T10:00:00Z', [{ exerciseId: 'curl', equipment: 'halteres', target, sets: [done(11, 10)] }]),
  ]

  it('liste les séries aux haltères d’avant le changement, par exercice', () => {
    const r = dumbbellReview(sessions, cutoff)
    expect(r.map((x) => [x.exerciseId, x.entries.map((e) => e.sessionId)])).toEqual([
      ['curl', ['a', 'b']],
      ['dc', ['b']], // développé couché : seulement la séance faite aux haltères
    ])
  })

  it('n’affiche plus un exercice déjà tranché', () => {
    expect(dumbbellReview(sessions, cutoff, { curl: 'kept' }).map((x) => x.exerciseId)).toEqual(['dc'])
  })

  it('divise par 2 seulement l’exercice choisi, aux haltères, avant le changement', () => {
    const changed = halveDumbbellWeights(sessions, ['curl'], cutoff)
    expect(changed.map((x) => x.id)).toEqual(['a', 'b'])
    expect(changed[0].entries[0].sets.map((x) => x.weightKg)).toEqual([10, 10])
    expect(changed[0].entries[1].sets[0].weightKg).toBe(60) // barre : inchangé
    expect(changed[1].entries[0].sets[0].weightKg).toBe(11)
    expect(changed[1].entries[1].sets[0].weightKg).toBe(40) // autre exercice : inchangé
  })

  it('arrondit proprement (ex. 22,5 → 11,25)', () => {
    const one = [s('x', '2026-11-01T10:00:00Z', [{ exerciseId: 'el', equipment: 'halteres', target, sets: [done(22.5, 12)] }])]
    expect(halveDumbbellWeights(one, ['el'], cutoff)[0].entries[0].sets[0].weightKg).toBe(11.25)
  })
})
