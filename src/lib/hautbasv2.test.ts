import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import { addHautBasProgram, addHautBasV2Program } from './migrations'
import { formatLine } from './programs'
import { buildSessionFromTemplate, nextTemplateId } from './session'
import { upgradeBackup } from './backup'

let n = 0
const seed = buildSeed(() => `id-${++n}`)
const nameOf = (id: string) => seed.exercises.find((e) => e.id === id)!.name
const tpl = (name: string) => seed.templates.find((t) => t.name === name)!
const lines = (name: string) =>
  tpl(name).exercises.map((l) => {
    const alt = l.alternativeIds?.length ? ` (remplacement : ${l.alternativeIds.map(nameOf).join(', ')})` : ''
    return `${nameOf(l.exerciseId)} : ${formatLine(l)}, repos ${l.restSeconds} s${alt}`
  })

describe('Programme Haut / Bas v2 – silhouette (15/12)', () => {
  it('Séance 1 – Haut A (pecs, dos)', () => {
    expect(lines('Séance 1 – Haut A (pecs, dos)')).toEqual([
      'Développé couché : 3 × 8–10, repos 150 s',
      'Tirage vertical prise large : 3 × 8–10, repos 120 s',
      'Développé incliné aux haltères : 3 × 10–12, repos 120 s',
      'Rowing assis à la poulie : 3 × 10–12, repos 90 s',
      'Élévations latérales : 3 × 12–15, repos 60 s',
      'Face pull : 3 × 15–20, repos 60 s (remplacement : Oiseau à la machine)',
    ])
  })
  it('Séance 2 – Bas A (quadriceps)', () => {
    expect(lines('Séance 2 – Bas A (quadriceps)')).toEqual([
      'Presse à cuisses : 3 × 10–12, repos 150 s',
      'Fentes bulgares : 2 × 10–12 / jambe, repos 120 s',
      'Leg extension : 3 × 12–15, repos 90 s',
      'Leg curl assis : 3 × 10–12, repos 90 s',
      'Gainage (planche) : 3 × 30–45 s, repos 60 s',
    ])
    expect(tpl('Séance 2 – Bas A (quadriceps)').exercises[4].isTimed).toBe(true)
  })
  it('Séance 3 – Haut B (pecs, dos, bras)', () => {
    expect(lines('Séance 3 – Haut B (pecs, dos, bras)')).toEqual([
      'Développé incliné : 3 × 8–10, repos 150 s',
      'Tirage vertical prise serrée : 3 × 8–10, repos 120 s',
      'Écartés à la poulie : 3 × 12–15, repos 90 s (remplacement : Pec deck)',
      'Rowing un bras avec haltère : 3 × 10–12 / bras, repos 90 s (remplacement : Rowing assis à la poulie)',
      'Élévations latérales : 3 × 12–15, repos 60 s',
      'Extensions triceps à la poulie : 2 × 12–15, repos 60 s',
      'Curl biceps aux haltères : 2 × 10–12, repos 60 s',
    ])
  })
  it('Séance 4 – Bas B (fessiers, ischios)', () => {
    expect(lines('Séance 4 – Bas B (fessiers, ischios)')).toEqual([
      'Hip thrust : 3 × 8–12, repos 120 s',
      'Soulevé de terre jambes tendues : 3 × 8–10, repos 150 s (remplacement : Hyperextensions)',
      'Presse à cuisses : 2 × 12–15, repos 120 s',
      'Leg curl assis : 3 × 10–12, repos 90 s',
      'Mollets debout : 3 × 12–15, repos 60 s',
    ])
  })
  it('est le programme actif ; la prochaine séance proposée est la Séance 1', () => {
    const active = seed.programs.find((p) => p.isActive)!
    expect(active.name).toBe('Programme Haut / Bas v2 – silhouette')
    expect(nextTemplateId(active, [])).toBe(tpl('Séance 1 – Haut A (pecs, dos)').id)
  })
})

describe('mise à jour v12 du téléphone : historique conservé', () => {
  // Téléphone avant la mise à jour : A/B/C + Haut / Bas (actif), et une séance faite au développé couché.
  const before = addHautBasProgram(
    { exercises: seed.exercises, templates: seed.templates.slice(0, 3), programs: [{ ...seed.programs[0], isActive: true }] },
    () => `old-${++n}`,
  )
  const bench = seed.exercises.find((e) => e.name === 'Développé couché')!
  const pastSession = {
    id: 'past',
    startedAt: '2026-12-10T18:00:00Z',
    endedAt: '2026-12-10T19:00:00Z',
    templateName: 'Séance 1 – Haut A',
    entries: [{ exerciseId: bench.id, equipment: 'machine' as const, sets: [{ weightKg: 50, reps: 10, done: true }] }],
  }
  const phone = { exercises: seed.exercises, templates: before.templates, programs: before.programs }
  const r = addHautBasV2Program(phone, () => `new-${++n}`)

  it('ajoute les 4 séances v2 et le programme v2, qui devient le seul actif ; le reste est gardé', () => {
    expect(r.added).toBe(true)
    expect(r.templates.slice(0, phone.templates.length)).toEqual(phone.templates)
    expect(r.templates.slice(phone.templates.length).map((t) => t.name)).toEqual([
      'Séance 1 – Haut A (pecs, dos)',
      'Séance 2 – Bas A (quadriceps)',
      'Séance 3 – Haut B (pecs, dos, bras)',
      'Séance 4 – Bas B (fessiers, ischios)',
    ])
    expect(r.programs.map((p) => [p.name, p.isActive])).toEqual([
      ['Programme A / B / C', false],
      ['Programme Haut / Bas', false],
      ['Programme Haut / Bas v2 – silhouette', true],
    ])
  })

  it('les exercices sont les mêmes : la charge de la dernière fois est reprise', () => {
    const t = r.templates.find((x) => x.name === 'Séance 1 – Haut A (pecs, dos)')!
    expect(t.exercises[0].exerciseId).toBe(bench.id)
    const s = buildSessionFromTemplate(t, seed.exercises, [pastSession as never], 's', '2026-12-15T18:00:00Z')
    expect(s.entries[0].equipment).toBe('machine')
    expect(s.entries[0].sets[0]).toMatchObject({ weightKg: 50, reps: 10 })
  })

  it('ne refait rien si les séances v2 existent déjà', () => {
    const again = addHautBasV2Program({ ...phone, templates: r.templates, programs: r.programs }, () => 'x')
    expect(again.added).toBe(false)
    expect(again.templates).toBe(r.templates)
  })

  it('une sauvegarde v11 restaurée reçoit le programme v2 actif, séances passées intactes', () => {
    const file = {
      app: 'muscu' as const,
      schemaVersion: 11,
      exportedAt: '2026-12-12T10:00:00Z',
      data: { exercises: seed.exercises, templates: phone.templates, programs: phone.programs, sessions: [pastSession], bodyWeights: [], measurements: [], settings: [], runs: [] },
    }
    const up = upgradeBackup(file as never, 12)
    expect(up.data.sessions).toEqual([pastSession])
    expect(up.data.programs.filter((p) => p.isActive).map((p) => p.name)).toEqual(['Programme Haut / Bas v2 – silhouette'])
  })
})
