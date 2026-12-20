import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api/client'
import { practiceApi, practicePath, discardUnopenedPractice, type PracticeSession, type ChatMessage } from '../api/practice'
import { type LiveConversation, type LiveToken, type SpeechSegment, type VoiceState } from '../lib/liveConversation'
import { useCurrentCourse } from '../hooks/useCurrentCourse'
import { useConfirm } from '../hooks/useConfirm'
import { StudyBackControl } from './StudyBackControl'
import { TransientNotice } from './TransientNotice'
import { LivePractice } from './LivePractice'
import { ConversationHeading, ConversationTranscript } from './ChatWorkspace'
import { ConversationReview } from './ConversationReview'
import { ChatLexicon } from './ChatLexicon'
import { Modal } from './Modal'
import '../chat.css'
import '../speaking.css'

type Outgoing={segment:SpeechSegment;failed:boolean}
export function SpeakingWorkspace({initial,courseId}:{initial:PracticeSession;courseId:number}) {
  const {t}=useTranslation(),qc=useQueryClient(),navigate=useNavigate(),location=useLocation(),{courseSlug}=useParams()
  const course=useCurrentCourse(),confirm=useConfirm(),target=course?.target_language.code,native=course?.native_language.code
  const base=`/languages/${courseSlug}/study`,history=`${base}/speaking/history${location.search}`
  const [session,setSession]=useState(initial),current=useRef(initial)
  const [outgoing,setOutgoing]=useState<Outgoing[]>([]),outbox=useRef(new Map<string,Outgoing>())
  const worker=useRef<Promise<boolean>|null>(null),mounted=useRef(true),leaving=useRef(false)
  const [partial,setPartial]=useState<SpeechSegment[]>([]),[voice,setVoice]=useState<VoiceState>({phase:'idle',muted:false,level:0,model:''})
  const controller=useRef<LiveConversation|null>(null)
  const [nextSequence]=useState(()=>Math.max(-1,...initial.state.messages.map((m,i)=>m.sequence??i))+1)
  const [busy,setBusy]=useState(false),busyRef=useRef(false),[error,setError]=useState('')
  const [finishOpen,setFinishOpen]=useState(false),[archive,setArchive]=useState(false)
  const [finishLocked,setFinishLocked]=useState(false)
  const [editing,setEditing]=useState<{id:string;text:string}|null>(null)
  const retryEval=useRef<string|null>(null),retryFinish=useRef<{action:string;id:string}|null>(null)
  const focusReview=useRef(false)
  const transcript=useRef<HTMLDivElement>(null),heading=useRef<HTMLHeadingElement>(null),following=useRef(true)
  const [newMessages,setNewMessages]=useState(false)
  const active=session.status==='active',resting=['idle','paused','error'].includes(voice.phase)
  const eligible=session.state.messages.some(m=>m.role==='user'&&m.transcript_status!=='partial')
  const analysisCurrent=!!session.state.feedback&&!session.state.feedback_stale
  const atLimit=session.state.messages.length>=400||session.state.messages.reduce((n,m)=>n+m.text.length,0)>=90000
  const lookupReady=resting&&!outgoing.length&&!partial.length
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  useEffect(()=>{if(focusReview.current&&heading.current&&!finishOpen){focusReview.current=false;heading.current.focus()}},[session.state.feedback,finishOpen])
  const errorText=(cause:unknown)=>t(cause instanceof ApiError&&cause.code==='chat_limit'?'chat.limit':`studio.errors.${cause instanceof ApiError?cause.code:'provider_unavailable'}`,{defaultValue:t('studio.error')})
  function update(next:PracticeSession){current.current=next;if(!mounted.current)return;setSession(next);qc.setQueryData(['practice',courseId,String(initial.id)],next)}
  function publish(){if(mounted.current)setOutgoing([...outbox.current.values()])}
  function flush():Promise<boolean>{
    if(worker.current)return worker.current
    const task=(async()=>{
      while(outbox.current.size){
        const item=[...outbox.current.values()].sort((a,b)=>a.segment.sequence-b.segment.sequence)[0],s=item.segment
        try{
          const next=await practiceApi.action(courseId,current.current,'transcript',{request_id:`${s.id}:${s.message_revision}`,message_id:s.id,sequence:s.sequence,role:s.role,text:s.text,message_revision:s.message_revision,transcript_status:s.transcript_status,interrupted:s.interrupted,captured_at:s.created_at,model:s.model})
          update(next)
          if(outbox.current.get(s.id)?.segment.message_revision===s.message_revision)outbox.current.delete(s.id)
          publish()
        }catch(cause){
          if(cause instanceof ApiError&&cause.status===409){try{update(await practiceApi.get(courseId,initial.id))}catch{/* Keep local records. */}}
          const latest=outbox.current.get(s.id);if(latest)outbox.current.set(s.id,{...latest,failed:true})
          publish();if(mounted.current)setError(errorText(cause));return false
        }
      }
      return true
    })()
    worker.current=task
    void task.then(ok=>{worker.current=null;if(ok&&outbox.current.size)void flush()})
    return task
  }
  const receive=useCallback((segment:SpeechSegment)=>{
    retryEval.current=null
    const previous=outbox.current.get(segment.id)
    if(previous&&previous.segment.message_revision>segment.message_revision)return
    outbox.current.set(segment.id,{segment,failed:false});publish()
    if(![...outbox.current.values()].some(item=>item.failed))void flush()
    const count=current.current.state.messages.length+outbox.current.size
    if(count>=400||current.current.state.messages.reduce((n,m)=>n+m.text.length,0)>=90000)void controller.current?.stop()
    // All mutable state used by the outbox lives in refs; this callback must remain stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[])
  const token=async()=>{
    if(!await sync())throw new Error('Pending transcript')
    const settings=await practiceApi.settings(),model=settings.live.models[0]
    return api.post<LiveToken>(`${practicePath(courseId)}/${initial.id}/live-token?model=${encodeURIComponent(model)}`)
  }
  const messages=useMemo(()=>{
    const map=new Map<string,ChatMessage>()
    session.state.messages.forEach((m,i)=>map.set(m.id??`legacy-${i}`,{...m,sequence:m.sequence??i}))
    outgoing.forEach(({segment,failed})=>map.set(segment.id,{...segment,local_status:failed?'failed':'pending'}))
    partial.forEach(s=>map.set(s.id,{...s,local_status:'live'}))
    return [...map.values()].sort((a,b)=>(a.sequence??0)-(b.sequence??0))
  },[session.state.messages,outgoing,partial])
  useEffect(()=>{
    const el=transcript.current;if(!el)return
    if(following.current){el.scrollTop=el.scrollHeight;setNewMessages(false)}else setNewMessages(true)
  },[messages])
  function showMessage(id:string){const el=document.getElementById(`chat-${id}`);el?.scrollIntoView({block:'nearest'});el?.focus({preventScroll:true})}
  async function sync(){do{if(!await flush())return false}while(outbox.current.size);return true}
  async function prepare(){await controller.current?.stop();return sync()}
  async function evaluate(){
    if(busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try{
      if(!await prepare())return
      const request_id=retryEval.current??crypto.randomUUID();retryEval.current=request_id
      const result=await practiceApi.action(courseId,current.current,'evaluate',{request_id});focusReview.current=true;update(result);retryEval.current=null;setFinishOpen(false)
    }catch(cause){if(mounted.current)setError(errorText(cause))}finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  async function openFinish(){
    if(busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try{await prepare();setFinishOpen(true)}finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  async function finish(){
    if(busyRef.current||outbox.current.size)return
    busyRef.current=true;setBusy(true);setError('');setFinishLocked(true)
    const action=archive?'archive_finish':'finish',request_id=retryFinish.current?.action===action?retryFinish.current.id:crypto.randomUUID()
    retryFinish.current={action,id:request_id}
    try{
      const duration = controller.current?.estimatedSpeechDurationMs ?? 0
      const hasUserSpeech = current.current.state.messages.some(message=>message.role==='user' && message.text.trim())
      const result=await practiceApi.action(courseId,current.current,action,{
        request_id,
        ...(archive && hasUserSpeech && duration > 0 ? {speaking_duration_ms:Math.min(86_400_000,duration)} : {}),
      })
      if(archive&&!result.archive_id)throw new Error('Missing archive acknowledgement')
      leaving.current=true;void qc.invalidateQueries({queryKey:['practice-history',courseId]});void qc.invalidateQueries({queryKey:['languages']})
      navigate(archive?history:base,{replace:true})
    }catch(cause){setError(errorText(cause))}finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  async function revise(){
    if(!editing||busyRef.current)return
    busyRef.current=true;setBusy(true);setError('')
    try{if(!await prepare())return;update(await practiceApi.action(courseId,current.current,'revise_transcript',{message_id:editing.id,text:editing.text}));retryEval.current=null;setEditing(null)}catch(cause){setError(errorText(cause))}finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  async function carry(mode:'chat'|'writing'){
    if(busyRef.current)return
    if(active&&!await confirm({title:t('reliability.leaveTitle'),message:t('reliability.leaveHint')}))return
    busyRef.current=true;setBusy(true);setError('')
    try{
      if(!await prepare())return
      const material=current.current.state.messages.findLast(m=>m.role==='user')?.text||current.current.state.input_material
      const next=await practiceApi.create(courseId,{mode,source:'free',level:session.state.level||'auto',material,writing_format:null})
      if(!mounted.current){discardUnopenedPractice(courseId,next.id);return}
      leaving.current=true;navigate(`${base}/${mode}/${next.id}`)
    }catch(cause){setError(errorText(cause))}finally{busyRef.current=false;if(mounted.current)setBusy(false)}
  }
  const editMessage=useCallback((id:string,text:string)=>{setError('');setEditing({id,text})},[setEditing,setError])
  return <div className="chat-workspace speaking-workspace">
    <StudyBackControl to={session.state.saved_to_history?history:base}/>
    {initial.id<0&&<TransientNotice compact active={active} allowLeave={()=>leaving.current}/>}
    <ConversationHeading title={session.state.history_title||session.state.topic||t('studio.modes.speaking')} level={session.state.level} active={active}/>
    {session.state.input_material&&<details className="chat-reference"><summary>{t('chat.reference')}</summary><p lang={target} dir="auto">{session.state.input_material}</p></details>}
    {active&&<details className="voice-privacy"><summary>{t('speaking.privacy')}</summary><p>{t('speaking.privacyDetail')}</p></details>}
    <section className="chat-panel voice-panel" aria-label={t('studio.modes.speaking')}>
      {active&&<LivePractice nextSequence={nextSequence} token={token} onSegment={receive} onPartial={setPartial} onState={setVoice} controllerRef={controller} disabled={busy||!!outgoing.length||atLimit}/>}
      <div className="chat-panel-heading"><span>{t('chat.partner')}</span><small>{t(lookupReady?'chat.selectHint':'speaking.selectionHint')}</small></div>
      <div className="chat-transcript-region">
        <div ref={transcript} className="chat-transcript voice-transcript" role="log" aria-label={t('studio.transcript')} aria-relevant="additions" tabIndex={0} onScroll={event=>{const el=event.currentTarget;following.current=el.scrollHeight-el.scrollTop-el.clientHeight<60;if(following.current)setNewMessages(false)}}>
          {!messages.length&&<div className="chat-empty"><h2>{t('speaking.emptyTitle')}</h2><p>{t('speaking.emptyHint')}</p></div>}
          <ConversationTranscript messages={messages} target={target} native={native} onEdit={active&&resting&&!outgoing.length&&!partial.length&&!busy?editMessage:undefined}/>
        </div>
        {newMessages&&<button className="chat-new btn-secondary spread-action" onClick={()=>{following.current=true;setNewMessages(false);if(transcript.current)transcript.current.scrollTop=transcript.current.scrollHeight}}>{t('chat.newMessages')}</button>}
      </div>
    </section>
    {atLimit&&<p role="status">{t('chat.limit')}</p>}
    {outgoing.length>0&&<div className="voice-pending" role="status"><p>{t('speaking.pending',{count:outgoing.length})}</p>{outgoing.some(o=>o.failed)&&<button className="btn-secondary" disabled={busy} onClick={()=>{setError('');void flush()}}>{t('insights.retry')}</button>}</div>}
    {error&&!finishOpen&&!editing&&<p className="reading-error" role="alert">{error}</p>}
    <div className="chat-actions"><button className="btn-secondary" disabled={busy||(!eligible&&!partial.some(s=>s.role==='user'))} onClick={()=>void evaluate()}>{t(busy?'chat.analyzing':resting?'chat.analyze':'speaking.stopAndAnalyze')}</button>{active&&<button className="btn-primary" disabled={busy} onClick={()=>void openFinish()}>{t('speaking.finish')}</button>}</div>
    <ConversationReview session={session} target={target} native={native} heading={heading} onMessage={showMessage}/>
    {messages.length>0&&<details className="chat-reference"><summary>{t('studio.continueWith')}</summary><p>{t('chat.carryHint')}</p><div className="chat-actions">{(['chat','writing']as const).map(mode=><button key={mode} className="btn-secondary" disabled={busy} onClick={()=>void carry(mode)}>{t(`studio.modes.${mode}`)}</button>)}</div></details>}
    <details className="chat-reference"><summary>{t('speaking.modelDetails')}</summary><p>{t('studio.modes.speaking')}: {voice.model||session.state.live_model||'—'}</p><p>{t('speaking.reviewTitle')}: {session.state.active_model||'—'}</p><Link to="/settings">{t('studio.settings')}</Link></details>
    {editing&&<Modal title={t('speaking.edit')} onClose={()=>setEditing(null)} busy={busy} className="reading-dialog"><p>{t('speaking.editHint')}</p><label>{t('studio.transcript')}<textarea rows={5} maxLength={20000} value={editing.text} lang={target} dir="auto" onChange={e=>setEditing({...editing,text:e.target.value})}/></label>{error&&<p role="alert">{error}</p>}<div className="reading-exit-actions"><button className="btn-primary" disabled={busy||!editing.text.trim()} onClick={()=>void revise()}>{t('common.save')}</button><button className="btn-ghost" disabled={busy} onClick={()=>setEditing(null)}>{t('common.cancel')}</button></div></Modal>}
    {finishOpen&&<Modal title={t('speaking.finish')} onClose={()=>setFinishOpen(false)} busy={busy} className="reading-dialog"><p>{t(analysisCurrent?'chat.reviewReady':'chat.finishHint')}</p><label className="reading-archive-option"><input type="checkbox" checked={archive} disabled={busy||finishLocked} onChange={e=>setArchive(e.target.checked)}/><span><strong>{t('reading.history.keep')}</strong><small>{t('practiceArchive.keepHint')}</small></span></label>{error&&<p role="alert">{error}</p>}{outgoing.length>0&&<button className="btn-secondary" disabled={busy} onClick={()=>void flush()}>{t('speaking.retryPending')}</button>}<div className="reading-exit-actions">{eligible&&!analysisCurrent&&<button className="btn-primary" disabled={busy||!!outgoing.length||finishLocked} onClick={()=>void evaluate()}>{t('chat.reviewBeforeFinish')}</button>}<button className={analysisCurrent?'btn-primary':'btn-secondary'} disabled={busy||!!outgoing.length} onClick={()=>void finish()}>{t(analysisCurrent?'reading.history.finishAction':'chat.skipReview')}</button></div></Modal>}
    <ChatLexicon courseId={courseId} sessionId={session.id} target={target} container={transcript} disabled={!lookupReady}/>
  </div>
}
