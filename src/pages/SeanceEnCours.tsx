import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExerciseGuideToggle } from '../components/ExerciseGuide'
import ExercisePicker from '../components/ExercisePicker'
import NumberField from '../components/NumberField'
import { Button } from '../components/ui'
import { db } from '../db/db'
import { abandonSession, finishSession } from '../db/sessions'
import type { Exercise, SessionEntry, SessionSet, Settings, WorkoutSession } from '../db/types'
import { kgFieldLabel, kgUnit } from '../lib/dumbbells'
import { EQUIPMENT_LABELS } from '../lib/equipment'
import { formatLine, formatRest, newLine, sideLabel } from '../lib/programs'
import { askNotificationPermission, restTimer } from '../lib/restTimer'
import {
  buildEntry,
  changeEquipment,
  findPrevious,
  firstUnfinishedIndex,
  formatKg,
  formatSet,
  RIR_CHOICES,
  rirLabel,
  suggestProgression,
  targetFromLine,
  replaceEntry,
  setsByEquipment,
  validateSet,
  type Previous,
  type Suggestion,
} from '../lib/session'
import { useWakeLock } from '../lib/useWakeLock'
import { useEnableFocusMode } from '../lib/focusMode'
import { stopwatch, useStopwatch } from '../lib/stopwatch'
import { formatClock } from '../lib/timer'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export default function SeanceEnCours({
  initial,
  exercises,
  history,
  settings,
}: {
  initial: WorkoutSession
  exercises: Exercise[]
  history: WorkoutSession[] // séances terminées
  settings: Settings
}) {
  const navigate = useNavigate()
  const [session, setSession] = useState(initial)
  const [index, setIndex] = useState(() => firstUnfinishedIndex(initial))
  const [picker, setPicker] = useState<null | 'add' | 'replace'>(null)
  const [confirm, setConfirm] = useState<null | 'finish' | 'abandon' | 'remove'>(null)
  const [notif, setNotif] = useState(() => ('Notification' in window ? Notification.permission : 'denied'))
  const [minutes, setMinutes] = useState(0)
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises])

  useWakeLock(true)
  useEnableFocusMode()

  useEffect(() => {
    const update = () => setMinutes(Math.floor((Date.now() - Date.parse(session.startedAt)) / 60000))
    update()
    const t = setInterval(update, 15000)
    return () => clearInterval(t)
  }, [session.startedAt])

  // Sauvegarde continue : chaque changement est écrit tout de suite dans la base.
  function save(next: WorkoutSession) {
    const stamped = { ...next, lastActivityAt: new Date().toISOString() }
    setSession(stamped)
    void db.sessions.put(stamped)
  }
  function updateEntry(i: number, entry: SessionEntry) {
    save({ ...session, entries: session.entries.map((e, j) => (j === i ? entry : e)) })
  }

  const entry = session.entries[index] as SessionEntry | undefined
  const exercise = entry ? byId.get(entry.exerciseId) : undefined
  const previous = entry ? findPrevious(history, entry.exerciseId, entry.equipment, session.id) : undefined
  const suggestion = entry ? suggestProgression(previous, entry.target, entry.equipment, settings, !!exercise?.assisted) : null
  const doneCount = session.entries.reduce((n, e) => n + setsByEquipment(e).reduce((m, [, sets]) => m + sets.filter((s) => s.done).length, 0), 0)

  /** Valide (ou dé-valide) la série i ; `patch` permet d'enregistrer en même temps la durée du chrono. */
  function validate(i: number, patch?: Partial<SessionSet>) {
    if (!entry) return
    const wasDone = entry.sets[i].done
    const sets = patch ? entry.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) : entry.sets
    updateEntry(index, { ...entry, sets: validateSet(sets, i, !wasDone) })
    if (!wasDone) restTimer.start(entry.target?.restSeconds ?? settings.defaultRestSeconds)
  }

  function replaceWith(ex: Exercise) {
    const r = replaceEntry(session.entries, index, ex, history, settings.defaultRestSeconds)
    save({ ...session, entries: r.entries })
    setIndex(r.index)
  }

  function onPick(ex: Exercise) {
    if (picker === 'replace' && entry) {
      replaceWith(ex)
    } else {
      const built = buildEntry(ex, newLine(ex.id, settings.defaultRestSeconds), history)
      const at = session.entries.length ? index + 1 : 0
      const entries = [...session.entries.slice(0, at), built, ...session.entries.slice(at)]
      save({ ...session, entries })
      setIndex(at)
    }
    setPicker(null)
  }

  function removeCurrent() {
    save({ ...session, entries: session.entries.filter((_, j) => j !== index) })
    setIndex(Math.max(0, Math.min(index, session.entries.length - 2)))
  }

  const allDone = !!entry && entry.sets.length > 0 && entry.sets.every((s) => s.done)
  const isLast = index >= session.entries.length - 1
  const goNext = () => (isLast ? setConfirm('finish') : setIndex(index + 1))

  return (
    <div className="pb-8">
      {/* En-tête : nom de la séance et « Terminer ». */}
      <header className="flex items-center gap-3 px-3 pt-2" style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight">{session.templateName ?? 'Séance'}</h1>
          <p className="text-xs text-neutral-400">
            {minutes} min · {doneCount} série{doneCount > 1 ? 's' : ''} faite{doneCount > 1 ? 's' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirm('finish')}
          className="min-h-11 shrink-0 rounded-full bg-lime-400 px-4 font-semibold text-neutral-950 active:bg-lime-300"
        >
          Terminer
        </button>
      </header>

      {/* Bulles d'exercices : elles se partagent toute la largeur, toutes visibles sans défilement. */}
      {session.entries.length > 0 && (
        <nav
          className="grid gap-1.5 px-3 py-2"
          style={{ gridTemplateColumns: `repeat(${session.entries.length}, minmax(0, 1fr))` }}
          aria-label="Exercices de la séance"
        >
          {session.entries.map((e, i) => {
            const all = e.sets.length > 0 && e.sets.every((s) => s.done)
            return (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Exercice ${i + 1} : ${byId.get(e.exerciseId)?.name ?? ''}`}
                aria-current={i === index ? 'step' : undefined}
                className={`h-11 min-w-0 rounded-full text-lg font-semibold ${
                  i === index ? 'bg-lime-400 text-neutral-950' : all ? 'bg-lime-900 text-lime-200' : 'bg-neutral-800 text-neutral-200'
                }`}
              >
                {all && i !== index ? '✓' : i + 1}
              </button>
            )
          })}
        </nav>
      )}

      {!entry && (
        <div className="mx-4 mt-6 space-y-4 text-center">
          <p className="text-lg text-neutral-300">Aucun exercice pour l’instant.</p>
          <Button className="w-full" onClick={() => setPicker('add')}>
            + Ajouter un exercice
          </Button>
        </div>
      )}

      {entry && (
        <ExerciseCard
          key={`${index}-${entry.exerciseId}`}
          chronoKey={`${session.id}-${index}`}
          entry={entry}
          exercise={exercise}
          previous={previous}
          suggestion={suggestion}
          onChange={(e) => updateEntry(index, e)}
          onEquipment={(eq) => updateEntry(index, changeEquipment(entry, eq, history, session.id))}
          onValidate={validate}
          alternatives={(entry.target?.alternativeIds ?? []).map((id) => byId.get(id)).filter((x): x is Exercise => !!x && !x.archived)}
          onReplaceWith={replaceWith}
          allDone={allDone}
          nextLabel={isLast ? 'Terminer la séance' : 'Exercice suivant ›'}
          onNext={goNext}
        />
      )}

      {entry && (
        <div className="mt-4 space-y-3 px-4">
          {!allDone && (
            <Button className="w-full" variant="secondary" onClick={goNext}>
              {isLast ? 'Terminer la séance' : 'Exercice suivant ›'}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setPicker('replace')}>
              Remplacer
            </Button>
            <Button
              variant="secondary"
              onClick={() => (setsByEquipment(entry).some(([, sets]) => sets.some((x) => x.done)) ? setConfirm('remove') : removeCurrent())}
            >
              Retirer
            </Button>
          </div>
          <Button variant="secondary" className="w-full" onClick={() => setPicker('add')}>
            + Ajouter un exercice
          </Button>
        </div>
      )}

      {notif === 'default' && (
        <div className="mx-4 mt-4 flex items-center gap-3 rounded-2xl bg-neutral-900 p-3 text-sm text-neutral-300">
          <span className="flex-1">Être prévenu de la fin du repos même quand l’app est en arrière-plan ?</span>
          <button
            type="button"
            className="min-h-11 rounded-xl bg-neutral-800 px-3 font-semibold"
            onClick={async () => {
              const r = await askNotificationPermission()
              setNotif(r === 'unsupported' ? 'denied' : r)
            }}
          >
            Activer
          </button>
        </div>
      )}

      <label className="mt-6 block px-4">
        <span className="mb-2 block text-sm font-medium uppercase tracking-wide text-neutral-400">Note</span>
        <textarea
          value={session.note ?? ''}
          onChange={(e) => save({ ...session, note: e.target.value })}
          placeholder="Sensations, réglages machine…"
          className="min-h-24 w-full rounded-2xl border border-neutral-700 bg-neutral-900 p-3 text-lg focus:border-lime-400 focus:outline-none"
        />
      </label>

      {/* Tout en bas, replié : un tap le déplie. Il se replie à chaque changement d'exercice. */}
      {exercise && (
        <div className="mx-4 mt-6">
          <ExerciseGuideToggle key={`${index}-${exercise.id}`} ex={exercise} />
        </div>
      )}

      <div className="mt-6 flex flex-col items-center gap-2 px-4">
        <button type="button" className="min-h-11 text-neutral-400 underline" onClick={() => navigate('/')}>
          Aller à l’accueil (la séance continue)
        </button>
        <button type="button" className="min-h-11 text-red-300 underline" onClick={() => setConfirm('abandon')}>
          Abandonner la séance
        </button>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-30 flex items-start bg-black/60 p-4 pt-24" role="dialog">
          <div className="w-full space-y-4 rounded-3xl bg-neutral-900 p-5">
            <p className="text-xl font-semibold">
              {confirm === 'finish' ? 'Terminer la séance ?' : confirm === 'remove' ? 'Retirer cet exercice ?' : 'Abandonner la séance ?'}
            </p>
            <p className="text-neutral-300">
              {confirm === 'finish'
                ? 'Les séries non validées ne seront pas enregistrées.'
                : confirm === 'remove'
                  ? 'Ses séries déjà validées seront effacées de la séance.'
                  : 'Tout ce qui a été saisi pendant cette séance sera effacé.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Annuler
              </Button>
              <Button
                variant={confirm === 'finish' ? 'primary' : 'danger'}
                onClick={async () => {
                  if (confirm === 'remove') {
                    removeCurrent()
                    setConfirm(null)
                    return
                  }
                  restTimer.skip()
                  stopwatch.cancel()
                  if (confirm === 'finish') {
                    await finishSession(session.id)
                    navigate(`/seance/resume/${session.id}`, { replace: true })
                  } else {
                    await abandonSession(session.id)
                    navigate('/', { replace: true })
                  }
                }}
              >
                {confirm === 'finish' ? 'Terminer' : confirm === 'remove' ? 'Retirer' : 'Abandonner'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {picker && (
        <ExercisePicker
          title={picker === 'replace' ? 'Remplacer par…' : 'Ajouter un exercice'}
          onClose={() => setPicker(null)}
          onPick={onPick}
        />
      )}
    </div>
  )
}

function ExerciseCard({
  entry,
  exercise,
  previous,
  suggestion,
  onChange,
  onEquipment,
  onValidate,
  alternatives,
  onReplaceWith,
  allDone,
  nextLabel,
  onNext,
  chronoKey,
}: {
  chronoKey: string
  entry: SessionEntry
  exercise?: Exercise
  previous?: Previous
  suggestion: Suggestion | null
  onChange: (e: SessionEntry) => void
  onEquipment: (eq: Exercise['equipment'][number]) => void
  onValidate: (i: number, patch?: Partial<SessionSet>) => void
  alternatives: Exercise[]
  onReplaceWith: (ex: Exercise) => void
  allDone: boolean
  nextLabel: string
  onNext: () => void
}) {
  const timed = !!entry.target?.isTimed
  const target = entry.target ?? targetFromLine(newLine(entry.exerciseId, 90))
  const setSet = (i: number, patch: Partial<SessionSet>) => onChange({ ...entry, sets: entry.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const unit = kgUnit(entry.equipment)
  const fmtSet = (s: SessionSet) => formatSet(s, timed)

  function applySuggestion() {
    if (!suggestion || (suggestion.kind !== 'weight' && suggestion.kind !== 'duration')) return
    onChange({
      ...entry,
      sets: entry.sets.map((s) =>
        s.done ? s : suggestion.kind === 'weight' ? { ...s, weightKg: suggestion.weightKg } : { ...s, durationSec: suggestion.durationSec },
      ),
    })
  }

  return (
    <section className="mx-2 rounded-3xl bg-neutral-900 p-3">
      <h2 className="text-2xl font-bold leading-tight">{exercise?.name ?? 'Exercice supprimé'}</h2>
      <p className="text-sm text-neutral-400">
        {formatLine({ ...target, sets: entry.sets.length })} · repos {formatRest(target.restSeconds)}
        {exercise?.assisted && <span className="text-amber-300"> · assistance : moins de kg = plus dur</span>}
      </p>

      {exercise && exercise.equipment.length > 1 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {exercise.equipment.map((eq) => {
            // Séries déjà validées avec ce matériel (chaque matériel garde sa propre liste).
            const done = (eq === entry.equipment ? entry.sets : (entry.otherSets?.[eq] ?? [])).filter((x) => x.done).length
            return (
            <button
              key={eq}
              type="button"
              aria-pressed={entry.equipment === eq}
              onClick={() => eq !== entry.equipment && onEquipment(eq)}
              className={`min-h-10 rounded-full border px-3 text-base font-medium ${
                entry.equipment === eq ? 'border-lime-400 bg-lime-400 text-neutral-950' : 'border-neutral-700 text-neutral-200'
              }`}
            >
              {EQUIPMENT_LABELS[eq]}
              {done > 0 && <span className="ml-1 text-sm">· {done} ✓</span>}
            </button>
            )
          })}
        </div>
      )}

      {/* Toutes les séries l'une sous l'autre : vue d'ensemble, ✓ valide et lance le repos. */}
      {!timed && entry.equipment === 'barre' && <p className="mt-2 text-sm text-neutral-300">Charge : {unit}</p>}
      <ol className="mt-2 space-y-2">
        {entry.sets.map((s, i) => (
          <li
            key={`${i}-${entry.equipment}`}
            className={`rounded-2xl p-2 ${s.done ? 'bg-lime-950/60 ring-1 ring-lime-800' : 'bg-neutral-800/70'}`}
          >
            {timed ? (
              <div className="flex items-start gap-2">
                <span className="w-7 shrink-0 pt-3 text-center text-lg font-bold text-neutral-400">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  {s.done ? (
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-3xl font-semibold tabular-nums">{s.durationSec ?? 0} s</span>
                      <span className="text-lime-300">faite</span>
                      <button
                        type="button"
                        onClick={() => onValidate(i)}
                        aria-label={`Annuler la série ${i + 1}`}
                        className="h-14 w-16 rounded-2xl bg-lime-400 text-3xl font-bold text-neutral-950"
                      >
                        ✓
                      </button>
                    </div>
                  ) : (
                    <TimedSet
                      chronoKey={`${chronoKey}-${i}`}
                      targetSec={s.durationSec ?? target.repsMin}
                      setNumber={i + 1}
                      onDone={(sec) => onValidate(i, { durationSec: sec })}
                      onTargetChange={(n) => setSet(i, { durationSec: n })}
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-[1.75rem_1fr_1fr_4rem] items-end gap-2">
                <span className="pb-4 text-center text-lg font-bold text-neutral-400">{i + 1}</span>
                <NumberField big decimal label={kgFieldLabel(entry.equipment)} value={s.weightKg} onChange={(n) => setSet(i, { weightKg: n })} />
                <NumberField big label={target.perSide ? `reps / ${sideLabel(target)}` : 'reps'} value={s.reps} onChange={(n) => setSet(i, { reps: n })} />
                <button
                  type="button"
                  onClick={() => onValidate(i)}
                  aria-label={s.done ? `Annuler la série ${i + 1}` : `Valider la série ${i + 1}`}
                  className={`h-16 rounded-2xl text-3xl font-bold ${
                    s.done ? 'bg-lime-400 text-neutral-950' : 'bg-neutral-600 text-neutral-100 active:bg-neutral-500'
                  }`}
                >
                  ✓
                </button>
                <RirPicker value={s.rir} onChange={(rir) => setSet(i, { rir })} />
              </div>
            )}
          </li>
        ))}
      </ol>

      {allDone && (
        <button type="button" onClick={onNext} className="mt-2 h-16 w-full rounded-2xl bg-lime-400 text-2xl font-bold text-neutral-950 active:bg-lime-300">
          {nextLabel}
        </button>
      )}

      <p className="mt-3 rounded-xl bg-neutral-800/60 px-3 py-2 text-neutral-200">
        {previous ? (
          <>
            <span className="text-neutral-400">Dernière fois ({shortDate(previous.date)}) : </span>
            {previous.sets.map(fmtSet).join(' · ')}
          </>
        ) : (
          <span className="text-neutral-400">Première fois{exercise && exercise.equipment.length > 1 ? ` avec : ${EQUIPMENT_LABELS[entry.equipment]}` : ''}.</span>
        )}
      </p>

      {suggestion && (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-lime-700 bg-lime-950/40 px-3 py-2">
          <p className="flex-1 text-lime-200">
            {suggestion.kind === 'weight' && (
              <>
                ↑ Tu as tout réussi : essaie <strong>{formatKg(suggestion.weightKg)} {unit}</strong>
                {exercise?.assisted ? ' d’assistance' : ''} ({suggestion.increment > 0 ? '+' : '−'}
                {formatKg(Math.abs(suggestion.increment))})
              </>
            )}
            {suggestion.kind === 'duration' && (
              <>
                ↑ Tu as tout réussi : essaie <strong>{suggestion.durationSec} s</strong> (+{suggestion.increment} s)
              </>
            )}
            {suggestion.kind === 'hold' && (
              <span className="text-amber-200">
                ⚠ Haut de fourchette atteint, mais une série était à l’échec (RIR 0) : <strong>garde la charge</strong> et vise 1 à 2 reps en réserve.
              </span>
            )}
            {suggestion.kind === 'bodyweight' && (
              <>{exercise?.assisted ? '↑ Plus d’assistance : passe à la version sans machine !' : '↑ Haut de fourchette atteint : ajoute des répétitions ou du lest.'}</>
            )}
          </p>
          {(suggestion.kind === 'weight' || suggestion.kind === 'duration') && (
            <button type="button" onClick={applySuggestion} className="min-h-11 shrink-0 rounded-xl bg-lime-400 px-3 font-semibold text-neutral-950">
              Appliquer
            </button>
          )}
        </div>
      )}

      {alternatives.length > 0 && entry.sets.every((s) => !s.done) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {alternatives.map((alt) => (
            <button
              key={alt.id}
              type="button"
              onClick={() => onReplaceWith(alt)}
              className="min-h-11 rounded-full border border-neutral-600 px-4 text-base text-neutral-200 active:bg-neutral-800"
            >
              ⇄ Remplacer par : <strong>{alt.name}</strong>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            const last = entry.sets[entry.sets.length - 1]
            const { rir: _rir, ...lastNoRir } = last ?? ({} as SessionSet)
            const fresh: SessionSet = last
              ? { ...lastNoRir, done: false }
              : timed
                ? { weightKg: 0, reps: 0, durationSec: target.repsMin, done: false }
                : { weightKg: 0, reps: target.repsMin, done: false }
            onChange({ ...entry, sets: [...entry.sets, fresh] })
          }}
        >
          + Série
        </Button>
        <Button
          variant="secondary"
          // Une série validée ne s'efface pas d'un tap : il faut d'abord la dé-valider (✓).
          disabled={entry.sets.length === 0 || !!entry.sets[entry.sets.length - 1]?.done}
          onClick={() => onChange({ ...entry, sets: entry.sets.slice(0, -1) })}
        >
          − Série
        </Button>
      </div>
    </section>
  )
}

/**
 * RIR (répétitions en réserve) d'une série : 4 puces d'un tap, facultatif.
 * Un 2e tap sur la puce choisie l'enlève.
 */
function RirPicker({ value, onChange }: { value?: number; onChange: (rir: number | undefined) => void }) {
  return (
    <div className="col-span-4 flex items-center gap-1.5 pl-[2.25rem]">
      <span className="w-16 shrink-0 text-xs uppercase leading-tight tracking-wide text-neutral-400">En réserve</span>
      {RIR_CHOICES.map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={value === r}
          aria-label={r === 0 ? 'Échec : 0 rep en réserve' : `${rirLabel(r)} reps en réserve`}
          onClick={() => onChange(value === r ? undefined : r)}
          className={`min-h-10 flex-1 rounded-xl text-base font-semibold ${
            value === r ? (r === 0 ? 'bg-red-500 text-white' : 'bg-lime-400 text-neutral-950') : 'bg-neutral-700/70 text-neutral-200'
          }`}
        >
          {r === 0 ? 'Échec' : rirLabel(r)}
        </button>
      ))}
    </div>
  )
}

/**
 * Série chronométrée : gros bouton Démarrer, décompte jusqu'à la cible (vibration),
 * puis le chrono continue ; « Arrêter » enregistre la durée tenue et lance le repos.
 */
function TimedSet({
  chronoKey,
  targetSec,
  setNumber,
  onDone,
  onTargetChange,
}: {
  chronoKey: string
  targetSec: number
  setNumber: number
  onDone: (sec: number) => void
  onTargetChange: (sec: number) => void
}) {
  const { chrono, status } = useStopwatch()
  const [manual, setManual] = useState(false)
  const [manualSec, setManualSec] = useState(targetSec)
  const running = chrono?.key === chronoKey && status

  if (manual) {
    return (
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumberField big label="secondes tenues" value={manualSec} onChange={setManualSec} />
        </div>
        <button type="button" onClick={() => setManual(false)} className="h-16 rounded-2xl bg-neutral-700 px-3">
          Annuler
        </button>
        <button
          type="button"
          onClick={() => onDone(Math.max(0, Math.round(manualSec)))}
          aria-label={`Valider la série ${setNumber}`}
          className="h-16 w-16 rounded-2xl bg-lime-400 text-3xl font-bold text-neutral-950"
        >
          ✓
        </button>
      </div>
    )
  }

  if (running) {
    return (
      <div>
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 leading-none" aria-live="polite">
            <span className="block text-xs uppercase tracking-wide text-neutral-400">
              {status.reached ? `Objectif ${chrono.targetSec} s atteint · tenu ${status.elapsed} s` : `Objectif ${chrono.targetSec} s`}
            </span>
            <span className={`text-5xl font-bold tabular-nums ${status.reached ? 'text-lime-400' : ''}`}>
              {status.reached ? `+${formatClock(status.over)}` : formatClock(status.remaining)}
            </span>
          </p>
          <button
            type="button"
            onClick={() => onDone(stopwatch.stop())}
            className="h-16 rounded-2xl bg-red-500 px-4 text-xl font-bold text-white active:bg-red-400"
          >
            ■ Arrêter
          </button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-end gap-2">
        <div className="w-24 shrink-0">
          <NumberField label="objectif (s)" value={targetSec} onChange={onTargetChange} />
        </div>
        <button
          type="button"
          onClick={() => {
            restTimer.skip() // le repos est fini quand on démarre
            if (chrono) stopwatch.cancel()
            stopwatch.start(chronoKey, targetSec)
          }}
          aria-label={`Démarrer le chrono de la série ${setNumber}`}
          className="h-12 flex-1 rounded-2xl bg-lime-400 text-xl font-bold text-neutral-950 active:bg-lime-300"
        >
          ▶ Démarrer
        </button>
      </div>
      <button type="button" onClick={() => setManual(true)} className="mt-1 min-h-9 text-sm text-neutral-400 underline">
        Saisir la durée à la main
      </button>
    </div>
  )
}
