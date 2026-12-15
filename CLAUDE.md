# Muscu – app de musculation perso

PWA personnelle (un seul utilisateur, sans compte ni serveur) pour suivre ses entraînements de musculation sur Android, hors ligne. Interface en français, mobile d'abord, thème sombre, lisible en salle (gros boutons, gros chiffres, pavé numérique).

Le cahier des charges complet a été fourni par l'utilisateur (Yacine) ; ce fichier en est le résumé de travail.

## Stack

- TypeScript, React + Vite
- vite-plugin-pwa (service worker, manifest) — tout doit marcher hors ligne après le premier chargement
- IndexedDB via Dexie.js (à partir de l'étape 2), schéma versionné
- Recharts (étape 5)
- Tailwind CSS v4 (plugin `@tailwindcss/vite`, import dans `src/index.css`)
- React Router en mode hash (`HashRouter`), compatible GitHub Pages
- Vitest pour la logique (calculs, base de données, export/import)
- GitHub Pages, déployé par GitHub Actions (`.github/workflows/deploy.yml`) à chaque push sur `main`

Pas de backend, pas de donnée envoyée sur Internet. **Aucune bibliothèque en plus de cette liste sans l'accord de l'utilisateur.**

## Commandes

```bash
npm install        # installer les dépendances
npm run dev        # serveur de dev (http://localhost:5173)
npm run build      # vérification TypeScript + build de production dans dist/
npm run preview    # servir le build (le service worker n'est actif qu'ici, pas en dev)
npm test           # tests Vitest (une fois)
npm run test:watch # tests en continu
npm run lint       # oxlint
```

`BASE_PATH` (ex. `/muscu_app/`) fixe le chemin de base du build ; le workflow le règle sur le nom du dépôt. Par défaut `/`.

## Organisation

- `src/App.tsx` : routes ; `src/components/BottomNav.tsx` : barre à 5 onglets
- `src/pages/` : Accueil, Séance, Programmes, Exercices, Progrès, Réglages (icône en haut de l'accueil)
- `src/pages/Exercices.tsx` (liste, filtres gardés dans l'URL), `ExerciceFiche.tsx`, `ExerciceForm.tsx`
- `src/pages/Programmes.tsx` (liste), `ProgrammeEdit.tsx` (`/programmes/:id`), `SeanceModele.tsx` (`/programmes/seance/:id`, enregistrement à chaque modification)
- `src/pages/Seance.tsx` (liste des séances ou séance en cours), `SeanceApercu.tsx` (`/seance/apercu/:id`, lecture seule, `?depuis=programmes` ajoute « Modifier » ; redirige vers `/seance` si une séance est en cours), `SeanceEnCours.tsx` (saisie, sauvegarde continue, Wake Lock), `SeanceResume.tsx` (`/seance/resume/:id`) ; `Accueil.tsx` (prochaine séance, reprise, semaine)
- `src/pages/Progres.tsx` (`?vue=corps|exercices|courses|historique` : poids + moyenne 7 j, mensurations, liste des exercices, courses (graphiques allure et distance), historique séances + courses) ; `CourseForm.tsx` (`/courses/nouvelle`, `/courses/:id` : ajout, modification, suppression) ; détail d'une séance passée = `SeanceResume` sur `/progres/seance/:id` (suppression, et « Changer d'exercice » par ligne pour corriger après coup, séries gardées : `changeEntryExercise`) ; `components/TimeChart.tsx` (Recharts, axe X en dates réelles, un seul axe Y) ; `components/ExerciseProgress.tsx` (record, graphiques charge et volume, historique, par matériel) affiché dans la fiche exercice
- `src/components/ExerciseGuide.tsx` : `ExerciseMedia` (photos départ/fin), `ExerciseSteps` (exécution + vigilance), `ExerciseGuideToggle` (menu déroulant « Comment faire l'exercice », tout en bas de l'écran de séance, replié à chaque exercice)
- `src/lib/restTimer.ts` : minuteur global (heure de fin dans localStorage, vibration seule (pas de son), notification silencieuse si app en arrière-plan) ; `RestTimerBanner` fixé **en haut** de l'écran (hors zone qui défile) ; `useWakeLock.ts` ; `focusMode.ts` (séance plein écran : barre d'onglets cachée) ; `stopwatch.ts` (chrono des exercices en secondes, départ gardé dans localStorage)
- `src/db/sessions.ts` : démarrer / terminer / abandonner une séance
- `src/lib/backup.ts` (pur, testé : construction, lecture/vérification, mise à niveau d'une ancienne sauvegarde, rappel 14 j) ; `src/db/backup.ts` (lecture de toutes les tables, export qui note `lastBackupAt`, import tout-ou-rien, `navigator.storage.persist()` demandé au lancement) ; `pages/Reglages.tsx` (sauvegarde, valeurs par défaut, allure, haltères)
- `src/components/ui.tsx` : Chip, Button, IconButton, Label, inputClass (gros éléments tactiles) ; `NumberField` (pavé numérique), `ExercisePicker` (choix dans la banque), `BackButton`
- `src/db/programs.ts` : opérations programmes/séances (actif unique, dupliquer, supprimer en retirant des programmes)
- `src/data/exercises.json` : 35 exercices pré-chargés (nom, muscles, matériel) ; `src/data/exerciseDetails.json` : leurs fiches (consignes, `warnings`, image, source), fournies par l'utilisateur, rapprochées par nom (`lib/exerciseDetails.ts`) ; images dans `public/media/exercises/<nom>/0.jpg` (départ) et `1.jpg` (fin) (free-exercise-db, Unlicense, réduites à 640 px, mises en cache hors ligne)
- `src/db/` : `types.ts` (modèle), `db.ts` (Dexie, schéma v12 + pré-chargement au `populate`), `seed.ts` (exercices, programmes A/B/C, Haut / Bas et Haut / Bas v2 via `buildTemplates`, réglages par défaut), `useLiveQuery.ts` (hook maison, pas de dexie-react-hooks)
- `src/lib/` : logique pure et testée (`text`, `equipment`, `exerciseFilter`, `importExercises`, `programs`, `session`, `timer`, `progress`, `exerciseDetails`, `migrations`, `dumbbells`, `runs`, `stopwatch`, `backup`) ; tests dans `*.test.ts`
- `public/` : icônes PWA, générées depuis `icon-source/icon.svg` avec `rsvg-convert`

## Fonctionnalités V1 (6 modules + réglages)

1. **Banque d'exercices** : liste pré-chargée, recherche insensible aux accents/casse, filtres combinables muscle (principal ou secondaire) + matériel, ajout/modif/suppression (archivage si déjà dans l'historique), champs optionnels consignes et média, import JSON.
2. **Séances et programmes** : séance modèle = liste ordonnée d'exercices (séries, fourchette de reps, repos) ; programme = ensemble de séances (A, B, C pré-chargées) ; tout modifiable, réordonnable, duplicable.
3. **Séance en cours** : depuis un modèle ou libre ; charge + reps par série ; valeurs précédentes affichées et pré-remplies ; suggestion d'augmentation si toutes les séries ont atteint le haut de la fourchette (+2,5 kg barre/machine, +1 kg haltères) ; ajout/retrait de série, remplacement d'exercice ; note ; sauvegarde continue.
4. **Minuteur de repos** : auto à la validation d'une série ; +15 s / −15 s / passer ; vibration seule (+ notification silencieuse si possible) ; Wake Lock pendant la séance.
5. **Historique et progression** : séances passées ; par exercice : charge max, volume, record ; graphiques poids et mensurations ; résumé de la semaine.
6. **Corps et mensurations** : poids daté + moyenne 7 jours ; mensurations (taille, poitrine, bras, cuisse, hanches ; liste modifiable).
- **Réglages** : export/import JSON (toutes les tables + version du schéma + date) ; rappel si dernière sauvegarde > 14 jours ; repos par défaut ; pas d'augmentation ; `navigator.storage.persist()`.

Unités : kg et cm. Ids : UUID. Dates : ISO.

## Modèle de données (Dexie, 8 tables)

`runs` (id, date AAAA-MM-JJ, durationSec, distanceKm ; ajoutée en v7), `exercises`, `programs`, `templates` (WorkoutTemplate), `sessions` (WorkoutSession, `endedAt` vide = en cours), `bodyWeights`, `measurements`, `settings` (ligne unique `id: 'settings'`). Les interfaces TypeScript exactes sont dans le cahier des charges (section « Modèle de données ») ; `isTimed` sur un exercice de séance = durée au lieu de reps (gainage).

## Décisions de l'utilisateur (précisions au cahier des charges)

- **Matériel multiple** (ex. « Barre ou machine », « Machine ou haltères ») : le matériel est choisi pendant la séance, **machine par défaut** si elle fait partie des choix. Il faut donc enregistrer le matériel utilisé dans chaque entrée de séance (`entries[].equipment`). La suggestion d'augmentation suit le matériel choisi (+2,5 kg machine/barre, +1 kg haltères). **Valeurs précédentes, historique, graphiques et records sont séparés par couple exercice + matériel.**
- **Séance C** : un seul exercice « Dips assistés » ; les pompes sont un remplacement possible pendant la séance.
- **Exercices chronométrés** (`isTimed`, ex. gainage 3×30–45 s) : `repsMin`/`repsMax` contiennent la fourchette en secondes. Si toutes les séries ont atteint le haut de la fourchette la fois précédente, suggérer **+5 s**.

- **Suppression d'un exercice** : archivé (au lieu de supprimé) s'il apparaît dans l'historique **ou dans une séance modèle** ; un exercice archivé peut être désarchivé depuis sa fiche.
- **Programmes** : un seul programme actif. Supprimer un programme garde ses séances (« Séances hors programme ») ; supprimer une séance modèle la retire des programmes mais garde l'historique. Réordonner avec des boutons ↑ ↓ (pas de glisser-déposer, pour ne pas ajouter de bibliothèque).
- **Séance en cours** : `entries[].target` (fourchette, repos, isTimed) est copié depuis le modèle au démarrage ; `templateName` est gardé dans la séance. À la fin, seules les séries validées sont conservées. Valider une série recopie charge/reps dans les séries suivantes encore à 0 kg. Remplacer un exercice après des séries faites garde ces séries sur l'exercice d'origine. Changer de matériel bascule sur la liste de séries de ce matériel (voir « Séries par matériel »).
- **Séries par matériel** (bug corrigé le 01/12) : pendant une séance, chaque matériel d'un exercice a **sa propre liste de séries** (`entries[].sets` = matériel affiché, `entries[].otherSets` = les autres) ; changer de matériel met de côté les séries de l'ancien et reprend celles du nouveau (ou pré-remplit avec SON historique). À la fin, `finalizeSession` crée une entrée par matériel utilisé. Les puces de matériel indiquent les séries faites (« Barre · 1 ✓ »). Correction après coup dans le détail d'une séance passée : « Corriger le matériel » série par série (`changeSetEquipment`).
- **Poulie** : même pas d'augmentation que barre/machine (2,5 kg). Poids du corps : pas de charge suggérée, message « haut de fourchette atteint ».
- **Machine d'assistance** (`Exercise.assisted`, ex. dips assistés, migration Dexie v2) : moins de kg = plus dur. La suggestion retire de l'assistance (−2,5 kg machine) ; le record et le graphique retiennent l'assistance la plus faible ; pas de graphique de volume.
- **Poids et mensurations** : dates au format jour `AAAA-MM-JJ`. Moyenne 7 jours = pesées du jour et des 6 jours précédents (chaque pesée compte).
- **Fiche exercice** (migration Dexie v3) : `instructions` = texte, une étape par ligne (affiché en liste numérotée « Exécution ») ; `warnings: string[]` (« Points de vigilance ») ; `mediaSource` = crédit affiché sous l'image ; `mediaEndUrl` = 2e photo, position finale (`mediaUrl` = départ ; migration v4 : déplace les anciennes images et ajoute la photo de fin si la photo de départ est celle de la fiche). En séance, le tout est dans un menu déroulant tout en bas de l'écran, replié par défaut (à chaque exercice). Un `mediaUrl` sans `http` est un fichier de l'app, résolu avec `import.meta.env.BASE_URL`. La migration ne remplit que les champs vides des exercices non personnalisés. L'import JSON accepte `instructions` et `warnings` en liste ou en texte.
- **Corrections du 14/11** (migration v5, `lib/migrations.ts`, ne touche que ce qui est resté d'origine) : 10 exercices ajoutés (Leg curl assis, Hip thrust, Leg extension, Adducteurs, Abducteurs, Hyperextensions, Tractions assistées [assistance], Oiseau à la machine, Rameur, SkiErg [sans photo]) ; Développé couché : barre, machine ou haltères ; Séance B : Leg curl → Leg curl assis ; Séance C : Développé incliné → Développé incliné aux haltères (4 × 8–10, 2 min ; aussi en A en 3 × 10–12, historique commun).
- **Par bras** (`perSide` sur la ligne de séance modèle, copié dans `entries[].target`) : affiché « 10 / bras », charge = un haltère, **volume × 2** (aussi pour les séances passées de rowing un bras).
- **Remplacements proposés** (`alternativeIds` sur la ligne, copié dans la séance) : bouton « Remplacer par : … » tant qu'aucune série n'est validée. Face pull → Oiseau à la machine ; Dips assistés → Pompes ; Écartés à la poulie → Pec deck (migration v8, `migrateV8`, ajoute aussi à une séance en cours). Le remplaçant garde l'objectif mais pas « par bras », et propose de revenir à l'exercice d'origine.
- **Exercices du 26/11** (migration v9, `missingSeedExercises` : ajoute seulement les exercices absents, par nom) : Fentes bulgares (Quadriceps ; Fessiers, Ischios ; haltères ou poids du corps), Mollets debout (Mollets ; haltères (défaut) ou machine), Soulevé de terre jambes tendues (Ischios ; Fessiers, Lombaires ; barre ou haltères), Rotation externe à la poulie (Épaules (arrière) ; poulie). Photos 0.jpg (départ) / 1.jpg (fin).
- **Programme Haut / Bas** (26/11, migration v10 `addHautBasProgram`, ne fait rien si « Séance 1 – Haut A » existe) : Séance 1 – Haut A, Séance 2 – Bas A, Séance 3 – Haut B, Séance 4 – Pecs + Bas B (détail dans `seed.ts`, `HAUT_BAS`). Devient le **programme actif** ; le programme A / B / C reste, inactif.
- **Programme Haut / Bas v2 – silhouette** (15/12, migration v12 `addHautBasV2Program`, ne fait rien si « Séance 1 – Haut A (pecs, dos) » existe) : Séance 1 – Haut A (pecs, dos), Séance 2 – Bas A (quadriceps), Séance 3 – Haut B (pecs, dos, bras), Séance 4 – Bas B (fessiers, ischios) ; planning lundi, mardi, jeudi, samedi. Repris du JSON fourni par l'utilisateur (`HAUT_BAS_V2` dans `seed.ts`). Devient le **programme actif** ; A / B / C et Haut / Bas restent, inactifs. Mêmes exercices de la banque, donc historique, charges pré-remplies et records continuent. Aussi appliqué à une sauvegarde plus ancienne restaurée.
- **Par jambe** : `sideUnit: 'jambe'` avec `perSide` (« 3 × 10 / jambe », « reps / jambe ») ; par défaut « bras ». Dans l'éditeur, puces « Par bras » / « Par jambe ». Fentes bulgares en Séance 2 : par jambe.
- **Matériel par défaut par exercice** (`Exercise.defaultEquipment`, 01/12) : choisi d'office en séance s'il fait partie des choix ; sinon la machine, sinon le premier (`defaultEquipment(choices, preferred)`). Modifiable dans le formulaire de l'exercice. **Mollets debout** : haltères ou machine, **haltères par défaut** (la salle n'a pas de machine), « kg / haltère » ; migration v11 `calfRaisesWithDumbbells`.
- **Barre = charge totale** (01/12) : à la barre, la charge saisie est le total, barre comprise ; libellé « kg total (barre comprise) » (`kgUnit`), affiché une fois au-dessus des séries, « kg total » dans chaque champ (`kgFieldLabel`) ; aussi dans l'aperçu, l'historique, les records et les graphiques.
- **Poids par haltère** (retours du 15/11) : aux haltères, la charge saisie, affichée (« kg / haltère »), les records et graphiques = poids d'**un** haltère. Volume × 2 aux haltères et × 2 pour `perSide`, jamais × 4. Migration v6 : `settings.dumbbellPerUnitSince` ; les séances d'avant sont proposées à la vérification (`/reglages/halteres`, bandeau sur l'accueil) : par exercice, « diviser par 2 » ou « laisser » (`settings.dumbbellReview`). Rien n'est converti sans confirmation.
- **Écran de séance dans la moitié haute** (le bas du téléphone est caché par le support des machines) : barre d'onglets cachée pendant la séance (lien « Aller à l'accueil (la séance continue) » tout en bas) ; en-tête : nom de la séance + Terminer, puis **bulles d'exercices qui se partagent toute la largeur** (jamais de défilement horizontal, retour du 18/11 : pas de « Menu » à côté des bulles) ; **toutes les séries en liste verticale** sous le nom de l'exercice (retour du 18/11 : pas de « série en grand »), chacune avec kg (ou « kg / haltère »), reps et ✓ ; séries validées en vert, toujours visibles ; quand tout est fait, gros bouton « Exercice suivant › » sous la liste ; le reste (dernière fois, suggestion, remplacements, ± série, note, guide replié, abandon) en dessous.
- **Chrono des exercices en secondes** (`isTimed`) : pas de champ reps ; dans chaque ligne de série, objectif (s) + bouton « ▶ Démarrer », décompte jusqu'à la cible (= durée prévue de la série, modifiable), vibration à la cible, puis le chrono continue (« +0:16 ») ; « ■ Arrêter » avant ou après enregistre la durée tenue, valide la série et lance le repos. Démarrer coupe le repos en cours. « Saisir la durée » pour taper la valeur à la main.
- **Aperçu avant de démarrer** : ouvrir une séance (onglet Séance, Programmes, carte de l'accueil) affiche un aperçu en lecture seule (exercices, séries × reps, repos, charges de la dernière fois avec le matériel par défaut) ; rien n'est enregistré avant « ▶ Démarrer la séance ». Le bouton « Démarrer » direct de l'accueil reste. **Pendant une séance en cours, plus aucun aperçu** (retour du 18/11) : toute ouverture d'aperçu renvoie à l'écran de saisie, et dans Programmes un tap ouvre directement l'éditeur. « Séance libre » démarre directement.
- **Courses** (table `runs`, v7) : « + Ajouter une course » (accueil, onglet Courses) : date (aujourd'hui), durée mm:ss ou h:mm:ss, distance km ; allure calculée ; réglage `settings.paceDisplay` (min/km, km/h, les deux) dans les Réglages ; courses dans l'historique et le résumé de la semaine (« 3 séances · 2 courses ») ; graphiques allure (ou vitesse si km/h) et distance. **À inclure dans l'export / import (étape 6).**
- **Sauvegarde** : fichier `muscu-sauvegarde-AAAA-MM-JJ.json` = `{ app: 'muscu', schemaVersion, exportedAt, data: { 8 tables } }`. « ⬇ Enregistrer » (Téléchargements) et « ↗ Envoyer » (partage Android : Drive, mail) si disponible. Restaurer : vérification du fichier, résumé (date, nombre d'éléments), confirmation, puis **remplacement de toutes les données** (transaction unique). Fichier d'une version plus récente refusé ; plus ancien mis à niveau. Rappel sur l'accueil si jamais sauvegardé (et des données existent) ou plus de 14 jours.
- **Pas de séries d'échauffement** dans l'app (choix de l'utilisateur).
- **Recherche** : chaque mot tapé doit apparaître dans le nom, dans n'importe quel ordre (« tirage large »).
- **Corrections du 15/12 (audit)** : pas de suggestion d'augmentation si la fois précédente compte moins de séries que prévu (`entries[].target.sets`, copié depuis le modèle) ; « Retirer » un exercice qui a des séries validées demande confirmation ; « − Série » ne supprime pas une série validée (la dé-valider d'abord) ; charges et reps négatives refusées. **Séance oubliée** : `lastActivityAt` noté à chaque saisie ; si on termine plus de 3 h après la dernière saisie, la fin retenue est la dernière saisie (`endTime`), et l'accueil prévient (`isForgotten`).
- **RIR (répétitions en réserve, 15/12)** : `SessionSet.rir` facultatif (0 = échec, 3 = « 3+ ») ; sous chaque série non chronométrée, puces « En réserve : Échec · 1 · 2 · 3+ » (un 2e tap enlève). Règle de sécurité : si le haut de fourchette est atteint mais qu'une série de la fois précédente était à RIR 0, pas d'augmentation, suggestion `hold` (« garde la charge, vise 1 à 2 reps en réserve ») ; RIR non renseigné = comportement d'avant. Le RIR est affiché « 60 × 10 (RIR 1) » (`formatSet`) dans la dernière fois, le résumé et l'historique ; il n'est pas recopié dans les séries suivantes ni par « + Série ».

## Hors V1 (à ne pas développer, mais ne pas bloquer)

Import d'une base externe (dédoublonnage par nom), alimentation/déficit calorique (nouvelle version du schéma Dexie).

## Plan de développement

1. ✅ **Socle** : Vite + React + TS + Tailwind, PWA installable, déploiement GitHub Pages, 5 onglets vides.
2. ✅ **Données et banque d'exercices** — fini quand « Dos + Poulie » affiche les 2 tirages verticaux et le rowing assis, et qu'un exercice ajouté reste après redémarrage.
3. ✅ **Programmes** — fini quand on peut modifier la Séance A (ajouter, réordonner, supprimer) et retrouver les changements.
4. ✅ **Séance en cours et minuteur** — fini quand une séance complète se fait sans connexion et reprend après fermeture.
5. ✅ **Progression et corps** — fini quand, après 3 séances, le graphique d'un exercice montre 3 points corrects.
6. ✅ **Sauvegarde** — fini quand un export importé sur un autre navigateur restitue tout à l'identique.

## Règles de travail

- Une étape à la fois. À la fin : `npm test` et `npm run build` passent, commit, puis expliquer à l'utilisateur (débutant) comment tester sur son téléphone, en français simple.
- Tests Vitest obligatoires pour : suggestion d'augmentation de charge, moyenne 7 jours, export/import.
- En cas d'ambiguïté dans le cahier des charges : poser la question plutôt que deviner.
