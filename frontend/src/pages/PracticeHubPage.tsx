import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { NavigationIcon } from '../components/NavigationIcon'
import '../study-directory.css'

const groups = [
  ['foundation', ['words', 'topics']],
  ['understand', ['reading', 'listening']],
  ['express', ['writing', 'chat', 'speaking']],
  ['sound', ['shadowing', 'pronunciation']],
] as const

type StudyArea = (typeof groups)[number][1][number]

function StudyAreaIcon({ area }: { area: StudyArea }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {area === 'words' && <><path d="m3 18 5-13 5 13M5 13h6M16 11h3a2 2 0 0 1 2 2v5M21 14h-3a2 2 0 0 0 0 4h3"/></>}
    {area === 'topics' && <><path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18M12 8h3M12 12h4M12 16h3"/></>}
    {area === 'reading' && <><path d="M12 6C9 4 5 4 2 5v15c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v15M5 9h4M15 9h4M5 13h4M15 13h4"/></>}
    {area === 'listening' && <><path d="M4 14v-3a8 8 0 0 1 16 0v3M4 12H3v7h4v-7Zm16 0h1v7h-4v-7Z"/></>}
    {area === 'writing' && <><path d="m14 5 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14v6ZM4 14l5 5M13 21h8"/></>}
    {area === 'chat' && <><path d="M21 11a8 8 0 0 1-8 8H6l-4 3V11a8 8 0 0 1 8-8h3a8 8 0 0 1 8 8ZM7 9h9M7 13h6"/></>}
    {area === 'speaking' && <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/></>}
    {area === 'shadowing' && <><path d="M3 11V8h3M3 8a9 9 0 1 1 1 10M8 10v4M12 7v10M16 10v4"/></>}
    {area === 'pronunciation' && <><path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></>}
  </svg>
}

export function PracticeHubPage() {
  const { t } = useTranslation()
  return <div className="studio-hub study-directory">
    <header className="study-directory-header"><h1 className="desk-title">{t('studio.directory.title')}</h1><p className="notebook-description">{t('studio.directory.subtitle')}</p></header>
    <div className="study-directory-groups">
      {groups.map(([group, items]) => <section className="study-directory-group" key={group} aria-labelledby={`study-group-${group}`}>
        <h2 id={`study-group-${group}`}>{t(`studio.directory.groups.${group}`)}</h2>
        <div className="study-directory-options">{items.map(area => <Link className="study-option" key={area} to={`../study/${area === 'words' ? 'vocabulary' : area}`} aria-labelledby={`study-${area}-title`} aria-describedby={`study-${area}-description`}>
          <span className="study-option-icon"><StudyAreaIcon area={area}/></span>
          <div className="study-option-copy"><h3 id={`study-${area}-title`}>{t(`studio.modes.${area}`)}</h3><p id={`study-${area}-description`}>{t(`studio.directory.descriptions.${area}`)}</p></div>
          <span className="study-option-arrow"><NavigationIcon name="back"/></span>
        </Link>)}</div>
      </section>)}
    </div>
  </div>
}
