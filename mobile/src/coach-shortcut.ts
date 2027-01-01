// A display preference only. Never persist a student, coach notes or permissions.
const key = (owner:string) => 'tiq:studio-shortcut:1:' + owner
export function showStudioShortcut(owner:string) {
  try { return !!owner && localStorage.getItem(key(owner))==='1' } catch { return false }
}
export function rememberStudioShortcut(owner:string, visible:boolean) {
  if (!owner || showStudioShortcut(owner)===visible) return
  try {
    if (visible) localStorage.setItem(key(owner),'1')
    else localStorage.removeItem(key(owner))
  } catch { /* The ordinary Coach Studio entry remains available. */ }
}

const laneKey=(owner:string)=>'tiq:coach-lane:1:'+owner
export function preferCoachLane(owner:string){
  try {return !!owner && localStorage.getItem(laneKey(owner))==='studio'} catch {return false}
}
export function rememberCoachLane(owner:string,studio:boolean){
  try {
    if(studio)localStorage.setItem(laneKey(owner),'studio')
    else localStorage.removeItem(laneKey(owner))
  } catch { /* The lane can still be changed for this visit. */ }
}
