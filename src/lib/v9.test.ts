import { describe, expect, it } from 'vitest'
import { buildSeed } from '../db/seed'
import { missingSeedExercises } from './migrations'

const NEW = ['Fentes bulgares', 'Mollets debout', 'Soulevé de terre jambes tendues', 'Rotation externe à la poulie']
let n = 0
const seed = buildSeed(() => `id-${++n}`)

describe('4 nouveaux exercices (26/11)', () => {
  it('sont dans la banque de départ avec consignes, vigilance et 2 photos', () => {
    for (const name of NEW) {
      const e = seed.exercises.find((x) => x.name === name)!
      expect(e, name).toBeDefined()
      expect(e.instructions?.split('\n')).toHaveLength(4)
      expect(e.warnings).toHaveLength(3)
      expect(e.mediaUrl).toMatch(/\/0\.jpg$/)
      expect(e.mediaEndUrl).toMatch(/\/1\.jpg$/)
    }
  })

  it('la mise à jour v9 ajoute seulement ceux qui manquent, sans toucher aux autres', () => {
    const phone = seed.exercises
      .filter((e) => !NEW.includes(e.name))
      .map((e) => (e.name === 'Pompes' ? { ...e, instructions: 'Ma consigne perso' } : e))
    const added = missingSeedExercises(phone, seed.exercises, () => `new-${++n}`)
    expect(added.map((e) => e.name).sort()).toEqual([...NEW].sort())
    expect(added.every((e) => e.id.startsWith('new-'))).toBe(true)
    expect(missingSeedExercises([...phone, ...added], seed.exercises, () => 'x')).toEqual([]) // relancée : rien
  })

  it('un exercice déjà créé à la main avec le même nom n’est pas doublé', () => {
    const phone = [{ id: 'perso', name: 'fentes BULGARES', primaryMuscle: 'Quadriceps', secondaryMuscles: [], equipment: ['halteres' as const], isCustom: true, archived: false }]
    expect(missingSeedExercises(phone, seed.exercises, () => 'x').map((e) => e.name)).not.toContain('Fentes bulgares')
  })
})
