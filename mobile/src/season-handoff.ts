import {sameFixture} from '../../lib/captain-season-setup'
import type {SeasonDesk} from '../../lib/team-season-hub'
import type {SeasonRow} from '../../lib/team-season-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {TeamMatchReplies} from '../../lib/team-match-replies-contract'
import type {TeamNextMatchSchedule} from './team-room-data'

// Only carry an approval snapshot into the current Match Day review.
export type SeasonHandoff={
 row:SeasonRow
 expected:string|null
 courts:MatchLineupCourt[]
 captainDraft?:{version:string;approvedBy?:string;matches:boolean}
}

export function sameSeasonCourts(a:MatchLineupCourt[],b:MatchLineupCourt[]){
 return a.length===b.length&&a.every((c,i)=>c.format===b[i].format&&c.players.length===b[i].players.length&&
  c.players.every((id,j)=>id===b[i].players[j]))
}

export function canActivatePlan(plan:SeasonHandoff,desk:SeasonDesk,schedule:TeamNextMatchSchedule){
 const first=desk.rows[0]
 if(schedule.nextMatch||schedule.revision!==plan.expected||first?.id!==plan.row.id||!sameFixture(first.match,plan.row.match))return false
 const shared=desk.sharedLineups?.find(s=>s.id===first.id)
 if(shared?.version!==plan.captainDraft?.version||shared?.approvedBy!==plan.captainDraft?.approvedBy||
  shared&&sameSeasonCourts(shared.courts,plan.courts)!==plan.captainDraft?.matches)return false
 const inside=new Set(desk.replies.filter(r=>r.matchId===first.id&&r.choice==='in').map(r=>r.memberId))
 const selected=plan.courts.flatMap(c=>c.players).filter(Boolean)
 return selected.length>0&&new Set(selected).size===selected.length&&selected.every(id=>inside.has(id))
}

export function matchDayDraft(plan:SeasonHandoff,schedule:TeamNextMatchSchedule,
 replies:Pick<TeamMatchReplies,'lineupRoster'|'savedLineup'|'sharedLineup'>|null){
 if(schedule.revision!==plan.row.id||!schedule.nextMatch||!sameFixture(schedule.nextMatch,plan.row.match)||
    !replies?.lineupRoster||replies.savedLineup||replies.sharedLineup)return null
 const inside=new Set(replies.lineupRoster.filter(p=>p.choice==='in').map(p=>p.id))
 // A reply can change while the date is being activated. Leave the slot open.
 let changed=false
 const courts=plan.courts.map(c=>({format:c.format,players:c.players.map(id=>{
  if(!id||inside.has(id))return id
  changed=true
  return ''
 })}))
 return {courts,changed}
}
