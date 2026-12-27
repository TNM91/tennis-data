export const themes={serve:'Serve & return',rally:'Rally depth',net:'Net play',pressure:'Pressure points'}
export const honors={none:'No team award',teamwork:'Teamwork',resilience:'Resilience',energy:'Team spirit'}
export const attendance={unmarked:'Not marked',present:'Present',away:'Absent'}
export const cues={none:'No coaching cue',split:'Split as your opponent makes contact.',recover:'Recover to your base after each shot.',contact:'Meet the ball in front.',target:'Choose a target before the swing.'}
export const drills={none:'No assignment','wall-rally-rhythm':'Wall Rally Rhythm','wall-return-recovery':'Wall Return Recovery','reaction-volley-wall':'Reaction Volley Wall','pressure-basket':'Pressure Basket'}
export const medals={none:'No individual award',effort:'Outstanding effort',teammate:'Great teammate',focus:'Practice focus'}
export const durations=[60,75,90,120]
export const drillReports={done:'Completed',help:'Need help'} as const
export const drillReplies={
 demo:'Let’s review this drill at the next team practice.',
 repeat:'Repeat the drill at the next team practice.',
 credit:'Great work. Keep using your practice cue.',
} as const
export type DrillUpdate={
 allowed:boolean;consent:boolean|null;report:keyof typeof drillReports|null;reportedAt:string|null
 response:keyof typeof drillReplies|null;respondedAt:string|null
}
export const drillIntent=(intent:string)=>['practice','plan','record','drillConsent','drillReport','drillReply'].includes(intent)
export type SessionPlan={focus:keyof typeof themes;courts:number;minutes:number;honor:keyof typeof honors;revision:number}
export type Rep={attendance:keyof typeof attendance;cue:keyof typeof cues;drill:keyof typeof drills;medal:keyof typeof medals;revision:number}
export type Participant=Rep&{handle:string|null;hint:string|null;code:string;followUp?:DrillUpdate}
type Item={post:string;starts:string}
export type Practice=Item&{plan:SessionPlan|null;members:Participant[];started:boolean;checkIn:boolean}
export type Coaching={enabled:boolean;shared:boolean;consent:boolean|null;recent:Item[];detail:Practice|null}
export type PracticeAction=
 | {intent:'sharing';enabled:boolean}
 | {intent:'practice';post:string}
 | {intent:'drillConsent';post:string;revision:number;enabled:boolean}
 | {intent:'drillReport';post:string;revision:number;report:keyof typeof drillReports}
 | {intent:'drillReply';post:string;revision:number;handle:string;response:keyof typeof drillReplies}
 | ({intent:'plan';post:string}&SessionPlan)
 | ({intent:'record';post:string;handle:string}&Rep)

export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
const key=<T extends object>(o:T,v:unknown):v is keyof T=>typeof v==='string'&&Object.hasOwn(o,v)
const validRevision=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<2147483647
function plan(input:Record<string,unknown>|SessionPlan):SessionPlan|null{
 const {focus,courts,minutes,honor,revision}=input
 if(typeof courts!=='number'||!Number.isInteger(courts)||courts<1||courts>10||typeof minutes!=='number'||!durations.includes(minutes)||
   !key(themes,focus)||!key(honors,honor)||!validRevision(revision))return null
 return {focus,courts,minutes,honor,revision}
}
export function rep(input:Record<string,unknown>|Rep):Rep|null{
 const {attendance:mark,cue,drill,medal,revision}=input
 if(!key(attendance,mark)||!key(cues,cue)||!key(drills,drill)||!key(medals,medal)||!validRevision(revision)||
   (mark!=='present'&&(cue!=='none'||medal!=='none')))return null
 return {attendance:mark,cue,drill,medal,revision}
}
export function practiceAction(input:Record<string,unknown>):PracticeAction|null{
 const {intent,post,enabled,handle}=input
 const size=Object.keys(input).length
 if(intent==='sharing'&&size===4&&typeof enabled==='boolean')return {intent,enabled}
 if(!uuid(post))return null
 if(intent==='practice'&&size===4)return {intent,post}
 const {revision,report,response}=input
 if(validRevision(revision)&&revision>0){
  if(intent==='drillConsent'&&size===6&&typeof enabled==='boolean')return {intent,post,revision,enabled}
  if(intent==='drillReport'&&size===6&&key(drillReports,report))return {intent,post,revision,report}
  if(intent==='drillReply'&&size===7&&uuid(handle)&&key(drillReplies,response))return {intent,post,revision,handle,response}
 }
 if(intent==='plan'&&size===9){
  const fields=plan(input)
  return fields&&{intent,post,...fields}
 }
 if(intent==='record'&&size===10&&uuid(handle)){
  const fields=rep(input)
  return fields&&{intent,post,handle,...fields}
 }
 return null
}
function item(i:Item){
 if(!uuid(i.post)||typeof i.starts!=='string'||!Number.isFinite(Date.parse(i.starts)))throw Error()
 return {post:i.post,starts:i.starts}
}
export function drillUpdate(update:DrillUpdate,guardian:boolean):DrillUpdate{
 const {allowed,consent,report,reportedAt,response,respondedAt}=update
 const stamp=(value:unknown)=>typeof value==='string'&&value.length<48&&Number.isFinite(Date.parse(value))
 if(typeof allowed!=='boolean'||(guardian?typeof consent!=='boolean':consent!==null)||(allowed&&consent===false)||
    (report===null?reportedAt!==null:!allowed||!key(drillReports,report)||!stamp(reportedAt))||
    (response===null?respondedAt!==null:!report||!key(drillReplies,response)||!stamp(respondedAt))||
    (report==='help'&&response!==null&&response!=='demo'))throw Error('Invalid drill check-in')
 return {allowed,consent,report,reportedAt,response,respondedAt}
}
export function coachingView(c:Coaching,role:'guardian'|'athlete'|'staff'):Coaching{
 const staff=role==='staff'
 const {enabled,shared,consent,recent,detail:d}=c
 if(typeof enabled!=='boolean'||typeof shared!=='boolean'||(staff&&shared)||(role==='guardian'?typeof consent!=='boolean':consent!==null)||
   (consent===false&&shared)||!Array.isArray(recent)||recent.length>20||(!enabled&&(d||shared||recent.length)))throw Error()
 const view:Coaching={enabled,shared,consent,recent:recent.map(item),detail:null}
 if(d===null)return view
 if(typeof d.started!=='boolean'||typeof d.checkIn!=='boolean'||!Array.isArray(d.members)||
  (!staff&&d.members.length!==(shared?1:0)))throw Error()
 const session=d.plan===null?null:plan(d.plan)
 if(d.plan!==null&&!session?.revision)throw Error()
 const members=d.members.map(m=>{
  const row=rep(m)
  if(!row||typeof m.code!=='string'||!/^[A-F0-9]{8}$/.test(m.code)||
    (staff?(!uuid(m.handle)||typeof m.hint!=='string'||m.hint.length>8||m.code!==m.handle.slice(0,8).toUpperCase()):m.hint!==null||m.handle!==null))throw Error()
  const participant:Participant={...row,handle:m.handle,hint:m.hint,code:m.code}
  if(m.followUp!==undefined){
   if(!d.started||!d.checkIn||!row.revision||row.drill==='none')throw Error('Invalid drill')
   participant.followUp=drillUpdate(m.followUp,role==='guardian')
  }
  return participant
 })
 view.detail={...item(d),plan:session,checkIn:d.checkIn,started:d.started,members}
 return view
}
