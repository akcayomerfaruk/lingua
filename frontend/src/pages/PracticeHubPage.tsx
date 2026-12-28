import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../components/NavigationIcon'
import { NotebookPageHeading } from '../components/NotebookPageHeading'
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

/** The name plate of a small notebook gives way to its longest word; see study-directory.css. */
function plateStyle(name: string) {
  const longest = Math.max(...name.split(/\s+/).map((word) => word.length))
  return { '--longest-word': longest } as CSSProperties
}

type StudyArea = (typeof groupPairs)[number][number][1][number]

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
                      <div className="study-option-plate">
                        <NavigationIcon
                          name={
                            area === 'listening'
                              ? 'headphones'
                              : area === 'speaking'
                                ? 'microphone'
                                : area
                          }
                        />
                        <div>
                          <h3
                            id={`study-${area}-title`}
                            style={plateStyle(t(`studio.modes.${area}`))}
                          >
                            {t(`studio.modes.${area}`)}
                          </h3>
                          <p id={`study-${area}-description`}>
                            {t(`studio.directory.descriptions.${area}`)}
                          </p>
                        </div>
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
