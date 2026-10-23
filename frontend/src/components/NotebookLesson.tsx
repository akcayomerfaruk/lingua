import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { learningPathApi, type ContextLesson } from '../api/learningPath'
import { ApiError } from '../api/client'
import { SpeakButton } from './SpeakButton'
import { useConfirm } from '../hooks/useConfirm'


export function NotebookLesson({initial, courseId, langCode, onClose}: {initial: ContextLesson; courseId: number; langCode: string; onClose: () => void}) {
  const {t} = useTranslation()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const [lesson, setLesson] = useState(initial)
  const [order, setOrder] = useState<number[]>([])
  const [answer, setAnswer] = useState('')
  const [showMore, setShowMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function act(action: string) {
    setBusy(true); setError('')
    try {
      const next = await learningPathApi.action(courseId, lesson, action, answer, order)
      setLesson(next)
      if (action !== 'help' && action !== 'reveal' && next.feedback?.verdict !== 'uncertain') {setOrder([]); setAnswer('')}
      if (next.stage === 3) {
        await Promise.all([qc.invalidateQueries({queryKey:['languages',courseId]}), qc.invalidateQueries({queryKey:['learning-path',courseId]})])
      }
    } catch (cause) {
      setError(t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`, {defaultValue:t('path.error')}))
      if (cause instanceof ApiError && (cause.code === 'stale_session' || cause.code === 'lesson_refresh_required')) {
        try {setLesson(await learningPathApi.open(courseId, lesson.id)); setOrder([]); setAnswer('')} catch { /* Keep draft on network error. */ }
      }
    } finally {setBusy(false)}
  }
  const {content, stage, exercise} = lesson
  const examples = content.examples ?? []
  const canSwitchStage = import.meta.env.DEV && lesson.development_stage_switch
  const stageComplete = (stage === 1 || stage === 2) && (lesson.progress?.[stage - 1] ?? 0) >= 5
  return <article className="studio-paper notebook-lesson">
    <div className="path-heading"><span className="notebook-eyebrow">{t(stage === 4 ? 'reliability.reviewChoice' : `studyFlow.stages.${stage}`)}</span><button className="btn-ghost" disabled={busy} onClick={onClose}>{t('common.close')}</button></div>
    {stage === 0 ? <>
      <section className="study-word-card">
        <div><h2>{content.term}</h2><p>{content.meaning}</p><div className="study-card-meta"><span>{content.kind === 'topic' ? t('studio.modes.topics') : t(`words.partsOfSpeech.${content.part_of_speech}`, {defaultValue:content.part_of_speech})}</span>{content.level && <span>{content.level}</span>}</div></div>
        <div>{content.phonetic && <p>{content.phonetic}</p>}{content.phonetic_native && <p>{content.phonetic_native}</p>}<SpeakButton text={content.term} langCode={langCode}/></div>
        {content.pronunciation_note && <p>{content.pronunciation_note}</p>}
      </section>
      <p className="study-explanation">{content.note}</p>
      <div>{(showMore ? examples : examples.slice(0,6)).map((example, index) => <div className="context-example" key={index}><span className="notebook-eyebrow">{example.collocation}</span><blockquote>{example.sentence}<SpeakButton text={example.sentence} langCode={langCode}/></blockquote><p>{example.translation}</p></div>)}</div>
      {examples.length > 6 && <button className="btn-ghost" onClick={() => setShowMore(!showMore)}>{t(showMore ? 'studyFlow.fewerExamples' : 'studyFlow.moreExamples')}</button>}
      <button className="btn-primary" disabled={busy} onClick={() => void act('next')}>{t('studyFlow.begin')}</button>
    </> : stage === 4 ? <>
      <h2>{t('reliability.reviewChoice')}</h2><p>{t('reliability.reviewChoiceHint',{hints:lesson.assisted, mistakes:lesson.mistakes, days:lesson.retreat_days})}</p>
      <div className="studio-actions"><button className="btn-primary" disabled={busy} onClick={() => void act('retreat')}>{t('reliability.retreat',{days:lesson.retreat_days})}</button><button className="btn-secondary" disabled={busy} onClick={() => void act('advance')}>{t('reliability.advance')}</button></div>
    </> : stage === 3 ? <>
      <h2>{t('studyFlow.completed')}</h2>{lesson.recall_correct != null && <p>{t('reliability.recallResult', {correct:lesson.recall_correct, attempts:lesson.recall_attempts})}</p>}<p>{content.term}</p><p>{t('studyFlow.completedHint')}</p><p>{lesson.next_review ? t('path.nextReview', {date:lesson.next_review}) : t('reliability.graduated')}</p><button className="btn-secondary" disabled={busy} onClick={() => void act('review')}>{t('path.repeat')}</button>
    </> : exercise && <>
      <h2>{content.term}</h2>
      <div className="study-progress">{([1,2] as const).map(value => canSwitchStage ? <button type="button" key={value} className={stage === value ? 'is-current' : ''} aria-pressed={stage === value} disabled={busy || stage === value} onClick={() => void act(value === 1 ? 'dev_arrange' : 'dev_write')}>{t(value === 1 ? 'studyFlow.arrange' : 'studyFlow.write')} {lesson.progress?.[value - 1] ?? 0}/5</button> : <span key={value} className={stage === value ? 'is-current' : ''}>{t(value === 1 ? 'studyFlow.arrange' : 'studyFlow.write')} {lesson.progress?.[value - 1] ?? 0}/5</span>)}</div>
      {lesson.feedback && <div role="status" className="study-feedback"><strong>{t(`path.verdicts.${lesson.feedback.verdict}`)}</strong><p>{lesson.feedback.explanation}</p>{lesson.feedback.expected && <p>{lesson.feedback.expected}</p>}</div>}
      <p className="study-exercise-prompt">{exercise.translation}</p><p className="studio-note">{t(stage === 1 ? 'studyFlow.arrangeHint' : 'studyFlow.writeHint')}</p>
      {stage === 1 ? <>
        <section className={`study-sentence-builder ${order.length ? 'has-words' : ''}`}>
          <div className="study-builder-heading"><span>{t('studyFlow.yourSentence')}</span><span className="study-builder-count" aria-live="polite">{order.length} / {exercise.tokens.length}</span></div>
          <div className="study-tile-answer" role="group" aria-label={t('studyFlow.yourSentence')}>{order.length ? order.map((index,position) => <button type="button" className="study-tile study-tile-selected" key={index} disabled={busy || stageComplete || !!exercise.revealed} aria-label={t('studyFlow.removeWord', {word:exercise.tokens[index]})} onClick={() => setOrder(current => current.filter(i => i !== index))}><span className="study-tile-number" aria-hidden="true">{position + 1}</span><span>{exercise.tokens[index]}</span><span className="study-tile-remove" aria-hidden="true">×</span></button>) : <span className="study-builder-placeholder">{t('studyFlow.tilePlaceholder')}</span>}</div>
        </section>
        <div className="study-word-bank"><span className="study-builder-heading">{t('studyFlow.wordBank')}</span><div className="study-tiles">{exercise.tokens.map((token,index) => <button type="button" className={`study-tile study-tile-available ${order.includes(index) ? 'is-used' : ''}`} key={index} disabled={busy || stageComplete || order.includes(index) || !!exercise.revealed} aria-label={t('studyFlow.addWord', {word:token})} onClick={() => setOrder(current => current.includes(index) ? current : [...current,index])}><span>{token}</span></button>)}</div></div>
      </> : <label className={`study-writing ${answer.trim() ? 'has-answer' : ''}`}><span className="study-builder-heading">{t('studyFlow.yourSentence')}</span><textarea className="study-writing-input" placeholder={t('studyFlow.writePlaceholder')} value={answer} disabled={busy || stageComplete || !!exercise.revealed} onChange={e => setAnswer(e.target.value)} maxLength={1000} rows={2} autoComplete="off"/></label>}
      {exercise.hint && <aside className="study-hint" role="status">{exercise.hint}</aside>}
      {exercise.revealed ? <aside className="study-hint"><p>{exercise.revealed}</p><p>{t('studyFlow.revealHint')}</p><button className="btn-primary" disabled={busy} onClick={() => void act('replace')}>{t('studyFlow.newQuestion')}</button></aside> : <div className="path-actions"><button className="btn-primary" disabled={busy || stageComplete || (stage === 1 ? order.length !== exercise.tokens.length : !answer.trim())} onClick={() => void act('answer')}>{t(busy ? 'common.loading' : 'studio.check')}</button><button className="btn-secondary" disabled={busy || stageComplete || !!exercise.hint} onClick={() => void act('help')}>{t('studyFlow.hint')}</button><button className="btn-ghost" disabled={busy || stageComplete} onClick={() => void act('reveal')}>{t('studyFlow.reveal')}</button></div>}
    </>}
    {(stage === 1 || stage === 2) && <button className="btn-ghost" disabled={busy} onClick={async () => {if(await confirm({title:t('reliability.restart'), message:t('reliability.restartConfirm'), confirmLabel:t('reliability.restart'), cancelLabel:t('common.cancel'), danger:true})) await act('restart')}}>{t('reliability.restart')}</button>}
    {error && <p role="alert" className="studio-error">{error}</p>}
  </article>
}
