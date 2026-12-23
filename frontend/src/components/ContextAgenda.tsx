import { useEffect, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type AgendaGroup, type AgendaPage } from '../api/learningPath'
import { localDayKey } from '../lib/localDayKey'
import { NavigationIcon } from './NavigationIcon'

export function ContextAgenda({ courseId, base }: { courseId: number; base: string }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const day = localDayKey(now)
  const queries = useQueries({
    queries: GROUPS.map((group) => ({
      queryKey: ['languages', courseId, 'agenda', group, day, 1, 1],
      queryFn: () => learningPathApi.agenda(courseId, group),
    })),
  })
  if (queries.some((query) => query.isError))
    return (
      <div role="alert" className="today-start">
        <p className="today-start-next">{t('desk.loadError')}</p>
        <button
          type="button"
          className="btn-secondary spread-action"
          onClick={() => queries.forEach((query) => void query.refetch())}
        >
          {t('insights.retry')}
        </button>
      </div>
    )
  if (queries.some((query) => !query.data))
    return (
      <div role="status" className="today-start is-loading">
        {t('common.loading')}
      </div>
    )
  const pages = Object.fromEntries(
    GROUPS.map((group, index) => [group, queries[index].data]),
  ) as Record<AgendaGroup, AgendaPage>
  const kinds = (['review', 'learning'] as const).map((kind) => {
    const groups = [`word_${kind}`, `topic_${kind}`] as AgendaGroup[]
    return { kind, groups, total: groups.reduce((sum, group) => sum + pages[group].total, 0) }
  })
  return (
    <>
      <TodayStart base={base} pages={pages} review={kinds[0].total} learning={kinds[1].total} />
      {kinds.some(({ total }) => total > 0) && (
        <div className="today-agenda-groups">
          {kinds.map(({ kind, groups, total }) => (
            <section
              key={kind}
              className={`today-agenda-group is-${kind}`}
              aria-labelledby={`today-${kind}`}
            >
              <h2 id={`today-${kind}`} className="notebook-section-title">
                {t(kind === 'review' ? 'todayAgenda.repeat' : 'todayAgenda.learn')}
              </h2>
              {total === 0 ? (
                <p className="today-agenda-empty">{t(`todayAgenda.none_${kind}`)}</p>
              ) : (
                <div className="today-agenda">
                  {groups.map((group) => (
                    <AgendaSection key={group} base={base} group={group} page={pages[group]} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  )
}

// Reviews lose value when they wait, so they come before new material.
const GROUPS: AgendaGroup[] = ['word_review', 'topic_review', 'word_learning', 'topic_learning']

function studyUrl(base: string, group: AgendaGroup, id?: number) {
  const isWord = group.startsWith('word_')
  const list = `${base}/study/${isWord ? 'vocabulary' : 'topics'}?mode=${group.endsWith('_review') ? 'review' : 'learn'}`
  return id === undefined ? list : `${list}&${isWord ? 'word' : 'topic'}=${id}`
}

function TodayStart({
  base,
  pages,
  review,
  learning,
}: {
  base: string
  pages: Record<AgendaGroup, AgendaPage>
  review: number
  learning: number
}) {
  const { t } = useTranslation()
  const group = GROUPS.find((name) => pages[name].items.length > 0)
  const next = group && pages[group].items[0]
  return (
    <section className="today-start" aria-labelledby="today-start">
      <div className="today-start-copy">
        <h2 id="today-start">{t(next ? 'desk.startTitle' : 'desk.idleTitle')}</h2>
        {next ? (
          <>
            <p className="today-start-next">{t('desk.startNext', { title: next.title })}</p>
            <ul className="today-start-counts">
              {review > 0 && (
                <li className="is-review">
                  {t('todayAgenda.repeat')} <strong>{review}</strong>
                </li>
              )}
              {learning > 0 && (
                <li className="is-learning">
                  {t('todayAgenda.learn')} <strong>{learning}</strong>
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="today-start-next">{t('desk.idleHint')}</p>
        )}
      </div>
      <Link
        className="btn-primary spread-action"
        state={{ from: 'today' }}
        to={group && next ? studyUrl(base, group, next.id) : studyUrl(base, 'word_learning')}
      >
        {t(next ? 'desk.start' : 'desk.idleAction')}
        <NavigationIcon name="forward" />
      </Link>
    </section>
  )
}

function AgendaSection({
  base,
  group,
  page,
}: {
  base: string
  group: AgendaGroup
  page: AgendaPage
}) {
  const { t } = useTranslation()
  const {
    total,
    items: [preview],
  } = page
  const headingId = `today-${group}`
  const review = group.endsWith('_review')
  return (
    <section
      className={`today-agenda-section ${review ? 'is-review' : 'is-learning'} ${total === 0 ? 'is-empty' : ''}`}
      aria-labelledby={headingId}
    >
      <header>
        <div className="today-agenda-label">
          <h3 id={headingId}>{t(`todayAgenda.${group}`)}</h3>
          <span
            className="today-agenda-count"
            aria-label={t('todayAgenda.count', { count: total })}
          >
            {total}
          </span>
        </div>
        {total > 0 && (
          <Link
            className="today-show-all"
            to={review ? studyUrl(base, group) : `${studyUrl(base, group)}&filter=due`}
            state={{ from: 'today' }}
          >
            {t('todayAgenda.showAll')}
          </Link>
        )}
      </header>
      {total === 0 && <p className="today-agenda-empty">{t(`todayAgenda.empty_${group}`)}</p>}
      {preview && (
        <div className="deck" data-stack={Math.min(2, total - 1)}>
          <AgendaCard item={preview} base={base} group={group} />
        </div>
      )}
    </section>
  )
}

function AgendaCard({
  item,
  base,
  group,
}: {
  item: AgendaPage['items'][number]
  base: string
  group: AgendaGroup
}) {
  const { t } = useTranslation()
  const isWord = group.startsWith('word_')
  const isReview = group.endsWith('_review')
  const action = t(isReview ? 'todayAgenda.repeat' : 'todayAgenda.learn')
  const to = studyUrl(base, group, item.id)
  const className = `today-entry-card ${isWord ? 'is-word' : 'is-topic'} ${isReview ? 'is-review-card' : 'is-learning-card'}`
  const copy = (
    <>
      {item.level && <span className="notebook-entry-chip today-entry-level">{item.level}</span>}
      <div className="today-entry-copy">
        <strong>{item.title}</strong>
        {item.detail && <p>{item.detail}</p>}
      </div>
    </>
  )
  return (
    <article className={className}>
      {copy}
      <div className="today-entry-bottom">
        <Link
          className="today-entry-action"
          aria-label={`${action}: ${item.title}`}
          to={to}
          state={{ from: 'today' }}
        >
          {action}
          <NavigationIcon name="forward" />
        </Link>
      </div>
    </article>
  )
}
