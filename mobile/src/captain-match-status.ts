import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import {lineupConfirmationSummary} from './team-lineup-publication'
import {teamMatchReadiness,type ReadinessAction} from './team-match-readiness'
import type {TeamNextMatchSchedule} from './team-room-data'

export type CaptainMatchStatus={
 state:'details'|'unchecked'|'unpublished'|'review'|'confirmations'|'ready'
 label:string
 detail:string
 next?:ReadinessAction
 published:boolean
 confirmations:string
}

function publishedReadinessDetail(replies:TeamMatchReplies,readiness:ReturnType<typeof teamMatchReadiness>){
 const shared=replies.sharedLineup!
 const assigned=new Set(shared.courts.flatMap(court=>court.players).filter(Boolean))
 const roster=new Map(replies.lineupRoster?.map(player=>[player.id,player]))
 const counts={departed:0,out:0,maybe:0,unanswered:0}
 for(const id of assigned){
  const player=roster.get(id)
  if(!player)counts.departed++
  else if(player.choice==='out')counts.out++
  else if(player.choice==='maybe')counts.maybe++
  else if(player.choice===null)counts.unanswered++
 }
 const requests=new Set(replies.lineupReplies?.filter(reply=>reply.version===shared.version&&reply.choice==='needs_change'&&assigned.has(reply.profileId)).map(reply=>reply.profileId)).size
 const issues=[
  readiness.open?`${readiness.open} playing ${readiness.open===1?'spot is':'spots are'} unfilled`:'',
  readiness.duplicates?`${readiness.duplicates} repeated player ${readiness.duplicates===1?'assignment':'assignments'}`:'',
  counts.departed?`${counts.departed} assigned ${counts.departed===1?'player is':'players are'} no longer on the roster`:'',
  counts.out?`${counts.out} assigned ${counts.out===1?'player is':'players are'} Out`:'',
  counts.maybe?`${counts.maybe} assigned ${counts.maybe===1?'player is':'players are'} Maybe`:'',
  counts.unanswered?`Awaiting availability from ${counts.unanswered} assigned ${counts.unanswered===1?'player':'players'}`:'',
  requests?`${requests} assignment ${requests===1?'change requested':'changes requested'}`:'',
 ].filter(Boolean)
 return issues.length?issues.join('. ')+'.':'Check the assigned players’ availability and change requests.'
}

export function captainMatchStatus(schedule:TeamNextMatchSchedule|null,replies:TeamMatchReplies|null):CaptainMatchStatus{
 const shared=replies?.sharedLineup
 const summary=replies?lineupConfirmationSummary(replies):null
 const base={published:Boolean(shared),confirmations:!shared?'Not published':!summary?.checked?'Not checked':`${summary.confirmed} of ${summary.rows.length}`}
 const status=(state:CaptainMatchStatus['state'],label:string,detail:string,next?:ReadinessAction):CaptainMatchStatus=>({...base,state,label,detail,next})
 if(!schedule?.nextMatch||!schedule.revision)return status('unchecked','Recheck the match','Reload to check the latest match and captain access.',{key:'reload',label:'Recheck match readiness'})
 if(!schedule.nextMatch.time)return status('details','Set the start time','Give your teammates a clear time to play.',{key:'time',label:'Set the start time'})
 if(!schedule.nextMatch.facility)return status('details','Add the venue','Let your teammates know where to meet.',{key:'venue',label:'Add the venue'})
 if(!replies?.lineupRoster)return status('unchecked','Availability not checked','Reload before making court assignments.',{key:'reload',label:'Recheck availability'})
 const readiness=teamMatchReadiness(shared?.courts,replies)
 if(shared&&(!summary!.checked||summary!.unknown||!replies.rosterComplete||!summary!.rows.length))return status('unchecked','Recheck assignment responses','Some availability or confirmations could not be checked. Reload before following up.',{key:'reload',label:'Recheck match readiness'})
 if(shared&&(summary!.review||readiness.attention.length||readiness.open||readiness.duplicates))return status('review','Published lineup needs attention',publishedReadinessDetail(replies,readiness),{key:'publication',label:'Review published assignments'})
 if(replies.savedLineup&&replies.savedLineup.version!==shared?.version)return status('unpublished',shared?'Private edits to review':'Lineup not published',shared?'Teammates still see the published assignments. Your private edits have not been shared.':'Your saved court assignments are private. Review and publish them when ready.',{key:'lineup',label:'Review private lineup'})
 if(!shared)return status('unpublished','Lineup not published','Plan the courts, then publish the assignments for your team.',
  replies.lineupRoster.some(player=>player.choice!=='out')?{key:'lineup',label:'Add court assignments'}:{key:'availability',label:'Review team availability'})
 if(summary!.awaiting)return status('confirmations','Waiting for confirmations',`${summary!.awaiting} ${summary!.awaiting===1?'assigned player still needs':'assigned players still need'} to confirm. Review the responses before drafting a reminder.`,{key:'publication',label:'Review confirmations'})
 return status('ready','Ready for match day','Time and venue set. All published players are In and confirmed.',{key:'publication',label:'Open published assignments'})
}
