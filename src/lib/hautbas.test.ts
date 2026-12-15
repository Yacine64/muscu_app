import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import { addHautBasProgram } from './migrations'
import { formatLine, formatRest } from './programs'
import { buildSessionFromTemplate, entryVolume, nextTemplateId } from './session'

let n = 0
const seed = buildSeed(() => `id-${++n}`)
const nameOf = (id: string) => seed.exercises.find((e) => e.id === id)!.name
const tpl = (name: string) => seed.templates.find((t) => t.name === name)!
const lines = (name: string) => tpl(name).exercises.map((l) => `${nameOf(l.exerciseId)} : ${formatLine(l)}, repos ${l.restSeconds} s`)

describe('Programme Haut / Bas (26/11)', () => {
  it('Séance 1 – Haut A', () => {
    expect(lines('Séance 1 – Haut A')).toEqual([
      'Développé couché : 4 × 8–10, repos 150 s',
      'Développé incliné aux haltères : 3 × 10–12, repos 120 s',
      'Tirage vertical prise large : 4 × 8–10, repos 120 s',
      'Rowing assis à la poulie : 3 × 10–12, repos 90 s',
      'Élévations latérales : 3 × 12–15, repos 90 s',
      'Curl biceps aux haltères : 3 × 10–12, repos 90 s',
      'Rotation externe à la poulie : 2 × 15, repos 60 s',
    ])
  })
  it('Séance 2 – Bas A (fentes par jambe, gainage en secondes)', () => {
    expect(lines('Séance 2 – Bas A')).toEqual([
      'Presse à cuisses : 4 × 10–12, repos 150 s',
      'Fentes bulgares : 3 × 10 / jambe, repos 120 s',
      'Leg extension : 3 × 12–15, repos 90 s',
      'Leg curl assis : 3 × 10–12, repos 90 s',
      'Mollets debout : 3 × 12–15, repos 90 s',
      'Gainage (planche) : 3 × 45–60 s, repos 45 s',
    ])
    expect(tpl('Séance 2 – Bas A').exercises[5].isTimed).toBe(true)
  })
  it('Séance 3 – Haut B (dips → pompes, rowing par bras)', () => {
    expect(lines('Séance 3 – Haut B')).toEqual([
      'Développé incliné aux haltères : 4 × 8–10, repos 150 s',
      'Dips assistés : 3 × 8–12, repos 120 s',
      'Tirage vertical prise serrée : 4 × 8–10, repos 120 s',
      'Rowing un bras avec haltère : 3 × 10 / bras, repos 90 s',
      'Face pull : 3 × 15, repos 90 s',
      'Élévations latérales : 3 × 12–15, repos 90 s',
      'Extensions triceps à la poulie : 3 × 12, repos 90 s',
    ])
    expect(tpl('Séance 3 – Haut B').exercises[1].alternativeIds!.map(nameOf)).toEqual(['Pompes'])
  })
  it('Séance 4 – Pecs + Bas B (écartés → pec deck)', () => {
    expect(lines('Séance 4 – Pecs + Bas B')).toEqual([
      'Développé couché : 3 × 12–15, repos 120 s',
      'Écartés à la poulie : 3 × 12–15, repos 90 s',
      'Soulevé de terre jambes tendues : 3 × 8–10, repos 150 s',
      'Presse à cuisses : 3 × 10–12, repos 120 s',
      'Leg curl assis : 3 × 12, repos 90 s',
      'Mollets debout : 3 × 12–15, repos 90 s',
    ])
    expect(tpl('Séance 4 – Pecs + Bas B').exercises[1].alternativeIds!.map(nameOf)).toEqual(['Pec deck'])
  })
  it('affiche « 2 min 30 » pour 150 s', () => expect(formatRest(150)).toBe('2 min 30'))

  it('la prochaine séance proposée est la Séance 1', () => {
    const program = seed.programs.find((p) => p.name === 'Programme Haut / Bas')
    expect(tpl('Séance 1 – Haut A').id).toBe(nextTemplateId(program, []))
  })

  it('fentes bulgares en séance : « / jambe », volume × 2 (jamais × 4)', () => {
    const s = buildSessionFromTemplate(tpl('Séance 2 – Bas A'), seed.exercises, [], 's', '2026-11-26T10:00:00Z')
    const fentes = s.entries[1]
    expect(fentes.target).toMatchObject({ perSide: true, sideUnit: 'jambe' })
    expect(fentes.equipment).toBe('halteres')
    expect(entryVolume({ ...fentes, sets: [{ weightKg: 10, reps: 10, done: true }] })).toBe(200)
  })
})

describe('mise à jour v10 du téléphone', () => {
  const phone = {
    exercises: seed.exercises,
    templates: seed.templates.slice(0, 3),
    programs: [{ ...seed.programs[0], isActive: true }],
  }
  const r = addHautBasProgram(phone, () => `new-${++n}`)

  it('ajoute les 4 séances et le programme, qui devient actif ; A/B/C est gardé', () => {
    expect(r.added).toBe(true)
    expect(r.templates.map((t) => t.name).slice(3)).toEqual(['Séance 1 – Haut A', 'Séance 2 – Bas A', 'Séance 3 – Haut B', 'Séance 4 – Pecs + Bas B'])
    expect(r.templates.slice(0, 3)).toEqual(phone.templates)
    expect(r.programs.map((p) => [p.name, p.isActive])).toEqual([
      ['Programme A / B / C', false],
      ['Programme Haut / Bas', true],
    ])
    expect(r.programs[1].templateIds).toEqual(r.templates.slice(3).map((t) => t.id))
  })

  it('ne refait rien si les séances existent déjà', () => {
    const again = addHautBasProgram({ ...phone, templates: r.templates, programs: r.programs }, () => 'x')
    expect(again.added).toBe(false)
    expect(again.templates).toBe(r.templates)
  })
})
