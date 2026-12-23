import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {staffPlan,staffView,changeDuty} from './schools/practice-duties.mjs'
import {programWeek,coverage,practiceProposal} from './schools/program-coverage.mjs'

function sample(){
 const {coach:d,guardian,athlete}=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const [e,other]=programWeek(d)
 const groups=[d.roster,[{id:'jv1',display:'Player 1'},{id:'jv2',display:'Player 2'}],[]]
 const proposed=practiceProposal(d,e,groups)
 const info=coverage(d,e,groups,proposed)
 const plan=staffPlan(d,e,info)
 const act=(...args)=>changeDuty(d,e,plan,...args)
 return {d,guardian,athlete,e,other,info,plan,act,lead:d.me.id,assistant:d.coaches[1].id}
}

test('The assistant preview has only assigned work and courts, without player names, evaluations or contact info',()=>{
 const {d,e,plan,assistant,lead,guardian,athlete,info}=sample()
 const mine=staffView(d,e,plan,assistant)
 assert.deepEqual(mine.courts.map(c=>c.side),[1])
 assert.deepEqual(mine.tasks.map(t=>t.id),['setup','warm'])
 assert.equal(staffView(d,e,plan,lead).tasks.length,4)
 assert.doesNotMatch(JSON.stringify(mine),/Player 1|Taylor West|Avery Fox|student|players|records|contacts/)
 mine.tasks[0].status='done'
 assert.equal(staffView(d,e,plan,assistant).done,0)
 for(const testUser of [guardian,athlete,{...d,supervised:false}]){
  assert.equal(staffView(testUser,e,plan,assistant),null)
  assert.equal(staffPlan(testUser,e,info),null)
  assert.equal(changeDuty(testUser,e,plan,assistant,'setup','accept'),false)
 }
 assert.equal(staffView(d,e,plan,athlete.me.id),null)
 assert.equal(staffPlan(d,e,{...info,issues:['uncovered']}),null)
})

test('Only the assigned coach can reply, finish or reopen a duty. Only the lead can hand it off',()=>{
 const {d,e,plan,lead,assistant,act}=sample()
 assert(!act(assistant,'roll','finish'))
 assert(!act(lead,'warm','accept'))
 assert(!act(assistant,'warm','finish'))
 assert(!act(assistant,'warm','assign',lead))
 assert(!act(lead,'roll','assign','outsider'))
 assert(act(assistant,'warm','help'))
 assert.equal(staffView(d,e,plan,lead).help,1)
 assert(act(lead,'warm','assign',lead))
 assert.equal(staffView(d,e,plan,lead).help,0)
 assert(!act(assistant,'warm','accept'))
 assert(act(lead,'warm','finish'))
 assert(!act(lead,'warm','assign',assistant))
 assert(act(lead,'warm','reopen'))
 assert(act(lead,'warm','assign',assistant))
 assert(act(assistant,'warm','accept'))
 assert(act(assistant,'warm','finish'))
 assert(!act(assistant,'warm','finish'))
 assert.equal(staffView(d,e,plan,lead).done,1)
})

test('Duty responses are tied to one practice and revision. Changed courts only reset equipment setup',()=>{
 const {d,e,other,plan,lead,assistant,act,info}=sample()
 assert(act(assistant,'setup','accept'))
 assert(act(assistant,'setup','finish'))
 assert(act(assistant,'warm','accept'))
 assert.equal(staffView(d,other,plan,lead),null)
 assert.equal(changeDuty(d,other,plan,assistant,'setup','reopen'),false)
 const prior=staffPlan(d,e,info,plan)
 assert.equal(staffView(d,e,prior,lead).done,1)
 info.sides[0].courts=info.sides[0].courts.slice(1)
 const revised=staffPlan(d,e,info,prior)
 assert.deepEqual(staffView(d,e,revised,assistant).tasks.map(t=>t.status),['pending','accepted'])
 e.rev++
 assert.equal(staffView(d,e,plan,lead),null)
 assert(!act(lead,'roll','finish'))
 assert.equal(staffView(d,e,staffPlan(d,e,info,revised),assistant).pending,2)
 e.cancelled=true
 assert.equal(staffPlan(d,e,info),null)
})

test('Removed staff lose access to the checklist and a replacement never inherits their confirmation',()=>{
 const {d,e,plan,assistant,act,info}=sample()
 assert(act(assistant,'warm','accept'))
 const replacement={id:'other',display:'New coach'}
 d.coaches[1]=replacement
 assert(!act(assistant,'warm','finish'))
 assert.equal(staffView(d,e,plan,assistant),null)
 assert.equal(staffPlan(d,e,info,plan),null)
 info.sides[1].coach=replacement
 const next=staffPlan(d,e,info,plan)
 assert.equal(staffView(d,e,next,replacement.id).pending,2)
})
