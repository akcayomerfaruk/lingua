import { useTranslation } from 'react-i18next'
import { useLabels } from '../hooks/useLabels'
import { LabelBadge } from './LabelBadge'

/** How the entry will look in the notebook, while its form is being filled in. */
export function EntryPreview({
  title,
  emptyTitle,
  lang,
  phonetic,
  text,
  emptyText,
  textLang,
  level,
  type,
  scope,
  courseId,
  labelIds,
}: {
  title: string
  emptyTitle: string
  lang?: string
  phonetic?: string
  text: string
  emptyText: string
  textLang?: string
  level?: string
  type?: string
  scope: 'word' | 'topic'
  courseId: number
  labelIds: number[]
}) {
  const { t } = useTranslation()
  const { data } = useLabels(courseId, scope)
  const labels = data?.filter((label) => labelIds.includes(label.id)) ?? []
  // A repetition of the fields beside it, so screen readers skip it.
  return (
    <aside className="entry-preview" aria-hidden="true">
      <p className="book-kicker">{t('editor.inNotebook')}</p>
      <div className="entry-card">
        <p
          className={`entry-detail-title${title.trim() ? '' : ' is-empty'}`}
          lang={lang}
          dir="auto"
        >
          {title.trim() || emptyTitle}
        </p>
        {phonetic && <p className="entry-phonetic">{phonetic}</p>}
        <p
          className={`${scope === 'word' ? 'entry-meaning' : 'entry-preview-text'}${text.trim() ? '' : ' is-empty'}`}
          lang={textLang}
          dir="auto"
        >
          {text.trim() || emptyText}
        </p>
        {(level || type || labels.length > 0) && (
          <div className="entry-chips">
            {level && <span className="entry-chip">{level}</span>}
            {type && <span className="entry-chip">{type}</span>}
            {labels.map((label) => (
              <LabelBadge key={label.id} label={label} />
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
