import { Link } from 'react-router-dom'
import PageHeader, { Placeholder } from '../components/PageHeader'
import { usePendingDumbbellReview } from './VerifHalteres'

export default function Reglages() {
  const pending = usePendingDumbbellReview()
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
