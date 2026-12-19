import {expect,it,vi} from 'vitest'
import {recapText,parseRecapText} from '../practice-recap-card'
import {POST} from '../../app/api/mobile/captain/practices/courts/route'

const {owner,rpc,write}=vi.hoisted(()=>({owner:crypto.randomUUID(),rpc:vi.fn(),write:vi.fn()}))
vi.mock('@/lib/captain-api-auth',()=>({getCaptainApiAuth:async()=>({ok:true,userId:owner})}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:()=>({rpc})}))
vi.mock('@/lib/first-party-team-chat',()=>({writeFirstPartyChat:write}))
const source={date:'2030-06-09',live:{round:2,finished:true},snapshot:'c'.repeat(32),archive:false,
 attendance:{present:4,absent:1},scores:{'2-3':{a:6,b:4}},players:[{name:'Private name'}]}
it('shares only the selected fields for a finished practice',()=>{
 const plain=recapText(source,{attendance:false,scores:false})
 expect(plain).toBe('Practice recap · Jun 9, 2030\n2 rounds')
 expect(parseRecapText(plain)?.results).toEqual([])
 expect(recapText({...source,live:{round:1,finished:false}},{attendance:true,scores:true})).toBe('')
 expect(parseRecapText(plain+'\n<img>')).toBeNull()
})
it('rejects stale or altered cards and only posts a reviewed snapshot to the authorized team',async()=>{
 const room=crypto.randomUUID(),options={attendance:true,scores:true},preview=recapText(source,options)
 const input={action:'share',options,preview,messageId:crypto.randomUUID(),eventId:crypto.randomUUID(),revision:new Date().toISOString(),team:'Aces',league:'Private team '+room,flight:'',snapshot:source.snapshot}
 const post=(changes:object)=>POST(new Request('https://www.tenaceiq.com/api/mobile/captain/practices/courts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,...changes})}))
 rpc.mockReturnValue({retry:async()=>({data:source})})
 for(const change of [{snapshot:'d'.repeat(32)},{preview:preview+'!'}, {options:{...options,attendance:false}}])expect((await post(change)).status).toBe(409)
 expect(write).not.toHaveBeenCalled()
 write.mockResolvedValueOnce({ok:true,message:'unconfirmed'})
 expect((await post({})).status).toBe(503)
 write.mockResolvedValue({ok:true,message:{id:crypto.randomUUID()}})
 expect((await post({room:crypto.randomUUID()})).status).toBe(200)
 expect(write).toHaveBeenCalledWith(expect.anything(),owner,room,{action:'send',clientMessageId:input.messageId,body:'Practice recap · Jun 9, 2030\n2 rounds\n4 present\nR2 · Court 3 · 6–4'})
})
