import {expect,it} from 'vitest'
import {leagueSubUrl,subAction,subToken} from '../league-sub-contract'
import {invitePurpose,readAppLink} from '../../mobile/src/app-links'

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
it('opens one exact invitation URL after sign-in without query secrets or arbitrary redirects',()=>{
  const href=leagueSubUrl+'#'+token
  const link=readAppLink(href)
  expect(link).toEqual({kind:'league-subs',token})
  expect(invitePurpose(link!)).toContain('sub invitation')
  expect(readAppLink(leagueSubUrl)).toEqual({kind:'league-subs'})
  for(const bad of [href+'a',href+'?x',href.replace('#','?token='),href.replace('.com/','.com.invalid/'),href.replace('www.','foo@www.'),href.replace('https','http')]){
    expect(subToken(bad)).toBeUndefined()
    expect(readAppLink(bad)).toBeNull()
  }
})
