import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Label, LanguageBrief, LearningStatus, Topic, Word } from '../types'
import { langName } from '../lib/langName'
import { LabelBadge } from './LabelBadge'
import { SpeakButton } from './SpeakButton'


type DetailActions = { onEdit?: () => void; onExpand?: () => void; showCaption?: boolean }

function DetailFrame({ kind, title, status, level, type, nextReview, onEdit, onExpand, showCaption = true, children }: DetailActions & {
  kind: 'word' | 'topic'; title: string; status: LearningStatus; level: string | null; type?: string; nextReview: string | null; children: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const reviewDate = nextReview ? new Date(`${nextReview}T12:00:00`) : null
  return <article className="entry-detail">
    {(showCaption || onEdit || onExpand) && <header className="entry-detail-toolbar">
      {showCaption && <p className="entry-detail-kicker">{t(kind === 'word' ? 'notebook.entry' : 'topics.entry')}</p>}
      <div className="entry-detail-actions">
        {onExpand && <button type="button" className="entry-expand" onClick={onExpand} title={t('detail.expand')} aria-label={t('detail.expand')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
        {onEdit && <button type="button" className="entry-edit" onClick={onEdit}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m4 20 4-1L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Zm10-13 3 3" strokeLinecap="round" strokeLinejoin="round" /></svg>{t('common.edit')}</button>}
      </div>
    </header>}
    <div className="entry-identity">
      <h2 className="entry-detail-title">{title}</h2>
      <dl className="entry-facts">
        <div><dt>{t('words.fields.level')}</dt><dd>{level || '—'}</dd></div>
        {type && <div><dt>{t('words.fields.part_of_speech')}</dt><dd>{type}</dd></div>}
      </dl>
    </div>
    <div className="entry-progress">
      <span className="entry-section-label">{t('detail.learningStatus')}</span>
      <span className="entry-status" data-status={status}><i aria-hidden="true" />{t(`learning.${status}`)}</span>
      {reviewDate && <p className="entry-review-date">{t('topics.nextReview')} <time dateTime={nextReview!}>{new Intl.DateTimeFormat(i18n.resolvedLanguage, { day: 'numeric', month: 'long' }).format(reviewDate)}</time></p>}
    </div>
    <div className="entry-detail-content">{children}</div>
  </article>
}

function DetailSection({ title, children, primary = false }: { title: string; children: ReactNode; primary?: boolean }) {
  return <section className={`entry-section${primary ? ' entry-section-primary' : ''}`}><h3 className="entry-section-label">{title}</h3>{children}</section>
}

function DetailLabels({ labels }: { labels: Label[] }) {
  const { t } = useTranslation()
  if (!labels.length) return null
  return <DetailSection title={t('nav.labels')}><div className="flex flex-wrap gap-2">{labels.map(label => <LabelBadge key={label.id} label={label} />)}</div></DetailSection>
}

export function WordNotebookDetail({ word, meaningLangs, targetLang, onEdit, onExpand, showCaption }: DetailActions & {
  word: Word; meaningLangs: LanguageBrief[]; targetLang?: LanguageBrief
}) {
  const { t } = useTranslation()
  const meanings = meaningLangs.flatMap(lang => {
    const value = word.meanings.find(meaning => meaning.language_id === lang.id)?.value
    return value?.trim() ? [{ lang, value }] : []
  })
  const hasMore = word.pronunciation_note_native || word.synonyms || word.antonyms || word.word_family
  return <DetailFrame kind="word" title={word.term} status={word.learning_status} level={word.level} type={word.part_of_speech ? t(`words.partsOfSpeech.${word.part_of_speech}`, { defaultValue: word.part_of_speech }) : undefined} nextReview={word.next_review_date} showCaption={showCaption} onEdit={onEdit} onExpand={onExpand}>
    {meanings.length ? meanings.map(({ lang, value }, index) => <DetailSection key={lang.id} primary={index === 0} title={t('words.meaningIn', { lang: langName(t, lang.code, lang.native_name || lang.name) })}><p className="entry-meaning">{value}</p></DetailSection>) : <DetailSection primary title={t('words.fields.meaning')}><p className="entry-empty">{t('detail.noMeaning')}</p></DetailSection>}
    {(word.phonetic || word.phonetic_native || targetLang) && <DetailSection title={t('detail.pronunciation')}>
      {(word.phonetic || word.phonetic_native) && <p className="entry-phonetic">{[word.phonetic, word.phonetic_native].filter(Boolean).join(' · ')}</p>}
      {targetLang && <SpeakButton text={word.term} langCode={targetLang.code} variant="detail" />}
    </DetailSection>}
    {word.example_sentence && <DetailSection title={t('words.fields.example_sentence')}><blockquote className="entry-example">{word.example_sentence}</blockquote>{word.example_translation && <p className="entry-translation">{word.example_translation}</p>}</DetailSection>}
    {word.definition_target && <DetailSection title={targetLang ? t('words.definitionIn', { lang: langName(t, targetLang.code, targetLang.native_name || targetLang.name) }) : t('words.fields.definition')}><p>{word.definition_target}</p></DetailSection>}
    {hasMore && <details className="entry-more"><summary>{t('detail.more')}<span aria-hidden="true">+</span></summary><div>
      {word.pronunciation_note_native && <DetailSection title={t('words.fields.pronunciationNote')}><p>{word.pronunciation_note_native}</p></DetailSection>}
      {word.synonyms && <DetailSection title={t('words.fields.synonyms')}><p>{word.synonyms}</p></DetailSection>}
      {word.antonyms && <DetailSection title={t('words.fields.antonyms')}><p>{word.antonyms}</p></DetailSection>}
      {word.word_family && <DetailSection title={t('words.fields.wordFamily')}><p>{word.word_family}</p></DetailSection>}
    </div></details>}
    <DetailLabels labels={word.labels} />
  </DetailFrame>
}

export function TopicNotebookDetail({ topic, onEdit, onExpand, showCaption }: DetailActions & { topic: Topic }) {
  const { t } = useTranslation()
  return <DetailFrame kind="topic" title={topic.title} status={topic.status} level={topic.level} nextReview={topic.next_review_date} onEdit={onEdit} onExpand={onExpand} showCaption={showCaption}>
    <DetailSection primary title={t('topics.descPlaceholder')}><p className={topic.description ? 'entry-topic-description' : 'entry-empty'}>{topic.description || t('detail.noDescription')}</p></DetailSection>
    <DetailLabels labels={topic.labels} />
  </DetailFrame>
}
