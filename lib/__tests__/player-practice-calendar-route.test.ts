import {beforeEach,afterEach,it,expect,vi} from 'vitest'
const s=vi.hoisted(()=>({allowed:false,service:vi.fn(),load:vi.fn()}))
const owner='11111111-1111-4111-8111-111111111111',event='44444444-4444-4444-8444-444444444444',revision='2026-12-03T10:00:00Z'
vi.mock('@/lib/player-api-auth',()=>({getSignedInPlayerApiAuth:async()=>s.allowed?{ok:true,userId:'11111111-1111-4111-8111-111111111111'}:{ok:false,response:Response.json({ok:false},{status:401})}}))
vi.mock('@/lib/captain-availability-request-server',()=>({getCaptainAvailabilityServiceClient:s.service}))
vi.mock('@/lib/native-player-practices',()=>({loadPlayerPractices:s.load}))
import {GET,POST} from '../../app/api/mobile/practices/calendar.ics/route'
import nextConfig from '../../next.config'
const endpoint='https://www.tenaceiq.com/api/mobile/practices/calendar.ics'
const p=()=>({id:event,title:'Practice\nBEGIN:VEVENT',date:'2026-12-04',time:'18:00',endTime:'19:30',facility:'Vetta West · Court 3',focus:'Deep returns',status:'confirmed',updatedAt:revision,capacity:1,inCount:1,waitlistCount:0,mine:{id:'55555555-5555-4555-8555-555555555555',name:'Private name',note:'Never export this note',response:'in',displayStatus:'in',confirmedAt:null,updatedAt:revision}})
const request=(body:unknown={eventId:event,eventUpdatedAt:revision})=>new Request(endpoint+'?team=Aces&league=City&flight=4.0',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
beforeEach(()=>{vi.clearAllMocks();s.allowed=false;s.service.mockReturnValue({rpc:()=>({abortSignal:()=>({retry:()=>({data:[owner],error:null})})})});vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-calendar-secret-not-a-real-service-key');s.load.mockResolvedValue({ok:true,status:200,owner,practices:[p()]})})
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllEnvs()})
it('applies the private download policy after site-wide headers without changing the public default',async()=>{
 const rules=await nextConfig.headers!()
 const policy=(path:string)=>rules.filter(rule=>rule.source===path||rule.source.startsWith('/((')&&new RegExp('^'+rule.source+'$').test(path)).flatMap(rule=>rule.headers.filter(header=>header.key.toLowerCase()==='referrer-policy').map(header=>header.value)).at(-1)
 expect(policy('/api/mobile/practices/calendar.ics')).toBe('no-referrer')
 expect(policy('/')).toBe('strict-origin-when-cross-origin')
 expect(policy('/api/mobile/first-party/calendar')).toBe('no-referrer')
 expect(policy('/api/mobile/first-party/team-season/calendar.ics')).toBe('no-referrer')
 expect(policy('/api/mobile/first-party/team-rooms')).toBe('no-referrer')
})
it('requires verified sign-in and valid bounded input before accessing private practice data',async()=>{
 expect((await POST(request())).status).toBe(401);expect(s.service).not.toHaveBeenCalled()
 s.allowed=true
 for(const body of [{eventId:event},{eventId:event,eventUpdatedAt:revision,owner:'other'},{eventId:'wrong',eventUpdatedAt:revision}])expect((await POST(request(body))).status).toBe(400)
 expect((await POST(new Request(endpoint+'?team=Aces&team=Other&league=City',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}))).status).toBe(400)
 expect(s.service).not.toHaveBeenCalled()
})
it('rechecks exact player access on redemption and exports one occurrence without private RSVP data',async()=>{
 s.allowed=true
 const r=await POST(request()),value=await r.json();expect(r.status).toBe(200)
 expect(r.headers.get('Cache-Control')).toBe('private, no-store')
 expect(value).toMatchObject({ok:true,owner,eventId:event,eventUpdatedAt:revision})
 expect(value.icsUrl).not.toContain('Never');expect(value.icsUrl).not.toContain('Bearer')
 const file=await GET(new Request(value.icsUrl)),ics=await file.text()
 expect(file.status).toBe(200);expect(file.headers.get('Content-Type')).toContain('text/calendar')
 expect(file.headers.get('Referrer-Policy')).toBe('no-referrer')
 expect(ics.match(/^BEGIN:VEVENT$/gm)).toHaveLength(1)
 expect(ics).toContain('SUMMARY:Practice\\nBEGIN:VEVENT')
 expect(ics).toContain('DTEND:20261204T193000')
 expect(ics).not.toContain('Never export');expect(ics).not.toContain('Private name');expect(ics).not.toContain('RRULE')
 expect(s.load.mock.calls[1].slice(1)).toEqual([owner,{teamName:'Aces',leagueName:'City',flight:'4.0'},event])
})
it('refuses stale, cancelled, revoked and expired exports without minting a replacement or changing an RSVP',async()=>{
 s.allowed=true
 const value=await (await POST(request())).json()
 s.load.mockResolvedValue({ok:true,status:200,practices:[{...p(),updatedAt:'2026-12-04T10:00:00Z'}]})
 expect((await GET(new Request(value.icsUrl))).status).toBe(409)
 expect((await POST(request())).status).toBe(409)
 s.load.mockResolvedValue({ok:true,status:200,practices:[{...p(),status:'cancelled'}]})
 expect((await GET(new Request(value.icsUrl))).status).toBe(409)
 s.load.mockResolvedValue({ok:false,status:403})
 expect((await GET(new Request(value.icsUrl))).status).toBe(403)
 vi.spyOn(Date,'now').mockReturnValue(Date.now()+121000)
 expect((await GET(new Request(value.icsUrl))).status).toBe(404)
 vi.restoreAllMocks()
})
it('rejects invalid tickets before service access and stays unavailable without server configuration',async()=>{
 expect((await GET(new Request(endpoint+'?ticket=wrong'))).status).toBe(404)
 expect((await GET(new Request(endpoint+'?ticket=x&ticket=y'))).status).toBe(404)
 expect(s.service).not.toHaveBeenCalled()
 s.allowed=true;vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','')
 expect((await POST(request())).status).toBe(503)
 expect(s.service).not.toHaveBeenCalled()
})
