import test from 'node:test'
import assert from 'node:assert/strict'
import {placementPreview,tryoutRows,seasonPriority} from './schools/season-center.mjs'

test('Tryout decisions follow the player and reopen if their squad changes',()=>{
 const player={id:'jv4'},second={id:'jv5'},groups=[[],[player,second],[]]
 const decisions=new Map([[player.id,1]])
 const rows=tryoutRows(groups,decisions)
 assert.equal(rows.length,2)
 assert.equal(rows[0].reviewed,true)
 assert.equal(rows[1].reviewed,false)
 assert.equal(placementPreview(groups,player,1).moving,false)
 const {next,moving}=placementPreview(groups,player,0)
 assert.equal(moving,true)
 assert.deepEqual(groups,[[],[player,second],[]])
 assert.deepEqual(next,[[player],[second],[]])
 assert.equal(tryoutRows(next,decisions)[0].changed,true)
 decisions.set(player.id,0)
 assert.equal(tryoutRows(next,decisions)[0].reviewed,true)
 assert.equal(placementPreview(groups,player,9),null)
 assert.equal(placementPreview(groups,{id:'unknown'},0),null)
})

test('Both squads must be done before feedback, lineup gaps and reviews take priority',()=>{
 const live={title:'Home dual'},ready=[{display:'Avery'}]
 const lines=[{side:0,result:'Won'},{side:1,result:'Pending'}]
 const state={live,lines,ready,open:[0,1],due:1}
 assert.equal(seasonPriority(state).key,'live')
 assert.equal(seasonPriority(state).action,'Open Match Day')
 state.shortcut={deciding:true}
 assert.equal(seasonPriority(state).action,'Open deciding court')
 assert.match(seasonPriority(state).detail,/Varsity 1–0 final.*JV 0–0/)
 live.rainDelay=true
 assert.equal(seasonPriority(state).action,'Review restart options')
 lines[1].result='Lost'
 assert.equal(seasonPriority(state).key,'review')
 ready.pop()
 assert.equal(seasonPriority(state).key,'lineup')
 assert.match(seasonPriority(state).detail,/JV 1 open/)
 state.open=[0,0]
 assert.equal(seasonPriority(state).key,'trials')
 assert.equal(seasonPriority({...state,live:null,lines:[],due:0,open:[]}).key,'weekly')
})
