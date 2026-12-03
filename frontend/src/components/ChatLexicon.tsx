import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { practiceApi } from '../api/practice'
import { readingApi, type ReadingCandidate, type ReadingSelection } from '../api/reading'
import { ApiError } from '../api/client'
import { Modal } from './Modal'
import { ReadingCollection } from './ReadingCollection'
import { useNotebookSaveNotification } from '../hooks/useNotebookSaveNotification'

type Selection = ReadingSelection & {messageId:string; message_revision?:number; x:number; y:number}

export function ChatLexicon({courseId, sessionId, container, target, disabled=false}: {
  courseId:number; sessionId:number; container:RefObject<HTMLDivElement | null>; target?:string; disabled?:boolean
}) {
  const {t} = useTranslation()
  const notifySaved = useNotebookSaveNotification()
  const qc = useQueryClient()
  const [selection,setSelection] = useState<Selection | null>(null)
  const [selected,setSelected] = useState<Selection | null>(null)
  const [candidate,setCandidate] = useState<ReadingCandidate | null>(null)
  const [busy,setBusy] = useState(false)
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState('')
  const [items,setItems] = useState<ReadingCandidate[]>([])
  const request = useRef(0)
  const cache = useRef(new Map<string,ReadingCandidate>())
  const selectedRef = useRef(false)
  useEffect(()=>{const pending=request;return()=>{pending.current++}},[])
  const errorText = (cause:unknown) => t(`studio.errors.${cause instanceof ApiError ? cause.code : 'provider_unavailable'}`,{defaultValue:t('studio.error')})
  useEffect(() => {
    let timer:ReturnType<typeof setTimeout>
    function capture() {
      if (selectedRef.current || disabled) {setSelection(null); return}
      const s=window.getSelection()
      if (!s?.rangeCount || s.isCollapsed) {setSelection(null); return}
      const range=s.getRangeAt(0)
      const node=range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer as Element : range.startContainer.parentElement
      const message=node?.closest<HTMLElement>('[data-message-id]')
      if (!message?.dataset.messageId || !container.current?.contains(message) || !message.contains(range.endContainer)) {setSelection(null); return}
      const raw=range.toString(), text=raw.trim()
      if (!text || Array.from(text).length>500) {setSelection(null); return}
      const prefix=range.cloneRange(); prefix.selectNodeContents(message); prefix.setEnd(range.startContainer,range.startOffset)
      const start=Array.from(prefix.toString()).length+Array.from(raw.match(/^\s*/u)?.[0] ?? '').length
      const rect=range.getBoundingClientRect()
      setSelection({messageId:message.dataset.messageId!,message_revision:Number(message.dataset.messageRevision)||1,selection:text,start,end:start+Array.from(text).length,
        x:Math.max(95,Math.min(window.innerWidth-95,rect.left+rect.width/2)),
        y:Math.max(12,Math.min(window.innerHeight-60,rect.top>65 ? rect.top-50 : rect.bottom+10))})
    }
    function changed() {clearTimeout(timer); timer=setTimeout(capture,120)}
    document.addEventListener('selectionchange',changed)
    window.addEventListener('scroll',changed,true)
    window.addEventListener('resize',changed)
    return () => {clearTimeout(timer); document.removeEventListener('selectionchange',changed); window.removeEventListener('scroll',changed,true); window.removeEventListener('resize',changed)}
  },[container,disabled])
  async function explain(value:Selection) {
    const id=++request.current
    selectedRef.current=true; setSelected(value); setSelection(null); setError(''); setCandidate(null)
    const key=`${value.messageId}:${value.message_revision}:${value.start}:${value.end}`
    const existing=cache.current.get(key)
    if (existing) {setCandidate(existing); setBusy(false); return}
    setBusy(true)
    try {
      const next=await practiceApi.explainChat(courseId,sessionId,value.messageId,value)
      if (id!==request.current) return
      setCandidate(next)
      if (next.reliable) {if(cache.current.size>=100) cache.current.delete(cache.current.keys().next().value!); cache.current.set(key,next)}
    } catch(cause) {if(id===request.current) setError(errorText(cause))}
    finally {if(id===request.current) setBusy(false)}
  }
  function close() {request.current++; selectedRef.current=false; setSelected(null); setCandidate(null); setBusy(false); setError(''); window.getSelection()?.removeAllRanges()}
  async function collect() {
    if(!candidate?.token) return
    setSaving(true); setError('')
    try {setItems([await readingApi.prepare(courseId,candidate.token)]); close()}
    catch(cause) {setError(errorText(cause))} finally {setSaving(false)}
  }
  async function save() {
    setSaving(true); setError('')
    try {
      const {added} = await readingApi.save(courseId,items.map(item=>item.token!))
      notifySaved(added); setItems([])
      void qc.invalidateQueries({queryKey:['words']}); void qc.invalidateQueries({queryKey:['topics']}); void qc.invalidateQueries({queryKey:['languages']})
    } catch(cause) {setError(errorText(cause))} finally {setSaving(false)}
  }
  return <>
    {selection && !selected && <button type="button" className="reading-selection-button" style={{left:selection.x,top:selection.y}} onPointerDown={e=>e.preventDefault()} onClick={()=>void explain(selection)}>{t('reading.explain')}</button>}
    {selected && <Modal title={t('reading.explain')} onClose={close} busy={saving} className="reading-dialog" maxWidth="max-w-xl">
      <blockquote className="reading-selected-quote" lang={target} dir="auto">{selected.selection}</blockquote>
      {busy && <p role="status">{t('reading.analyzing')}</p>}
      {error && <div role="alert"><p>{error}</p><button className="btn-secondary" onClick={()=>void explain(selected)}>{t('insights.retry')}</button></div>}
      {candidate && <><p>{candidate.explanation}</p>{candidate.reliable && <div className="reading-candidate"><h3 lang={target} dir="auto">{candidate.term}</h3><p>{candidate.meaning}</p>{candidate.usage && <p>{candidate.usage}</p>}<blockquote lang={target} dir="auto">{candidate.example}</blockquote><p>{candidate.translation}</p></div>}
        {candidate.existing_id ? <p role="status">{t('reading.existing')}</p> : candidate.reliable && candidate.token && <button className="btn-primary" disabled={saving || busy} onClick={()=>void collect()}>{t(saving ? 'reading.preparingEntry' : 'reading.collect')}</button>}</>}
    </Modal>}
    {items.length>0 && <ReadingCollection items={items} saving={saving} error={error} targetCode={target} onClose={()=>{setItems([]);setError('')}} onRemove={()=>setItems([])} onSave={()=>void save()} onRevise={async(index,changes)=>{
      try {const next=await readingApi.revise(courseId,items[index].token!,changes);setItems([next])} catch(cause) {throw new Error(errorText(cause),{cause})}
    }}/>}
  </>
}
