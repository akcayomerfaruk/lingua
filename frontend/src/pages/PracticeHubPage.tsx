import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'


export function PracticeHubPage() {
  const { t } = useTranslation()
  const groups = [['foundation', 'words', 'topics'], ['understand', 'reading', 'listening'], ['express', 'writing', 'chat', 'speaking'], ['sound', 'shadowing', 'pronunciation']]
  const symbols: Record<string, string> = {words: 'Aa', topics: '{ }', reading: '≡', listening: '◖', speaking: '◌', chat: '…', writing: '✎', shadowing: '≈', pronunciation: '◉'}
  return <div className="studio-hub">
    <header className="studio-hero"><p className="notebook-eyebrow">{t('desk.study')}</p><h1>{t('studio.title')}</h1><p>{t('studio.subtitle')}</p></header>
    {groups.map(([group, ...items]) => <section className="studio-group" key={group}><h2>{t(`studio.${group}`)}</h2><div className="studio-mode-grid">{items.map(mode => <Link className={`studio-mode studio-mode-${mode}`} key={mode} to={`../study/${mode === 'words' ? 'vocabulary' : mode}`}><span className="studio-glyph" aria-hidden="true">{symbols[mode]}</span><h3>{t(`studio.modes.${mode}`)}</h3><p>{t(`studio.descriptions.${mode}`)}</p><span className="studio-mode-link">{t('studio.explore')}</span></Link>)}</div></section>)}
  </div>
}
