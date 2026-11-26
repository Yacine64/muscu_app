import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import type { WorkoutSession } from '../db/types'
import { backupFileName, buildBackup, daysSinceBackup, needsBackupReminder, parseBackup, TABLES, type BackupData } from './backup'

const VERSION = 9
let n = 0
const seed = buildSeed(() => `id-${++n}`)
const session: WorkoutSession = {
  id: 's1', templateId: seed.templates[0].id, templateName: 'Séance A', startedAt: '2026-11-18T17:00:00.000Z', endedAt: '2026-11-18T18:10:00.000Z', note: 'Bonne séance',
  entries: [
    { exerciseId: seed.exercises[0].id, equipment: 'machine', target: { repsMin: 8, repsMax: 10, restSeconds: 120 }, sets: [{ weightKg: 62.5, reps: 10, done: true }] },
    { exerciseId: seed.exercises[19].id, equipment: 'poids_du_corps', target: { repsMin: 30, repsMax: 45, restSeconds: 45, isTimed: true }, sets: [{ weightKg: 0, reps: 0, durationSec: 47, done: true }] },
  ],
}
const data: BackupData = {
  exercises: [...seed.exercises, { id: 'perso', name: 'Hack squat', primaryMuscle: 'Quadriceps', secondaryMuscles: [], equipment: ['machine'], isCustom: true, archived: false, warnings: ['Genoux dans l’axe'] }],
  programs: seed.programs,
  templates: seed.templates,
  sessions: [session],
  bodyWeights: [{ id: 'w1', date: '2026-11-20', weightKg: 81.4 }],
  measurements: [{ id: 'm1', date: '2026-11-20', type: 'Tour de taille', valueCm: 92.5 }],
  settings: [{ ...seed.settings, paceDisplay: 'both', lastBackupAt: '2026-11-21T08:00:00.000Z', dumbbellPerUnitSince: '2026-11-15T12:00:00.000Z', dumbbellReview: { x: 'halved' } }],
  runs: [{ id: 'r1', date: '2026-11-19', durationSec: 1710, distanceKm: 5 }],
}

describe('export / import JSON', () => {
  it('l’export contient toutes les tables, la version du schéma et la date', () => {
    const f = buildBackup(data, VERSION, '2026-11-21T08:00:00.000Z')
    expect(f).toMatchObject({ app: 'muscu', schemaVersion: 9, exportedAt: '2026-11-21T08:00:00.000Z' })
    expect(Object.keys(f.data).sort()).toEqual([...TABLES].sort())
    expect(backupFileName(f.exportedAt)).toBe('muscu-sauvegarde-2026-11-21.json')
  })

  it('un export relu donne exactement les mêmes données (aller-retour)', () => {
    const json = JSON.stringify(buildBackup(data, VERSION, '2026-11-21T08:00:00.000Z'))
    const r = parseBackup(json, VERSION)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.file.data).toEqual(data)
    expect(r.summary.counts).toMatchObject({ sessions: 1, bodyWeights: 1, measurements: 1, runs: 1, exercises: data.exercises.length, settings: 1 })
  })

  it('refuse un fichier qui n’est pas une sauvegarde', () => {
    expect(parseBackup('pas du json', VERSION)).toMatchObject({ ok: false })
    expect(parseBackup('{"a":1}', VERSION)).toMatchObject({ ok: false, errors: ['Ce fichier n’est pas une sauvegarde de cette app.'] })
    expect(parseBackup(JSON.stringify([{ name: 'Squat' }]), VERSION)).toMatchObject({ ok: false })
  })

  it('refuse une sauvegarde abîmée et dit ce qui ne va pas', () => {
    const broken = buildBackup({ ...data, bodyWeights: [{ id: 'w1', date: '2026-11-20', weightKg: 'lourd' as unknown as number }] }, VERSION, 'x')
    const r = parseBackup(JSON.stringify(broken), VERSION)
    expect(r).toMatchObject({ ok: false })
    if (!r.ok) expect(r.errors[0]).toContain('pesées n° 1')
    const noSessions = JSON.parse(JSON.stringify(buildBackup(data, VERSION, 'x')))
    delete noSessions.data.sessions
    expect(parseBackup(JSON.stringify(noSessions), VERSION)).toMatchObject({ ok: false, errors: ['Il manque la liste des séances.'] })
  })

  it('refuse une sauvegarde d’une version plus récente de l’app', () => {
    const r = parseBackup(JSON.stringify(buildBackup(data, 10, 'x')), VERSION)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toContain('version plus récente')
  })

  it('met à niveau une sauvegarde ancienne (sans courses, sans Pec deck en remplacement)', () => {
    const old = JSON.parse(JSON.stringify(buildBackup(data, 6, '2026-11-16T10:00:00.000Z')))
    delete old.data.runs
    for (const t of old.data.templates) for (const l of t.exercises) delete l.alternativeIds
    const r = parseBackup(JSON.stringify(old), VERSION)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.file.schemaVersion).toBe(VERSION)
    expect(r.file.data.runs).toEqual([])
    const flyes = r.file.data.exercises.find((e) => e.name === 'Écartés à la poulie')!.id
    const pec = r.file.data.exercises.find((e) => e.name === 'Pec deck')!.id
    expect(r.file.data.templates[0].exercises.find((l) => l.exerciseId === flyes)!.alternativeIds).toEqual([pec])
  })
})

describe('rappel de sauvegarde', () => {
  const now = new Date('2026-11-21T09:00:00.000Z')
  it('compte les jours depuis la dernière sauvegarde', () => {
    expect(daysSinceBackup('2026-11-07T09:00:00.000Z', now)).toBe(14)
    expect(daysSinceBackup(undefined, now)).toBeNull()
  })
  it('rappelle après plus de 14 jours, ou si jamais sauvegardé (et seulement s’il y a des données)', () => {
    expect(needsBackupReminder('2026-11-07T09:00:00.000Z', true, now)).toBe(false) // 14 jours pile
    expect(needsBackupReminder('2026-11-06T08:00:00.000Z', true, now)).toBe(true) // 15 jours
    expect(needsBackupReminder(undefined, true, now)).toBe(true)
    expect(needsBackupReminder(undefined, false, now)).toBe(false) // app neuve, rien à perdre
  })
})
