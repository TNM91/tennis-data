import type {CompetitionSnapshot} from '../../lib/native-competitions-contract'
import {currentNavigationOwner} from './mobile-navigation-client'

export const entryReadinessFixture={enabled:new URL(location.href).searchParams.has('entry-readiness'),pending:2,linked:false,unavailable:false,removed:false,copies:[] as string[]}
const id=(n:number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`
export function addEntryReadiness(snapshot:CompetitionSnapshot){
 if(!entryReadinessFixture.enabled||!snapshot.detail)return
 if(entryReadinessFixture.removed){delete snapshot.canReviewEntries;delete snapshot.canScheduleMatches;delete snapshot.attention;return}
 snapshot.connections=[{leagueId:snapshot.detail.league.id,kind:'organizer',status:'active'}]
 snapshot.canReviewEntries=true
 if(!entryReadinessFixture.unavailable)snapshot.entryReadiness={format:snapshot.detail.league.format,checkedAt:'2026-12-09T14:00:00Z',pending:entryReadinessFixture.pending,morePending:false,moreContacts:false,contacts:[
  {id:id(1),name:'Baseline Aces',link:entryReadinessFixture.linked?'captain':'entrant',self:true},
  {id:id(2),name:'Rally Crew',link:'missing',self:false},
  {id:id(3),name:'Topspin Club',link:'captain',self:false},
 ]}
 snapshot.owner=currentNavigationOwner()
}
if(entryReadinessFixture.enabled)Object.assign(window,{entryReadinessFixture})
