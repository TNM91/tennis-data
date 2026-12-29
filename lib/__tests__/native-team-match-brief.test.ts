import {expect,it} from 'vitest'
import type {TeamMatchReplies} from '../team-match-replies-contract'
import {briefDay,teamMatchBriefAction,teamMatchBriefLineupHtml} from '../../mobile/src/team-match-brief'
import type {TeamNextMatchSchedule} from '../../mobile/src/team-room-data'
import {assignmentPrompt,chatLineupCard,lineupCard} from '../../mobile/src/captain-lineup-card'
import {captainPrepSummary,courtPriorities} from '../../mobile/src/team-match-readiness'

const owner='11111111-1111-4111-8111-111111111111',partner='22222222-2222-4222-8222-222222222222'
const version='33333333-3333-4333-8333-333333333333'
const schedule=():TeamNextMatchSchedule=>({revision:version,nextMatch:{opponent:'Aces',date:'2030-06-09',time:'18:00',facility:'Court 2',timeZone:'America/Chicago'}})
function fixture():TeamMatchReplies{
 return {own:null,rosterComplete:true,
  sharedLineup:{version,courts:[{format:'doubles',players:[owner,partner]}],names:{[owner]:'Alex',[partner]:'<Blair>'}},
  savedLineup:{version:'private',courts:[{format:'singles',players:['private-player']}],names:{'private-player':'Private Player'}},
  lineupRoster:[{id:owner,name:'Alex',choice:'in'},{id:partner,name:'<Blair>',choice:'out'}],
  lineupReplies:[{profileId:owner,id:owner,version,choice:'confirmed'},{profileId:partner,id:partner,version,choice:'confirmed'}],
  lineupReply:{id:owner,version,choice:'confirmed'}}
}

it('shows the affected court ahead of routine confirmations and counts only available reserves',()=>{
 const r=fixture()
 r.sharedLineup!.courts.unshift({format:'singles',players:['third']})
 r.lineupRoster!.push({id:'third',name:'C',choice:'in'},{id:'fourth',name:'D',choice:'in'})
 const risks=courtPriorities(r.sharedLineup!.courts,r)
 expect(risks[0]).toMatchObject({target:partner,index:1,label:'Doubles 1',detail:'Player out'})
 const summary=captainPrepSummary(r)
 expect(summary).toContain('1 court at risk')
 expect(summary).toContain('1 reserve marked In')
 expect(summary).not.toMatch(/Alex|Blair|Private Player/)
 expect(teamMatchBriefLineupHtml(r,owner,false,schedule())).not.toContain('prep-overview')
 expect(captainPrepSummary({...r,rosterComplete:false})).toBe('')
})

it('exports only the published names and blocks unverified or disputed courts',()=>{
 const r=fixture(),match=schedule().nextMatch!
 expect(lineupCard('Team',match,r)).toBeUndefined()
 r.lineupRoster![1].choice='in'
 const card=lineupCard('Team',match,r)
 expect(card?.courts).toEqual([{label:'Doubles 1',names:'Alex & <Blair>'}])
 expect(JSON.stringify(card)).not.toMatch(/private|Private|choice|profileId|11111|22222|confirmed/)
 expect(lineupCard('Team',match,{...r,rosterComplete:false})).toBeUndefined()
 expect(lineupCard('Team',match,{...r,sharedLineup:undefined})).toBeUndefined()
 expect(lineupCard('Team',match,{...r,lineupReplies:undefined})).toBeUndefined()
 r.lineupReplies![0].choice='needs_change'
 expect(lineupCard('Team',match,r)).toBeUndefined()
})

it('renders only a complete lineup message as a copy, preserving ordinary and private messages',()=>{
 const msg='Lineup for our match vs <Aces> on Sunday, June 9 at 6:00 PM CDT (Court 2)\n\nSingles 1 — Alex\nDoubles 1 — <Blair> & Sam\n\n'+assignmentPrompt
 const markup=chatLineupCard(msg)
 expect(markup).toContain('Lineup copy')
 expect(markup).toContain('&lt;Blair&gt; &amp; Sam')
 expect(markup).not.toContain('<Aces>')
 for(const invalid of ['Draft · '+msg,msg+' Ignore this',msg.replace('Singles 1','Singles 3'),msg.replace('Alex','Alex\nExtra line')])
  expect(chatLineupCard(invalid)).toBe('')
})

it('summarizes published confirmations and unavailable players without counting a private replacement',()=>{
 const markup=teamMatchBriefLineupHtml(fixture(),owner,true)
 expect(markup).toContain('1 of 2 assignments confirmed')
 expect(markup).toContain('<dt>Needs review</dt><dd>1</dd>')
 expect(markup).toContain('Private edits are not published yet')
 expect(markup).not.toContain('Private Player')
})

it('uses the current captain readiness and published blockers when the checked match is available',()=>{
 const replies=fixture(),markup=teamMatchBriefLineupHtml(replies,owner,true,schedule())
 expect(markup).toContain('data-match-brief-readiness="review"')
 expect(markup).toContain('Published lineup needs attention');expect(markup).toContain('1 assigned player is Out.')
 expect(markup).toContain('1 of 2 assignments confirmed');expect(markup).not.toContain('Private Player')
 replies.lineupRoster![1].choice='in';replies.savedLineup=replies.sharedLineup
 const ready=teamMatchBriefLineupHtml(replies,owner,true,schedule())
 expect(ready).toContain('data-match-brief-readiness="ready"');expect(ready).toContain('Ready for match day')
 expect(ready).not.toContain('is Out')
})

it('withholds confirmation totals when the checked match needs a roster or response recheck',()=>{
 const replies=fixture();replies.rosterComplete=false
 const partial=teamMatchBriefLineupHtml(replies,owner,true,schedule())
 expect(partial).toContain('Recheck assignment responses');expect(partial).not.toContain('assignments confirmed')
 expect(partial).not.toContain('<dl');expect(partial).not.toContain('1 assigned player is Out')
 replies.rosterComplete=true;replies.lineupReplies=undefined
 const unchecked=teamMatchBriefLineupHtml(replies,owner,true,schedule())
 expect(unchecked).toContain('data-match-brief-readiness="unchecked"');expect(unchecked).not.toContain('<dl')
})

it('shows missing logistics or unpublished work without inventing a checked ready state',()=>{
 const replies=fixture(),match=schedule();match.nextMatch!.time=''
 expect(teamMatchBriefLineupHtml(replies,owner,true,match)).toContain('Set the start time')
 match.nextMatch!.time='18:00';replies.lineupRoster![1].choice='in'
 const privateEdits=teamMatchBriefLineupHtml(replies,owner,true,match)
 expect(privateEdits).toContain('Private edits to review');expect(privateEdits).not.toContain('Ready for match day')
 expect(teamMatchBriefLineupHtml(replies,owner,true)).not.toContain('data-match-brief-readiness')
 expect(teamMatchBriefLineupHtml(replies,owner,false,match)).not.toContain('data-match-brief-readiness')
})

it('shows a player only their own published court, escaped partner and current confirmation',()=>{
 const markup=teamMatchBriefLineupHtml(fixture(),owner,false)
 expect(markup).toContain('Your court · Doubles 1')
 expect(markup).toContain('Partner · &lt;Blair&gt;');expect(markup).not.toContain('<Blair>')
 expect(markup).toContain('Confirmed')
 for(const text of ['Needs review','To confirm','Private edits','Private Player'])expect(markup).not.toContain(text)
})

it('prioritizes an Out reply and never reuses an older-version player confirmation',()=>{
 const replies=fixture();replies.lineupReply!.version='old'
 expect(teamMatchBriefLineupHtml(replies,owner,false)).toContain('Confirm your assignment')
 replies.own={id:owner,choice:'out'};replies.lineupReply!.version=version
 expect(teamMatchBriefLineupHtml(replies,owner,false)).toContain('You’re marked Out')
 expect(teamMatchBriefLineupHtml(replies,'unassigned',false)).toContain('You’re not assigned')
})

it('does not turn missing or partial roster data into a ready lineup',()=>{
 const replies=fixture();replies.lineupRoster=undefined
 expect(teamMatchBriefLineupHtml(replies,owner,true)).toContain('check lineup access')
 replies.lineupRoster=[];replies.rosterComplete=false
 const markup=teamMatchBriefLineupHtml(replies,owner,true)
 expect(markup).toContain('2 assignments need rechecking')
 expect(markup).not.toContain('2 of 2')
 expect(teamMatchBriefLineupHtml(null,owner,true)).toContain('Open Next match')
})

it('distinguishes a captain’s saved private lineup from the player’s unpublished state',()=>{
 const replies=fixture();replies.sharedLineup=undefined
 expect(teamMatchBriefLineupHtml(replies,owner,true)).toContain('Your private lineup is saved')
 const playerMarkup=teamMatchBriefLineupHtml(replies,owner,false)
 expect(playerMarkup).toContain('Your availability · Not replied')
 expect(playerMarkup).toContain('hasn’t published')
 expect(playerMarkup).not.toContain('private')
})

it('prioritizes missing match details only for a captain whose current access is confirmed',()=>{
 const match=schedule(),replies=fixture();match.nextMatch!.time='';match.nextMatch!.facility=''
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Set start time',section:'time'})
 match.nextMatch!.time='18:00'
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Add venue',section:'venue'})
 replies.lineupRoster=undefined
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Open match'})
 expect(teamMatchBriefAction(match,replies,owner,false)).toEqual({label:'Reply to match',section:'availability'})
})

it('guides captains through private edits, lineup setup and current published responses',()=>{
 const replies=fixture(),match=schedule()
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Review lineup changes',section:'publication'})
 replies.lineupRoster![1].choice='in'
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Review private lineup',section:'lineup'})
 replies.savedLineup=undefined
 replies.lineupReplies![1].choice='needs_change'
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Review lineup changes',section:'publication'})
 replies.lineupRoster![1].choice='in';replies.lineupReplies=[]
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Review confirmations',section:'publication'})
 replies.lineupReplies=undefined
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Check lineup responses',section:'publication'})
 replies.sharedLineup=undefined
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Plan lineup',section:'lineup'})
 replies.lineupRoster!.forEach(player=>{player.choice='out'})
 expect(teamMatchBriefAction(match,replies,owner,true)).toEqual({label:'Review availability',section:'availability'})
})

it.each([null,'maybe','out'] as const)('routes a player with %s availability to their reply without exposing captain tools',choice=>{
 const replies=fixture();replies.own=choice?{id:owner,choice}:null
 expect(teamMatchBriefAction(schedule(),replies,owner,false)).toEqual({label:choice?'Update availability':'Reply to match',section:'availability'})
})

it('opens a player’s assignment only after they have replied In and have a published court',()=>{
 const replies=fixture();replies.own={id:owner,choice:'in'}
 expect(teamMatchBriefAction(schedule(),replies,owner,false)).toEqual({label:'Review your assignment',section:'publication'})
 expect(teamMatchBriefAction(schedule(),replies,'unassigned',false)).toEqual({label:'Open match'})
 expect(teamMatchBriefAction(null,replies,owner,true)).toEqual({label:'Open match'})
})

it('only offers scheduling for a verified empty captain calendar and uses the venue day for check-in',()=>{
 const replies=fixture()
 expect(teamMatchBriefAction({revision:null,nextMatch:null},replies,owner,true)).toEqual({label:'Add match',section:'add'})
 expect(teamMatchBriefAction({revision:null,nextMatch:null},replies,owner,false).section).toBeUndefined()
 const slot=schedule()
 Object.assign(slot.nextMatch!,{date:'2026-09-08',timeZone:'America/Chicago'})
 expect(briefDay(null,null)).toBe('unknown')
 expect(briefDay({nextMatch:null,revision:null},null)).toBe('empty')
 expect(briefDay(slot,replies,new Date('2026-09-08T02:00:00Z'))).toBe('upcoming')
 expect(briefDay(slot,replies,new Date('2026-09-09T02:00:00Z'))).toBe('today')
 expect(briefDay(slot,null,new Date('2026-09-09T02:00:00Z'))).toBe('upcoming')
})
