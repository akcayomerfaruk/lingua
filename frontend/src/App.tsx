import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import './learning-path.css'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { BackendStatus } from './components/BackendStatus'
import { WorkspaceLayout } from './components/WorkspaceLayout'
import { SUPPORTED_LANGS, setUiLang } from './i18n'
import { NotebookShell } from './components/NotebookShell'
import { useNotebookNavigation } from './hooks/useNotebookNavigation'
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


const LANG_NATIVE: Record<string, string> = {
  en: 'English', tr: 'Türkçe', it: 'Italiano', es: 'Español', de: 'Deutsch', fr: 'Français',
}

function UiLangDropdown() {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const current = i18n.language as string

  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} className="ui-language" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
    }} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }}>
      <button
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        className="ui-language-trigger nav-control"
        aria-expanded={open}
        aria-controls="ui-language-options"
        aria-label={`${t('notebook.interfaceLanguage')}: ${LANG_NATIVE[current] ?? current}`}
      >
        <span className="nav-control-icon"><NavigationIcon name="language"/></span>
        <span className="nav-control-label" lang={current}>{LANG_NATIVE[current] ?? current}</span>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>

      {open && (
        <div id="ui-language-options" className="ui-language-panel" role="group" aria-label={t('notebook.interfaceLanguage')}>
          {SUPPORTED_LANGS.map((lang) => (
            <button
              key={lang}
              onClick={() => { setUiLang(lang); setOpen(false); triggerRef.current?.focus() }}
              className="ui-language-option"
              aria-pressed={lang === current}
              lang={lang}
            >
              <span>{LANG_NATIVE[lang]}</span>
              {lang === current && <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="m3 8 3 3 7-7" /></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}



function App() {
  const { t } = useTranslation()
  const location = useLocation()
  const { pathname } = location
  useNotebookNavigation(pathname)
  return (
    <div className="notebook-app min-h-screen">
      <a className="skip-content" href="#main-content">{t('usability.skipToContent')}</a>
      <header className="notebook-masthead">
        <div className="notebook-container flex items-center justify-between gap-4 py-5">
          <Link to="/languages" className="notebook-brand" aria-label="Lingua">
            lingua
          </Link>
          <div className="masthead-actions">
            <BackendStatus />
            <UiLangDropdown />
            <Link className="library-settings nav-control" to="/settings"
              state={pathname === '/settings' ? location.state : { settingsOrigin: { key: location.key, url: pathname + location.search + location.hash } }}
              replace={pathname === '/settings'}
              aria-label={t('studio.settings')} title={t('studio.settings')}
              aria-current={pathname === '/settings' ? 'page' : undefined}>
              <span className="nav-control-icon"><NavigationIcon name="settings"/></span><span className="nav-control-label">{t('studio.settings')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="notebook-container py-6 sm:py-8">
        <Suspense fallback={<p role="status">{t('common.loading')}</p>}><NotebookShell><Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/languages" element={<LanguagesPage />} />
          <Route path="/settings" element={<AISettingsPage />} />
          <Route path="/languages/:courseSlug" element={<WorkspaceLayout />}>
            <Route index element={<Navigate to="today" replace />} />
            <Route path="today" element={<TodayPage />} />
            <Route path="study" element={<PracticeHubPage />} />
            <Route path="study/vocabulary" element={<ContextVocabularyPage />} />
            <Route path="study/topics" element={<ContextTopicPage />} />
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
            <Route path="topics" element={<TopicsPage />} />
            <Route path="words" element={<WordsPage />} />
            <Route path="learn" element={<LegacyVocabularyRedirect />} />
            <Route path="review" element={<LegacyVocabularyRedirect />} />
            <Route path="labels" element={<LabelsPage />} />
            <Route path="stats" element={<StatsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/languages" replace />} />
        </Routes></NotebookShell></Suspense>
      </main>
      <footer className="notebook-container notebook-footer">{t('notebook.footer')}</footer>
    </div>
  )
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

function RetiredGrammarRedirect() {
  const { courseSlug } = useParams()
  return <Navigate to={`/languages/${courseSlug}/study/topics`} replace />
}
