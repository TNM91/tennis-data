import {describe,expect,it} from 'vitest'
import {quickClub,quickPartner,quickPlayMarkup} from '../../mobile/src/quick-play'
import type {ConnectionCard,PlayerChatInbox} from '../player-chats-contract'

const card=(id:string,extra?:Partial<ConnectionCard>):ConnectionCard=>({id,favorite:false,played:0,...extra})
const inbox=(...cards:ConnectionCard[]):PlayerChatInbox=>({
 contacts:[{id:'m',name:'Morgan'},{id:'r',name:'Riley'},{id:'self',name:'Me'}],
 connections:{cards,history:[]},rooms:[],
})
describe('Quick Play',()=>{
 it('requires a current contact, excluding the owner and unknown players',()=>{
  expect(quickPartner(inbox(card('self',{favorite:true}),card('old',{favorite:true})),'self')).toBeUndefined()
  expect(quickPlayMarkup(null,'self')).toBe('')
  expect(quickPlayMarkup({contacts:[],rooms:[]},'self')).toBe('')
 })
 it('uses only ratings shared in both directions and never prints the numbers',()=>{
  expect(quickPartner(inbox(card('m',{tiq:5.6}),card('r',{shared:5.6})),'self')).toBeUndefined()
  const ratings=inbox(card('m',{tiq:5.6,shared:6.1}),card('r',{tiq:5.5,shared:5.7}))
  expect(quickPartner(ratings,'self')?.contact.id).toBe('r')
  expect(quickPlayMarkup(ratings,'self')).toContain('Similar shared TiQ')
  expect(quickPlayMarkup(ratings,'self')).not.toMatch(/5\.5|5\.7/)
 })
 it('prioritizes a favorite, then previous partners without inventing availability',()=>{
  const cards=inbox(card('m',{played:5}),card('r',{favorite:true}))
  expect(quickPartner(cards,'self')?.contact.id).toBe('r')
  cards.contacts.pop()
  cards.contacts.pop()
  expect(quickPartner(cards,'self')?.contact.id).toBe('m')
  cards.contacts[0].name='<Morgan>'
  expect(quickPlayMarkup(cards,'self')).toContain('&lt;Morgan&gt;')
  expect(quickPlayMarkup(cards,'self')).not.toMatch(/available|<Morgan>/i)
 })
 it('uses a listed home club or a listed favorite, never a private location',()=>{
  expect(quickClub({home:'vetta-west',favorites:['vetta-concord']})?.id).toBe('vetta-west')
  expect(quickClub({home:'personal',favorites:['home-address','vetta-west']})?.id).toBe('vetta-west')
  expect(quickClub({home:'personal',favorites:[]})).toBeUndefined()
 })
})
