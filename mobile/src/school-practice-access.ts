import type {SchoolAction,SchoolBoard} from '../../lib/school-dashboard'

// Derive a read from the returned view. Never replay the action that opened it.
export function practiceAccessRead(board:SchoolBoard):SchoolAction|undefined{
 const detail=board.coaching.detail
 if(detail?.members.length)return {intent:'practice',post:detail.post}
 if(board.guardianActivity&&(board.guardianActivity.items.length||board.guardianActivity.pending.length))
  return {intent:'guardianActivity'}
 if(board.center?.feedback.length)return {intent:'center'}
}

// Compare only the normalized fields carrying shared records. Unrelated schedule
// changes must not reset a coach's form, a guardian's selection or scroll position.
export function samePracticeAccess(a:SchoolBoard,b:SchoolBoard){
 const snapshot=(board:SchoolBoard)=>JSON.stringify([
  board.expires,board.school,board.coaching.enabled,board.coaching.shared,board.coaching.consent,
  board.coaching.detail?.post,board.coaching.detail?.members,board.guardianActivity,board.center?.feedback,
  board.role==='guardian'&&(board.guardianActivity||board.center)?[board.athleteReplies,board.posts]:null,
 ])
 return snapshot(a)===snapshot(b)
}

export function watchPracticeAccess(
 host:EventTarget,check:()=>Promise<void>,hide:(reason:'idle'|'unverified')=>void,network:EventTarget=window,
){
 let stopped=false,lastUse=Date.now()
 const activity=()=>{lastUse=Date.now()}
 const events=['pointerdown','keydown','input','scroll']
 let due:ReturnType<typeof setTimeout>,deadline:ReturnType<typeof setTimeout>
 function stop(){
  stopped=true
  clearTimeout(due)
  clearTimeout(deadline)
  for(const event of events)host.removeEventListener(event,activity,true)
  network.removeEventListener('offline',offline)
 }
 function pause(reason:'idle'|'unverified'){
  if(stopped)return
  stop()
  hide(reason)
 }
 const offline=()=>pause('unverified')
 async function verify(){
  if(stopped)return
  if(Date.now()-lastUse>=120_000)return pause('idle')
  // A stalled request must not leave previously shared records on the screen.
  deadline=setTimeout(offline,8_000)
  try{await check()}catch{offline()}
  finally{clearTimeout(deadline)}
  if(!stopped)due=setTimeout(verify,30_000)
 }
 for(const event of events)host.addEventListener(event,activity,{capture:true,passive:true})
 network.addEventListener('offline',offline)
 due=setTimeout(verify,30_000)
 return stop
}
