import Dexie, { type EntityTable } from 'dexie'
import { applyDetail, findDetail } from '../lib/exerciseDetails'
import { addHautBasProgram, addHautBasV2Program, calfRaisesWithDumbbells, migrateV5, migrateV8, missingSeedExercises } from '../lib/migrations'
import { buildSeed } from './seed'
import type { BodyWeight, Exercise, Measurement, Program, Run, Settings, WorkoutSession, WorkoutTemplate } from './types'

/**
 * Base IndexedDB de l'app.
 * Pour changer le schéma plus tard (ex. alimentation), ajouter un `this.version(2).stores({...})`
 * sans modifier la version 1 : Dexie migre les données existantes sans rien perdre.
 */
export const SCHEMA_VERSION = 12

export class MuscuDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  programs!: EntityTable<Program, 'id'>
  templates!: EntityTable<WorkoutTemplate, 'id'>
  sessions!: EntityTable<WorkoutSession, 'id'>
  bodyWeights!: EntityTable<BodyWeight, 'id'>
  measurements!: EntityTable<Measurement, 'id'>
  settings!: EntityTable<Settings, 'id'>
  runs!: EntityTable<Run, 'id'>

  constructor() {
    super('muscu')
    this.version(1).stores({
      exercises: 'id, name, primaryMuscle',
      programs: 'id, isActive',
      templates: 'id',
      sessions: 'id, startedAt, endedAt, templateId',
      bodyWeights: 'id, date',
      measurements: 'id, date, type',
      settings: 'id',
    })

    // v2 : les dips assistés sont marqués « machine d'assistance » (moins de kg = plus dur).
    this.version(2)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('exercises')
          .toCollection()
          .modify((e: Exercise) => {
            if (e.name === 'Dips assistés' && !e.isCustom) e.assisted = true
          }),
      )

    // v3 : consignes, points de vigilance (warnings) et images des exercices de départ.
    // Seuls les champs vides sont remplis : rien de ce qui a été saisi à la main n'est écrasé.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('exercises')
          .toCollection()
          .modify((e: Exercise) => {
            if (e.isCustom) return
            Object.assign(e, applyDetail(e, findDetail(e.name)))
          }),
      )

    // v4 : deux photos par exercice (départ / fin), rangées dans media/exercises/<nom>/0.jpg et 1.jpg.
    this.version(4)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('exercises')
          .toCollection()
          .modify((e: Exercise) => {
            if (e.isCustom) return
            Object.assign(e, applyDetail(e, findDetail(e.name)))
          }),
      )

    // v5 : nouveaux exercices, séances B et C, rowing « par bras », remplacements proposés (voir lib/migrations.ts).
    this.version(5)
      .stores({})
      .upgrade(async (tx) => {
        const [exercises, templates, sessions] = await Promise.all([
          tx.table('exercises').toArray(),
          tx.table('templates').toArray(),
          tx.table('sessions').toArray(),
        ])
        const r = migrateV5({ exercises, templates, sessions }, buildSeed().exercises, () => crypto.randomUUID())
        await tx.table('exercises').bulkPut([...r.exercises, ...r.added])
        await tx.table('templates').bulkPut(r.templates)
        await tx.table('sessions').bulkPut(r.sessions)
      })

    // v6 : la charge aux haltères devient le poids d'UN haltère. On note la date du changement :
    // les séances d'avant seront proposées à la vérification (rien n'est converti automatiquement).
    this.version(6)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('settings')
          .toCollection()
          .modify((s: Settings) => {
            s.dumbbellPerUnitSince ??= new Date().toISOString()
          }),
      )

    // v7 : nouvelle table des courses (aucune donnée existante n'est modifiée).
    this.version(7).stores({ runs: 'id, date' })

    // v8 : Pec deck proposé en remplacement des écartés à la poulie (voir lib/migrations.ts).
    this.version(8)
      .stores({})
      .upgrade(async (tx) => {
        const [exercises, templates, sessions] = await Promise.all([
          tx.table('exercises').toArray(),
          tx.table('templates').toArray(),
          tx.table('sessions').toArray(),
        ])
        const r = migrateV8({ exercises, templates, sessions })
        await tx.table('templates').bulkPut(r.templates)
        await tx.table('sessions').bulkPut(r.sessions)
      })

    // v9 : 4 nouveaux exercices (fentes bulgares, mollets debout, soulevé de terre jambes tendues,
    // rotation externe à la poulie). Seuls les exercices absents sont ajoutés.
    this.version(9)
      .stores({})
      .upgrade(async (tx) => {
        const added = missingSeedExercises(await tx.table('exercises').toArray(), buildSeed().exercises, () => crypto.randomUUID())
        await tx.table('exercises').bulkAdd(added)
      })

    // v10 : 4 nouvelles séances (Programme Haut / Bas, devient le programme actif).
    this.version(10)
      .stores({})
      .upgrade(async (tx) => {
        const [exercises, templates, programs] = await Promise.all([
          tx.table('exercises').toArray(),
          tx.table('templates').toArray(),
          tx.table('programs').toArray(),
        ])
        const r = addHautBasProgram({ exercises, templates, programs }, () => crypto.randomUUID())
        if (!r.added) return
        await tx.table('templates').bulkPut(r.templates)
        await tx.table('programs').bulkPut(r.programs)
      })

    // v11 : mollets debout aux haltères, matériel par défaut (voir lib/migrations.ts).
    this.version(11)
      .stores({})
      .upgrade(async (tx) => {
        await tx.table('exercises').bulkPut(calfRaisesWithDumbbells(await tx.table('exercises').toArray()))
      })

    // v12 : Programme Haut / Bas v2 – silhouette (4 séances), devient le programme actif ; rien d'autre ne change.
    this.version(12)
      .stores({})
      .upgrade(async (tx) => {
        const [exercises, templates, programs] = await Promise.all([
          tx.table('exercises').toArray(),
          tx.table('templates').toArray(),
          tx.table('programs').toArray(),
        ])
        const r = addHautBasV2Program({ exercises, templates, programs }, () => crypto.randomUUID())
        if (!r.added) return
        await tx.table('templates').bulkPut(r.templates)
        await tx.table('programs').bulkPut(r.programs)
      })

    // Exécuté une seule fois, à la création de la base sur le téléphone.
    this.on('populate', (tx) => {
      const seed = buildSeed()
      tx.table('exercises').bulkAdd(seed.exercises)
      tx.table('templates').bulkAdd(seed.templates)
      tx.table('programs').bulkAdd(seed.programs)
      tx.table('settings').add(seed.settings)
    })
  }
}

export const db = new MuscuDB()

/** Un exercice est « utilisé » s'il apparaît dans l'historique ou dans une séance modèle. */
export async function isExerciseUsed(exerciseId: string): Promise<boolean> {
  const inSessions = await db.sessions
    .filter((s) => s.entries.some((e) => e.exerciseId === exerciseId))
    .count()
  if (inSessions > 0) return true
  const inTemplates = await db.templates
    .filter((t) => t.exercises.some((e) => e.exerciseId === exerciseId))
    .count()
  return inTemplates > 0
}

/** Supprime l'exercice, ou l'archive s'il est déjà utilisé. Renvoie ce qui a été fait. */
export async function deleteOrArchiveExercise(exerciseId: string): Promise<'deleted' | 'archived'> {
  if (await isExerciseUsed(exerciseId)) {
    await db.exercises.update(exerciseId, { archived: true })
    return 'archived'
  }
  await db.exercises.delete(exerciseId)
  return 'deleted'
}
