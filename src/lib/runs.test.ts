import { describe, expect, it } from 'vitest'
import { formatDuration, formatKm, formatPace, parseDuration, paceSecPerKm, runsThisWeek, speedKmh } from './runs'

describe('durée de course', () => {
  it('lit mm:ss et h:mm:ss', () => {
    expect(parseDuration('28:30')).toBe(1710)
    expect(parseDuration('1:05:00')).toBe(3900)
    expect(parseDuration(' 45:00 ')).toBe(2700)
    expect(parseDuration('75:10')).toBe(4510) // 75 minutes acceptées en mm:ss
  })
  it('refuse une saisie invalide', () => {
    for (const t of ['', '28', '28:75', '1:65:00', 'a:b', '0:00', '1:2:3:4']) expect(parseDuration(t), t).toBeNull()
  })
  it('affiche la durée', () => {
    expect(formatDuration(1710)).toBe('28:30')
    expect(formatDuration(3900)).toBe('1:05:00')
  })
})

describe('allure', () => {
  const run = { durationSec: 1710, distanceKm: 5 } // 28:30 pour 5 km
  it('calcule min/km et km/h', () => {
    expect(paceSecPerKm(run)).toBe(342)
    expect(speedKmh(run)).toBeCloseTo(10.526, 3)
  })
  it('s’affiche selon le réglage', () => {
    expect(formatPace(run)).toBe('5:42 /km')
    expect(formatPace(run, 'kmh')).toBe('10,5 km/h')
    expect(formatPace(run, 'both')).toBe('5:42 /km · 10,5 km/h')
  })
  it('affiche les km', () => {
    expect(formatKm(5)).toBe('5 km')
    expect(formatKm(7.25)).toBe('7,25 km')
    expect(formatKm(10.5)).toBe('10,5 km')
  })
})

it('compte les courses de la semaine (depuis lundi)', () => {
  const now = new Date(2026, 10, 15, 13) // dimanche 15 novembre 2026
  const runs = ['2026-11-09', '2026-11-12', '2026-11-08'].map((date, i) => ({ id: String(i), date, durationSec: 1800, distanceKm: 5 }))
  expect(runsThisWeek(runs, now)).toBe(2)
})
