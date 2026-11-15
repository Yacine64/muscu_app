import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import BackButton from '../components/BackButton'
import NumberField from '../components/NumberField'
import PageHeader from '../components/PageHeader'
import { Button, Label, inputClass } from '../components/ui'
import { db } from '../db/db'
import type { Run } from '../db/types'
import { useLiveQuery } from '../db/useLiveQuery'
import { toDay } from '../lib/progress'
import { formatDuration, formatPace, parseDuration } from '../lib/runs'

/** Ajouter (`/courses/nouvelle`) ou modifier (`/courses/:id`) une course. */
export default function CourseForm() {
  const { id } = useParams()
  const data = useLiveQuery(async () => {
    const [run, settings] = await Promise.all([id ? db.runs.get(id) : undefined, db.settings.get('settings')])
    return { run: run ?? null, paceDisplay: settings?.paceDisplay ?? 'min_km' }
  }, [id])
  if (!data) return null
  if (id && !data.run) return <PageHeader title="Course introuvable" action={<BackButton />} />
  return <Form key={id ?? 'nouvelle'} run={data.run ?? undefined} paceDisplay={data.paceDisplay} />
}

function Form({ run, paceDisplay }: { run?: Run; paceDisplay: 'min_km' | 'kmh' | 'both' }) {
  const navigate = useNavigate()
  const today = toDay(new Date())
  const [date, setDate] = useState(run?.date ?? today)
  const [duration, setDuration] = useState(run ? formatDuration(run.durationSec) : '')
  const [distance, setDistance] = useState(run?.distanceKm ?? 5)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const durationSec = parseDuration(duration)
  const valid = durationSec !== null && distance > 0
  const preview = valid ? formatPace({ durationSec, distanceKm: distance }, paceDisplay) : null

  async function save() {
    if (!valid) return
    await db.runs.put({ id: run?.id ?? crypto.randomUUID(), date, durationSec, distanceKm: Math.round(distance * 100) / 100 })
    navigate(-1)
  }

  return (
    <>
      <PageHeader title={run ? 'Modifier la course' : 'Ajouter une course'} action={<BackButton />} />
      <form
        className="space-y-5 px-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="block">
          <Label>Date</Label>
          <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} className={inputClass} />
        </label>

        <label className="block">
          <Label>Durée (mm:ss ou h:mm:ss)</Label>
          <input
            type="text"
            inputMode="numeric"
            value={duration}
            onChange={(e) => setDuration(e.target.value.replace(/[^\d:]/g, ''))}
            placeholder="ex. 28:30"
            className={`${inputClass} text-center text-3xl font-semibold`}
            aria-invalid={duration !== '' && durationSec === null}
          />
          {duration !== '' && durationSec === null && <span className="mt-1 block text-amber-400">Format attendu : 28:30 ou 1:05:00</span>}
          {/* Le pavé numérique n'a pas toujours « : » : boutons pour l'ajouter. */}
          <div className="mt-2 flex gap-2">
            <button type="button" className="min-h-11 rounded-xl bg-neutral-800 px-4 text-xl" onClick={() => setDuration(duration + ':')}>
              :
            </button>
            <button type="button" className="min-h-11 rounded-xl bg-neutral-800 px-4" onClick={() => setDuration(duration.slice(0, -1))}>
              ⌫
            </button>
          </div>
        </label>

        <NumberField big decimal label="Distance (km)" value={distance} onChange={setDistance} />

        <div className="rounded-2xl bg-neutral-900 p-4 text-center">
          <span className="block text-sm uppercase tracking-wide text-neutral-400">Allure moyenne</span>
          <span className="text-3xl font-bold">{preview ?? '—'}</span>
        </div>

        <Button type="submit" className="w-full" disabled={!valid}>
          Enregistrer la course
        </Button>

        {run &&
          (!confirmDelete ? (
            <div className="text-center">
              <button type="button" className="min-h-11 text-red-300 underline" onClick={() => setConfirmDelete(true)}>
                Supprimer cette course
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-red-900 bg-neutral-900 p-4">
              <p className="text-lg">Supprimer définitivement cette course ?</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                  Annuler
                </Button>
                <Button
                  variant="danger"
                  onClick={async () => {
                    await db.runs.delete(run.id)
                    navigate(-1)
                  }}
                >
                  Supprimer
                </Button>
              </div>
            </div>
          ))}
      </form>
    </>
  )
}
