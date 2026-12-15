import { buildTemplates, HAUT_BAS, HAUT_BAS_NAME, HAUT_BAS_V2, HAUT_BAS_V2_NAME, type TemplateDef } from '../db/seed'
import type { Exercise, Program, WorkoutSession, WorkoutTemplate } from '../db/types'
import { normalize } from './text'

/**
 * Mise à jour v5 des données déjà présentes sur le téléphone (corrections du 14/11) :
 * - ajoute les exercices de départ qui manquent (comparaison par nom, sans renommer ni supprimer) ;
 * - Développé couché : haltères en plus de barre et machine ;
 * - Séance B : « Leg curl » → « Leg curl assis » ; Séance C : « Développé incliné » → « … aux haltères » ;
 * - Rowing un bras : « par bras » (séances modèles et séances déjà faites, pour le volume) ;
 * - Remplacements proposés : Face pull → Oiseau à la machine ; Dips assistés → Pompes.
 * Les lignes déjà modifiées par l'utilisateur (autre exercice) ne sont pas touchées.
 */
export function migrateV5(
  data: { exercises: Exercise[]; templates: WorkoutTemplate[]; sessions: WorkoutSession[] },
  seedExercises: Exercise[],
  newId: () => string,
) {
  const key = (name: string) => normalize(name)
  const known = new Set(data.exercises.map((e) => key(e.name)))
  const added: Exercise[] = seedExercises.filter((e) => !known.has(key(e.name))).map((e) => ({ ...e, id: newId() }))
  const all = [...data.exercises, ...added]
  // Exercice de départ (non personnalisé) par nom.
  const idOf = (name: string) => all.find((e) => key(e.name) === key(name) && !e.isCustom)?.id ?? all.find((e) => key(e.name) === key(name))?.id

  const exercises = data.exercises.map((e) =>
    !e.isCustom && key(e.name) === key('Développé couché') && !e.equipment.includes('halteres')
      ? { ...e, equipment: [...e.equipment, 'halteres' as const] }
      : e,
  )

  const legCurl = idOf('Leg curl')
  const legCurlAssis = idOf('Leg curl assis')
  const incline = idOf('Développé incliné')
  const inclineDb = idOf('Développé incliné aux haltères')
  const rowing = idOf('Rowing un bras avec haltère')
  const alternatives: [string | undefined, string | undefined][] = [
    [idOf('Face pull'), idOf('Oiseau à la machine')],
    [idOf('Dips assistés'), idOf('Pompes')],
  ]

  const templates = data.templates.map((t) => {
    const isB = key(t.name).startsWith(key('Séance B'))
    const isC = key(t.name).startsWith(key('Séance C'))
    return {
      ...t,
      exercises: t.exercises.map((l) => {
        let line = { ...l }
        if (isB && legCurl && legCurlAssis && line.exerciseId === legCurl) line.exerciseId = legCurlAssis
        if (isC && incline && inclineDb && line.exerciseId === incline) line.exerciseId = inclineDb
        if (rowing && line.exerciseId === rowing && line.perSide === undefined) line.perSide = true
        for (const [from, to] of alternatives) {
          if (from && to && line.exerciseId === from && !line.alternativeIds?.length) line = { ...line, alternativeIds: [to] }
        }
        return line
      }),
    }
  })

  const sessions = data.sessions.map((s) =>
    rowing && s.entries.some((e) => e.exerciseId === rowing && e.target && e.target.perSide === undefined)
      ? {
          ...s,
          entries: s.entries.map((e) =>
            e.exerciseId === rowing && e.target && e.target.perSide === undefined ? { ...e, target: { ...e.target, perSide: true } } : e,
          ),
        }
      : s,
  )

  return { added, exercises, templates, sessions }
}

/**
 * Mise à jour v8 (retours du 18/11) : « Pec deck » devient un remplacement proposé pour
 * « Écartés à la poulie », dans les séances modèles et dans une séance en cours.
 * On ajoute à la liste existante sans rien retirer ; rien ne change si c'est déjà fait.
 */
export function migrateV8(data: { exercises: Exercise[]; templates: WorkoutTemplate[]; sessions: WorkoutSession[] }) {
  const key = (name: string) => normalize(name)
  const find = (name: string) =>
    data.exercises.find((e) => key(e.name) === key(name) && !e.isCustom) ?? data.exercises.find((e) => key(e.name) === key(name))
  const flyes = find('Écartés à la poulie')?.id
  const pecDeck = find('Pec deck')?.id
  if (!flyes || !pecDeck) return { templates: data.templates, sessions: data.sessions }
  const add = (ids: string[] | undefined) => (ids?.includes(pecDeck) ? ids : [...(ids ?? []), pecDeck])

  const templates = data.templates.map((t) => ({
    ...t,
    exercises: t.exercises.map((l) => (l.exerciseId === flyes ? { ...l, alternativeIds: add(l.alternativeIds) } : l)),
  }))
  const sessions = data.sessions.map((s) =>
    s.endedAt
      ? s
      : {
          ...s,
          entries: s.entries.map((e) =>
            e.exerciseId === flyes && e.target ? { ...e, target: { ...e.target, alternativeIds: add(e.target.alternativeIds) } } : e,
          ),
        },
  )
  return { templates, sessions }
}

/**
 * Ajoute à la banque les exercices de départ qui manquent (comparaison par nom, accents et casse ignorés).
 * Ne renomme, ne modifie et ne supprime rien. Sert aux nouveaux exercices fournis par l'utilisateur (v9 : 26/11).
 */
export function missingSeedExercises(existing: Exercise[], seedExercises: Exercise[], newId: () => string): Exercise[] {
  const known = new Set(existing.map((e) => normalize(e.name)))
  return seedExercises.filter((e) => !known.has(normalize(e.name))).map((e) => ({ ...e, id: newId() }))
}

/**
 * Mise à jour v10 (26/11) : ajoute les 4 séances du « Programme Haut / Bas » et ce programme, qui devient
 * le programme actif. Les séances et programmes existants ne sont pas modifiés (A/B/C reste disponible).
 * Rien n'est fait si la séance « Séance 1 – Haut A » existe déjà.
 */
export function addHautBasProgram(
  data: { exercises: Exercise[]; templates: WorkoutTemplate[]; programs: Program[] },
  newId: () => string,
): { templates: WorkoutTemplate[]; programs: Program[]; added: boolean } {
  return addProgram(data, HAUT_BAS, HAUT_BAS_NAME, newId)
}

/**
 * Mise à jour v12 (15/12) : ajoute les 4 séances du « Programme Haut / Bas v2 – silhouette » et ce programme,
 * qui devient le programme actif. Les autres programmes, séances et l'historique ne sont pas modifiés.
 * Rien n'est fait si la séance « Séance 1 – Haut A (pecs, dos) » existe déjà.
 */
export function addHautBasV2Program(
  data: { exercises: Exercise[]; templates: WorkoutTemplate[]; programs: Program[] },
  newId: () => string,
): { templates: WorkoutTemplate[]; programs: Program[]; added: boolean } {
  return addProgram(data, HAUT_BAS_V2, HAUT_BAS_V2_NAME, newId)
}

/**
 * Ajoute un programme (et ses séances) qui devient le programme actif ; les exercices sont retrouvés par leur nom,
 * donc l'historique (charges, records) continue. Ne fait rien si la première séance existe déjà.
 */
function addProgram(
  data: { exercises: Exercise[]; templates: WorkoutTemplate[]; programs: Program[] },
  defsIn: TemplateDef[],
  programName: string,
  newId: () => string,
): { templates: WorkoutTemplate[]; programs: Program[]; added: boolean } {
  const key = (name: string) => normalize(name)
  if (data.templates.some((t) => key(t.name) === key(defsIn[0].name))) return { ...data, added: false }
  const idOf = (name: string) =>
    (data.exercises.find((e) => key(e.name) === key(name) && !e.isCustom) ?? data.exercises.find((e) => key(e.name) === key(name)))?.id
  // Par sécurité, une ligne dont l'exercice est introuvable est ignorée (au lieu de bloquer la mise à jour).
  const defs: TemplateDef[] = defsIn.map((d) => ({
    ...d,
    lines: d.lines
      .filter(([name]) => idOf(name))
      .map(([n, a, b, c, r, o]) => [n, a, b, c, r, o && { ...o, alternatives: o.alternatives?.filter((x) => idOf(x)) }] as TemplateDef['lines'][number]),
  }))
  const created = buildTemplates(defs, idOf, newId)
  const program: Program = { id: newId(), name: programName, isActive: true, templateIds: created.map((t) => t.id) }
  return {
    templates: [...data.templates, ...created],
    programs: [...data.programs.map((p) => ({ ...p, isActive: false })), program],
    added: true,
  }
}

/**
 * Mise à jour v11 (01/12) : « Mollets debout » peut se faire aux haltères, choisis par défaut
 * (la salle n'a pas de machine). Ne touche qu'à l'exercice de départ, et ne change pas un défaut déjà choisi.
 */
export function calfRaisesWithDumbbells(exercises: Exercise[]): Exercise[] {
  return exercises.map((e) => {
    if (e.isCustom || normalize(e.name) !== normalize('Mollets debout')) return e
    const equipment = e.equipment.includes('halteres') ? e.equipment : (['halteres', ...e.equipment] as Exercise['equipment'])
    return { ...e, equipment, defaultEquipment: e.defaultEquipment ?? 'halteres' }
  })
}
