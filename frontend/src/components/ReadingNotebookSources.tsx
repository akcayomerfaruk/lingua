import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import SearchField from './SearchField'
import { wordsApi } from '../api/words'
import { useTopics } from '../hooks/useTopics'

export function ReadingNotebookSources({
  courseId,
  source,
  setSource,
  wordMode,
  setWordMode,
  topicMode,
  setTopicMode,
  wordIds,
  setWordIds,
  topicIds,
  setTopicIds,
  mode = 'reading',
}: {
  mode?: string
  courseId: number
  source: string
  setSource: (value: string) => void
  wordMode: string
  setWordMode: (value: string) => void
  topicMode: string
  setTopicMode: (value: string) => void
  wordIds: number[]
  setWordIds: (value: number[]) => void
  topicIds: number[]
  setTopicIds: (value: number[]) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [wordPage, setWordPage] = useState(1)
  const [topicSearch, setTopicSearch] = useState('')
  const [names, setNames] = useState<Record<number, string>>({})
  const topics = useTopics(courseId, source === 'notebook' && topicMode === 'manual')
  const words = useQuery({
    queryKey: ['reading-words', courseId, search, wordPage],
    queryFn: () =>
      wordsApi.page(courseId, {
        page: wordPage,
        page_size: 25,
        search,
        statuses: ['reviewing', 'learned'],
        sort: 'term_asc',
      }),
    enabled: source === 'notebook' && wordMode === 'manual',
  })
  const availableTopics =
    topics.data?.filter((x) => ['reviewing', 'learned'].includes(x.status)) ?? []

  return (
    <section className="reading-sources" aria-label={t('studio.source')}>
      <div className="reading-source" role="group" aria-label={t('studio.source')}>
        {['free', 'notebook'].map((x) => (
          <button
            type="button"
            key={x}
            aria-pressed={source === x}
            className={source === x ? 'is-active' : ''}
            onClick={() => setSource(x)}
          >
            {t(`studio.sources.${x}`)}
          </button>
        ))}
      </div>
      {mode !== 'reading' && (
        <p className="reading-muted">
          {t(
            source === 'free'
              ? ['writing', 'chat', 'speaking'].includes(mode)
                ? `reading.freeHint_${mode}`
                : 'reading.freeHint'
              : 'reading.chooseNotebook',
          )}
        </p>
      )}
      {mode === 'reading' &&
        source === 'notebook' &&
        wordMode === 'none' &&
        topicMode === 'none' && (
          <p className="reading-source-required">{t('reading.enableSource')}</p>
        )}
      {source === 'notebook' && (
        <div className="reading-source-cards">
          {(['words', 'topics'] as const).map((group) => {
            const isWord = group === 'words'
            const selection = isWord ? wordMode : topicMode
            const changeMode = isWord ? setWordMode : setTopicMode
            const ids = isWord ? wordIds : topicIds
            const changeIds = isWord ? setWordIds : setTopicIds
            const max = isWord ? 20 : 5
            const enabled = selection !== 'none'
            return (
              <section
                className={`reading-source-card ${enabled ? 'is-included' : ''}`}
                key={group}
              >
                <header>
                  <h3>{t(`reading.${group}`)}</h3>
                  <button
                    type="button"
                    className="reading-include-toggle"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={t(`reading.include.${group}`)}
                    onClick={() => changeMode(enabled ? 'none' : 'auto')}
                  >
                    <i aria-hidden="true" />
                  </button>
                </header>
                {!enabled ? (
                  <p className="reading-muted">{t(`reading.without.${group}`)}</p>
                ) : (
                  <>
                    <div
                      className="reading-selection-mode"
                      role="group"
                      aria-label={t(`reading.selectionFor.${group}`)}
                    >
                      {['auto', 'manual'].map((value) => (
                        <button
                          type="button"
                          key={value}
                          aria-pressed={selection === value}
                          className={selection === value ? 'is-active' : ''}
                          onClick={() => changeMode(value)}
                        >
                          {t(`reading.options.${value}`)}
                        </button>
                      ))}
                    </div>
                    {selection === 'auto' ? (
                      mode === 'reading' ? (
                        <span className="reading-source-limit">
                          {t(isWord ? 'reading.autoWordsLimit' : 'reading.autoTopicsLimit', {
                            count: max,
                          })}
                        </span>
                      ) : (
                        <p className="reading-muted">{t('reading.autoCount', { count: max })}</p>
                      )
                    ) : (
                      <div className="reading-picks">
                        <div className="reading-pick-heading">
                          <span>{t('reading.selectedCount', { count: ids.length, max })}</span>
                          {ids.length > 0 && (
                            <button type="button" onClick={() => changeIds([])}>
                              {t('reading.clearSelection')}
                            </button>
                          )}
                        </div>
                        {mode === 'reading' && !ids.length && (
                          <p className="reading-source-required">
                            {t(isWord ? 'reading.selectWord' : 'reading.selectTopic')}
                          </p>
                        )}
                        {ids.length > 0 && (
                          <div className="reading-picked-chips">
                            {ids.map((id) => {
                              const term = isWord
                                ? (names[id] ??
                                  words.data?.items.find((x) => x.id === id)?.term ??
                                  String(id))
                                : (availableTopics.find((x) => x.id === id)?.title ?? String(id))
                              return (
                                <button
                                  type="button"
                                  key={id}
                                  aria-label={t('reading.remove', { term })}
                                  onClick={() => changeIds(ids.filter((i) => i !== id))}
                                >
                                  {term}
                                  <span aria-hidden="true">×</span>
                                </button>
                              )
                            })}
                          </div>
                        )}
                        <SearchField
                          value={isWord ? search : topicSearch}
                          onChange={(e) =>
                            isWord
                              ? (setSearch(e.target.value), setWordPage(1))
                              : setTopicSearch(e.target.value)
                          }
                          aria-label={t(
                            isWord ? 'words.searchPlaceholder' : 'reading.searchTopics',
                          )}
                          placeholder={t(
                            isWord ? 'words.searchPlaceholder' : 'reading.searchTopics',
                          )}
                        />
                        {(isWord ? words.isError : topics.isError) ? (
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => void (isWord ? words.refetch() : topics.refetch())}
                          >
                            {t('insights.retry')}
                          </button>
                        ) : (isWord ? words.isLoading : topics.isLoading) ? (
                          <p>{t('common.loading')}</p>
                        ) : (
                          <div className="reading-pick-list">
                            {(isWord
                              ? (words.data?.items.map((w) => ({
                                  id: w.id,
                                  title: w.term,
                                  subtitle: w.primary_meaning ?? '',
                                  level: w.level,
                                })) ?? [])
                              : availableTopics
                                  .filter((x) =>
                                    x.title
                                      .toLocaleLowerCase()
                                      .includes(topicSearch.toLocaleLowerCase()),
                                  )
                                  .map((x) => ({
                                    id: x.id,
                                    title: x.title,
                                    subtitle: '',
                                    level: x.level,
                                  }))
                            ).map((item) => (
                              <label
                                key={item.id}
                                className={ids.includes(item.id) ? 'is-selected' : ''}
                              >
                                <input
                                  type="checkbox"
                                  checked={ids.includes(item.id)}
                                  disabled={!ids.includes(item.id) && ids.length >= max}
                                  onChange={(e) => {
                                    changeIds(
                                      e.target.checked
                                        ? [...ids, item.id]
                                        : ids.filter((i) => i !== item.id),
                                    )
                                    if (isWord) setNames((v) => ({ ...v, [item.id]: item.title }))
                                  }}
                                />
                                <div>
                                  <strong>{item.title}</strong>
                                  {item.subtitle && <small>{item.subtitle}</small>}
                                </div>
                                {item.level && (
                                  <span className="notebook-entry-chip">{item.level}</span>
                                )}
                              </label>
                            ))}
                            {!(isWord
                              ? words.data?.items.length
                              : availableTopics.filter((x) =>
                                  x.title
                                    .toLocaleLowerCase()
                                    .includes(topicSearch.toLocaleLowerCase()),
                                ).length) && (
                              <p className="reading-muted">{t('reading.noRecords')}</p>
                            )}
                          </div>
                        )}
                        {isWord && words.isSuccess && words.data.total_pages > 1 && (
                          <nav
                            className="reading-pick-pagination"
                            aria-label={t('words.pagination')}
                          >
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={wordPage <= 1}
                              onClick={() => setWordPage(wordPage - 1)}
                            >
                              {t('words.previousPage')}
                            </button>
                            <span role="status">
                              {words.data.page} / {words.data.total_pages}
                            </span>
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={wordPage >= words.data.total_pages}
                              onClick={() => setWordPage(wordPage + 1)}
                            >
                              {t('words.nextPage')}
                            </button>
                          </nav>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>
            )
          })}
        </div>
      )}
    </section>
  )
}
