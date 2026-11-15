import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import BackButton from '../components/BackButton'
import PageHeader from '../components/PageHeader'
import { db } from '../db/db'
import { startSession } from '../db/sessions'
import { useLiveQuery } from '../db/useLiveQuery'
import { kgUnit } from '../lib/dumbbells'
import { defaultEquipment, EQUIPMENT_LABELS } from '../lib/equipment'
import { formatLine, formatRest } from '../lib/programs'
import { findPrevious, formatKg } from '../lib/session'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

/** Aperçu en lecture seule d'une séance modèle. Rien n'est enregistré avant « Démarrer la séance ». */
export default function SeanceApercu() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [template, exercises, sessions] = await Promise.all([db.templates.get(id), db.exercises.toArray(), db.sessions.toArray()])
    return { template: template ?? null, exercises, sessions }
  }, [id])
  if (!data) return null
  const t = data.template
  if (!t) return <PageHeader title="Séance introuvable" action={<BackButton />} />

  const active = data.sessions.find((s) => !s.endedAt)
  const history = data.sessions.filter((s) => s.endedAt)
  const byId = new Map(data.exercises.map((e) => [e.id, e]))

  return (
    <>
      <PageHeader title="Aperçu" action={<BackButton />} />
      <div className="space-y-4 px-4">
        <h1 className="text-2xl font-bold leading-tight">{t.name}</h1>

        {active ? (
          <div className="space-y-2 rounded-2xl border border-amber-700 bg-amber-950/30 p-4">
            <p className="text-amber-100">
              Une séance est déjà en cours ({active.templateName ?? 'Séance'}). Termine-la ou abandonne-la avant d’en démarrer une autre.
            </p>
            <Link to="/seance" className="flex min-h-14 items-center justify-center rounded-2xl bg-neutral-800 text-lg font-semibold">
              Reprendre la séance en cours
            </Link>
          </div>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await startSession(t.id)
              navigate('/seance', { replace: true })
            }}
            className="h-20 w-full rounded-2xl bg-lime-400 text-2xl font-bold text-neutral-950 active:bg-lime-300"
          >
            ▶ Démarrer la séance
          </button>
        )}

        {params.get('depuis') === 'programmes' && (
          <Link
            to={`/programmes/seance/${t.id}`}
            className="flex min-h-12 items-center justify-center rounded-2xl bg-neutral-800 text-lg font-semibold active:bg-neutral-700"
          >
            Modifier la séance
          </Link>
        )}

        <ol className="space-y-2">
          {t.exercises.map((l, i) => {
            const ex = byId.get(l.exerciseId)
            const eq = defaultEquipment(ex?.equipment ?? [])
            const prev = ex ? findPrevious(history, ex.id, eq) : undefined
            const alts = (l.alternativeIds ?? []).map((a) => byId.get(a)?.name).filter(Boolean)
            return (
              <li key={i} className="rounded-2xl bg-neutral-900 p-3">
                <span className="block text-lg font-semibold leading-tight">
                  {i + 1}. {ex?.name ?? 'Exercice supprimé'}
                </span>
                <span className="block text-neutral-300">
                  {formatLine(l)} · repos {formatRest(l.restSeconds)}
                  {ex && ex.equipment.length > 1 && <span className="text-neutral-500"> · {EQUIPMENT_LABELS[eq]}</span>}
                </span>
                <span className="block text-sm text-neutral-400">
                  {prev
                    ? `Dernière fois (${shortDate(prev.date)}) : ${prev.sets
                        .map((s) => (l.isTimed ? `${s.durationSec ?? 0} s` : `${formatKg(s.weightKg)} × ${s.reps}`))
                        .join(' · ')}${!l.isTimed && eq === 'halteres' ? ` (${kgUnit(eq)})` : ''}`
                    : 'Pas encore fait'}
                </span>
                {alts.length > 0 && <span className="block text-sm text-neutral-500">Remplacement possible : {alts.join(', ')}</span>}
              </li>
            )
          })}
        </ol>
      </div>
    </>
  )
}
