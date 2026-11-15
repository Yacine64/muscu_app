import { Link } from 'react-router-dom'
import PageHeader, { Placeholder } from '../components/PageHeader'
import { Chip } from '../components/ui'
import { db } from '../db/db'
import { DEFAULT_SETTINGS } from '../db/seed'
import type { PaceDisplay } from '../db/types'
import { useLiveQuery } from '../db/useLiveQuery'
import { usePendingDumbbellReview } from './VerifHalteres'

const PACE_OPTIONS: { value: PaceDisplay; label: string }[] = [
  { value: 'min_km', label: 'min/km' },
  { value: 'kmh', label: 'km/h' },
  { value: 'both', label: 'Les deux' },
]

export default function Reglages() {
  const pending = usePendingDumbbellReview()
  const settings = useLiveQuery(() => db.settings.get('settings'))
  const paceDisplay = settings?.paceDisplay ?? 'min_km'
  async function setPaceDisplay(v: PaceDisplay) {
    const s = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
    await db.settings.put({ ...s, paceDisplay: v })
  }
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
        <section className="rounded-2xl bg-neutral-900 p-4">
          <h2 className="mb-1 text-lg font-semibold">Allure des courses</h2>
          <p className="mb-3 text-neutral-400">Comment afficher la vitesse de tes courses.</p>
          <div className="flex flex-wrap gap-2">
            {PACE_OPTIONS.map((o) => (
              <Chip key={o.value} active={paceDisplay === o.value} onClick={() => setPaceDisplay(o.value)}>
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
      <Placeholder>Sauvegarde et valeurs par défaut (étape 6).</Placeholder>
      <p className="mt-6 text-center text-sm text-neutral-500">Version {__APP_VERSION__}</p>
    </>
  )
}
