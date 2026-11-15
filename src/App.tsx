import { Navigate, Route, Routes } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import { useFocusMode } from './lib/focusMode'
import Accueil from './pages/Accueil'
import Seance, { AutresSeances } from './pages/Seance'
import SeanceApercu from './pages/SeanceApercu'
import SeanceResume from './pages/SeanceResume'
import RestTimerBanner from './components/RestTimerBanner'
import Programmes from './pages/Programmes'
import ProgrammeEdit from './pages/ProgrammeEdit'
import SeanceModele from './pages/SeanceModele'
import Exercices from './pages/Exercices'
import ExerciceFiche from './pages/ExerciceFiche'
import ExerciceForm from './pages/ExerciceForm'
import Progres from './pages/Progres'
import CourseForm from './pages/CourseForm'
import Reglages from './pages/Reglages'
import VerifHalteres from './pages/VerifHalteres'

export default function App() {
  const focus = useFocusMode()
  return (
    <div className="flex h-full flex-col">
      {/* Minuteur de repos en haut, hors de la zone qui défile : il ne cache jamais le contenu. */}
      <RestTimerBanner />
      <main className={`flex-1 overflow-y-auto ${focus ? 'pb-8' : 'pb-24'}`}>
        <Routes>
          <Route path="/" element={<Accueil />} />
          <Route path="/seance" element={<Seance />} />
          <Route path="/seance/resume/:id" element={<SeanceResume />} />
          <Route path="/seance/apercu/:id" element={<SeanceApercu />} />
          <Route path="/seance/autres" element={<AutresSeances />} />
          <Route path="/programmes" element={<Programmes />} />
          <Route path="/programmes/:id" element={<ProgrammeEdit />} />
          <Route path="/programmes/seance/:id" element={<SeanceModele />} />
          <Route path="/exercices" element={<Exercices />} />
          <Route path="/exercices/nouveau" element={<ExerciceForm />} />
          <Route path="/exercices/:id" element={<ExerciceFiche />} />
          <Route path="/exercices/:id/modifier" element={<ExerciceForm />} />
          <Route path="/progres" element={<Progres />} />
          <Route path="/courses/nouvelle" element={<CourseForm />} />
          <Route path="/courses/:id" element={<CourseForm />} />
          <Route path="/progres/seance/:id" element={<SeanceResume />} />
          <Route path="/reglages" element={<Reglages />} />
          <Route path="/reglages/halteres" element={<VerifHalteres />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {!focus && <BottomNav />}
    </div>
  )
}
