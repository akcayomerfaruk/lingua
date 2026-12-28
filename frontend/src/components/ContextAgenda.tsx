import { useEffect, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { learningPathApi, type AgendaGroup, type AgendaPage } from '../api/learningPath'
import { localDayKey } from '../lib/localDayKey'
import type { Language } from '../types'
import { NavigationIcon } from './NavigationIcon'

// Reviews lose value when they wait, so they come before new material.
const GROUPS: AgendaGroup[] = ['word_review', 'topic_review', 'word_learning', 'topic_learning']

const isWord = (group: AgendaGroup) => group.startsWith('word_')
const isReview = (group: AgendaGroup) => group.endsWith('_review')

function studyUrl(base: string, group: AgendaGroup, id?: number) {
  const list = `${base}/study/${isWord(group) ? 'vocabulary' : 'topics'}?mode=${isReview(group) ? 'review' : 'learn'}`
  return id === undefined ? list : `${list}&${isWord(group) ? 'word' : 'topic'}=${id}`
}

/** What waits today: the next entry lies open in the notebook, the rest is in piles beside it. */
export function ContextAgenda({ course, base }: { course: Language; base: string }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const day = localDayKey(now)
  const queries = useQueries({
    queries: GROUPS.map((group) => ({
      queryKey: ['languages', course.id, 'agenda', group, day, 1, 1],
      queryFn: () => learningPathApi.agenda(course.id, group),
    })),
  })
  if (queries.some((query) => query.isError))
    return (
      <div role="alert" className="today-start">
        <div className="today-start-pages">
          <div className="today-start-copy">
            <p className="today-start-detail">{t('desk.loadError')}</p>
          </div>
          <div className="today-start-side">
            <button
              type="button"
              className="btn-secondary spread-action"
              onClick={() => queries.forEach((query) => void query.refetch())}
            >
              {t('insights.retry')}
            </button>
          </div>
        </div>
      </div>
    )
  if (queries.some((query) => !query.data))
    return (
      <div role="status" className="today-start is-loading">
        <div className="today-start-pages">
          <div className="today-start-copy">{t('common.loading')}</div>
          <div className="today-start-side" />
        </div>
      </div>
    )
  const pages = Object.fromEntries(
    GROUPS.map((group, index) => [group, queries[index].data]),
  ) as Record<AgendaGroup, AgendaPage>
  const next = GROUPS.find((group) => pages[group].items.length > 0)
  return (
    <>
      <OpenNotebook course={course} base={base} group={next} item={next && pages[next].items[0]} />
      {(['review', 'learning'] as const).map((kind) => {
        const waiting = GROUPS.filter(
          (group) => isReview(group) === (kind === 'review') && pages[group].total > 0,
        )
        return (
          waiting.length > 0 && (
            <ul key={kind} className={`today-piles is-${kind}`}>
              {waiting.map((group) => (
                <Pile
                  key={group}
                  base={base}
                  group={group}
                  page={pages[group]}
                  isOpen={group === next}
                />
              ))}
            </ul>
          )
        )
      })}
    </>
  )
}

function OpenNotebook({
  course,
  base,
  group,
  item,
}: {
  course: Language
  base: string
  group?: AgendaGroup
  item?: AgendaPage['items'][number]
}) {
  const { t } = useTranslation()
  if (!group || !item)
    return (
      <section className="today-start is-idle" aria-labelledby="today-start">
        <div className="today-start-pages">
          <div className="today-start-copy">
            <h2 id="today-start">{t('desk.idleTitle')}</h2>
          </div>
          <div className="today-start-side">
            <p className="today-start-detail">{t('desk.idleHint')}</p>
            <Link
              className="btn-primary spread-action"
              state={{ from: 'today' }}
              to={studyUrl(base, 'word_learning')}
            >
              {t('desk.idleAction')}
              <NavigationIcon name="forward" />
            </Link>
          </div>
        </div>
      </section>
    )
  return (
    <section className="today-start" aria-labelledby="today-start">
      <div className="today-start-pages">
        <div className="today-start-copy">
          <p className="today-start-label">
            {t(isReview(group) ? 'desk.nextReview' : 'desk.nextLearning')}
          </p>
          <h2
            id="today-start"
            lang={course.target_language.code}
            className={item.title.length > 16 ? 'is-long' : undefined}
          >
            {item.title}
          </h2>
          {item.detail && <p className="today-start-detail">{item.detail}</p>}
          {item.level && <span className="notebook-entry-chip">{item.level}</span>}
        </div>
        <div className="today-start-side">
          <p className="today-start-note">{t('desk.openHere')}</p>
          <p className="today-start-order">{t('desk.order')}</p>
          <Link
            className="btn-primary spread-action"
            state={{ from: 'today' }}
            to={studyUrl(base, group, item.id)}
          >
            {t('desk.start')}
            <NavigationIcon name="forward" />
          </Link>
        </div>
      </div>
    </section>
  )
}

function Pile({
  base,
  group,
  page: { total, items },
  isOpen,
}: {
  base: string
  group: AgendaGroup
  page: AgendaPage
  isOpen: boolean
}) {
  const { t } = useTranslation()
  return (
    <li>
      <Link
        className="today-pile"
        data-group={group}
        data-stack={Math.min(2, total - 1)}
        state={{ from: 'today' }}
        to={studyUrl(base, group)}
      >
        <span className="today-pile-card">
          <span className="today-pile-action">
            {t(isReview(group) ? 'todayAgenda.repeat' : 'todayAgenda.learn')}
            <NavigationIcon name={isWord(group) ? 'words' : 'topics'} />
          </span>
          <span className="today-pile-count">
            {t(isWord(group) ? 'desk.pileWords' : 'desk.pileTopics', { count: total })}
          </span>
          <span className="today-pile-first">
            {isOpen
              ? t('desk.pileOpen', { count: total })
              : items[0] && t('desk.pileFirst', { count: total, title: items[0].title })}
          </span>
        </span>
      </Link>
    </li>
  )
}
