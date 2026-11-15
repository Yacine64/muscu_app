import { useState } from 'react'
import BackButton from '../components/BackButton'
import PageHeader from '../components/PageHeader'
import { Button } from '../components/ui'
import { db } from '../db/db'
import { DEFAULT_SETTINGS } from '../db/seed'
import { useLiveQuery } from '../db/useLiveQuery'
import { dumbbellReview, halveDumbbellWeights, type DumbbellDecision } from '../lib/dumbbells'
import { formatKg } from '../lib/session'

const dateFr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

/**
 * Anciennes séances aux haltères : l'utilisateur dit, exercice par exercice, si la charge saisie
 * était le total des 2 haltères (→ divisée par 2) ou déjà le poids d'un haltère (→ inchangée).
 * Rien n'est modifié sans confirmation.
 */
export default function VerifHalteres() {
  const data = useLiveQuery(async () => {
    const [sessions, exercises, settings] = await Promise.all([db.sessions.toArray(), db.exercises.toArray(), db.settings.get('settings')])
    return { sessions, exercises, settings: settings ?? DEFAULT_SETTINGS }
  })
  const [confirm, setConfirm] = useState<string | null>(null)
  if (!data) return null

  const before = data.settings.dumbbellPerUnitSince
  const items = before ? dumbbellReview(data.sessions, before, data.settings.dumbbellReview) : []
  const name = (id: string) => data.exercises.find((e) => e.id === id)?.name ?? 'Exercice supprimé'

  async function decide(exerciseId: string, decision: DumbbellDecision) {
    if (!before) return
    await db.transaction('rw', db.sessions, db.settings, async () => {
      if (decision === 'halved') await db.sessions.bulkPut(halveDumbbellWeights(await db.sessions.toArray(), [exerciseId], before))
      const s = (await db.settings.get('settings')) ?? DEFAULT_SETTINGS
      await db.settings.put({ ...s, dumbbellReview: { ...s.dumbbellReview, [exerciseId]: decision } })
    })
    setConfirm(null)
  }

  return (
    <>
      <PageHeader title="Charges aux haltères" action={<BackButton />} />
      <div className="space-y-4 px-4">
        <p className="text-lg text-neutral-300">
          Désormais, la charge aux haltères est le poids d’<strong>un seul haltère</strong>. Pour tes séances d’avant, dis-moi ce que tu avais
          saisi. Rien n’est modifié sans ton accord.
        </p>

        {items.length === 0 && (
          <p className="rounded-2xl bg-neutral-900 p-4 text-lg text-lime-300">✓ Rien à vérifier : toutes tes anciennes charges aux haltères sont traitées.</p>
        )}

        {items.map((it) => (
          <section key={it.exerciseId} className="space-y-3 rounded-3xl bg-neutral-900 p-4">
            <h2 className="text-xl font-bold">{name(it.exerciseId)}</h2>
            <ul className="space-y-1 text-neutral-300">
              {it.entries.map((e) => (
                <li key={e.sessionId}>
                  <span className="text-neutral-500">{dateFr(e.date)} : </span>
                  {e.sets.map((x) => `${formatKg(x.weightKg)} kg × ${x.reps}`).join(' · ')}
                </li>
              ))}
            </ul>
            {confirm === it.exerciseId ? (
              <div className="space-y-3 rounded-2xl border border-amber-700 p-3">
                <p>
                  Diviser par 2 toutes ces charges ? Par exemple {formatKg(it.entries[0].sets[0].weightKg)} kg deviendra{' '}
                  {formatKg(it.entries[0].sets[0].weightKg / 2)} kg / haltère.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Button variant="secondary" onClick={() => setConfirm(null)}>
                    Annuler
                  </Button>
                  <Button onClick={() => decide(it.exerciseId, 'halved')}>Diviser par 2</Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                <Button variant="secondary" onClick={() => setConfirm(it.exerciseId)}>
                  C’était le total des 2 haltères
                </Button>
                <Button variant="secondary" onClick={() => decide(it.exerciseId, 'kept')}>
                  C’était déjà le poids d’un haltère
                </Button>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  )
}

/** Nombre d'exercices restant à vérifier (pour l'accueil et les réglages). */
export function usePendingDumbbellReview(): number {
  const n = useLiveQuery(async () => {
    const s = await db.settings.get('settings')
    if (!s?.dumbbellPerUnitSince) return 0
    return dumbbellReview(await db.sessions.toArray(), s.dumbbellPerUnitSince, s.dumbbellReview).length
  })
  return n ?? 0
}
