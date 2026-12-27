import {expect,it} from 'vitest'
import type {CaptainBackups} from '../match-lineup-backups'
import type {TeamMatchReplies} from '../team-match-replies-contract'
import type {MatchDay} from '../team-match-day'
import {matchChecklist} from '../../mobile/src/match-checklist'

function snapshot(){
 const saved={version:'A',names:{m:'Morgan',r:'Riley'},courts:[{format:'doubles' as const,players:['m','r']}]}
 const replies:TeamMatchReplies={
  own:null,rosterComplete:true,
  lineupRoster:['m','r','a','b'].map(id=>({id,name:id,choice:'in'})),
  savedLineup:saved,sharedLineup:structuredClone(saved),
  lineupReplies:['m','r'].map(id=>({profileId:id,id,version:'A',choice:'confirmed'})),
 }
 const plan:CaptainBackups={stamp:'1',pairs:[['m','a'],['r','b']],review:{lineup:'A',captains:[
  {id:'m',reviewedAt:'2026-12-25',changed:false},{id:'r',reviewedAt:'2026-12-25',changed:false},
 ]}}
 const day:MatchDay={captain:true,draft:false,progress:[],requests:[],reserves:[]}
 return {replies,plan,day,run:()=>matchChecklist(replies,plan,day)}
}

it('completes the checklist only for the current plan and four verified checks',()=>{
 const {run,replies,plan}=snapshot()
 expect(run().done).toBe(4)
 expect(run().checks[3].detail).toBe('2 of 2 starters covered')
 plan.review!.captains[0]={id:'m',reviewedAt:null,changed:true,reminder:'sent'}
 expect(run().done).toBe(3)
 expect(run().checks[1].detail).toContain('1 to recheck')
 replies.savedLineup!.version='new'
 expect(run().checks.map(c=>c.state)).toEqual(['action','unknown','later','unknown'])
 expect(run().checks[0].target).toBe('publish')
})

it('never counts a private device pick, unavailable reserve or orphaned shared pick',()=>{
 const {run,replies,plan}=snapshot()
 plan.pairs=[]
 expect(run().checks[3].detail).toBe('0 of 2 starters covered')
 plan.pairs=[['m','a'],['old','b']]
 expect(run().checks[3].detail).toContain('1 of 2')
 replies.lineupRoster![2].choice='out'
 expect(run().checks[3].detail).toContain('0 of 2')
 expect(run().done).toBe(3)
})

it('withholds coverage while a reserve is held and flags withdrawals despite an earlier confirmation',()=>{
 const {run,day}=snapshot()
 day.invitations=[{player:'r',reserve:'a',stamp:'offer',state:'waiting',mine:false,name:'Alex'}]
 expect(run().checks[3].detail).toContain('1 of 2')
 day.requests=[{player:'r',pending:false,stamp:'reply',offered:null,name:null}]
 expect(run().checks[2].detail).toBe('1 of 2 confirmed · 1 to check')
 day.requests[0].pending=true
 expect(run().checks[3].target).toBe('courts')
 day.progress=[{court:1,phase:'playing',score:null,won:null,stamp:'started'}]
 expect(run().checks[3].detail).toContain('Play started')
})

it('requires current confirmations and availability, not a past reply or RSVP alone',()=>{
 const {run,replies}=snapshot()
 replies.lineupReplies![0].version='previous'
 replies.lineupRoster![1].choice='maybe'
 expect(run().checks[2].detail).toBe('0 of 2 confirmed · 1 to check')
 replies.lineupReplies=undefined
 expect(run().checks[2].state).toBe('unknown')
})

it('routes an empty lineup to planning and leaves later tasks uncredited',()=>{
 const {run,replies}=snapshot()
 delete replies.savedLineup
 delete replies.sharedLineup
 expect(run().done).toBe(0)
 expect(run().checks.map(c=>c.target)).toEqual(['lineup','lineup','lineup','lineup'])
 replies.lineupRoster!.forEach(p=>p.choice='out')
 expect(run().checks[0].target).toBe('availability')
})

it('routes unpublished changes to review only when starters and live courts allow it',()=>{
 const {replies,plan,day,run}=snapshot()
 replies.savedLineup!.version='new'
 expect(matchChecklist(replies,plan).checks[0].target).toBe('refresh')
 day.progress=[{court:1,phase:'playing',score:null,won:null,stamp:'started'}]
 expect(run().checks[0].target).toBe('courts')
 delete replies.sharedLineup
 day.progress=[]
 replies.lineupRoster![0].choice='out'
 expect(run().checks[0].target).toBe('lineup')
 replies.lineupRoster![0].choice='in'
 expect(run().checks[2].target).toBe('publish')
})

it('keeps partial or unavailable sources out of the completed checks',()=>{
 const {replies,plan,day,run}=snapshot()
 expect(matchChecklist(replies,undefined,day).checks.map(c=>c.state)).toEqual(['done','unknown','done','unknown'])
 expect(matchChecklist(replies,plan).checks.map(c=>c.state)).toEqual(['done','done','unknown','unknown'])
 replies.rosterComplete=false
 expect(run().checks.map(c=>c.state)).toEqual(['done','done','unknown','unknown'])
})
