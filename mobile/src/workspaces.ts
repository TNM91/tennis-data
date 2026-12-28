import {getNativeAuthStorage} from '../../lib/native-auth-storage'
import type {FamilyState} from '../../lib/family-contract'
import {readCrest,type Crest} from './school-crest'

export type SchoolSpace = {
 lesson?:boolean;feedback?:number;calendarCount?:number
 id:string; school:string; role:'staff'|'guardian'|'athlete'; athlete?:string; expires?:number
}
export const guardianTopics=['schedule','approvals','attendance','feedback'] as const
export type GuardianTopic=typeof guardianTopics[number]
export type WorkspaceChoices = {hidden:string[]; calendar:string[]; quiet:string[]; start:string;crests?:Record<string,Crest>;mutedTopics?:Record<string,GuardianTopic[]>}
export const roleTitle={staff:'School staff',guardian:'Guardian',athlete:'Athlete'}
const defaults=():WorkspaceChoices=>({hidden:[],calendar:[],quiet:[],start:''})

// Membership is always supplied by the signed-in family service. Device settings
// can narrow that set. They cannot create a role, approve a link or extend a season.
export function memberships(state:FamilyState,now=Date.now()){
 const spaces:SchoolSpace[]=state.band==='adult'?state.offices.map(o=>({...o,role:'staff'})):[]
 let pending=false
 for(const link of state.links){
  const expires=Date.parse(link.expires)
  if(!(expires>now)||!(state.band==='adult'&&link.role==='guardian'||state.band==='teen'&&link.role==='athlete'))continue
  if(link.status!=='linked'){pending=true;continue}
  spaces.push({id:link.id,school:link.school,role:link.role,athlete:link.athlete,expires,
   ...(link.lesson===undefined?{}:{lesson:link.lesson,feedback:link.feedback}),
   ...(link.calendarCount===undefined?{}:{calendarCount:link.calendarCount})})
 }
 return {spaces,pending}
}
export function choicesFor(raw:Partial<WorkspaceChoices>|null,spaces:SchoolSpace[]):WorkspaceChoices{
 const ids=spaces.map(s=>s.id)
 const pick=(keys:unknown)=>Array.isArray(keys)?ids.filter(id=>keys.includes(id)):[]
 const hidden=pick(raw?.hidden)
 // Persist preferences only. No notification text, attendance or event IDs.
 const mutedTopics:Record<string,GuardianTopic[]>={}
 for(const s of spaces){
  const list=raw?.mutedTopics?.[s.id]
  if(s.role!=='guardian'||!Array.isArray(list))continue
  const filtered=guardianTopics.filter(topic=>list.includes(topic))
  if(filtered.length)mutedTopics[s.id]=filtered
 }
 const crests:Record<string,Crest>={}
 for(const s of spaces){
  if(s.role!=='staff')continue
  const crest=readCrest(raw?.crests?.[s.id])
  if(crest.color!=='royal'||crest.image)crests[s.id]=crest
 }
 return {hidden,calendar:pick(raw?.calendar).filter(id=>!hidden.includes(id)),quiet:pick(raw?.quiet),
  ...(Object.keys(mutedTopics).length?{mutedTopics}:{}),
  ...(Object.keys(crests).length?{crests}:{}),
  start:raw?.start&&ids.includes(raw.start)&&!hidden.includes(raw.start)?raw.start:''}
}
const key=(owner:string)=>'tennis-workspaces:v1:'+owner
const storage=()=>getNativeAuthStorage()??localStorage
export async function clearWorkspaceChoices(owner:string){await storage().removeItem(key(owner))}
let activeOwner='',state:FamilyState|undefined,choices=defaults(),revision=0
let expiry:ReturnType<typeof setTimeout>|undefined
const listeners=new Set<()=>void>()
export function watchWorkspaces(listener:()=>void){
 listeners.add(listener)
 return ()=>{listeners.delete(listener)}
}
function notify(){
 clearTimeout(expiry)
 const next=state?.links.map(l=>Date.parse(l.expires)).filter(n=>n>Date.now()).sort((a,b)=>a-b)[0]
 if(next)expiry=setTimeout(notify,Math.min(2147483647,Math.max(1,next-Date.now()+1)))
 for(const listener of listeners)listener()
}
export function workspaceState(owner:string){
 const verified=owner===activeOwner?state:undefined
 const {spaces,pending}=verified?memberships(verified):{spaces:[],pending:false}
 const prefs=choicesFor(choices,spaces)
 const visible=spaces.filter(s=>!prefs.hidden.includes(s.id))
 const lessons=visible.some(s=>s.lesson)||!!(pending&&verified?.links.some(l=>l.lesson&&l.status!=='linked'&&Date.parse(l.expires)>Date.now()))
 return {spaces,visible,pending,lessons,prefs,band:verified?.band,available:!!spaces.length||pending}
}
export function forgetWorkspaces(){
 revision++
 state=undefined;activeOwner='';choices=defaults()
 notify()
}
export function familyAlertCount(space:SchoolSpace){
 return space.role==='guardian'?(space.feedback??0)+(space.calendarCount??0):0
}
export function updateFamilyFeedback(owner:string,scope:string,count:number,calendarCount?:number){
 if(owner!==activeOwner||!state)return
 const link=state.links.find(l=>l.id===scope&&l.role==='guardian'&&l.status==='linked')
 if(!link)return
 const schedule=link.calendarCount===undefined?undefined:calendarCount??link.calendarCount
 if(link.feedback===count&&link.calendarCount===schedule)return
 state={...state,links:state.links.map(l=>l===link?{...l,feedback:count,calendarCount:schedule}:l)}
 notify()
}
// Staff link lists contain masked contact hints. Only the links a person
// participates in belong in the switcher between visits to Family links.
function personalState(data:FamilyState):FamilyState{
 return {...data,links:data.links.filter(link=>link.role!=='office')}
}
export async function loadWorkspaces(owner:string,data:FamilyState){
 const turn=++revision
 let stored=null
 if(memberships(data).spaces.length){
  try{stored=JSON.parse(await storage().getItem(key(owner))??'null')}catch{/* Personal is the safe default. */}
 }
 if(turn!==revision)return
 activeOwner=owner;state=personalState(data);choices=choicesFor(stored,memberships(state).spaces)
 notify()
}
export function refreshWorkspaces(owner:string,data:FamilyState){
 if(owner!==activeOwner)return
 revision++
 state=personalState(data);choices=choicesFor(choices,memberships(state).spaces)
 notify()
}
export async function saveWorkspaces(owner:string,next:WorkspaceChoices){
 if(owner!==activeOwner||!state)throw Error()
 const turn=revision
 const valid=choicesFor(next,memberships(state).spaces)
 const encoded=JSON.stringify(valid),store=storage()
 await store.setItem(key(owner),encoded)
 if(turn!==revision||owner!==activeOwner||await store.getItem(key(owner))!==encoded||turn!==revision)throw Error()
 choices=valid
 notify()
}
