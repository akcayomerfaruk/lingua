import { useTranslation } from 'react-i18next'
import type { useListeningPreparation } from '../hooks/useListeningPreparation'
import { formatPlaybackTime } from '../lib/playback'
import { MessageBook } from './NotebookMessage'
import { Preparing } from './Preparing'

/** What is being made right now, or why it stopped. */
export function ListeningPreparation({
  title,
  preparation: { stage, error, durationCheck, acceptDuration },
  onStart,
}: {
  title: string
  preparation: ReturnType<typeof useListeningPreparation>
  onStart: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="listening-preparation">
      {stage ? (
        <Preparing art="history" title={title} text={t(`listening.preparing.${stage}`)} />
      ) : (
        <MessageBook
          art={error ? 'error' : 'history'}
          even={false}
          level="h1"
          role={error ? 'alert' : durationCheck ? 'status' : undefined}
          title={title}
          text={
            error ||
            (durationCheck
              ? t('listening.durationDifference', {
                  target: formatPlaybackTime(durationCheck.target),
                  actual: formatPlaybackTime(durationCheck.actual),
                })
              : undefined)
          }
        >
          {durationCheck ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                acceptDuration()
                onStart()
              }}
            >
              {t('listening.acceptDuration')}
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onStart}>
              {t(error ? 'insights.retry' : 'listening.start')}
            </button>
          )}
        </MessageBook>
      )}
    </div>
  )
}
