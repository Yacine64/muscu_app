import type { Equipment, SessionSet, WorkoutSession } from '../db/types'
import { roundKg } from './session'

/**
 * Unité affichée à côté d'une charge :
 * - haltères : « kg / haltère » (poids d'un seul haltère) ;
 * - barre : « kg total (barre comprise) » (la charge saisie est le total, barre comprise).
 */
export function kgUnit(equipment: Equipment | undefined): string {
  if (equipment === 'halteres') return 'kg / haltère'
  if (equipment === 'barre') return 'kg total (barre comprise)'
  return 'kg'
}

export type DumbbellDecision = 'halved' | 'kept'

export interface DumbbellReviewItem {
  exerciseId: string
  entries: { sessionId: string; date: string; sets: SessionSet[] }[]
}

/**
 * Séries aux haltères enregistrées avant le passage au « poids d'un haltère » (`before`),
 * regroupées par exercice, pour les exercices sur lesquels l'utilisateur n'a pas encore tranché.
 */
export function dumbbellReview(
  sessions: WorkoutSession[],
  before: string,
  decided: Record<string, DumbbellDecision> = {},
): DumbbellReviewItem[] {
  const map = new Map<string, DumbbellReviewItem>()
  const sorted = sessions.filter((s) => s.endedAt && s.startedAt < before).sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  for (const s of sorted) {
    for (const e of s.entries) {
      if (e.equipment !== 'halteres' || decided[e.exerciseId] || e.target?.isTimed) continue
      const sets = e.sets.filter((x) => x.done && x.weightKg > 0)
      if (!sets.length) continue
      const item = map.get(e.exerciseId) ?? { exerciseId: e.exerciseId, entries: [] }
      item.entries.push({ sessionId: s.id, date: s.startedAt, sets })
      map.set(e.exerciseId, item)
    }
  }
  return [...map.values()]
}

/** Divise par 2 les charges aux haltères de ces exercices, pour les séances d'avant `before`. Renvoie les séances modifiées. */
export function halveDumbbellWeights(sessions: WorkoutSession[], exerciseIds: string[], before: string): WorkoutSession[] {
  const ids = new Set(exerciseIds)
  const changed: WorkoutSession[] = []
  for (const s of sessions) {
    if (s.startedAt >= before) continue
    let touched = false
    const entries = s.entries.map((e) => {
      if (e.equipment !== 'halteres' || !ids.has(e.exerciseId)) return e
      touched = true
      return { ...e, sets: e.sets.map((x) => ({ ...x, weightKg: roundKg(x.weightKg / 2) })) }
    })
    if (touched) changed.push({ ...s, entries })
  }
  return changed
}

/** Libellé court pour les champs de saisie (le libellé complet est affiché une fois au-dessus des séries). */
export function kgFieldLabel(equipment: Equipment | undefined): string {
  return equipment === 'barre' ? 'kg total' : kgUnit(equipment)
}
