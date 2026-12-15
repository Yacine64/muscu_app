// Modèle de données de l'app (voir CLAUDE.md, section « Modèle de données »).

export type Equipment = 'barre' | 'halteres' | 'machine' | 'poulie' | 'poids_du_corps' | 'autre'

export interface Exercise {
  id: string
  name: string
  primaryMuscle: string
  secondaryMuscles: string[]
  equipment: Equipment[]
  defaultEquipment?: Equipment // matériel choisi d'office en séance (sinon : machine, sinon le premier)
  instructions?: string // étapes d'exécution, une par ligne
  warnings?: string[] // points de vigilance (erreurs à éviter, sécurité)
  mediaUrl?: string // image, GIF ou vidéo : lien web, ou chemin d'un fichier fourni avec l'app (media/…)
  mediaType?: 'image' | 'gif' | 'video'
  mediaEndUrl?: string // 2e image : position finale (mediaUrl = position de départ)
  mediaSource?: string // origine et licence du média
  isCustom: boolean
  archived: boolean
  // Machine d'assistance (ex. dips assistés) : moins de kg = plus dur.
  assisted?: boolean
}

export interface Program {
  id: string
  name: string
  isActive: boolean
  templateIds: string[] // ordre des séances
}

export interface TemplateExercise {
  exerciseId: string
  sets: number
  repsMin: number // en secondes si isTimed
  repsMax: number // en secondes si isTimed
  restSeconds: number
  isTimed?: boolean // gainage : durée au lieu de répétitions
  perSide?: boolean // répétitions par côté (ex. rowing un bras, fentes bulgares) ; la charge est celle d'un seul haltère
  sideUnit?: 'bras' | 'jambe' // « 10 / bras » (par défaut) ou « 10 / jambe »
  alternativeIds?: string[] // remplacements proposés pendant la séance
}

export interface WorkoutTemplate {
  id: string
  name: string
  exercises: TemplateExercise[]
}

export interface SessionSet {
  weightKg: number
  reps: number
  durationSec?: number
  rir?: number // répétitions en réserve ressenties (0 = échec, 3 = 3 ou plus) ; facultatif
  done: boolean
}

/** Objectif copié depuis la séance modèle au démarrage (la séance modèle peut changer ensuite). */
export interface EntryTarget {
  sets?: number // nombre de séries prévu (absent dans les séances d'avant le 15/12)
  repsMin: number // en secondes si isTimed
  repsMax: number
  restSeconds: number
  isTimed?: boolean
  perSide?: boolean
  sideUnit?: 'bras' | 'jambe'
  alternativeIds?: string[]
}

export interface SessionEntry {
  exerciseId: string
  // Matériel réellement utilisé (décision utilisateur : historique séparé par matériel).
  equipment: Equipment
  target?: EntryTarget
  sets: SessionSet[] // séries du matériel actuellement choisi
  // Séries des autres matériels pendant la séance (ex. barre puis haltères) : chaque matériel a sa
  // propre liste ; à la fin de la séance, chacune devient une entrée séparée (historique distinct).
  otherSets?: Partial<Record<Equipment, SessionSet[]>>
}

export interface WorkoutSession {
  id: string
  templateId?: string
  templateName?: string // gardé pour l'historique, même si la séance modèle est supprimée
  startedAt: string
  endedAt?: string // vide = séance en cours
  lastActivityAt?: string // dernière saisie pendant la séance (sert si on oublie de la terminer)
  note?: string
  entries: SessionEntry[]
}

export interface BodyWeight {
  id: string
  date: string
  weightKg: number
}

export interface Measurement {
  id: string
  date: string
  type: string
  valueCm: number
}

/** Course à pied (saisie simple). */
export interface Run {
  id: string
  date: string // jour AAAA-MM-JJ
  durationSec: number
  distanceKm: number
}

export type PaceDisplay = 'min_km' | 'kmh' | 'both'

export interface Settings {
  id: 'settings'
  defaultRestSeconds: number
  incrementBarbellKg: number
  incrementDumbbellKg: number
  measurementTypes: string[]
  lastBackupAt?: string
  // Depuis cette date, la charge aux haltères = poids d'UN haltère. Les séances d'avant sont à vérifier.
  dumbbellPerUnitSince?: string
  // Choix de l'utilisateur pour les anciennes séances, par exercice : divisées par 2 ou laissées telles quelles.
  dumbbellReview?: Record<string, 'halved' | 'kept'>
  paceDisplay?: PaceDisplay // affichage de l'allure des courses (défaut : min/km)
}
