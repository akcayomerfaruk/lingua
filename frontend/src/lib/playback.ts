export const PLAYBACK_RATES=[.5,.75,1,1.25,1.5,1.75,2] as const
let owner:{id:object;stop:()=>void}|undefined

/** Media, device speech and live output yield to the newly selected playback. */
export function claimPlayback(id:object,stop:()=>void){
  if(owner?.id!==id)owner?.stop()
  owner={id,stop}
}
export function releasePlayback(id:object){if(owner?.id===id)owner=undefined}
