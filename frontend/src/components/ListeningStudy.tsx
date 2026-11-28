import { useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { PracticeSession } from '../api/practice'
import { AudioPlayer } from './AudioPlayer'
import { StudyText } from './StudyText'

export function ListeningStudy({session, answers, busy, audioUrl, audioRef, speed, target, progressStatus, onRetryProgress, onLoadAudio, onProgress, onSpeed, onChoose, onCheck}: {
  session: PracticeSession; answers: (number | null)[]; busy: boolean; audioUrl: string;
  audioRef: RefObject<HTMLAudioElement | null>; speed: number; target?: string;
  progressStatus: 'saving' | 'saved' | 'error'; onRetryProgress: () => void;
  onLoadAudio: () => void; onProgress: (force?: boolean) => void; onSpeed: (speed: number) => void;
  onChoose: (index: number, option: number) => void; onCheck: () => void;
}) {
  const {t} = useTranslation()
  const transcript = useRef<HTMLDetailsElement>(null)
  const source = useRef<HTMLDivElement>(null)
  const [evidence, setEvidence] = useState('')
  const material = session.state.material!
  const results = session.state.results
  const active = session.status === 'active'
  const answered = answers.filter(value => value != null).length
  function showEvidence(quote: string) {
    setEvidence(quote)
    if (transcript.current) transcript.current.open = true
    requestAnimationFrame(() => {
      const element = source.current?.querySelector('mark') ?? source.current
      element?.scrollIntoView({block:'center', behavior:'instant'})
      source.current?.focus({preventScroll:true})
    })
  }
  const start = evidence ? material.passage.indexOf(evidence) : -1
  return <div className="listening-study">
    <section className="listening-player studio-audio" aria-label={t('studio.listenFirst')}>
      <div className="listening-player-heading"><h2>{t('studio.listenFirst')}</h2></div>
      {!audioUrl && <button className="btn-secondary" disabled={busy || (!active && !session.has_audio)} onClick={onLoadAudio}>{t(session.has_audio ? 'studio.reloadAudio' : 'studio.prepareAudio')}</button>}
      {audioUrl && <AudioPlayer key={audioUrl} src={audioUrl} title={material.title} audioRef={audioRef} speed={speed} position={session.state.audio_position??0} onProgress={onProgress} onSpeed={onSpeed} onReload={onLoadAudio} loading={busy}/>}
      <div className="listening-save-state" role="status" aria-live="polite">{t(`listening.${progressStatus === 'error' ? 'saveError' : progressStatus}`)}
        {progressStatus === 'error' && <button className="btn-secondary" onClick={onRetryProgress}>{t('insights.retry')}</button>}
      </div>
    </section>
    <details className="listening-transcript" ref={transcript}><summary>{t('studio.transcript')}</summary>
      <div ref={source} tabIndex={-1} lang={target} dir="auto" className="listening-source">
        {start < 0 ? <StudyText text={material.passage}/> : <p className="studio-passage">{material.passage.slice(0,start)}<mark>{evidence}</mark>{material.passage.slice(start+evidence.length)}</p>}
      </div>
    </details>
    <section className="studio-questions listening-questions" aria-labelledby="listening-questions-title">
      <div className="listening-question-heading"><h2 id="listening-questions-title">{t('studio.checkUnderstanding')}</h2>
        <p role="status" aria-live="polite">{results ? t('listening.result',{correct:results.filter(result=>result.correct).length,total:results.length}) : t('listening.answered',{answered,total:material.questions.length})}</p>
      </div>
      {material.questions.map((question,index)=><fieldset key={index} disabled={busy}>
        <legend lang={target} dir="auto">{index+1}. {question.question}</legend>
        {question.options.map((option,j)=>{
          const chosen=answers[index] === j
          const correct=!!results && question.answer === j
          return <label key={j} className={correct ? 'is-correct' : results && chosen ? 'is-chosen-wrong' : ''}>
            <input type="radio" name={`q-${index}`} checked={chosen} disabled={!active || !!results} onChange={()=>onChoose(index,j)}/>
            <span lang={target} dir="auto">{option}</span>
            {results && (chosen || correct) && <small>{[chosen ? t('reading.yourAnswer') : '',correct ? t('reading.correctAnswer') : ''].filter(Boolean).join(' · ')}</small>}
          </label>
        })}
        {results && <div className="studio-answer">
          <strong>{t(results[index].correct ? 'studio.correct' : 'studio.tryAgain')}</strong>
          <p>{question.option_feedback?.[results[index].selected] || question.explanation}</p>
          {question.evidence && <blockquote lang={target} dir="auto">{question.evidence}</blockquote>}
        </div>}
        {results && question.evidence && <button type="button" className="listening-evidence" onClick={()=>showEvidence(question.evidence!)}>{t('reading.showEvidence')}</button>}
      </fieldset>)}
      {!results && <button className="btn-primary" disabled={busy || !active || answered !== material.questions.length} onClick={onCheck}>{t('studio.check')}</button>}
    </section>
  </div>
}
