import type { BodyWeight, Exercise, Measurement, Program, Run, Settings, WorkoutSession, WorkoutTemplate } from '../db/types'
import { buildSeed } from '../db/seed'
import { applyDetail, findDetail } from './exerciseDetails'
import { addHautBasProgram, addHautBasV2Program, calfRaisesWithDumbbells, migrateV5, migrateV8, missingSeedExercises } from './migrations'

/** Toutes les données de l'app : une liste par table IndexedDB. */
export interface BackupData {
  exercises: Exercise[]
  programs: Program[]
  templates: WorkoutTemplate[]
  sessions: WorkoutSession[]
  bodyWeights: BodyWeight[]
  measurements: Measurement[]
  settings: Settings[]
  runs: Run[]
}

export const TABLES = ['exercises', 'programs', 'templates', 'sessions', 'bodyWeights', 'measurements', 'settings', 'runs'] as const
export type TableName = (typeof TABLES)[number]

/** Contenu du fichier de sauvegarde. */
export interface BackupFile {
  app: 'muscu'
  schemaVersion: number
  exportedAt: string
  data: BackupData
}

export const BACKUP_APP = 'muscu'

export function buildBackup(data: BackupData, schemaVersion: number, exportedAt: string): BackupFile {
  return { app: BACKUP_APP, schemaVersion, exportedAt, data }
}

/** Nom du fichier : muscu-sauvegarde-2026-11-21.json */
export function backupFileName(exportedAt: string): string {
  return `muscu-sauvegarde-${exportedAt.slice(0, 10)}.json`
}

export interface BackupSummary {
  exportedAt: string
  schemaVersion: number
  counts: Record<TableName, number>
}

export type ParseResult = { ok: true; file: BackupFile; summary: BackupSummary } | { ok: false; errors: string[] }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown) => typeof v === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

// Champs obligatoires de chaque table (vérification simple, pour refuser un fichier abîmé ou étranger).
const REQUIRED: Record<TableName, [string, (v: unknown) => boolean][]> = {
  exercises: [['id', isStr], ['name', isStr], ['primaryMuscle', isStr], ['secondaryMuscles', Array.isArray], ['equipment', Array.isArray]],
  programs: [['id', isStr], ['name', isStr], ['templateIds', Array.isArray]],
  templates: [['id', isStr], ['name', isStr], ['exercises', Array.isArray]],
  sessions: [['id', isStr], ['startedAt', isStr], ['entries', Array.isArray]],
  bodyWeights: [['id', isStr], ['date', isStr], ['weightKg', isNum]],
  measurements: [['id', isStr], ['date', isStr], ['type', isStr], ['valueCm', isNum]],
  settings: [['id', (v) => v === 'settings']],
  runs: [['id', isStr], ['date', isStr], ['durationSec', isNum], ['distanceKm', isNum]],
}

const LABELS: Record<TableName, string> = {
  exercises: 'exercices',
  programs: 'programmes',
  templates: 'séances modèles',
  sessions: 'séances',
  bodyWeights: 'pesées',
  measurements: 'mensurations',
  settings: 'réglages',
  runs: 'courses',
}
export const tableLabel = (t: TableName) => LABELS[t]

/**
 * Lit et vérifie un fichier de sauvegarde. Refuse un fichier d'une version plus récente que l'app
 * (il faut d'abord mettre l'app à jour). Un fichier plus ancien est mis à niveau (voir upgradeBackup).
 */
export function parseBackup(json: string, currentVersion: number): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, errors: ['Ce fichier n’est pas un fichier JSON valide.'] }
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isObj(raw.data)) {
    return { ok: false, errors: ['Ce fichier n’est pas une sauvegarde de cette app.'] }
  }
  const version = raw.schemaVersion
  if (!isNum(version) || (version as number) < 1) return { ok: false, errors: ['Numéro de version manquant dans la sauvegarde.'] }
  if ((version as number) > currentVersion) {
    return { ok: false, errors: ['Cette sauvegarde vient d’une version plus récente de l’app : mets d’abord l’app à jour (ferme-la et rouvre-la avec Internet).'] }
  }

  const errors: string[] = []
  const data = raw.data as Record<string, unknown>
  const out = {} as BackupData
  for (const t of TABLES) {
    const list = data[t] ?? (t === 'runs' ? [] : undefined) // les courses n'existent qu'à partir de la v7
    if (!Array.isArray(list)) {
      errors.push(`Il manque la liste des ${LABELS[t]}.`)
      continue
    }
    list.forEach((item, i) => {
      const bad = !isObj(item) ? ['(élément illisible)'] : REQUIRED[t].filter(([k, ok]) => !ok(item[k])).map(([k]) => k)
      if (bad.length && errors.length < 10) errors.push(`${LABELS[t]} n° ${i + 1} : champ ${bad.join(', ')} incorrect.`)
    })
    ;(out as unknown as Record<string, unknown[]>)[t] = list
  }
  if (!errors.length && out.settings.length !== 1) errors.push('La sauvegarde doit contenir une seule ligne de réglages.')
  if (errors.length) return { ok: false, errors }

  const file = upgradeBackup({ app: BACKUP_APP, schemaVersion: version as number, exportedAt: isStr(raw.exportedAt) ? (raw.exportedAt as string) : '', data: out }, currentVersion)
  const counts = Object.fromEntries(TABLES.map((t) => [t, file.data[t].length])) as Record<TableName, number>
  return { ok: true, file, summary: { exportedAt: file.exportedAt, schemaVersion: version as number, counts } }
}

/**
 * Met à niveau les données d'une ancienne sauvegarde, comme les migrations Dexie le font sur le téléphone
 * (fiches et photos des exercices, corrections du 14/11, date du passage au poids par haltère, Pec deck).
 */
export function upgradeBackup(file: BackupFile, currentVersion: number): BackupFile {
  const v = file.schemaVersion
  if (v >= currentVersion) return file
  let d: BackupData = { ...file.data }
  if (v < 2) d.exercises = d.exercises.map((e) => (e.name === 'Dips assistés' && !e.isCustom && e.assisted === undefined ? { ...e, assisted: true } : e))
  if (v < 4) d.exercises = d.exercises.map((e) => (e.isCustom ? e : applyDetail(e, findDetail(e.name))))
  if (v < 5) {
    // Ajoute les exercices de départ qui manquent, comme la mise à jour v5 du téléphone.
    const seed = buildSeed(() => crypto.randomUUID()).exercises
    const r = migrateV5({ exercises: d.exercises, templates: d.templates, sessions: d.sessions }, seed, () => crypto.randomUUID())
    d = { ...d, exercises: [...r.exercises, ...r.added], templates: r.templates, sessions: r.sessions }
  }
  if (v < 6) d.settings = d.settings.map((s) => ({ ...s, dumbbellPerUnitSince: s.dumbbellPerUnitSince ?? (file.exportedAt || new Date().toISOString()) }))
  if (v < 8) {
    const r = migrateV8({ exercises: d.exercises, templates: d.templates, sessions: d.sessions })
    d = { ...d, templates: r.templates, sessions: r.sessions }
  }
  if (v < 9) d.exercises = [...d.exercises, ...missingSeedExercises(d.exercises, buildSeed(() => crypto.randomUUID()).exercises, () => crypto.randomUUID())]
  if (v < 10) {
    const r = addHautBasProgram({ exercises: d.exercises, templates: d.templates, programs: d.programs }, () => crypto.randomUUID())
    d = { ...d, templates: r.templates, programs: r.programs }
  }
  if (v < 11) d.exercises = calfRaisesWithDumbbells(d.exercises)
  if (v < 12) {
    const r = addHautBasV2Program({ exercises: d.exercises, templates: d.templates, programs: d.programs }, () => crypto.randomUUID())
    d = { ...d, templates: r.templates, programs: r.programs }
  }
  return { ...file, schemaVersion: currentVersion, data: d }
}

/** Jours écoulés depuis la dernière sauvegarde (null = jamais). */
export function daysSinceBackup(lastBackupAt: string | undefined, now: Date): number | null {
  if (!lastBackupAt) return null
  return Math.floor((now.getTime() - Date.parse(lastBackupAt)) / 86_400_000)
}

export const BACKUP_REMINDER_DAYS = 14

/** Faut-il rappeler de sauvegarder ? Oui si jamais fait (et qu'il y a des données) ou si plus de 14 jours. */
export function needsBackupReminder(lastBackupAt: string | undefined, hasData: boolean, now: Date): boolean {
  if (!hasData) return false
  const d = daysSinceBackup(lastBackupAt, now)
  return d === null || d > BACKUP_REMINDER_DAYS
}
