import { NotebookChevron } from './NotebookChevron'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Label, LanguageBrief, LearningStatus, Topic, Word } from '../types'
import { langName } from '../lib/langName'
import { LabelBadge } from './LabelBadge'
import { SpeakButton } from './SpeakButton'

type DetailActions = { onEdit?: () => void; onExpand?: () => void; showCaption?: boolean }

function DetailFrame({
  kind,
  title,
  identityDetails,
  onEdit,
  onExpand,
  showCaption = true,
  children,
}: DetailActions & {
  kind: 'word' | 'topic'
  title: string
  identityDetails?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const identityId = useId()
  return (
    <article className="entry-detail" aria-labelledby={identityId}>
      {(showCaption || onEdit || onExpand) && (
        <header className="entry-detail-toolbar">
          {showCaption && (
            <p className="entry-detail-kicker">
              {t(kind === 'word' ? 'notebook.entry' : 'topics.entry')}
            </p>
          )}
          <div className="entry-detail-actions">
            {onExpand && (
              <button
                type="button"
                className="entry-expand"
                onClick={onExpand}
                title={t('detail.expand')}
                aria-label={t('detail.expand')}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path
                    d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}
            {onEdit && (
              <button type="button" className="entry-edit" onClick={onEdit}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden="true"
                >
                  <path
                    d="m4 20 4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {t('common.edit')}
              </button>
            )}
          </div>
        </header>
      )}
      <div className="entry-identity">
        <h2 id={identityId} className="entry-detail-title">
          {title}
        </h2>
        {identityDetails}
      </div>
      {children}
    </article>
  )
}

function DetailFacts({ level, type }: { level: string | null; type?: string }) {
  const { t } = useTranslation()
  return (
    <dl className="entry-facts">
      {type && (
        <div>
          <dt>{t('words.fields.part_of_speech')}</dt>
          <dd>{type}</dd>
        </div>
      )}
      <div>
        <dt>{t('words.fields.level')}</dt>
        <dd>{level || '—'}</dd>
      </div>
    </dl>
  )
}

function DetailProgress({
  status,
  nextReview,
}: {
  status: LearningStatus
  nextReview: string | null
}) {
  const { t, i18n } = useTranslation()
  return (
    <div className="entry-progress">
      <span className="entry-section-label">{t('detail.learningStatus')}</span>
      <span className="entry-status" data-status={status}>
        <i aria-hidden="true" />
        {t(`learning.${status}`)}
      </span>
      {nextReview && (
        <p className="entry-review-date">
          {t('topics.nextReview')}{' '}
          <time dateTime={nextReview}>
            {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
              day: 'numeric',
              month: 'long',
            }).format(new Date(`${nextReview}T12:00:00`))}
          </time>
        </p>
      )}
    </div>
  )
}

function DetailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="entry-detail-group">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function DetailDisclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="entry-form-disclosure">
      <summary>
        {title}
        <NotebookChevron />
      </summary>
      <div className="entry-detail-disclosure-body">{children}</div>
    </details>
  )
}

function DetailSection({
  title,
  children,
  primary = false,
  heading: Heading = 'h4',
}: {
  title: string
  children: ReactNode
  primary?: boolean
  heading?: 'h3' | 'h4'
}) {
  return (
    <section className={`entry-section${primary ? ' entry-section-primary' : ''}`}>
      <Heading className="entry-section-label">{title}</Heading>
      {children}
    </section>
  )
}

function DetailLabels({ labels, heading }: { labels: Label[]; heading?: 'h3' | 'h4' }) {
  const { t } = useTranslation()
  if (!labels.length) return null
  return (
    <DetailSection title={t('nav.labels')} heading={heading}>
      <div className="flex flex-wrap gap-2">
        {labels.map((label) => (
          <LabelBadge key={label.id} label={label} />
        ))}
      </div>
    </DetailSection>
  )
}

export function WordNotebookDetail({
  word,
  meaningLangs,
  targetLang,
  onEdit,
  onExpand,
  showCaption,
}: DetailActions & {
  word: Word
  meaningLangs: LanguageBrief[]
  targetLang?: LanguageBrief
}) {
  const { t } = useTranslation()
  const meanings = meaningLangs.flatMap((lang) => {
    const value = word.meanings.find((meaning) => meaning.language_id === lang.id)?.value
    return value?.trim() ? [{ lang, value }] : []
  })
  const type = [
    word.lexical_kind === 'phrase' ? t('reading.kinds.phrase') : '',
    word.part_of_speech
      ? t(`words.partsOfSpeech.${word.part_of_speech}`, { defaultValue: word.part_of_speech })
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const hasPronunciation =
    word.phonetic || word.phonetic_native || word.pronunciation_note_native || targetLang
  const hasRelations = word.synonyms || word.antonyms || word.word_family
  return (
    <DetailFrame
      kind="word"
      title={word.term}
      showCaption={showCaption}
      onEdit={onEdit}
      onExpand={onExpand}
    >
      <div className="entry-detail-content">
        <DetailGroup title={t('editor.basics')}>
          {meanings.length ? (
            <div className="entry-meanings">
              {meanings.map(({ lang, value }, index) => (
                <DetailSection
                  key={lang.id}
                  primary={index === 0}
                  title={t('words.meaningIn', {
                    lang: langName(t, lang.code, lang.native_name || lang.name),
                  })}
                >
                  <p className="entry-meaning" lang={lang.code} dir="auto">
                    {value}
                  </p>
                </DetailSection>
              ))}
            </div>
          ) : (
            <DetailSection primary title={t('words.fields.meaning')}>
              <p className="entry-empty">{t('detail.noMeaning')}</p>
            </DetailSection>
          )}
          {word.definition_target && (
            <DetailSection
              title={
                targetLang
                  ? t('words.definitionIn', {
                      lang: langName(t, targetLang.code, targetLang.native_name || targetLang.name),
                    })
                  : t('words.fields.definition')
              }
            >
              <p lang={targetLang?.code} dir="auto">
                {word.definition_target}
              </p>
            </DetailSection>
          )}
        </DetailGroup>
        <DetailGroup title={t('editor.classification')}>
          <DetailFacts level={word.level} type={type} />
          <DetailLabels labels={word.labels} />
          <DetailProgress status={word.learning_status} nextReview={word.next_review_date} />
        </DetailGroup>
        {(word.example_sentence || word.example_translation) && (
          <DetailGroup title={t('editor.examples')}>
            <div className="entry-section">
              {word.example_sentence && (
                <blockquote className="entry-example" lang={targetLang?.code} dir="auto">
                  {word.example_sentence}
                </blockquote>
              )}
              {word.example_translation && (
                <p className="entry-translation" lang={meaningLangs[0]?.code} dir="auto">
                  {word.example_translation}
                </p>
              )}
            </div>
          </DetailGroup>
        )}
        {hasPronunciation && (
          <DetailDisclosure title={t('detail.pronunciation')}>
            {(word.phonetic || word.phonetic_native) && (
              <div className="entry-section">
                <p className="entry-phonetic">
                  {[word.phonetic, word.phonetic_native].filter(Boolean).join(' · ')}
                </p>
              </div>
            )}
            {targetLang && (
              <SpeakButton text={word.term} langCode={targetLang.code} variant="detail" />
            )}
            {word.pronunciation_note_native && (
              <DetailSection title={t('words.fields.pronunciationNote')}>
                <p lang={meaningLangs[0]?.code} dir="auto">
                  {word.pronunciation_note_native}
                </p>
              </DetailSection>
            )}
          </DetailDisclosure>
        )}
        {hasRelations && (
          <DetailDisclosure title={t('library.wordRelations')}>
            {word.synonyms && (
              <DetailSection title={t('words.fields.synonyms')}>
                <p>{word.synonyms}</p>
              </DetailSection>
            )}
            {word.antonyms && (
              <DetailSection title={t('words.fields.antonyms')}>
                <p>{word.antonyms}</p>
              </DetailSection>
            )}
            {word.word_family && (
              <DetailSection title={t('words.fields.wordFamily')}>
                <p>{word.word_family}</p>
              </DetailSection>
            )}
          </DetailDisclosure>
        )}
      </div>
    </DetailFrame>
  )
}

export function TopicNotebookDetail({
  topic,
  onEdit,
  onExpand,
  showCaption,
}: DetailActions & { topic: Topic }) {
  const { t } = useTranslation()
  return (
    <DetailFrame
      kind="topic"
      title={topic.title}
      identityDetails={<DetailFacts level={topic.level} />}
      onEdit={onEdit}
      onExpand={onExpand}
      showCaption={showCaption}
    >
      <DetailProgress status={topic.status} nextReview={topic.next_review_date} />
      <div className="entry-detail-content">
        <DetailSection primary title={t('topics.descPlaceholder')} heading="h3">
          <p className={topic.description ? 'entry-topic-description' : 'entry-empty'}>
            {topic.description || t('detail.noDescription')}
          </p>
        </DetailSection>
        <DetailLabels labels={topic.labels} heading="h3" />
      </div>
    </DetailFrame>
  )
}
