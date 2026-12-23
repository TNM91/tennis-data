// Shared fictional roster for the offline coach workspace.
const jv=['Ada Bell','Lily Ross','Tess Stone','Ella Hill','Ana Shah','Jo Park','Jane Wu','Ruby Gray','June Moss','Eve Cole','Leah Hunt','Zoe Ford','Ali King','Lucy Lin','Eva James','Maya Diaz']
export const maxPlayers=125
export const maxCourts=10
export const courtNumbers=Array.from({length:maxCourts},(_,i)=>i+1)
// Numbered demo athletes have no invented grades, consents, results or RSVPs.
export function combinedRoster(d,size=d.profile?.rosterSize??0){
 const players=[...d.roster,...jv.map((display,i)=>({display,id:'jv'+i}))]
 for(let n=players.length+1;n<=Math.min(size,maxPlayers);n++){
  players.push({id:'demo-'+n,display:'Player '+String(n).padStart(3,'0')})
 }
 return players
}
