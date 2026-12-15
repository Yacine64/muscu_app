import rawExercises from '../data/exercises.json'
import { applyDetail, findDetail } from '../lib/exerciseDetails'
import type { Equipment, Exercise, Program, Settings, TemplateExercise, WorkoutTemplate } from './types'

type RawExercise = { name: string; primaryMuscle: string; secondaryMuscles: string[]; equipment: string[]; defaultEquipment?: string; assisted?: boolean }

// [nom de l'exercice, séries, reps min, reps max, repos (s), chronométré ?]
type LineOptions = { timed?: boolean; perSide?: 'bras' | 'jambe'; alternatives?: string[] }
type Line = [string, number, number, number, number, LineOptions?]
export type TemplateDef = { name: string; lines: Line[] }

const PROGRAM: TemplateDef[] = [
  {
    name: 'Séance A – Pecs, épaules, triceps',
    lines: [
      ['Développé couché', 4, 8, 10, 120],
      ['Développé incliné aux haltères', 3, 10, 12, 90],
      ['Écartés à la poulie', 3, 12, 15, 60, { alternatives: ['Pec deck'] }],
      ['Développé épaules', 3, 10, 12, 90],
      ['Élévations latérales', 3, 12, 15, 60],
      ['Extensions triceps à la poulie', 3, 12, 12, 60],
    ],
  },
  {
    name: 'Séance B – Dos, biceps, jambes',
    lines: [
      ['Tirage vertical prise large', 4, 8, 10, 120],
      ['Rowing assis à la poulie', 3, 10, 12, 90],
      ['Rowing un bras avec haltère', 3, 10, 10, 60, { perSide: 'bras' }],
      ['Presse à cuisses', 3, 10, 12, 120],
      ['Leg curl assis', 2, 12, 12, 60],
      ['Curl biceps aux haltères', 3, 10, 12, 60],
    ],
  },
  {
    name: 'Séance C – Haut du corps',
    lines: [
      ['Développé incliné aux haltères', 4, 8, 10, 120],
      ['Tirage vertical prise serrée', 4, 8, 10, 120],
      ['Dips assistés', 3, 10, 12, 90, { alternatives: ['Pompes'] }],
      ['Face pull', 3, 15, 15, 60, { alternatives: ['Oiseau à la machine'] }],
      ['Élévations latérales', 3, 12, 15, 60],
      ['Gainage (planche)', 3, 30, 45, 45, { timed: true }],
    ],
  },
]

/** Programme Haut / Bas (4 séances), demandé le 26/11 ; programme actif. */
export const HAUT_BAS_NAME = 'Programme Haut / Bas'
export const HAUT_BAS: TemplateDef[] = [
  {
    name: 'Séance 1 – Haut A',
    lines: [
      ['Développé couché', 4, 8, 10, 150],
      ['Développé incliné aux haltères', 3, 10, 12, 120],
      ['Tirage vertical prise large', 4, 8, 10, 120],
      ['Rowing assis à la poulie', 3, 10, 12, 90],
      ['Élévations latérales', 3, 12, 15, 90],
      ['Curl biceps aux haltères', 3, 10, 12, 90],
      ['Rotation externe à la poulie', 2, 15, 15, 60],
    ],
  },
  {
    name: 'Séance 2 – Bas A',
    lines: [
      ['Presse à cuisses', 4, 10, 12, 150],
      ['Fentes bulgares', 3, 10, 10, 120, { perSide: 'jambe' }],
      ['Leg extension', 3, 12, 15, 90],
      ['Leg curl assis', 3, 10, 12, 90],
      ['Mollets debout', 3, 12, 15, 90],
      ['Gainage (planche)', 3, 45, 60, 45, { timed: true }],
    ],
  },
  {
    name: 'Séance 3 – Haut B',
    lines: [
      ['Développé incliné aux haltères', 4, 8, 10, 150],
      ['Dips assistés', 3, 8, 12, 120, { alternatives: ['Pompes'] }],
      ['Tirage vertical prise serrée', 4, 8, 10, 120],
      ['Rowing un bras avec haltère', 3, 10, 10, 90, { perSide: 'bras' }],
      ['Face pull', 3, 15, 15, 90],
      ['Élévations latérales', 3, 12, 15, 90],
      ['Extensions triceps à la poulie', 3, 12, 12, 90],
    ],
  },
  {
    name: 'Séance 4 – Pecs + Bas B',
    lines: [
      ['Développé couché', 3, 12, 15, 120],
      ['Écartés à la poulie', 3, 12, 15, 90, { alternatives: ['Pec deck'] }],
      ['Soulevé de terre jambes tendues', 3, 8, 10, 150],
      ['Presse à cuisses', 3, 10, 12, 120],
      ['Leg curl assis', 3, 12, 12, 90],
      ['Mollets debout', 3, 12, 15, 90],
    ],
  },
]

/**
 * Programme Haut / Bas v2 – silhouette (15/12), 4 séances : lundi, mardi, jeudi, samedi ; programme actif.
 * Repris tel quel du fichier JSON fourni par l'utilisateur (programme-haut-bas-v2.json).
 */
export const HAUT_BAS_V2_NAME = 'Programme Haut / Bas v2 – silhouette'
export const HAUT_BAS_V2: TemplateDef[] = [
  {
    name: 'Séance 1 – Haut A (pecs, dos)',
    lines: [
      ['Développé couché', 3, 8, 10, 150],
      ['Tirage vertical prise large', 3, 8, 10, 120],
      ['Développé incliné aux haltères', 3, 10, 12, 120],
      ['Rowing assis à la poulie', 3, 10, 12, 90],
      ['Élévations latérales', 3, 12, 15, 60],
      ['Face pull', 3, 15, 20, 60, { alternatives: ['Oiseau à la machine'] }],
    ],
  },
  {
    name: 'Séance 2 – Bas A (quadriceps)',
    lines: [
      ['Presse à cuisses', 3, 10, 12, 150],
      ['Fentes bulgares', 2, 10, 12, 120, { perSide: 'jambe' }],
      ['Leg extension', 3, 12, 15, 90],
      ['Leg curl assis', 3, 10, 12, 90],
      ['Gainage (planche)', 3, 30, 45, 60, { timed: true }],
    ],
  },
  {
    name: 'Séance 3 – Haut B (pecs, dos, bras)',
    lines: [
      ['Développé incliné', 3, 8, 10, 150],
      ['Tirage vertical prise serrée', 3, 8, 10, 120],
      ['Écartés à la poulie', 3, 12, 15, 90, { alternatives: ['Pec deck'] }],
      ['Rowing un bras avec haltère', 3, 10, 12, 90, { perSide: 'bras', alternatives: ['Rowing assis à la poulie'] }],
      ['Élévations latérales', 3, 12, 15, 60],
      ['Extensions triceps à la poulie', 2, 12, 15, 60],
      ['Curl biceps aux haltères', 2, 10, 12, 60],
    ],
  },
  {
    name: 'Séance 4 – Bas B (fessiers, ischios)',
    lines: [
      ['Hip thrust', 3, 8, 12, 120],
      ['Soulevé de terre jambes tendues', 3, 8, 10, 150, { alternatives: ['Hyperextensions'] }],
      ['Presse à cuisses', 2, 12, 15, 120],
      ['Leg curl assis', 3, 10, 12, 90],
      ['Mollets debout', 3, 12, 15, 60],
    ],
  },
]

/** Crée des séances modèles à partir de leurs définitions (exercices retrouvés par leur nom). */
export function buildTemplates(defs: TemplateDef[], idOf: (name: string) => string | undefined, newId: () => string): WorkoutTemplate[] {
  return defs.map((t) => ({
    id: newId(),
    name: t.name,
    exercises: t.lines.map(([name, sets, repsMin, repsMax, restSeconds, opts = {}]): TemplateExercise => {
      const exerciseId = idOf(name)
      if (!exerciseId) throw new Error(`Exercice inconnu dans le programme : ${name}`)
      const alternativeIds = (opts.alternatives ?? []).map((n) => {
        const altId = idOf(n)
        if (!altId) throw new Error(`Remplacement inconnu dans le programme : ${n}`)
        return altId
      })
      return {
        exerciseId,
        sets,
        repsMin,
        repsMax,
        restSeconds,
        ...(opts.timed ? { isTimed: true } : {}),
        ...(opts.perSide ? { perSide: true } : {}),
        ...(opts.perSide === 'jambe' ? { sideUnit: 'jambe' as const } : {}),
        ...(alternativeIds.length ? { alternativeIds } : {}),
      }
    }),
  }))
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  defaultRestSeconds: 90,
  incrementBarbellKg: 2.5,
  incrementDumbbellKg: 1,
  measurementTypes: ['Tour de taille', 'Poitrine', 'Bras', 'Cuisse', 'Hanches'],
}

/** Construit toutes les données de départ. `newId` est injecté pour pouvoir tester. */
export function buildSeed(newId: () => string = () => crypto.randomUUID()) {
  const exercises: Exercise[] = (rawExercises as RawExercise[]).map((r) =>
    applyDetail(
      {
    id: newId(),
    name: r.name,
    primaryMuscle: r.primaryMuscle,
    secondaryMuscles: r.secondaryMuscles,
    equipment: r.equipment as Equipment[],
    isCustom: false,
    archived: false,
        ...(r.assisted ? { assisted: true } : {}),
        ...(r.defaultEquipment ? { defaultEquipment: r.defaultEquipment as Equipment } : {}),
      },
      findDetail(r.name),
    ),
  )

  const byName = new Map(exercises.map((e) => [e.name, e.id]))

  const idOf = (name: string) => byName.get(name)
  const abc = buildTemplates(PROGRAM, idOf, newId)
  const hautBas = buildTemplates(HAUT_BAS, idOf, newId)
  const hautBasV2 = buildTemplates(HAUT_BAS_V2, idOf, newId)
  const templates: WorkoutTemplate[] = [...abc, ...hautBas, ...hautBasV2]

  const programs: Program[] = [
    { id: newId(), name: 'Programme A / B / C', isActive: false, templateIds: abc.map((t) => t.id) },
    { id: newId(), name: HAUT_BAS_NAME, isActive: false, templateIds: hautBas.map((t) => t.id) },
    { id: newId(), name: HAUT_BAS_V2_NAME, isActive: true, templateIds: hautBasV2.map((t) => t.id) },
  ]

  return { exercises, templates, programs, settings: DEFAULT_SETTINGS }
}
