import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import NumberField from '../components/NumberField'
import PageHeader from '../components/PageHeader'
import { Button, Chip } from '../components/ui'
import { exportAll, importAll, isStoragePersisted, requestPersistentStorage } from '../db/backup'
import { db, SCHEMA_VERSION } from '../db/db'
import { DEFAULT_SETTINGS } from '../db/seed'
import type { PaceDisplay, Settings } from '../db/types'
import { useLiveQuery } from '../db/useLiveQuery'
import { BACKUP_REMINDER_DAYS, backupFileName, daysSinceBackup, parseBackup, TABLES, tableLabel, type BackupFile, type BackupSummary } from '../lib/backup'
import { usePendingDumbbellReview } from './VerifHalteres'

const PACE_OPTIONS: { value: PaceDisplay; label: string }[] = [
  { value: 'min_km', label: 'min/km' },
  { value: 'kmh', label: 'km/h' },
  { value: 'both', label: 'Les deux' },
]

const dateTimeFr = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

async function updateSettings(patch: Partial<Settings>) {
  const s = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
  await db.settings.put({ ...s, ...patch })
}

export default function Reglages() {
  const pending = usePendingDumbbellReview()
  const settings = useLiveQuery(() => db.settings.get('settings').then((s) => s ?? DEFAULT_SETTINGS))
  if (!settings) return null

  return (
    <>
      <PageHeader
        title="Réglages"
        action={
          <Link to="/" className="rounded-full px-4 py-3 text-lime-400 active:bg-neutral-800">
            Fermer
          </Link>
        }
      />
      <div className="space-y-4 px-4">
        <Sauvegarde settings={settings} />

        <section className="rounded-2xl bg-neutral-900 p-4">
          <h2 className="mb-3 text-lg font-semibold">Valeurs par défaut</h2>
          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Repos (s)" value={settings.defaultRestSeconds} onChange={(n) => n >= 0 && updateSettings({ defaultRestSeconds: Math.round(n) })} />
            <NumberField decimal label="Pas barre / machine (kg)" value={settings.incrementBarbellKg} onChange={(n) => n > 0 && updateSettings({ incrementBarbellKg: n })} />
            <NumberField decimal label="Pas haltères (kg)" value={settings.incrementDumbbellKg} onChange={(n) => n > 0 && updateSettings({ incrementDumbbellKg: n })} />
          </div>
          <p className="mt-2 text-sm text-neutral-400">
            Le repos par défaut sert pour les exercices ajoutés ; les pas servent à la suggestion d’augmentation (barre, machine et poulie / un haltère).
          </p>
        </section>

        <section className="rounded-2xl bg-neutral-900 p-4">
          <h2 className="mb-1 text-lg font-semibold">Allure des courses</h2>
          <p className="mb-3 text-neutral-400">Comment afficher la vitesse de tes courses.</p>
          <div className="flex flex-wrap gap-2">
            {PACE_OPTIONS.map((o) => (
              <Chip key={o.value} active={(settings.paceDisplay ?? 'min_km') === o.value} onClick={() => updateSettings({ paceDisplay: o.value })}>
                {o.label}
              </Chip>
            ))}
          </div>
        </section>

        <Link to="/reglages/halteres" className="flex items-center justify-between gap-3 rounded-2xl bg-neutral-900 px-4 py-4 active:bg-neutral-800">
          <span>
            <span className="block text-lg font-semibold">Vérifier les anciennes charges aux haltères</span>
            <span className={pending ? 'text-amber-300' : 'text-neutral-400'}>
              {pending ? `${pending} exercice${pending > 1 ? 's' : ''} à vérifier` : 'Rien à vérifier'}
            </span>
          </span>
          <span className="text-2xl text-neutral-500">›</span>
        </Link>
      </div>
      <p className="mt-6 text-center text-sm text-neutral-500">
        Version {__APP_VERSION__} · données v{SCHEMA_VERSION}
      </p>
    </>
  )
}

function Sauvegarde({ settings }: { settings: Settings }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [pendingImport, setPendingImport] = useState<{ file: BackupFile; summary: BackupSummary } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const days = daysSinceBackup(settings.lastBackupAt, new Date())
  const late = days === null || days > BACKUP_REMINDER_DAYS

  useEffect(() => {
    void isStoragePersisted().then(setPersisted)
  }, [])

  const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File(['{}'], 'test.json', { type: 'application/json' })] })

  /** Prépare le fichier (et note la date de sauvegarde). */
  async function makeFile() {
    const backup = await exportAll()
    const name = backupFileName(backup.exportedAt)
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' })
    return { name, blob }
  }

  async function saveToPhone() {
    const { name, blob } = await makeFile()
    download(blob, name)
    setMessage({ kind: 'ok', text: `Fichier « ${name} » enregistré dans les Téléchargements du téléphone.` })
  }

  async function shareFile() {
    const { name, blob } = await makeFile()
    try {
      await navigator.share({ files: [new File([blob], name, { type: 'application/json' })], title: 'Sauvegarde Muscu' })
      setMessage({ kind: 'ok', text: `Sauvegarde « ${name} » envoyée. Garde-la en lieu sûr.` })
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') {
        download(blob, name)
        setMessage({ kind: 'ok', text: `Envoi impossible : fichier « ${name} » enregistré dans les Téléchargements.` })
      }
    }
  }

  async function onFile(f: File) {
    setMessage(null)
    const r = parseBackup(await f.text(), SCHEMA_VERSION)
    if (!r.ok) {
      setPendingImport(null)
      setMessage({ kind: 'error', text: r.errors.join(' ') })
      return
    }
    setPendingImport({ file: r.file, summary: r.summary })
  }

  async function confirmImport() {
    if (!pendingImport) return
    await importAll(pendingImport.file)
    setPendingImport(null)
    setMessage({ kind: 'ok', text: 'Données restaurées ✓' })
  }

  return (
    <section className="space-y-3 rounded-2xl bg-neutral-900 p-4">
      <h2 className="text-lg font-semibold">Sauvegarde</h2>
      <p className="text-neutral-300">
        Tes données ne sont que sur ce téléphone : vider le cache du navigateur ou changer de téléphone les efface. Exporte-les régulièrement.
      </p>
      <p className={late ? 'font-semibold text-amber-300' : 'text-neutral-400'}>
        {settings.lastBackupAt
          ? `Dernière sauvegarde : ${dateTimeFr(settings.lastBackupAt)}${days === 0 ? ' (aujourd’hui)' : days !== null ? ` (il y a ${days} jour${days > 1 ? 's' : ''})` : ''}`
          : 'Aucune sauvegarde pour l’instant.'}
      </p>

      <div className={`grid gap-2 ${canShareFiles ? 'grid-cols-2' : ''}`}>
        <Button onClick={saveToPhone}>⬇ Enregistrer</Button>
        {canShareFiles && (
          <Button variant="secondary" onClick={shareFile}>
            ↗ Envoyer
          </Button>
        )}
      </div>
      <p className="-mt-1 text-sm text-neutral-400">
        « Enregistrer » met le fichier dans les Téléchargements{canShareFiles ? ' ; « Envoyer » le met sur Drive, dans un mail…' : '.'}
      </p>
      <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()}>
        ⬆ Restaurer depuis un fichier
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          if (f) void onFile(f)
          ev.target.value = ''
        }}
      />

      {pendingImport && (
        <div className="space-y-3 rounded-2xl border border-amber-700 bg-amber-950/30 p-3">
          <p className="font-semibold text-amber-100">
            Sauvegarde du {pendingImport.summary.exportedAt ? dateTimeFr(pendingImport.summary.exportedAt) : 'date inconnue'}
          </p>
          <ul className="grid grid-cols-2 gap-x-3 text-neutral-200">
            {TABLES.filter((t) => t !== 'settings').map((t) => (
              <li key={t}>
                {pendingImport.summary.counts[t]} {tableLabel(t)}
              </li>
            ))}
          </ul>
          <p className="text-amber-100">
            ⚠ Toutes les données actuelles de l’app seront <strong>remplacées</strong> par celles de ce fichier.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setPendingImport(null)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={confirmImport}>
              Remplacer
            </Button>
          </div>
        </div>
      )}

      {message && (
        <p className={`rounded-xl p-3 ${message.kind === 'ok' ? 'bg-lime-950/50 text-lime-200' : 'bg-red-950/50 text-red-200'}`} role="status">
          {message.text}
        </p>
      )}

      <p className="text-sm text-neutral-400">
        Protection contre l’effacement automatique :{' '}
        {persisted === true ? (
          <span className="text-lime-300">activée ✓</span>
        ) : persisted === false ? (
          <>
            <span className="text-amber-300">non accordée</span>{' '}
            <button type="button" className="min-h-9 text-lime-400 underline" onClick={async () => setPersisted(await requestPersistentStorage())}>
              Demander
            </button>
          </>
        ) : (
          'non disponible sur ce navigateur'
        )}
      </p>
    </section>
  )
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
