import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { readAiModels } from '../api/aiModels'
import { ChoiceCards } from './ChoiceCards'
import { Modal } from './Modal'
import { ErrorNotice } from './ErrorNotice'
import { LessonStrip } from './LessonStrip'

const changeableModelErrors = ['quota_exceeded', 'provider_rate_limited', 'model_not_found']
const recoverableErrors = [
  ...changeableModelErrors,
  'provider_unavailable',
  'provider_timeout',
  'provider_busy',
  'invalid_response',
]
const lessonErrors = [
  ...changeableModelErrors,
  'provider_busy',
  'provider_timeout',
  'daily_ai_limit',
]

export function LessonRecovery({
  code,
  title,
  model,
  onRetry,
  onRepair,
  allowOtherErrors = false,
}: {
  code: string
  /** Shows the error as the strip of the lesson, under this title. */
  title?: string
  model?: string
  onRetry: (model?: string) => void
  onRepair?: () => void
  allowOtherErrors?: boolean
}) {
  const { t } = useTranslation()
  const [choosing, setChoosing] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const settings = useQuery({
    queryKey: ['ai-models'],
    queryFn: readAiModels,
    enabled: choosing,
    retry: false,
  })
  const failedModel = model ?? settings.data?.current
  const alternatives = settings.data?.models.filter((candidate) => candidate !== failedModel) ?? []
  const chosenModel = chosen && alternatives.includes(chosen) ? chosen : (alternatives[0] ?? null)
  const missing = code === 'missing_meaning' || code === 'missing_description'
  const message =
    code === 'missing_meaning'
      ? t('path.missingMeaning')
      : code === 'missing_description'
        ? t('lessonNotebook.missingDescription')
        : // The lesson offers its own model choice; the server also has a daily limit.
          lessonErrors.includes(code)
          ? t(`lessonNotebook.errors.${code}`)
          : t(`studio.errors.${code}`, { defaultValue: t('path.error') })
  const actions = (
    <div className="path-actions">
      {missing && onRepair && (
        <button type="button" className="btn-primary" onClick={onRepair}>
          {t(
            code === 'missing_meaning'
              ? 'lessonNotebook.addMeaning'
              : 'lessonNotebook.addDescription',
          )}
        </button>
      )}
      {!missing && (allowOtherErrors || recoverableErrors.includes(code)) && (
        <button type="button" className="btn-secondary" onClick={() => onRetry(model)}>
          {t('insights.retry')}
        </button>
      )}
      {changeableModelErrors.includes(code) && (
        <button type="button" className="btn-secondary" onClick={() => setChoosing(true)}>
          {t('lessonNotebook.chooseOtherModel')}
        </button>
      )}
    </div>
  )
  return (
    <div className={title ? 'lesson-strip-frame' : 'lesson-practice-preparation'}>
      {title ? (
        <LessonStrip tone="failed" title={title} text={message}>
          {actions}
        </LessonStrip>
      ) : (
        <>
          <ErrorNotice>{message}</ErrorNotice>
          {actions}
        </>
      )}
      {choosing && (
        <Modal
          title={t('lessonNotebook.chooseOtherModel')}
          subtitle={t('lessonNotebook.modelForRequest')}
          onClose={() => setChoosing(false)}
          maxWidth="max-w-lg"
          inertBackground
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setChoosing(false)}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!chosenModel}
                onClick={() => {
                  setChoosing(false)
                  if (chosenModel) onRetry(chosenModel)
                }}
              >
                {t('insights.retry')}
              </button>
            </>
          }
        >
          {settings.isPending ? (
            <p role="status">{t('common.loading')}</p>
          ) : settings.isError ? (
            <ErrorNotice onRetry={() => void settings.refetch()}>{t('path.error')}</ErrorNotice>
          ) : (
            <>
              {alternatives.length === 0 ? (
                <p>{t('lessonNotebook.noOtherModel')}</p>
              ) : (
                <ChoiceCards
                  label={t('lessonNotebook.chooseOtherModel')}
                  value={chosenModel}
                  onChange={setChosen}
                  choices={alternatives.map((candidate) => ({
                    value: candidate,
                    title: candidate,
                  }))}
                />
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
