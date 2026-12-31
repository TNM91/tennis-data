import {expect,it} from 'vitest'
import {subAction} from '../league-sub-contract'

const token='a'.repeat(64)
const id='33333333-3333-4333-8333-333333333333'
const position={match:id,league:'tiq-native-league-'+id,revision:token,seat:'a'}
it('rejects forged identities, ambiguous claims and unexpected fields',()=>{
  const ask={action:'ask',channel:'contact',target:id,...position}
  expect(subAction(ask)).toEqual(ask)
  expect(subAction({...ask,channel:'link'})).toBeNull()
  expect(subAction({...ask,sender:id})).toBeNull()
  expect(subAction({...ask,revision:''})).toBeNull()
  expect(subAction({action:'inbox',league:position.league})).toBeTruthy()
  expect(subAction({action:'preview',digest:token})).toBeNull()
  expect(subAction({action:'decide',id,yes:true,pool:false})).toBeTruthy()
  expect(subAction({action:'decide',id,yes:'true',pool:true})).toBeNull()
  const reply={action:'reply',token,yes:true,volunteer:false}
  expect(subAction(reply)).toEqual(reply)
  expect(subAction({...reply,id})).toBeNull()
  expect(subAction({...reply,volunteer:'false'})).toBeNull()
})
