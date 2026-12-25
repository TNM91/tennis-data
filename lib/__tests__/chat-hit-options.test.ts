import { expect, test } from 'vitest'
import { hitOption, parseChatHitAction, readChatHit } from '../chat-hit-contract'

const room='33333333-3333-4333-8333-333333333333', id='22222222-2222-4222-8222-222222222222'
const offeredStarts=['2027-03-14T00:00:00.000Z','2027-03-14T23:00:00.000Z']
const proposal={action:'hit_propose',id,room,date:'2027-03-14',time:'18:00',clubId:'vetta-west',offeredStarts}

test('a pair of Central evening options crossing daylight saving round trips through Postgres',()=>{
  expect(parseChatHitAction(proposal)).toEqual(proposal)
  expect(hitOption(offeredStarts[0])).toMatchObject({date:'2027-03-13',time:'18:00'})
  const pg=offeredStarts.map(s=>s.replace('.000Z','+00:00'))
  const row={...proposal,offeredStarts:pg,proposedBy:room,status:'proposed',startsAt:pg[1]}
  expect(readChatHit(row).offeredStarts).toEqual(offeredStarts)
  expect(readChatHit({...row,status:'accepted'})).not.toHaveProperty('offeredStarts')
  const reply={action:'hit_reply',id,room,response:'accepted',choice:pg[0]}
  expect(parseChatHitAction(reply)).toMatchObject({choice:offeredStarts[0]})
  expect(()=>parseChatHitAction({...reply,response:'declined'})).toThrow()
})

test('no duplicate, mismatched, malformed or oversized sets and no calendar contents',()=>{
  for(const times of [[],offeredStarts.slice(1),offeredStarts.toReversed(),[...offeredStarts,...offeredStarts],
    [offeredStarts[1],offeredStarts[1]],['invalid',offeredStarts[1]],['2027-03-14T00:00:30Z',offeredStarts[1]],
    ['2027-03-14T00:00:00.000001Z',offeredStarts[1]]])
    expect(()=>parseChatHitAction({...proposal,offeredStarts:times})).toThrow()
  expect(()=>parseChatHitAction({...proposal,time:'17:00'})).toThrow()
  expect(()=>parseChatHitAction({...proposal,calendar:['Private lesson']})).toThrow()
})
