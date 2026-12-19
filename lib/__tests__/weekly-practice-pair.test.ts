import {expect,it,vi} from 'vitest'
import {POST} from '../../app/api/mobile/captain/practices/season/route'
import {pairOpeningRound} from '../../mobile/src/practice-rotations'

const {owner,rpc,from}=vi.hoisted(()=>({owner:crypto.randomUUID(),rpc:vi.fn(),from:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:async()=>({ok:true,userId:owner})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc,from})}))
const players=['Alex','Lee','Alex','Pat','Sam','Morgan'].map(name=>({id:crypto.randomUUID(),name}))
const source=[{number:8,players:players.slice(0,4)},{number:3,players:players.slice(4)}]
it('swaps by invitee ID across courts, keeping bookings, roster and original draft intact',()=>{
 const original=JSON.stringify(source)
 for(const a of players)for(const b of players){
  const result=pairOpeningRound(source,[a.id,b.id])
  if(a===b){expect(result).toBeNull();continue}
  expect(result?.number).toBe(8)
  const draft=result!.courts
  expect(draft.map(c=>[c.number,c.players.length])).toEqual([[8,4],[3,2]])
  const start=result?.side==='A'?0:2
  expect(draft[0].players.slice(start,start+2)).toEqual(expect.arrayContaining([a,b]))
  expect(new Set(draft.flatMap(c=>c.players))).toEqual(new Set(players))
 }
 expect(JSON.stringify(source)).toBe(original)
 expect(pairOpeningRound(source,[players[2].id,'missing'])).toBeNull()
 expect(pairOpeningRound([source[1]],players.slice(4).map(p=>p.id))).toBeNull()
})
const eventId=crypto.randomUUID()
const input={team:'Aces',flight:'',league:'Private team '+crypto.randomUUID(),eventId,revision:new Date().toISOString(),start:'2026-12-14',end:'2026-12-19'}
const post=(changes:object={})=>POST(new Request('https://www.tenaceiq.com/api/mobile/captain/practices/season',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,...changes})}))
const history={...input,today:input.end,sessions:[{day:input.start,players:[1,2,3,4].map((key,i)=>({key,name:players[i].name,present:true})),games:[{a:6,b:4,seats:[1,2,3,4]}]}]}
const reply=(data:unknown)=>({retry:async()=>({data})})
it('matches eligible account links in roster order without exposing profile IDs',async()=>{
 const people=players.slice(0,4)
 const links=people.map(p=>({id:p.id,profile_id:crypto.randomUUID()}))
 rpc.mockReturnValueOnce(reply({players:people,snapshot:'a'.repeat(32)})).mockReturnValueOnce(reply(history))
 from.mockReturnValue({select:()=>({eq:()=>({limit:async()=>({data:[...links].reverse()})})})})
 const res=await (await post()).json()
 expect(rpc).toHaveBeenLastCalledWith('practice_season',expect.objectContaining({p_roster:links.map(x=>x.profile_id)}))
 expect(res.rotation.eventId).toBe(eventId)
 expect(res.result.suggested.ids).toEqual([people[0].id,people[3].id])
 for(const row of links)expect(JSON.stringify(res)).not.toContain(row.profile_id)
})
it('does not resolve links on live, archived or inaccessible courts',async()=>{
 from.mockClear()
 for(const state of [null,{live:{round:1},players},{archive:true,players},{players,plan:[{round:1,seat:2}]}]){
  rpc.mockReturnValueOnce(reply(state)).mockReturnValueOnce(reply(history))
  const res=await (await post()).json()
  expect(res.result.suggested).toBeUndefined()
  expect(res.rotation).toBeUndefined()
 }
 expect(from).not.toHaveBeenCalled()
 expect((await post({revision:null})).status).toBe(400)
})
