import { describe, expect, it } from 'vitest'
import type { SessionEntry, WorkoutSession } from '../db/types'
import { changeEquipment, changeSetEquipment, finalizeSession, findPrevious, replaceEntry, setsByEquipment } from './session'
import { exerciseSeries, personalRecord } from './progress'

const set = (weightKg: number, reps: number, done = false) => ({ weightKg, reps, done })
const target = { repsMin: 12, repsMax: 15, restSeconds: 120 }
const history: WorkoutSession[] = [
  { id: 'h1', startedAt: '2026-11-20T10:00:00Z', endedAt: '2026-11-20T11:00:00Z', entries: [{ exerciseId: 'dc', equipment: 'halteres', sets: [set(14, 15, true)] }] },
  { id: 'h2', startedAt: '2026-11-22T10:00:00Z', endedAt: '2026-11-22T11:00:00Z', entries: [{ exerciseId: 'dc', equipment: 'barre', sets: [set(40, 10, true)] }] },
]
const entry: SessionEntry = { exerciseId: 'dc', equipment: 'barre', target, sets: [set(40, 10), set(40, 10), set(40, 10)] }
const edit = (e: SessionEntry, i: number, weightKg: number, done = false): SessionEntry => ({ ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, weightKg, done } : s)) })

describe('chaque matériel a ses propres séries (bug du 01/12)', () => {
  it('une charge saisie à la barre ne modifie pas les séries aux haltères, et inversement', () => {
    let e = edit(entry, 0, 60, true) // barre : série 1 à 60 kg validée
    e = changeEquipment(e, 'halteres', history, 'cur')
    expect(e.sets.map((s) => [s.weightKg, s.done])).toEqual([[14, false], [14, false], [14, false]]) // historique haltères, rien de validé
    e = edit(e, 0, 20, true) // haltères : série 1 à 20 kg validée
    e = changeEquipment(e, 'barre', history, 'cur')
    expect(e.sets.map((s) => [s.weightKg, s.done])).toEqual([[60, true], [40, false], [40, false]]) // barre intacte
    e = changeEquipment(e, 'halteres', history, 'cur')
    expect(e.sets.map((s) => [s.weightKg, s.done])).toEqual([[20, true], [14, false], [14, false]]) // haltères intacts
  })

  it('le matériel jamais utilisé démarre vide (pas de charge d’un autre matériel)', () => {
    const e = changeEquipment(edit(entry, 0, 60, true), 'machine', history, 'cur')
    expect(e.sets.every((s) => s.weightKg === 0 && !s.done)).toBe(true)
  })

  it('en fin de séance, une entrée par matériel utilisé : historique et records séparés', () => {
    let e = edit(entry, 0, 60, true)
    e = changeEquipment(e, 'halteres', history, 'cur')
    e = edit(e, 0, 20, true)
    const done = finalizeSession({ id: 'cur', startedAt: '2026-12-01T17:00:00Z', entries: [e] }, '2026-12-01T18:00:00Z')
    expect(done.entries.map((x) => [x.equipment, x.sets.map((s) => s.weightKg)])).toEqual([
      ['halteres', [20]],
      ['barre', [60]],
    ])
    expect(done.entries.every((x) => !('otherSets' in x))).toBe(true)
    const all = [...history, done]
    expect(personalRecord(exerciseSeries(all, 'dc', 'barre'))?.weightKg).toBe(60)
    expect(personalRecord(exerciseSeries(all, 'dc', 'halteres'))?.weightKg).toBe(20)
    expect(findPrevious(all, 'dc', 'halteres')?.sets.map((s) => s.weightKg)).toEqual([20])
    expect(findPrevious(all, 'dc', 'barre')?.sets.map((s) => s.weightKg)).toEqual([60])
  })

  it('liste toutes les séries par matériel', () => {
    const e = changeEquipment(edit(entry, 0, 60, true), 'halteres', history, 'cur')
    expect(setsByEquipment(e).map(([eq]) => eq)).toEqual(['halteres', 'barre'])
  })

  it('remplacer l’exercice garde les séries faites avec l’autre matériel', () => {
    const e = changeEquipment(edit(entry, 0, 60, true), 'halteres', history, 'cur')
    const r = replaceEntry([e], 0, { id: 'pec', equipment: ['machine'] }, [], 90)
    expect(r.entries).toHaveLength(2)
    const fin = finalizeSession({ id: 'cur', startedAt: 'x', entries: r.entries }, 'y')
    expect(fin.entries.map((x) => [x.exerciseId, x.equipment])).toEqual([['dc', 'barre']])
  })
})

describe('corriger le matériel d’une série déjà enregistrée', () => {
  const s: WorkoutSession = {
    id: 's', startedAt: '2026-12-01T17:00:00Z', endedAt: '2026-12-01T18:00:00Z',
    entries: [
      { exerciseId: 'dc', equipment: 'barre', target, sets: [set(60, 10, true), set(20, 12, true), set(20, 12, true)] },
      { exerciseId: 'pec', equipment: 'machine', target, sets: [set(27, 15, true)] },
    ],
  }
  it('déplace la série dans une entrée du bon matériel, juste après', () => {
    const r = changeSetEquipment(s, 0, 1, 'halteres')
    expect(r.entries.map((e) => [e.exerciseId, e.equipment, e.sets.map((x) => x.weightKg)])).toEqual([
      ['dc', 'barre', [60, 20]],
      ['dc', 'halteres', [20]],
      ['pec', 'machine', [27]],
    ])
    const r2 = changeSetEquipment(r, 0, 1, 'halteres') // la 2e série à 20 kg rejoint l'entrée haltères
    expect(r2.entries.map((e) => [e.equipment, e.sets.map((x) => x.weightKg)])).toEqual([
      ['barre', [60]],
      ['halteres', [20, 20]],
      ['machine', [27]],
    ])
  })
  it('toute l’entrée change de matériel si on déplace toutes ses séries', () => {
    let r = s
    for (let i = 0; i < 3; i++) r = changeSetEquipment(r, 0, 0, 'halteres')
    expect(r.entries.map((e) => [e.equipment, e.sets.length])).toEqual([
      ['halteres', 3],
      ['machine', 1],
    ])
  })
})
