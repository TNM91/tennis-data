import type {CaptainBackups} from '../../lib/match-lineup-backups'
import type {MatchDay} from '../../lib/team-match-day'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {availableBackups,backupContext,matchDayLineupGuard} from './match-backups'
import {lineupConfirmationSummary} from './team-lineup-publication'
import {teamMatchReadiness} from './team-match-readiness'

type Destination='lineup'|'publish'|'published'|'captains'|'players'|'backups'|'availability'|'refresh'|'courts'
export type MatchCheck={
 label:string;detail:string;state:'done'|'action'|'later'|'unknown';target:Destination
}

// A captain can prepare a newer plan while the team still sees the previous
// publication. Never roll those players' confirmations into the new draft.
export function matchChecklist(replies:TeamMatchReplies,plan?:CaptainBackups,day?:MatchDay){
 const {savedLineup:saved,sharedLineup:shared,lineupRoster:roster}=replies
 const published=!!shared&&shared.version===saved?.version
 const checks:MatchCheck[]=[]
 const add=(label:string,detail:string,state:MatchCheck['state'],target:Destination)=>checks.push({label,detail,state,target})
 const canPlan=!!saved||roster?.some(p=>p.choice!=='out')
 const start=canPlan?'lineup':'availability'
 const summary=lineupConfirmationSummary(replies)
 const readiness=teamMatchReadiness(saved?.courts,replies)
 const complete=!!roster&&replies.rosterComplete===true
 const invalid=readiness.open>0||readiness.duplicates>0||!readiness.seats
 const live=day?.progress.some(c=>c.phase==='playing'||c.phase==='finished')
 const count=saved?.courts.length??0
 const publication='Lineup publication'
 if(!saved&&shared)add(publication,'Recheck the saved lineup','unknown','refresh')
 else if(!saved)add(publication,canPlan?'Assign your starting courts':'Check team availability','action',start)
 else if(invalid)add(publication,'Check open or repeated spots','action','lineup')
 else if(published)add(publication,'Published · '+count+(count===1?' court':' courts'),'done','published')
 else if(shared&&!day?.captain)add(publication,'Recheck Match Day before publishing','unknown','refresh')
 else if(day&&matchDayLineupGuard(day))add(publication,live?'Play started · Check courts':'Substitution pending · Check courts','later','courts')
 else if(!complete||readiness.attention.length)add(publication,'Check starter availability before publishing','action','lineup')
 else add(publication,shared?'Private edits · Review and publish':'Saved draft · Review and publish','action','publish')

 const captains=plan?.review?.lineup===saved?.version?plan?.review?.captains:undefined
 const reviews='Captain reviews'
 if(!saved)add(reviews,'Save a lineup first','later',start)
 else if(!captains?.length)add(reviews,'Recheck captain reviews','unknown','refresh')
 else{
  const done=captains.filter(c=>c.reviewedAt&&!c.changed).length
  const again=captains.filter(c=>c.changed).length
  const detail=done+' of '+captains.length+' reviewed'+(again?' · '+again+' to recheck':'')
  add(reviews,detail,done===captains.length?'done':'action','captains')
 }

 const players='Player confirmations'
 if(!shared)add(players,'Starts after publication','later',checks[0].target)
 else if(!published)add(players,'Earlier lineup only · View replies','later','players')
 else if(!complete||!summary.checked||summary.unknown||!summary.rows.length||!day?.captain)
  add(players,'Recheck assignments','unknown','refresh')
 else{
  const withdrawn=new Set(day.requests.map(request=>request.player))
  const available=new Set(roster.filter(player=>player.choice==='in').map(p=>p.id))
  const issues=summary.rows.filter(r=>r.status==='review'||withdrawn.has(r.id)||!available.has(r.id))
  const confirmed=summary.rows.filter(r=>r.status==='confirmed'&&!withdrawn.has(r.id)&&available.has(r.id)).length
  const ready=!invalid&&confirmed===readiness.seats
  add(players,confirmed+' of '+readiness.seats+' confirmed'+(issues.length?' · '+issues.length+' to check':''),ready?'done':'action','players')
 }

 const cover='Backup coverage'
 if(!saved)add(cover,'Choose starters first','later',start)
 else if(invalid)add(cover,'Finish your starting lineup','later','lineup')
 else if(!complete||!captains?.length||!plan||shared&&!day?.captain)add(cover,'Recheck shared backups','unknown','refresh')
 else{
  const context=backupContext(saved.courts,replies,day)
  const available=availableBackups(context,new Map(plan.pairs))
  const stale=plan.pairs.length-available.size
  const urgent=context.rows.filter(r=>r.urgent&&!available.has(r.id)).length
  const detail=available.size+' of '+readiness.seats+' starters covered'
  if(context.blocked)add(cover,live?'Play started · Check courts':context.blocked,'later','courts')
  else if(stale)add(cover,detail+' · Check saved picks','action','backups')
  else if(!context.bench.length)add(cover,'No reserves marked In','action','availability')
  else add(cover,detail+(urgent?' · '+urgent+' urgent':''),available.size===readiness.seats?'done':'action','backups')
 }
 return {checks,done:checks.filter(row=>row.state==='done').length}
}
