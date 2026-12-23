import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
import '../notebook-message.css'
import '../study-directory.css'

const groupPairs = [
  [
    ['foundation', ['words', 'topics']],
    ['understand', ['reading', 'listening']],
  ],
  [
    ['express', ['writing', 'chat', 'speaking']],
    ['sound', ['shadowing', 'pronunciation']],
  ],
] as const

type StudyArea = (typeof groupPairs)[number][number][1][number]

function StudyAreaIcon({ area }: { area: StudyArea }) {
  if (area === 'words')
    return (
      <span className="study-letter-cards">
        <span>Aa</span>
      </span>
    )
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {area === 'topics' && (
        <>
          <rect x="16" y="5" width="32" height="42" rx="4" className="illustration-paper" />
          <rect x="16" y="5" width="6" height="42" rx="3" className="illustration-ink" />
          <path d="M38 5h7v13l-3.5-2.5L38 18V5Z" className="illustration-ink" />
          <path d="M28 20h13" />
          <path d="M28 27h14m-14 6h10m-10 6h12" opacity=".38" />
        </>
      )}
      {area === 'reading' && (
        <>
          <path
            d="M32 13C25 9 17 9 9 11v30c8-2 16-2 23 2 7-4 15-4 23-2V11c-8-2-16-2-23 2Z"
            className="illustration-paper"
          />
          <path d="M32 13v30" stroke="var(--study-tint)" />
          <path d="M16 19h9m-9 6h9m-9 6h7m16-12h9m-9 6h7m-7 6h9" opacity=".48" />
        </>
      )}
      {area === 'listening' && (
        <>
          <path d="M15 33v-8a17 17 0 0 1 34 0v8" strokeWidth="4" />
          <rect x="10" y="29" width="10" height="15" rx="5" className="illustration-paper" />
          <rect x="44" y="29" width="10" height="15" rx="5" className="illustration-paper" />
          <path d="M24 33v7m5-11v15m5-17v19m5-12v6" />
        </>
      )}
      {area === 'writing' && (
        <>
          <rect x="12" y="6" width="32" height="40" rx="4" className="illustration-paper" />
          <path d="M18 15h17" strokeWidth="3" />
          <path d="M18 22h19m-19 6h15m-15 6h17" opacity=".38" />
          <path d="m40 37 13-18 5 4-13 18-7 4Z" className="illustration-ink" />
        </>
      )}
      {area === 'chat' && (
        <>
          <path
            d="M8 7h28a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H20l-9 6 2-6H8a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6Z"
            className="illustration-paper"
          />
          <path d="M14 15h17m-17 5h12" opacity=".45" />
          <path
            d="M32 26h24a6 6 0 0 1 6 6v7a6 6 0 0 1-6 6h-4l2 5-8-5H32a6 6 0 0 1-6-6v-7a6 6 0 0 1 6-6Z"
            className="illustration-ink"
          />
          <path d="M34 33h20m-20 5h13" className="illustration-light" />
        </>
      )}
      {area === 'speaking' && (
        <>
          <rect x="26" y="4" width="12" height="25" rx="6" className="illustration-paper" />
          <path
            d="M18 24v2a14 14 0 0 0 28 0v-2M32 40v8m-6 0h12"
            className="illustration-light"
            strokeWidth="3"
          />
          <path
            d="M30 11h4m-4 5h4m-4 5h4M14 13a19 19 0 0 0 0 20m36-20a19 19 0 0 1 0 20"
            opacity=".6"
          />
        </>
      )}
      {area === 'shadowing' && (
        <>
          <path
            d="M8 15v6m5-11v16m5-20v24m5-18v12m5-16v20m5-15v10m5-16v22m5-25v25m5-18v12m5-15v18m5-13v8"
            className="illustration-light"
            strokeWidth="3"
          />
          <path
            d="M12 37v6m5-10v14m5-17v20m5-17v15m5-17v19m5-15v10m5-17v22m5-17v14m5-11v8m5-11v14"
            strokeWidth="3"
          />
        </>
      )}
      {area === 'pronunciation' && (
        <>
          <circle cx="20" cy="26" r="16" className="illustration-paper" />
          <path d="M13 23h4l6-5v16l-6-5h-4Z" className="illustration-ink" />
          <path d="M27 22a6 6 0 0 1 0 8M41 33q3-5 6 0t6 0 6 0" />
          <path d="M41 21q3-5 6 0t6 0 6 0" className="illustration-light" />
        </>
      )}
    </svg>
  )
}

export function PracticeHubPage() {
  const { t } = useTranslation()
  const [pressedArea, setPressedArea] = useState<StudyArea | null>(null)
  return (
    <div className="studio-hub notebook-spread study-directory">
      <NotebookPageHeading
        title={t('studio.directory.title')}
        description={t('studio.directory.subtitle')}
      />
      <div className="study-directory-groups">
        {groupPairs.map((pair) => (
          <div className="study-directory-pair" key={pair[0][0]}>
            {pair.map(([group, items]) => (
              <section
                className="study-directory-group"
                key={group}
                data-group={group}
                style={{ '--study-card-count': items.length } as CSSProperties}
                aria-labelledby={`study-group-${group}`}
              >
                <h2 id={`study-group-${group}`} className="notebook-section-title">
                  {t(`studio.directory.groups.${group}`)}
                </h2>
                <div className="study-directory-options">
                  {items.map((area) => (
                    <Link
                      className="study-option"
                      key={area}
                      to={`../study/${area === 'words' ? 'vocabulary' : area}`}
                      aria-labelledby={`study-${area}-title`}
                      aria-describedby={`study-${area}-description`}
                      data-touch-pressed={pressedArea === area ? true : undefined}
                      onPointerDown={(event) => {
                        if (event.pointerType === 'touch') setPressedArea(area)
                      }}
                      onPointerUp={() => setPressedArea(null)}
                      onPointerCancel={() => setPressedArea(null)}
                    >
                      <span className="study-option-icon" aria-hidden="true">
                        <StudyAreaIcon area={area} />
                      </span>
                      <div className="study-option-copy">
                        <div className="study-option-details">
                          <h3 id={`study-${area}-title`}>{t(`studio.modes.${area}`)}</h3>
                          <p id={`study-${area}-description`}>
                            {t(`studio.directory.descriptions.${area}`)}
                          </p>
                        </div>
                        <span className="study-option-arrow" aria-hidden="true">
                          <span>{t('studio.directory.start')}</span>
                          <NavigationIcon name="forward" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
