// The offline demo has one supervised athlete and one linked guardian.
// Keep the projections separate. In particular, a family RSVP is not an athlete RSVP.
const upcoming=e=>!e.started&&!e.closed&&!e.cancelled&&!e.pastDay
export const hasTravel=e=>!!e.travel&&e.travel!=='No group travel'
export const travelClock=value=>new Date(value+'Z').toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})
export const travelLabel=e=>e.departure?e.travel+' · Leaves at '+travelClock(e.departure)+' CT'+
 (e.returnAt?' · Back at school around '+travelClock(e.returnAt)+' CT':' · Return time pending'):e.travel
export function weekEvents(d,day){
 if(!['athlete','guardian'].includes(d.me.role))return []
 const end=new Date(day+'T00:00Z')
 end.setUTCDate(end.getUTCDate()+7)
 const until=end.toISOString().slice(0,10)
 return d.events.filter(e=>upcoming(e)&&e.starts>=day&&e.starts<until).sort((a,b)=>a.starts.localeCompare(b.starts))
}
export function response(d,event){
 return event.answers.find(a=>a.actor===d.me.id&&a.role===d.me.role)?.answer
}
export function enrolled({coach,athlete}){
 return coach.supervised&&athlete.supervised&&athlete.me.role==='athlete'&&coach.me.role==='coach'&&
  coach.roster.some(m=>m.id===athlete.me.id)
}
export function linked({athlete,guardian}){
 if(guardian.me.role!=='guardian'||guardian.me.child!==athlete.me.id||!guardian.permission?.granted)return null
 return athlete.familyLinks.find(link=>link.id===guardian.me.id)
}
export function replyToEvent(views,role,id,revision,answer){
 if(!enrolled(views))return false
 const {athlete,coach,guardian}=views
 const family=role==='guardian'
 if(family?(!linked(views)||answer!=='Acknowledged'):role!=='athlete'||!['Going','Unavailable'].includes(answer))return false
 const staff=coach.events.find(e=>e.id===id)
 const source=views[role]
 const event=source.events.find(e=>e.id===id)
 const copies=family?[event]:[event,staff,...(linked(views)?[guardian.events.find(e=>e.id===id)]:[])]
 if(!staff||!event||[staff,...copies].some(e=>!e||!upcoming(e)||e.rev!==revision||e.starts!==staff.starts||e.venue!==staff.venue||
  e.travel!==staff.travel||e.departure!==staff.departure||e.returnAt!==staff.returnAt||e.tripRev!==staff.tripRev))return false
 if(response(source,event)===answer)return false
 if(family&&hasTravel(event)){
  const row=staff.travelReplies?.find(r=>r.child===athlete.me.id)
  if(!row||row.confirmed>=row.total)return false
  row.confirmed++
 }
 if(!family&&answer==='Unavailable'){
  const row=staff.travelReplies?.find(r=>r.child===athlete.me.id)
  if(row){delete row.plan;row.planRev=(row.planRev??0)+1}
 }
 for(const e of copies){
  e.answers=e.answers.filter(a=>a.actor!==source.me.id)
  e.answers.push({role,actor:source.me.id,answer})
 }
 return true
}

export const assignments=d=>d.me.role==='athlete'?d.records.filter(r=>r.student===d.me.id&&r.kind==='Assignment'&&r.drill):[]
export function completeAssignment(views,id,done){
 if(!enrolled(views)||typeof done!=='boolean')return false
 const {athlete,coach}=views
 const personal=assignments(athlete).find(r=>r.id===id)
 if(!personal||!athlete.drills.some(x=>x.id===personal.drill))return false
 const staff=coach.records.find(r=>r.id===id&&r.student===athlete.me.id&&r.kind==='Assignment'&&r.drill===personal.drill)
 if(!staff||personal.completed!==staff.completed||(personal.completed!=null)===done)return false
 staff.completed=personal.completed=done?Date.parse(coach.schoolDay+'T16:00Z'):null
 athlete.preview={...athlete.preview,drills:assignments(athlete).filter(r=>r.completed!=null).length}
 return true
}

// Explicit allowlist. Never share drill instructions, skill ratings, free text or goals.
export function snapshotPreview(d){
 if(d.me.role!=='athlete'||!d.preview)return null
 return {skills:d.preview.skills.filter(skill=>d.development.skills.includes(skill)),
  drills:assignments(d).filter(r=>r.completed!=null).length,awards:d.records.filter(r=>r.student===d.me.id&&r.kind==='Award').length}
}
export function updateSnapshot(views,guardianId,share,includeResults=false){
 const link=linked(views)
 if(!enrolled(views)||!link||guardianId!==link.id||typeof share!=='boolean')return false
 const preview=snapshotPreview(views.athlete)
 if(share&&!preview)return false
 link.shared=share?Date.parse(views.coach.schoolDay+'T16:00Z'):null
 link.shareResults=share&&includeResults===true
 views.guardian.snapshot=share?{...preview,shared:link.shared}:null
 return true
}
