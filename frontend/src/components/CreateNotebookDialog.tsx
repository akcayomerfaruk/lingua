import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { CourseInput, LangRef } from '../api/languages'
import type { Language, LanguageBrief } from '../types'
import { useCatalog, useCreateLanguage } from '../hooks/useLanguages'
import { useConfirm } from '../hooks/useConfirm'
import { DraftContext, useDraftGuard } from '../hooks/useDraftGuard'
import { translateApiError } from '../lib/apiErrors'
import { LanguagePicker } from './LanguagePicker'
import { LoadingState } from './LoadingBar'
import { NotebookCover } from './NotebookCover'
import { Modal } from './Modal'
import { ErrorNotice } from './ErrorNotice'

export function CreateNotebookDialog({
  onClose,
  onCreated,
  blockNavigation = true,
}: {
  onClose: () => void
  onCreated: (course: Language) => void
  blockNavigation?: boolean
}) {
  const { t } = useTranslation()
  const formId = useId()
  const catalog = useCatalog()
  const create = useCreateLanguage()
  const confirm = useConfirm()
  const [dirty, setDirty] = useState(false)
  const asking = useRef(false)
  const allowExit = useRef(false)
  const leave = useCallback(
    async (action: () => void) => {
      if (create.isPending || asking.current) return
      asking.current = true
      try {
        if (!dirty || (await confirm({ kind: 'leave', message: t('reliability.unsaved') }))) {
          allowExit.current = true
          action()
        }
      } finally {
        asking.current = false
      }
    },
    [create.isPending, dirty, confirm, t],
  )
  const shouldBlock = () => !allowExit.current && (dirty || create.isPending)
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!allowExit.current && (dirty || create.isPending)) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, create.isPending])

  return (
    <DraftContext.Provider value={{ setDirty, leave }}>
      {blockNavigation && (
        <CreationNavigationGuard shouldBlock={shouldBlock} busy={create.isPending} leave={leave} />
      )}
      <Modal
        title={t('picker.create')}
        className="notebook-course-dialog is-spread"
        maxWidth="max-w-4xl"
        busy={create.isPending}
        inertBackground
        onClose={() => void leave(onClose)}
        footer={
          catalog.data && (
            <>
              <p className="notebook-setup-note">{t('notebookLibrary.fixedChoices')}</p>
              <div className="notebook-setup-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={create.isPending}
                  onClick={() => void leave(onClose)}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  form={formId}
                  className="btn-primary"
                  disabled={create.isPending}
                >
                  {t(create.isPending ? 'common.adding' : 'notebookLibrary.create')}
                </button>
              </div>
            </>
          )
        }
      >
        {catalog.data ? (
          <>
            <p className="notebook-setup-intro">{t('picker.setupHint')}</p>
            <CourseForm
              catalog={catalog.data}
              formId={formId}
              submitting={create.isPending}
              error={create.error}
              onSubmit={(data) =>
                create.mutate(data, {
                  onSuccess: (course) => {
                    allowExit.current = true
                    onCreated(course)
                  },
                })
              }
            />
          </>
        ) : catalog.isPending ? (
          <LoadingState label={t('common.loading')} />
        ) : (
          <ErrorNotice onRetry={() => void catalog.refetch()}>{t('desk.loadError')}</ErrorNotice>
        )}
      </Modal>
    </DraftContext.Provider>
  )
}

function CreationNavigationGuard({
  shouldBlock,
  busy,
  leave,
}: {
  shouldBlock: () => boolean
  busy: boolean
  leave: (action: () => void) => Promise<void>
}) {
  const blocker = useBlocker(shouldBlock)
  useEffect(() => {
    if (blocker.state !== 'blocked' || busy) return
    let accepted = false
    void leave(() => {
      accepted = true
      blocker.proceed()
    }).then(() => {
      if (!accepted && blocker.state === 'blocked') blocker.reset()
    })
  }, [blocker, busy, leave])
  return null
}

const MAX_HELPERS = 3

function CourseForm({
  catalog,
  formId,
  submitting,
  error,
  onSubmit,
}: {
  catalog: LanguageBrief[]
  formId: string
  submitting: boolean
  error: unknown
  onSubmit: (data: CourseInput) => void
}) {
  const { t } = useTranslation()
  const [target, setTarget] = useState<LangRef | null>(null)
  const [native, setNative] = useState<LangRef | null>(null)
  const [helpers, setHelpers] = useState<(LangRef | null)[]>([])
  const [color, setColor] = useState<Language['color']>('sage')
  const [attempted, setAttempted] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const serverError = useRef<HTMLParagraphElement>(null)
  useDraftGuard({ target, native, helpers: helpers.filter(Boolean), color })
  useEffect(() => {
    if (error) serverError.current?.focus()
  }, [error])

  function code(ref: LangRef | null): string {
    return catalog.find((option) => option.id === ref?.id)?.code.toLowerCase() ?? ''
  }
  const validate = (ref: LangRef | null) => (ref ? '' : t('notebookLibrary.chooseLanguage'))
  const problems: Record<string, string> = { target: validate(target), native: validate(native) }
  if (target && native && code(target) && code(target) === code(native))
    problems.native = t('errors.targetEqualsNative')
  helpers.forEach((helper, index) => {
    if (!helper) return
    problems[`helper-${index}`] = validate(helper)
    if (
      code(helper) &&
      [code(target), code(native), ...helpers.slice(0, index).map(code)].includes(code(helper))
    )
      problems[`helper-${index}`] = t('notebookLibrary.languageUsed')
  })
  const targetReady = !!target && !validate(target)
  const nativeReady = targetReady && !!native && !problems.native

  function submit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    setAttempted(true)
    const invalid = Object.entries(problems).find(([, message]) => message)
    if (invalid) {
      const field = form.current?.querySelector<HTMLElement>(
        `[data-language-field="${invalid[0]}"]`,
      )
      field?.querySelector<HTMLElement>('button:not(:disabled)')?.focus()
      return
    }
    onSubmit({
      target: target!,
      native: native!,
      helpers: helpers.filter((ref) => ref != null),
      color,
    })
  }

  function field(
    key: string,
    label: string,
    value: LangRef | null,
    options: LanguageBrief[],
    disabled: boolean,
    change: (value: LangRef | null) => void,
  ) {
    const id = `${formId}-${key}`
    const message = attempted ? problems[key] : ''
    return (
      <div className="notebook-setup-field" data-language-field={key} key={key}>
        <label className={key.startsWith('helper-') ? 'sr-only' : 'field-label'} htmlFor={id}>
          {label}
          {key !== 'target' && key !== 'native' ? '' : <span aria-hidden="true"> *</span>}
        </label>
        <LanguagePicker
          id={id}
          labelText={label}
          options={options}
          value={value}
          onChange={change}
          disabled={submitting || disabled}
          invalid={!!message}
          describedBy={message ? `${id}-error` : undefined}
        />
        {message && (
          <p id={`${id}-error`} className="notebook-field-error" role="alert">
            {message}
          </p>
        )}
      </div>
    )
  }

  const language = (ref: LangRef | null) => catalog.find((option) => option.id === ref?.id)
  const cover = language(target)
  return (
    <div className="entry-form-layout">
      <form id={formId} ref={form} onSubmit={submit} noValidate className="notebook-course-form">
        <fieldset disabled={submitting} className="notebook-setup-fields">
          {field('target', t('notebookLibrary.target'), target, catalog, false, (value) => {
            setTarget(value)
            setNative(null)
            setHelpers([])
          })}
          {field(
            'native',
            t('notebookLibrary.native'),
            native,
            catalog.filter((option) => option.code.toLowerCase() !== code(target)),
            !targetReady,
            (value) => {
              setNative(value)
              setHelpers([])
            },
          )}
          <div className="notebook-helper-section">
            <p className="field-label">
              {t('languages.helperLangs')}{' '}
              <span className="notebook-optional">{t('notebookLibrary.optional')}</span>
            </p>
            {helpers.map((helper, index) => (
              <div className="notebook-helper-row" key={index}>
                {field(
                  `helper-${index}`,
                  `${t('languages.helperLangs')} ${index + 1}`,
                  helper,
                  catalog.filter(
                    (option) =>
                      ![
                        code(target),
                        code(native),
                        ...helpers.filter((_, i) => i !== index).map(code),
                      ].includes(option.code.toLowerCase()),
                  ),
                  !nativeReady,
                  (value) =>
                    setHelpers((rows) => rows.map((row, i) => (i === index ? value : row))),
                )}
                <button
                  type="button"
                  className="notebook-helper-remove"
                  disabled={submitting}
                  aria-label={t('notebookLibrary.removeHelper', { n: index + 1 })}
                  onClick={() => setHelpers((rows) => rows.filter((_, i) => i !== index))}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            ))}
            {helpers.length < MAX_HELPERS && (
              <button
                type="button"
                className="notebook-add-helper"
                disabled={!nativeReady || submitting}
                onClick={() => setHelpers((rows) => [...rows, null])}
              >
                + {t('languages.addHelper')}
              </button>
            )}
          </div>
          <fieldset className="notebook-color-picker">
            <legend className="field-label">{t('languages.coverColor')}</legend>
            <div>
              {(['sage', 'sand', 'blue', 'clay'] as const).map((tone) => (
                <label key={tone} data-color={tone}>
                  <input
                    type="radio"
                    name={`${formId}-cover-color`}
                    value={tone}
                    checked={color === tone}
                    onChange={() => setColor(tone)}
                  />
                  <span className="notebook-color-swatch" aria-hidden="true" />
                  <span>{t(`languages.colors.${tone}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </fieldset>
        {!!error && (
          <p ref={serverError} tabIndex={-1} role="alert" className="notebook-field-error">
            {error instanceof Error && translateApiError(t, error) === error.message
              ? t('notebookLibrary.createFailed')
              : translateApiError(t, error)}
          </p>
        )}
      </form>
      <aside className="entry-preview" aria-hidden="true">
        <p className="book-kicker">{t('editor.inNotebook')}</p>
        <div className={`desk-cover${cover ? '' : ' is-blank'}`} data-color={color}>
          <div className="desk-cover-open">
            <span className="notebook-bookmark" />
            <NotebookCover
              course={{
                code: cover?.code ?? '—',
                name: cover?.name ?? t('notebookLibrary.target'),
                native_name: cover?.native_name ?? '',
                native_language: language(native) ?? null,
                helper_languages: helpers.flatMap((ref) => language(ref) ?? []),
              }}
            />
          </div>
        </div>
      </aside>
    </div>
  )
}
