import { useTranslation } from 'react-i18next'
import { useOperationNotification } from './useOperationNotification'

export function useNotebookSaveNotification() {
  const { t } = useTranslation()
  const notify = useOperationNotification()

  return (added?: { words: number; topics: number }) => {
    if (!added) {
      notify(t('studio.settingsSaved'))
      return
    }
    const { words, topics } = added
    const messages = []
    if (words) messages.push(t('reading.wordsAdded', { count: words }))
    if (topics) messages.push(t('reading.topicsAdded', { count: topics }))
    notify(
      messages.length ? messages : t('reading.existing'),
      messages.length ? 'success' : 'warning',
    )
  }
}
