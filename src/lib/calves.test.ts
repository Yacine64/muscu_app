import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import { defaultEquipment } from './equipment'
import { calfRaisesWithDumbbells } from './migrations'
import { kgUnit } from './dumbbells'
import { buildSessionFromTemplate, entryVolume } from './session'

let n = 0
const seed = buildSeed(() => `id-${++n}`)
const calves = seed.exercises.find((e) => e.name === 'Mollets debout')!

describe('Mollets debout aux haltères (01/12)', () => {
  it('haltères ou machine, haltères par défaut', () => {
    expect(calves.equipment).toEqual(['halteres', 'machine'])
    expect(calves.defaultEquipment).toBe('halteres')
    expect(defaultEquipment(calves.equipment, calves.defaultEquipment)).toBe('halteres')
  })

  it('en séance : haltères choisis, « kg / haltère », volume des 2 haltères', () => {
    const s = buildSessionFromTemplate(seed.templates.find((t) => t.name === 'Séance 2 – Bas A')!, seed.exercises, [], 's', 'x')
    const e = s.entries.find((x) => x.exerciseId === calves.id)!
    expect(e.equipment).toBe('halteres')
    expect(kgUnit(e.equipment)).toBe('kg / haltère')
    expect(entryVolume({ ...e, sets: [{ weightKg: 10, reps: 12, done: true }] })).toBe(240)
  })

  it('le défaut choisi passe avant « machine », sinon la machine reste le défaut habituel', () => {
    expect(defaultEquipment(['barre', 'machine', 'halteres'])).toBe('machine')
    expect(defaultEquipment(['barre', 'machine', 'halteres'], 'barre')).toBe('barre')
    expect(defaultEquipment(['barre', 'machine'], 'halteres')).toBe('machine') // défaut impossible : ignoré
  })

  it('mise à jour v11 : ajoute les haltères aux mollets debout du téléphone, sans toucher au reste', () => {
    const phone = seed.exercises.map((e) => (e.id === calves.id ? { ...e, equipment: ['machine' as const], defaultEquipment: undefined } : e))
    const r = calfRaisesWithDumbbells(phone)
    expect(r.find((e) => e.id === calves.id)).toMatchObject({ equipment: ['halteres', 'machine'], defaultEquipment: 'halteres' })
    expect(r.filter((e) => e.id !== calves.id)).toEqual(phone.filter((e) => e.id !== calves.id))
    expect(calfRaisesWithDumbbells(r)).toEqual(r) // relancée : rien ne change
  })
})
