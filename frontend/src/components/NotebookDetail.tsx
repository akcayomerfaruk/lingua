import { NotebookChevron } from './NotebookChevron'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Label, LanguageBrief, LearningStatus, Topic, Word } from '../types'
import { langName } from '../lib/langName'
import { hasLongWord } from '../lib/longWord'
import { EntryStudyLink } from './EntryStudyLink'
import { LabelBadge } from './LabelBadge'
import { NavigationIcon } from './NavigationIcon'
import { SpeakButton } from './SpeakButton'

/** The word or topic as it looks everywhere: name, sound and meaning. A tinted card in dialogs and
 *  previews; written straight on the page of the open notebook. */
export function EntryCard({
  title,
  titleId,
  lang,
  sound,
  phonetic,
  children,
  chips,
}: {
  title: string
  titleId?: string
  lang?: string
  sound?: ReactNode
  phonetic?: string
  children?: ReactNode
  chips?: ReactNode
}) {
  return (
    <div className="entry-card">
      <div className="entry-card-heading">
        <h2
          id={titleId}
          className="entry-detail-title"
          lang={lang}
          dir="auto"
          data-long-word={hasLongWord(title) || undefined}
        >
          {title}
        </h2>
        {sound}
      </div>
      {phonetic && <p className="entry-phonetic">{phonetic}</p>}
      {children}
      {chips && <div className="entry-chips">{chips}</div>}
    </div>
  )
}

function EntryChips({
  level,
  type,
  labels,
}: {
  level: string | null
  type?: string
  labels: Label[]
}) {
  const { t } = useTranslation()
  if (!level && !type && !labels.length) return null
  return (
    <>
      {level && (
        <span className="entry-chip" title={t('words.fields.level')}>
          {level}
        </span>
      )}
      {type && (
        <span className="entry-chip" title={t('words.fields.part_of_speech')}>
          {type}
        </span>
      )}
      {labels.map((label) => (
        <LabelBadge key={label.id} label={label} />
      ))}
    </>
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
      <span className="sr-only">{t('detail.learningStatus')}</span>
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

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="entry-section">
      <h3 className="entry-section-label">{title}</h3>
      {children}
    </section>
  )
}

/** The example with the word itself marked, where it stands in the sentence as it is written. */
function MarkedExample({ sentence, term }: { sentence: string; term: string }) {
  const word = term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match =
    word && new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, 'iu').exec(sentence)
  if (!match) return sentence
  return (
    <>
      {sentence.slice(0, match.index)}
      <mark>{match[0]}</mark>
      {sentence.slice(match.index + match[0].length)}
    </>
  )
}

/** The page's own actions; a dialog puts the same ones in its footer. */
function DetailActions({ onEdit, children }: { onEdit?: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  if (!onEdit) return null
  return (
    <div className="book-actions">
      <button type="button" className="btn-ghost entry-edit" onClick={onEdit}>
        <NavigationIcon name="edit" />
        {t('common.edit')}
      </button>
      {children}
    </div>
  )
}

export function WordNotebookDetail({
  word,
  meaningLangs,
  targetLang,
  onEdit,
}: {
  word: Word
  meaningLangs: LanguageBrief[]
  targetLang?: LanguageBrief
  onEdit?: () => void
}) {
  const { t } = useTranslation()
  const titleId = useId()
  const meanings = meaningLangs.flatMap((lang) => {
    const value = word.meanings.find((meaning) => meaning.language_id === lang.id)?.value
    return value?.trim() ? [{ lang, value }] : []
  })
  const [primary, ...others] = meanings
  const type = [
    word.lexical_kind === 'phrase' ? t('reading.kinds.phrase') : '',
    word.part_of_speech
      ? t(`words.partsOfSpeech.${word.part_of_speech}`, { defaultValue: word.part_of_speech })
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const hasRelations = word.synonyms || word.antonyms || word.word_family
  return (
    <article className="entry-detail" aria-labelledby={titleId}>
      <EntryCard
        title={word.term}
        titleId={titleId}
        lang={targetLang?.code}
        sound={targetLang && <SpeakButton text={word.term} langCode={targetLang.code} />}
        phonetic={[word.phonetic, word.phonetic_native].filter(Boolean).join(' · ')}
        chips={
          (word.level || type || word.labels.length > 0) && (
            <EntryChips level={word.level} type={type} labels={word.labels} />
          )
        }
      >
        {primary ? (
          <p className="entry-meaning" lang={primary.lang.code} dir="auto">
            {primary.value}
          </p>
        ) : (
          <p className="entry-empty">{t('detail.noMeaning')}</p>
        )}
      </EntryCard>
      <DetailProgress status={word.learning_status} nextReview={word.next_review_date} />
      <div className="entry-detail-content">
        {others.map(({ lang, value }) => (
          <DetailSection
            key={lang.id}
            title={t('words.meaningIn', {
              lang: langName(t, lang.code, lang.native_name || lang.name),
            })}
          >
            <p className="entry-meaning" lang={lang.code} dir="auto">
              {value}
            </p>
          </DetailSection>
        ))}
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
        {(word.example_sentence || word.example_translation) && (
          <section className="entry-section" aria-label={t('editor.examples')}>
            <div className="entry-example">
              {word.example_sentence && (
                <blockquote lang={targetLang?.code} dir="auto">
                  <MarkedExample sentence={word.example_sentence} term={word.term} />
                </blockquote>
              )}
              {word.example_translation && (
                <p className="entry-translation" lang={meaningLangs[0]?.code} dir="auto">
                  {word.example_translation}
                </p>
              )}
            </div>
          </section>
        )}
        {word.pronunciation_note_native && (
          <DetailDisclosure title={t('detail.pronunciation')}>
            <p className="entry-note" lang={meaningLangs[0]?.code} dir="auto">
              {word.pronunciation_note_native}
            </p>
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
      <DetailActions onEdit={onEdit}>
        <EntryStudyLink
          kind="word"
          id={word.id}
          title={word.term}
          status={word.learning_status}
          nextReview={word.next_review_date}
        />
      </DetailActions>
    </article>
  )
}

export function TopicNotebookDetail({ topic, onEdit }: { topic: Topic; onEdit?: () => void }) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <article className="entry-detail" aria-labelledby={titleId}>
      <EntryCard
        title={topic.title}
        titleId={titleId}
        chips={
          (topic.level || topic.labels.length > 0) && (
            <EntryChips level={topic.level} labels={topic.labels} />
          )
        }
      />
      <DetailProgress status={topic.status} nextReview={topic.next_review_date} />
      <div className="entry-detail-content">
        <section className="entry-section" aria-label={t('topics.descPlaceholder')}>
          <p className={topic.description ? 'entry-topic-description' : 'entry-empty'}>
            {topic.description || t('detail.noDescription')}
          </p>
        </section>
      </div>
      <DetailActions onEdit={onEdit}>
        <EntryStudyLink
          kind="topic"
          id={topic.id}
          title={topic.title}
          status={topic.status}
          nextReview={topic.next_review_date}
        />
      </DetailActions>
    </article>
  )
}
