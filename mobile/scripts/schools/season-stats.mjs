// Only count finished, earlier matches. Athlete projections already omit all other players.
export function seasonStats(d,id,before=null){
 const coach=d.me.role==='coach'&&d.supervised
 const self=d.me.role==='athlete'&&id===d.me.id
 if(!coach&&!self)return null
 const rows=[],marks=[]
 for(const e of d.events??[]){
  if(e.cancelled||before&&!(e.starts<before))continue
  if(e.kind==='Practice'&&e.started){
   const mark=e.attendance?.find(a=>a.student===id)
   if(mark&&['Late','Present','Absent'].includes(mark.status))marks.push(mark.status)
  }
  if(!e.dual?.final)continue
  for(const l of e.dual.lines){
   if(!(l.players?.includes(id)||self&&!l.players)||!['Won','Lost'].includes(l.result))continue
   rows.push({at:e.starts,dual:e.title,format:l.format,win:l.result==='Won'})
  }
 }
 rows.sort((a,b)=>b.at.localeCompare(a.at))
 const record=lines=>({won:lines.filter(l=>l.win).length,played:lines.length})
 const last=rows.slice(0,4)
 return {all:record(rows),singles:record(rows.filter(l=>l.format==='Singles')),doubles:record(rows.filter(l=>l.format==='Doubles')),
  recent:last,form:record(last),attendance:{present:marks.filter(m=>m!=='Absent').length,total:marks.length}}
}
export const recordLabel=r=>r.won+'–'+(r.played-r.won)
export function lineupContext(d,event,players){
 if(d.me.role!=='coach'||!d.supervised||!event.starts||!players.every(Boolean))return []
 return players.map(id=>{
  const {form,all,attendance}=seasonStats(d,id,event.starts)
  return {id,detail:[form.played?recordLabel(form)+' in last '+form.played:'No final results',
   attendance.total?attendance.present+'/'+attendance.total+' practices':'Attendance unrecorded',
   all.played+' lines played'].join(' · ')}
 })
}
