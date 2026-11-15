import { useSyncExternalStore } from 'react'
import { vibrateEnd } from './restTimer'

/**
 * Chronomètre des exercices en secondes (gainage…) : décompte jusqu'à la durée cible,
 * vibration à la cible, puis il continue de compter jusqu'à « Arrêter ».
 * L'heure de départ est gardée dans le stockage du navigateur : fermer l'app ne le perd pas.
 */
export interface Chrono {
  key: string // séance + exercice + série
  startedAt: number // ms
  targetSec: number
  vibrated?: boolean
}

/** Où en est le chrono : secondes écoulées, restantes avant la cible, ou dépassement. */
export function chronoStatus(c: Pick<Chrono, 'startedAt' | 'targetSec'>, now: number) {
  const elapsed = Math.max(0, Math.floor((now - c.startedAt) / 1000))
  return { elapsed, remaining: Math.max(0, c.targetSec - elapsed), over: Math.max(0, elapsed - c.targetSec), reached: elapsed >= c.targetSec }
}

const KEY = 'muscu.chrono'
function load(): Chrono | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Chrono) : null
  } catch {
    return null
  }
}
function persist(c: Chrono | null) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c))
    else localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

let chrono: Chrono | null = load()
let now = Date.now()
let snapshot = { chrono, now }
const listeners = new Set<() => void>()
let tick: ReturnType<typeof setInterval> | undefined

function emit() {
  snapshot = { chrono, now }
  listeners.forEach((l) => l())
}

function schedule() {
  clearInterval(tick)
  if (!chrono) return
  tick = setInterval(() => {
    now = Date.now()
    if (chrono && !chrono.vibrated && chronoStatus(chrono, now).reached) {
      chrono = { ...chrono, vibrated: true }
      persist(chrono)
      vibrateEnd()
    }
    emit()
  }, 200)
}

export const stopwatch = {
  start(key: string, targetSec: number) {
    now = Date.now()
    chrono = { key, startedAt: now, targetSec: Math.max(1, targetSec) }
    persist(chrono)
    schedule()
    emit()
  },
  /** Arrête et renvoie la durée tenue (en secondes). */
  stop(): number {
    const elapsed = chrono ? chronoStatus(chrono, Date.now()).elapsed : 0
    chrono = null
    persist(null)
    schedule()
    emit()
    return elapsed
  },
  cancel() {
    chrono = null
    persist(null)
    schedule()
    emit()
  },
}

export function useStopwatch() {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => snapshot,
  )
  return { chrono: snap.chrono, status: snap.chrono ? chronoStatus(snap.chrono, snap.now) : null }
}

schedule()
