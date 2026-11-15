import type { PaceDisplay, Run } from '../db/types'
import { dayNumber, toDay } from './progress'

/** « 28:30 » → 1710 ; « 1:05:00 » → 3900 ; texte invalide → null. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(':')
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null
  const nums = parts.map(Number)
  const [h, m, s] = nums.length === 3 ? nums : [0, nums[0], nums[1]]
  if (s >= 60 || (nums.length === 3 && m >= 60)) return null
  const total = h * 3600 + m * 60 + s
  return total > 0 ? total : null
}

/** 1710 → « 28:30 » ; 3900 → « 1:05:00 ». */
export function formatDuration(sec: number): string {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

/** Allure en secondes par km. */
export function paceSecPerKm(r: Pick<Run, 'durationSec' | 'distanceKm'>): number {
  return r.distanceKm > 0 ? r.durationSec / r.distanceKm : 0
}

/** Vitesse en km/h. */
export function speedKmh(r: Pick<Run, 'durationSec' | 'distanceKm'>): number {
  return r.durationSec > 0 ? (r.distanceKm * 3600) / r.durationSec : 0
}

const comma = (n: number, digits: number) => n.toFixed(digits).replace('.', ',')

/** « 5:42 /km », « 10,5 km/h » ou les deux, selon le réglage. */
export function formatPace(r: Pick<Run, 'durationSec' | 'distanceKm'>, mode: PaceDisplay = 'min_km'): string {
  const pace = `${formatDuration(Math.round(paceSecPerKm(r)))} /km`
  const speed = `${comma(speedKmh(r), 1)} km/h`
  return mode === 'kmh' ? speed : mode === 'both' ? `${pace} · ${speed}` : pace
}

export function formatKm(n: number): string {
  return `${comma(n, n % 1 === 0 ? 0 : 2).replace(/,?0+$/, '')} km`
}

/** Courses depuis lundi (semaine en cours, heure locale). */
export function runsThisWeek(runs: Run[], now: Date): number {
  const today = dayNumber(toDay(now))
  const monday = today - ((now.getDay() + 6) % 7)
  return runs.filter((r) => dayNumber(r.date) >= monday && dayNumber(r.date) <= today).length
}
