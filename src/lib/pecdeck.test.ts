import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import type { WorkoutSession, WorkoutTemplate } from '../db/types'
import { migrateV8 } from './migrations'
import { exerciseSeries } from './progress'
import { changeEntryExercise, findPrevious } from './session'

let n = 0
const seed = buildSeed(() => `id-${++n}`)
const ex = (name: string) => seed.exercises.find((e) => e.name === name)!
const flyes = ex('Écartés à la poulie')
const pecDeck = ex('Pec deck')
const done = (weightKg: number, reps: number) => ({ weightKg, reps, done: true })

describe('Pec deck en remplacement des écartés', () => {
  it('séance A de départ : Pec deck proposé pour les écartés', () => {
    const line = seed.templates[0].exercises.find((l) => l.exerciseId === flyes.id)!
    expect(line.alternativeIds).toEqual([pecDeck.id])
  })

  it('mise à jour v8 : ajoute le Pec deck sans retirer les remplacements existants, sans doublon', () => {
    const strip = (t: WorkoutTemplate): WorkoutTemplate => ({ ...t, exercises: t.exercises.map(({ alternativeIds: _a, ...l }) => l) })
    const old = [strip(seed.templates[0]), seed.templates[2]] // A sans remplacement, C avec face pull → oiseau
    const active: WorkoutSession = {
      id: 'cur', startedAt: '2026-11-18T18:00:00Z',
      entries: [{ exerciseId: flyes.id, equipment: 'poulie', target: { repsMin: 12, repsMax: 15, restSeconds: 60 }, sets: [] }],
    }
    const r = migrateV8({ exercises: seed.exercises, templates: old, sessions: [active] })
    expect(r.templates[0].exercises.find((l) => l.exerciseId === flyes.id)!.alternativeIds).toEqual([pecDeck.id])
    expect(r.templates[1]).toEqual(seed.templates[2]) // séance C inchangée (pas d'écartés)
    expect(r.sessions[0].entries[0].target?.alternativeIds).toEqual([pecDeck.id])
    const again = migrateV8({ exercises: seed.exercises, templates: r.templates, sessions: r.sessions })
    expect(again.templates).toEqual(r.templates)
  })
})

describe('corriger l’exercice d’une séance déjà faite', () => {
  // Séance A d'aujourd'hui saisie sur « Écartés à la poulie » alors que c'était le Pec deck : 3 × 12 à 18 kg.
  const today: WorkoutSession = {
    id: 'a', startedAt: '2026-11-18T17:00:00Z', endedAt: '2026-11-18T18:10:00Z',
    entries: [{ exerciseId: flyes.id, equipment: 'poulie', target: { repsMin: 12, repsMax: 15, restSeconds: 60, alternativeIds: [pecDeck.id] }, sets: [done(18, 12), done(18, 12), done(18, 12)] }],
  }

  it('change l’exercice en gardant les séries, et passe au matériel du nouvel exercice', () => {
    const fixed = changeEntryExercise(today, 0, pecDeck)
    expect(fixed.entries[0]).toMatchObject({ exerciseId: pecDeck.id, equipment: 'machine' })
    expect(fixed.entries[0].sets).toEqual(today.entries[0].sets)
  })

  it('l’historique et les suggestions suivent l’exercice corrigé, séparément', () => {
    const fixed = changeEntryExercise(today, 0, pecDeck)
    expect(exerciseSeries([fixed], pecDeck.id, 'machine').map((p) => p.bestKg)).toEqual([18])
    expect(exerciseSeries([fixed], flyes.id, 'poulie')).toEqual([])
    expect(findPrevious([fixed], pecDeck.id, 'machine')?.sets).toHaveLength(3)
    expect(findPrevious([fixed], flyes.id, 'poulie')).toBeUndefined()
  })
})
