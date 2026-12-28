import { Suspense, useEffect, useState } from 'react'
import './learning-path.css'
import './notebook-spread.css'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { WorkspaceLayout } from './components/WorkspaceLayout'
import { AccountMenu } from './components/AccountMenu'
import { UiLangDropdown } from './components/UiLangDropdown'
import { Tooltips } from './components/Tooltips'
import { NotebookShell } from './components/NotebookShell'
import { CreateNotebookDialog } from './components/CreateNotebookDialog'
import { PageSkeleton } from './components/LoadingBar'
import { useNotebookNavigation } from './hooks/useNotebookNavigation'
import { usePageTitle } from './hooks/usePageTitle'
import { useOperationNotification } from './hooks/useOperationNotification'
import { usePhone } from './hooks/useWideScreen'
import { lazyPage, preloadPages } from './lib/lazyPage'
import { StartPage } from './pages/StartPage'

const TodayPage = lazyPage(() => import('./pages/TodayPage').then((module) => module.TodayPage))

const ContextVocabularyPage = lazyPage(() =>
  import('./pages/ContextVocabularyPage').then((module) => module.ContextVocabularyPage),
)

const LessonHistoryPage = lazyPage(() =>
  import('./pages/LessonHistoryPage').then((module) => module.LessonHistoryPage),
)
const ContextTopicPage = lazyPage(() =>
  import('./pages/ContextTopicPage').then((module) => module.ContextTopicPage),
)

const SoundPracticePage = lazyPage(() =>
  import('./pages/SoundPracticePage').then((module) => module.SoundPracticePage),
)

const PracticeHubPage = lazyPage(() =>
  import('./pages/PracticeHubPage').then((module) => module.PracticeHubPage),
)

const PracticePage = lazyPage(() =>
  import('./pages/PracticePage').then((module) => module.PracticePage),
)

const AISettingsPage = lazyPage(() =>
  import('./pages/AISettingsPage').then((module) => module.AISettingsPage),
)

const LabelsPage = lazyPage(() => import('./pages/LabelsPage').then((module) => module.LabelsPage))

const LanguagesPage = lazyPage(() =>
  import('./pages/LanguagesPage').then((module) => module.LanguagesPage),
)

const StatsPage = lazyPage(() => import('./pages/StatsPage').then((module) => module.StatsPage))

const TopicsPage = lazyPage(() => import('./pages/TopicsPage').then((module) => module.TopicsPage))

const WordsPage = lazyPage(() => import('./pages/WordsPage').then((module) => module.WordsPage))

/** The pages one click away, the likeliest first. */
const NEARBY = [
  TodayPage,
  WordsPage,
  TopicsPage,
  PracticeHubPage,
  StatsPage,
  ContextVocabularyPage,
  ContextTopicPage,
  PracticePage,
]

function NotebookLayout({
  inlineCreateOpen,
  setInlineCreateOpen,
}: {
  inlineCreateOpen: boolean
  setInlineCreateOpen: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const notify = useOperationNotification()
  const location = useLocation()
  const { pathname } = location
  const tabParent = /^(\/languages\/[^/]+)\/(?:today|words|topics|study|stats)\/?$/.exec(
    pathname,
  )?.[1]
  const [page, setPage] = useState({ pathname, tabParent, enter: false })
  if (page.pathname !== pathname) {
    setPage({ pathname, tabParent, enter: !!tabParent && tabParent === page.tabParent })
  }
  const phone = usePhone()
  useNotebookNavigation(pathname)
  usePageTitle(pathname)
  const mainClass = 'notebook-container py-6 sm:py-8'
  useEffect(() => {
    // In development every page consists of many small files, which would only slow the start down.
    if (import.meta.env.PROD) preloadPages(NEARBY)
  }, [])

  return (
    <div className="notebook-app min-h-screen">
      <a className="skip-content" href="#main-content">
        {t('usability.skipToContent')}
      </a>
      <NotebookShell
        onCreateNotebook={() => setInlineCreateOpen(true)}
        actions={
          <>
            {!phone && <UiLangDropdown />}
            <AccountMenu />
          </>
        }
      />

      <Suspense
        fallback={
          <main className={`${mainClass} notebook-main-fallback`}>
            <PageSkeleton label={t('common.loading')} heading />
          </main>
        }
      >
        <main
          key={tabParent ? pathname : undefined}
          id="main-content"
          tabIndex={-1}
          data-page-path={pathname}
          className={page.enter ? `${mainClass} page` : mainClass}
        >
          <Outlet />
        </main>
      </Suspense>
      <Tooltips />
      <footer className="notebook-container notebook-footer">{t('notebook.footer')}</footer>
      {inlineCreateOpen && (
        <CreateNotebookDialog
          blockNavigation={false}
          onClose={() => setInlineCreateOpen(false)}
          onCreated={() => {
            setInlineCreateOpen(false)
            notify(t('notebookLibrary.createSuccess'))
          }}
        />
      )}
    </div>
  )
}

function App() {
  const [inlineCreateOpen, setInlineCreateOpen] = useState(false)
  return (
    <Routes>
      <Route
        element={
          <NotebookLayout
            inlineCreateOpen={inlineCreateOpen}
            setInlineCreateOpen={setInlineCreateOpen}
          />
        }
      >
        <Route path="/" element={<StartPage />} />
        <Route path="/languages" element={<LanguagesPage inlineCreateOpen={inlineCreateOpen} />} />
        <Route path="/settings" element={<AISettingsPage />} />
        <Route path="/languages/:courseSlug" element={<WorkspaceLayout />}>
          <Route index element={<Navigate to="today" replace />} />
          <Route path="today" element={<TodayPage />} />
          <Route path="study" element={<PracticeHubPage />} />
          <Route path="study/vocabulary" element={<ContextVocabularyPage />} />
          <Route path="study/topics" element={<ContextTopicPage />} />
          <Route path="study/vocabulary/history" element={<LessonHistoryPage kind="word" />} />
          <Route path="study/topics/history" element={<LessonHistoryPage kind="topic" />} />
          <Route path="stats" element={<StatsPage />} />
          <Route
            path="study/shadowing"
            element={<SoundPracticePage key="shadowing-new" mode="shadowing" />}
          />
          <Route
            path="study/shadowing/:sessionId"
            element={<SoundPracticePage key="shadowing-session" mode="shadowing" />}
          />
          <Route
            path="study/pronunciation"
            element={<SoundPracticePage key="pronunciation-new" mode="pronunciation" />}
          />
          <Route
            path="study/pronunciation/:sessionId"
            element={<SoundPracticePage key="pronunciation-session" mode="pronunciation" />}
          />
          <Route path="study/:mode" element={<PracticePage />} />
          <Route path="study/:mode/:sessionId" element={<PracticePage />} />
          <Route path="study/*" element={<StudyRedirect />} />
          <Route path="topics" element={<TopicsPage />} />
          <Route path="words" element={<WordsPage />} />
          <Route path="labels" element={<LabelsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/languages" replace />} />
      </Route>
    </Routes>
  )
}

export default App

function StudyRedirect() {
  const { courseSlug } = useParams()
  return <Navigate to={`/languages/${courseSlug}/study`} replace />
}
