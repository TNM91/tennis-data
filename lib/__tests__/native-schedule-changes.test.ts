import {it,expect} from 'vitest'
import type {ScheduleAcknowledgement} from '../native-schedule-acknowledgement'
import {projectScheduleChanges} from '../native-schedule-change-history'
import {readScheduleChanges,scheduleChangeReason} from '../native-schedule-change-contract'
import {scheduleChangesHtml,scheduleChangeSummary} from '../../mobile/src/schedule-changes'
const current:ScheduleAcknowledgement={owner:'10000000-0000-4000-8000-000000000001',source:'league',resource:'20000000-0000-4000-8000-000000000001',title:'Aces vs Rally',revision:'3'.repeat(32),snapshot:{date:'2099-06-06',time:'19:00',endTime:'',facility:'Club · Court 5',court:'5',zone:'America/Chicago',status:'coordinator_set'},open:true,canAcknowledge:true,manager:false,acknowledged:false,previouslyAcknowledged:true,acknowledgedAt:'2099-06-01T10:00:00Z',groups:[]}
const original={...current.snapshot,time:'18:00',facility:'Club · Court 3',court:'3'}
const record=(id='2')=>({id,changedAt:'2099-06-02T10:00:00Z',reason:'Rain delay',before:original,after:current.snapshot,beforeLineage:'a'.repeat(32),afterLineage:'a'.repeat(32),beforeRevision:'1'.repeat(32),afterRevision:current.revision})
const raw=(records=[record()])=>({available:true,owner:current.owner,source:current.source,resource:current.resource,revision:current.revision,ackRevision:'1'.repeat(32),lineage:'a'.repeat(32),records,contexts:{},limited:false})
it('uses saved receipt evidence for a lasting before/after comparison and strips private evidence',()=>{
 const changes=projectScheduleChanges(raw(),current)
 expect(changes).toMatchObject({available:true,baseline:'confirmed',comparison:{before:{time:'18:00',court:'3'},after:{time:'19:00',court:'5'},reason:'Rain delay'},entries:[{id:'2'}]})
 expect(JSON.stringify(changes)).not.toMatch(/Lineage|Context|ackRevision|owner|10000000/)
 const content=scheduleChangesHtml(changes)
 expect(content).toContain('Changed since your confirmation');expect(content).toContain('Before');expect(content).toContain('Now')
 expect(content).toContain('6:00 PM');expect(content).toContain('7:00 PM');expect(content).toContain('Rain delay')
 expect(content).not.toContain('<dt>Venue</dt>') // moving courts within the same club is one court change
 expect(content).not.toContain('<dt>Date</dt>');expect(content).not.toContain('<dt>Time zone</dt>')
})
it('distinguishes no captured history, no saved baseline, unavailable and capped records',()=>{
 expect(projectScheduleChanges(raw([]),current)).toEqual({available:true,revision:current.revision,baseline:'none',entries:[],limited:false})
 const previous=projectScheduleChanges({...raw(),ackRevision:null,limited:true},current)
 expect(previous).toMatchObject({available:true,baseline:'previous',limited:true})
 expect(scheduleChangesHtml(previous)).toContain('Older history may no longer be available')
 expect(scheduleChangesHtml(projectScheduleChanges(raw([]),current))).toContain('Only saved schedule details are used')
 expect(projectScheduleChanges({...raw(),revision:'0'.repeat(32)},current)).toEqual({available:false})
 expect(scheduleChangesHtml({available:false})).toContain('could not be checked')
})
it('stops at reassignment, rejects the wrong account and refuses a current-slot mismatch',()=>{
 expect(projectScheduleChanges(raw([{...record(),afterLineage:'b'.repeat(32)}]),current)).toMatchObject({available:true,baseline:'none',entries:[]})
 expect(projectScheduleChanges({...raw(),owner:'another-account'},current)).toEqual({available:false})
 expect(projectScheduleChanges(raw([{...record(),after:{...current.snapshot,time:'20:00'}}]),current)).toEqual({available:false})
 expect(projectScheduleChanges(raw([record(),record()]),current)).toEqual({available:false})
})
it('resolves historical tournament sides without leaking an earlier draw after reassignment',()=>{
 const tournament={...current,source:'tournament' as const,resource:'tiq-native-division-'+current.resource+':r1-m1',title:'A vs B',snapshot:{...current.snapshot,facility:'Club · 5'}}
 const context={format:'single_elimination',entrants:['A','B'],results:{}}
 const r={...record(),before:{...original,facility:'Club · 3'},after:tournament.snapshot,beforeContext:'a'.repeat(32),afterContext:'b'.repeat(32)}
 const source={...raw(),source:'tournament',resource:tournament.resource,sides:['A','B'],records:[r],contexts:{['a'.repeat(32)]:context,['b'.repeat(32)]:context}}
 expect(projectScheduleChanges(source,tournament)).toMatchObject({available:true,baseline:'confirmed'})
 expect(projectScheduleChanges({...source,contexts:{...source.contexts,['a'.repeat(32)]:{...context,entrants:['C','D']}}},tournament)).toMatchObject({available:true,entries:[]})
})
it('escapes notes and labels, rejects malformed histories and bounds reasons',()=>{
 const changes=projectScheduleChanges(raw([{...record(),reason:'<img src=x onerror=alert(1)>'}]),current)
 expect(scheduleChangesHtml(changes)).toContain('&lt;img');expect(scheduleChangesHtml(changes)).not.toContain('<img')
 expect(scheduleChangeReason(' Rain delay ')).toBe('Rain delay')
 for(const value of ['x'.repeat(201),'line\nbreak',null])expect(()=>scheduleChangeReason(value)).toThrow()
 expect(()=>readScheduleChanges({available:true,revision:current.revision,baseline:'previous',entries:[],limited:false},current.revision,current.snapshot)).toThrow()
 if(changes.available&&changes.comparison)expect(scheduleChangeSummary(changes.comparison)).toContain('Court: Court 3 → Court 5')
})
it('retains recorded moves after completion without presenting completion as an organizer reschedule',()=>{
 const completed={...current,snapshot:{...current.snapshot,status:'completed'}}
 const changes=projectScheduleChanges(raw(),completed)
 expect(changes).toMatchObject({available:true,baseline:'none',entries:[{id:'2'}]})
 expect(scheduleChangesHtml(changes)).not.toContain('Latest recorded change')
 expect(scheduleChangesHtml(changes)).toContain('Rain delay')
})
