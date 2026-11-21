import { buildBackup, TABLES, type BackupData, type BackupFile } from '../lib/backup'
import { restTimer } from '../lib/restTimer'
import { stopwatch } from '../lib/stopwatch'
import { db, SCHEMA_VERSION } from './db'

/** Lit toutes les tables. */
export async function readAll(): Promise<BackupData> {
  const entries = await Promise.all(TABLES.map(async (t) => [t, await db.table(t).toArray()] as const))
  return Object.fromEntries(entries) as unknown as BackupData
}

/** Prépare le fichier d'export et note la date de sauvegarde (incluse dans le fichier). */
export async function exportAll(): Promise<BackupFile> {
  const now = new Date().toISOString()
  return db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    const s = await db.settings.get('settings')
    if (s) await db.settings.put({ ...s, lastBackupAt: now })
    return buildBackup(await readAll(), SCHEMA_VERSION, now)
  })
}

/** Remplace TOUTES les données par celles de la sauvegarde (en une seule fois : tout ou rien). */
export async function importAll(file: BackupFile) {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(file.data[t])
    }
  })
  // Un minuteur ou un chrono de l'ancienne séance n'a plus de sens.
  restTimer.skip()
  stopwatch.cancel()
}

/** Demande au navigateur de ne pas effacer les données de l'app (si l'espace manque). */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return null
  }
}

export async function isStoragePersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null
  } catch {
    return null
  }
}
