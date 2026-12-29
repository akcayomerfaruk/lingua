// First, so that the other files already find what was remembered.
import './lib/renamedStorage'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from './App.tsx'
import { AccountGate } from './components/AccountGate'
import { StudyProgressPrompt } from './components/StudyProgressPrompt'
import { ConfirmProvider } from './components/ConfirmProvider'
import { FieldMessage } from './components/FieldMessage'
import { DeletionNotifications } from './components/DeletionNotifications'
import { OperationNotifications } from './components/OperationNotifications'
import { NotebookNavigationBoundary } from './components/NotebookNavigationBoundary'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-ext-500.css'
import '@fontsource/inter/latin-ext-600.css'
import '@fontsource/newsreader/latin-400.css'
import '@fontsource/newsreader/latin-400-italic.css'
import '@fontsource/newsreader/latin-ext-400-italic.css'
import '@fontsource/newsreader/latin-ext-400.css'
import { i18nReady } from './i18n'
import './index.css'
import './today.css'
import './notebook-creation.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
})

const app = (
  <OperationNotifications persistent={<DeletionNotifications />}>
    <ConfirmProvider>
      <NotebookNavigationBoundary>
        <App />
      </NotebookNavigationBoundary>
      <StudyProgressPrompt />
    </ConfirmProvider>
  </OperationNotifications>
)

const router = createBrowserRouter([{ path: '*', element: <AccountGate>{app}</AccountGate> }])

void i18nReady.then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <FieldMessage />
      </QueryClientProvider>
    </StrictMode>,
  ),
)

import './entry-library.css'
import './menu.css'
import './touch.css'
