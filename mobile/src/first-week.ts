import type {SupportedStorage} from '@supabase/auth-js'
import {getNativeAuthStorage} from '../../lib/native-auth-storage'

const roles = ['player','teams','coach','compete','guardian'] as const
const facts = ['practice','team','invite','student','assignment','league','tournament','contact','link','hit'] as const
export const goals = ['rate','connect','match'] as const
export type PlayerGoal = typeof goals[number]
export const isPlayerGoal=(value:unknown):value is PlayerGoal=>goals.some(goal=>goal===value)
export type WeekRole = typeof roles[number]
export type WeekFact = typeof facts[number]
export type FirstWeek = {role:WeekRole;started:number;done:WeekFact[];goal?:PlayerGoal}
type WeekAction = 'assess'|'drill'|'report'|'captain'|'chats'|'students'|'events'|'links'|'dashboard'|'league-draft'|'tournament-desk'|'contacts'|'log'|'card'
export type WeekStep = {role:string;steps:readonly boolean[];title:string;hint:string;action:WeekAction;label:string}
export type WeekContext = {rated:boolean;guardian:'pending'|'linked'|'none';drill?:string;matched?:boolean}

export const isWeekRole = (value:unknown):value is WeekRole => roles.some(role=>role===value)
export const weekDuration = 7*24*60*60*1000
function inWeek(started:number,now:number){
 return Number.isSafeInteger(started)&&started>0&&started<=now&&now-started<weekDuration
}
export function readFirstWeek(raw:string|null,now:number):FirstWeek|null{
 if(!raw)return null
 try{
  const value=JSON.parse(raw)
  if(!isWeekRole(value.role)||!inWeek(value.started,now)||!Array.isArray(value.done))return null
  return {role:value.role,started:value.started,done:facts.filter(fact=>value.done.includes(fact)),
   ...(value.role==='player'&&isPlayerGoal(value.goal)?{goal:value.goal}:{})}
 }catch{return null}
}

// Progress only changes the suggested destination. Each tool checks its own access.
export function nextWeekStep(week:FirstWeek,context:WeekContext):WeekStep|null{
 const has=(fact:WeekFact)=>week.done.includes(fact)
 function step(role:string,steps:boolean[],title:string,hint:string,action:WeekAction,label:string):WeekStep{
  return {role,steps,title,hint,action,label}
 }
 switch(week.role){
  case 'player':{
   if(week.goal==='connect'){
    const progress=[has('contact')||has('hit'),has('hit')]
    if(has('hit'))return step('Player',progress,'First plan shared','Check Chats for replies. Once you both agree, the hit appears on both calendars.','chats','Open Chats')
    if(has('contact'))return step('Player',progress,'Pick a time to play','Choose a partner and offer up to three times at one club. You’ll review the plan before sending.','contacts','Plan a hit')
    if(has('link'))return step('Player',progress,'Check your invitation','See who’s connected. Once a friend accepts, you can plan a hit together.','contacts','Check invitations')
    return step('Player',progress,'Invite a hitting partner','Share a private link with a friend. They can connect with a free account.','contacts','Invite a friend')
   }
   if(week.goal){
    const progress=[context.rated,has('contact'),!!context.matched]
    const order=week.goal==='match'?[2,0,1]:[0,1,2]
    const next=order.find(i=>!progress[i])
    if(next===0)return step('Player',progress,'Find your TiQ','Rate six skills and get a drill picked for your game.','assess','Start assessment')
    if(next===1)return step('Player',progress,'Line up a hitting partner','Open Contacts to invite someone you know or pick a player you’ve already added.','contacts','Open contacts')
    if(next===2)return step('Player',progress,'Save your first match','Log a score to start tracking your form. Your match log is private.','log','Open match log')
    return step('Player',progress,'Your player card is ready','Choose what to show and preview your card before sharing.','card','Preview my card')
   }
   const progress=[context.rated,has('practice')]
   if(!context.rated)return step('Player',progress,'Find your TiQ','Rate six skills to get a drill picked for your game.','assess','Start assessment')
   if(!has('practice'))return step('Player',progress,'Put your TiQ to work',context.drill?'Try '+context.drill+' and save your session.':'Choose a drill and save your session.','drill',context.drill?'Start my drill':'Choose a drill')
   return step('Player',progress,'First practice logged','You have a rating and a practice to build on. See how your week is going.','report','View weekly report')
  }
  case 'teams':
   if(has('invite'))return step('Captain',[true,true],'First invite created','Open Team → Invite teammates to check who’s joined or share an active link.','chats','Open Chats')
   if(has('team'))return step('Captain',[true,false],'Bring your team together','In your chat, open Team → Invite teammates to create a private link.','chats','Open team chats')
   return step('Captain',[false,false],'Set up your team','Create a private team or open one you captain in Chats.','captain','Continue in Chats')
  case 'coach':
   if(has('assignment'))return step('Coach',[true,true],'First assignment set','Open the player’s record to follow their progress.','students','View students')
   if(has('student'))return step('Coach',[true,false],'Give a player a drill','Open a student’s record and assign one drill for this week.','students','Choose a student')
   return step('Coach',[false,false],'Start with one player','Save a student in your coaching roster, then assign a drill.','students','Students & assignments')
  case 'compete':
   if(has('league')||has('tournament')){
    const league=has('league')
    return step('Organizer',[true],league?'League draft saved':'Tournament draft saved','Review the details whenever you’re ready. Publishing is a separate step.',league?'league-draft':'tournament-desk',league?'Open league setup':'Open Tournament Desk')
   }
   return step('Organizer',[false],'Plan your first event','Choose a league or tournament and save a private draft.','events','Open organizer tools')
  case 'guardian':
   if(context.guardian==='none')return null
   if(context.guardian==='pending')return step('Guardian',[],'Review your family links','Check the athlete and team before deciding. You can also decline or come back later.','links','Review family links')
   return step('Guardian',[],'See what’s coming up','Check the schedule and review sharing choices for your family.','dashboard','View family schedule')
 }
}

// Store only a role, timestamp and milestone flags. Never retain athlete or team identifiers.
export function firstWeekStore(storage:()=>SupportedStorage,now:()=>number=Date.now){
 let owner='',week:FirstWeek|null=null,loaded=false,revision=0
 let refresh:(()=>void)|undefined
 let writes=Promise.resolve()
 const key=(id:string)=>'first-week:v1:'+id
 function persist(id:string,value:FirstWeek|null){
  const encoded=value&&JSON.stringify(value)
  writes=writes.then(async()=>{
   if(encoded)await storage().setItem(key(id),encoded)
   else await storage().removeItem(key(id))
  }).catch(()=>{ /* The guide still works for this visit if the device is locked. */ })
  return writes
 }
 function current(id:string){
  return id===owner&&week&&inWeek(week.started,now())?week:null
 }
 function forget(){revision++;owner='';week=null;loaded=false}
 function update(id:string,value:FirstWeek|null){
  revision++;owner=id;week=value;loaded=true
  void persist(id,value)
  refresh?.()
 }
 return {
  current,forget,
  watch(view?:()=>void){refresh=view},
  refresh(){refresh?.()},
  async load(id:string){
   if(!id||owner===id&&loaded)return
   forget();owner=id
   const visit=revision
   await writes
   try{
    const raw=await storage().getItem(key(id))
    if(visit!==revision)return
    week=readFirstWeek(raw,now())
    loaded=true
    if(raw&&!week)void persist(id,null)
   }catch{ /* Optional guidance must never prevent the app from opening. */ }
  },
  choose(id:string,role:WeekRole,goal?:PlayerGoal){
   if(!id||owner!==id)return
   const prior=current(id)
   const selected=role==='player'&&isPlayerGoal(goal)?goal:undefined
   if(prior?.role!==role||prior.goal!==selected)update(id,{role,started:prior?.started??now(),done:prior?.done??[],...(selected?{goal:selected}:{})})
  },
  // Only the current account’s verified inbox can advance or clear these hints.
  syncPlayers(id:string,connected:boolean,link:boolean){
   const prior=current(id)
   if(prior?.role!=='player'||!prior.goal||prior.done.includes('hit'))return
   if(prior.goal!=='connect'){
    if(connected&&!prior.done.includes('contact'))update(id,{...prior,done:[...prior.done,'contact']})
    return
   }
   if(prior.done.includes('contact')===connected&&prior.done.includes('link')===link)return
   const done:WeekFact[]=prior.done.filter(fact=>fact!=='contact'&&fact!=='link')
   if(connected)done.push('contact')
   if(link)done.push('link')
   update(id,{...prior,done})
  },
  reach(id:string,role:WeekRole,...progress:WeekFact[]){
   const prior=current(id)
   if(!prior||prior.role!==role||progress.every(fact=>prior.done.includes(fact)))return false
   update(id,{...prior,done:[...new Set([...prior.done,...progress])]})
   return true
  },
  clear(id:string){
   if(id===owner){revision++;week=null;loaded=true;refresh?.()}
   return persist(id,null)
  },
 }
}

export const firstWeek=firstWeekStore(()=>getNativeAuthStorage()??localStorage,()=>Date.now())
