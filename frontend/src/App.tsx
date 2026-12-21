import { lazy, Suspense, useState } from 'react'
import './learning-path.css'
import './notebook-spread.css'
import { useTranslation } from 'react-i18next'
import { features } from './api/backend'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { WorkspaceLayout } from './components/WorkspaceLayout'
import { SignOutButton } from './components/SignOutButton'
import { UiLangDropdown } from './components/UiLangDropdown'
import { NotebookShell } from './components/NotebookShell'
import { CreateNotebookDialog } from './components/CreateNotebookDialog'
import { PageSkeleton } from './components/LoadingBar'
import { useNotebookNavigation } from './hooks/useNotebookNavigation'
import { useOperationNotification } from './hooks/useOperationNotification'
import { StartPage } from './pages/StartPage'
import { NavigationIcon } from './components/NavigationIcon'

const TodayPage = lazy(() => import('./pages/TodayPage').then(module => ({default:module.TodayPage})))

const ContextVocabularyPage = lazy(() => import('./pages/ContextVocabularyPage').then(module => ({default:module.ContextVocabularyPage})))

const ContextTopicPage = lazy(() => import('./pages/ContextTopicPage').then(module => ({default:module.ContextTopicPage})))

const SoundPracticePage = lazy(() => import('./pages/SoundPracticePage').then(module => ({default:module.SoundPracticePage})))

const PracticeHubPage = lazy(() => import('./pages/PracticeHubPage').then(module => ({default:module.PracticeHubPage})))

const PracticePage = lazy(() => import('./pages/PracticePage').then(module => ({default:module.PracticePage})))

const AISettingsPage = lazy(() => import('./pages/AISettingsPage').then(module => ({default:module.AISettingsPage})))

const LabelsPage = lazy(() => import('./pages/LabelsPage').then(module => ({default:module.LabelsPage})))

const LanguagesPage = lazy(() => import('./pages/LanguagesPage').then(module => ({default:module.LanguagesPage})))

const StatsPage = lazy(() => import('./pages/StatsPage').then(module => ({default:module.StatsPage})))

const TopicsPage = lazy(() => import('./pages/TopicsPage').then(module => ({default:module.TopicsPage})))

const WordsPage = lazy(() => import('./pages/WordsPage').then(module => ({default:module.WordsPage})))


function NotebookLayout({ inlineCreateOpen, setInlineCreateOpen }: {
  inlineCreateOpen: boolean
  setInlineCreateOpen: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const notify = useOperationNotification()
  const location = useLocation()
  const { pathname } = location
  const tabParent = /^(\/languages\/[^/]+)\/(?:today|words|topics|study|stats)\/?$/.exec(pathname)?.[1]
  const [page, setPage] = useState({ pathname, tabParent, enter: false })
  if (page.pathname !== pathname) {
    setPage({ pathname, tabParent, enter: !!tabParent && tabParent === page.tabParent })
  }
  useNotebookNavigation(pathname)
  const mainClass = 'notebook-container py-6 sm:py-8'

  return (
    <div className="notebook-app min-h-screen">
      <a className="skip-content" href="#main-content">{t('usability.skipToContent')}</a>
      <NotebookShell onCreateNotebook={() => setInlineCreateOpen(true)} actions={<>
        <UiLangDropdown />
        <Link className="library-settings nav-control" to="/settings"
          state={pathname === '/settings' ? location.state : { settingsOrigin: { key: location.key, url: pathname + location.search + location.hash } }}
          replace={pathname === '/settings'}
          aria-label={t('studio.settings')} title={t('studio.settings')}
          aria-current={pathname === '/settings' ? 'page' : undefined}>
          <span className="nav-control-icon"><NavigationIcon name="settings"/></span><span className="nav-control-label">{t('studio.settings')}</span>
        </Link>
        <SignOutButton />
      </>} />

      <Suspense fallback={<main className={`${mainClass} notebook-main-fallback`}>
        <PageSkeleton label={t('common.loading')} heading/>
      </main>}>
        <main key={tabParent ? pathname : undefined} id="main-content" tabIndex={-1} data-page-path={pathname}
          className={page.enter ? `${mainClass} page` : mainClass}>
          <Outlet/>
        </main>
      </Suspense>
      <footer className="notebook-container notebook-footer">{t('notebook.footer')}</footer>
      {inlineCreateOpen && <CreateNotebookDialog blockNavigation={false} onClose={() => setInlineCreateOpen(false)} onCreated={() => {
        setInlineCreateOpen(false)
        notify(t('notebookLibrary.createSuccess'))
      }}/>}
    </div>
  )
}

function App() {
  const [inlineCreateOpen, setInlineCreateOpen] = useState(false)
  return <Routes>
    <Route element={<NotebookLayout inlineCreateOpen={inlineCreateOpen} setInlineCreateOpen={setInlineCreateOpen}/>}>
      <Route path="/" element={<StartPage />} />
      <Route path="/languages" element={<LanguagesPage inlineCreateOpen={inlineCreateOpen} />} />
      <Route path="/settings" element={<AISettingsPage />} />
      <Route path="/languages/:courseSlug" element={<WorkspaceLayout />}>
        <Route index element={<Navigate to="today" replace />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="study" element={<PracticeHubPage />} />
        <Route path="study/vocabulary" element={<ContextVocabularyPage />} />
        <Route path="study/topics" element={<ContextTopicPage />} />
        <Route path="stats" element={<StatsPage />} />
        {features.audioPractice ? <>
          <Route path="study/topics/:sessionId" element={<ContextTopicPage />} />
          <Route path="study/vocabulary-previous" element={<LegacyVocabularyRedirect />} />
          <Route path="study/words" element={<LegacyVocabularyRedirect />} />
          <Route path="study/grammar" element={<RetiredGrammarRedirect />} />
          <Route path="study/grammar-previous" element={<RetiredGrammarRedirect />} />
          <Route path="study/archive" element={<Navigate to="../study" replace />} />
          <Route path="study/archive/:kind/:sessionId" element={<Navigate to="../study" replace />} />
          <Route path="study/shadowing" element={<SoundPracticePage key="shadowing-new" mode="shadowing" />} />
          <Route path="study/shadowing/:sessionId" element={<SoundPracticePage key="shadowing-session" mode="shadowing" />} />
          <Route path="study/pronunciation" element={<SoundPracticePage key="pronunciation-new" mode="pronunciation" />} />
          <Route path="study/pronunciation/:sessionId" element={<SoundPracticePage key="pronunciation-session" mode="pronunciation" />} />
          <Route path="study/:mode" element={<PracticePage />} />
          <Route path="study/:mode/:sessionId" element={<PracticePage />} />
          <Route path="practice/:mode" element={<LegacyPracticeRedirect />} />
          <Route path="practice/:mode/:sessionId" element={<LegacyPracticeRedirect />} />
          <Route path="learn" element={<LegacyVocabularyRedirect />} />
          <Route path="review" element={<LegacyVocabularyRedirect />} />
        </> : <>
          <Route path="study/:mode" element={<PracticeWithoutSoundRoute />} />
          <Route path="study/:mode/:sessionId" element={<PracticeWithoutSoundRoute />} />
          <Route path="study/*" element={<StudyRedirect />} />
        </>}
        <Route path="topics" element={<TopicsPage />} />
        <Route path="words" element={<WordsPage />} />
        <Route path="labels" element={<LabelsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/languages" replace />} />
    </Route>
  </Routes>
}

export default App

function LegacyPracticeRedirect() {
  const { courseSlug, mode, sessionId } = useParams()
  const { search, hash } = useLocation()
  return <Navigate to={`/languages/${courseSlug}/study/${mode}${sessionId ? `/${sessionId}` : ''}${search}${hash}`} replace />
}

function LegacyVocabularyRedirect() {
  const { courseSlug } = useParams()
  const { search, hash } = useLocation()
  return <Navigate to={`/languages/${courseSlug}/study/vocabulary${search}${hash}`} replace />
}

/** The practice areas the Java backend has; the others lead to the overview. */
function PracticeWithoutSoundRoute() {
  const { mode } = useParams()
  return ['reading', 'writing', 'chat'].includes(mode ?? '') ? <PracticePage /> : <StudyRedirect />
}

/** Study areas the chosen backend does not have yet lead to the overview. */
function StudyRedirect() {
  const { courseSlug } = useParams()
  return <Navigate to={`/languages/${courseSlug}/study`} replace />
}

function RetiredGrammarRedirect() {
  const { courseSlug } = useParams()
  return <Navigate to={`/languages/${courseSlug}/study/topics`} replace />
}
