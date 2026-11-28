import {api,ApiError} from './client'
import {backendUrl,practicePath} from './practice'

export type SoundMaterial={id:string;focus:string;target:string;focus_note:string;segments:{id:string;text:string;start:number;end:number}[]}
export type SoundTake={id:number;client_id?:string;created_at:string;duration?:number;silent?:boolean;segment?:string;reference_id?:string;analysis?:{
  status:'reviewed'|'uncertain'|'record_again';summary:string;transcript:string;observations:{quote:string;explanation:string;practice:string}[];next_step:string;model:string;reference:string
}}
export async function soundFetch(path:string,options:RequestInit={}){
  const response=await fetch(`${backendUrl}${path}`,{...options,signal:AbortSignal.timeout(120000)})
  if(!response.ok){let detail:unknown;try{detail=(await response.json()).detail}catch{/* Safe generic error. */}throw new ApiError(response.status,'sound',detail)}
  return response
}
export const soundApi={
  audio:async(course:number,id:number,segment:string,create:boolean)=>(await soundFetch(`${practicePath(course)}/${id}/audio?segment=${encodeURIComponent(segment)}`,{method:create?'POST':'GET'})).blob(),
  takes:(course:number,id:number)=>api.get<SoundTake[]>(`${practicePath(course)}/${id}/recordings`),
  save:async(course:number,id:number,pending:{blob:Blob;uid:string;segment:string;referenceId:string})=>(await soundFetch(`${practicePath(course)}/${id}/recordings?segment=${encodeURIComponent(pending.segment)}&reference_id=${pending.referenceId}`,{method:'POST',headers:{'Content-Type':pending.blob.type,'X-Take-Id':pending.uid},body:pending.blob})).json() as Promise<SoundTake[]>,
  remove:(course:number,id:number,take:number)=>api.delete(`${practicePath(course)}/${id}/recordings/${take}`),
  evaluate:(course:number,id:number,take:number)=>api.post<SoundTake[]>(`${practicePath(course)}/${id}/recordings/${take}/evaluate`),
}
