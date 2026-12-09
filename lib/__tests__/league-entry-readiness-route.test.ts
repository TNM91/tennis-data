import {beforeEach,it,expect,vi} from 'vitest'
const {auth,access,load,readiness,attention,matchDay}=vi.hoisted(()=>({auth:vi.fn(),access:vi.fn(),load:vi.fn(),readiness:vi.fn(),attention:vi.fn(),matchDay:vi.fn()}))
vi.mock('../player-api-auth',()=>({getSignedInPlayerApiAuth:auth,loadPlayerAccess:access}))
vi.mock('../native-competitions',()=>({loadFirstPartyNativeCompetitions:load,loadLeagueEntryRehearsal:vi.fn().mockResolvedValue(null),loadTestflightLeagueScores:vi.fn().mockResolvedValue(null)}))
vi.mock('../native-league-decisions',()=>({loadNativeLeagueEntryReadiness:readiness}))
vi.mock('../native-league-attention',()=>({loadNativeLeagueAttention:attention}))
vi.mock('../native-league-match-day',()=>({loadNativeLeagueMatchDay:matchDay}))
import {GET} from '../../app/api/mobile/first-party/competitions/route'
const leagueId='tiq-native-league-11111111-1111-4111-8111-111111111111'
const snapshot=()=>({owner:'owner',detail:{league:{id:leagueId,status:'active',format:'team'},fixtures:[]},connections:[{leagueId,kind:'organizer'}]})
const request=(headers:Record<string,string>={'X-TenAceIQ-League-Entries':'1'})=>new Request('https://example.test/api/mobile/first-party/competitions?league='+leagueId,{headers})
beforeEach(()=>{vi.clearAllMocks();auth.mockResolvedValue({ok:true,userId:'owner',supabase:{caller:'rls'},emailVerified:true});load.mockResolvedValue(snapshot());readiness.mockResolvedValue({format:'team',pending:1});access.mockResolvedValue({canUseLeagueTools:true})})
it('loads owner-only entry readiness on explicit opt-in and keeps the response private and uncached',async()=>{
 const r=await GET(request());expect(r.status).toBe(200);expect(r.headers.get('Cache-Control')).toBe('private, no-store');expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');expect((await r.json()).entryReadiness).toEqual({format:'team',pending:1});expect(readiness).toHaveBeenCalledWith({caller:'rls'},'owner',leagueId)
})
it('does no contact read for older clients, players, unverified users or closed leagues',async()=>{
 await GET(request({}));expect(readiness).not.toHaveBeenCalled()
 load.mockResolvedValue({...snapshot(),connections:[]});await GET(request());expect(readiness).not.toHaveBeenCalled()
 load.mockResolvedValue(snapshot());auth.mockResolvedValue({ok:true,userId:'owner',supabase:{},emailVerified:false});await GET(request());expect(readiness).not.toHaveBeenCalled()
 auth.mockResolvedValue({ok:true,userId:'owner',supabase:{},emailVerified:true});load.mockResolvedValue({...snapshot(),detail:{league:{...snapshot().detail.league,status:'completed'},fixtures:[]}});await GET(request());expect(readiness).not.toHaveBeenCalled()
})
it('preserves league browsing when the contact read fails without claiming the check was empty',async()=>{
 readiness.mockRejectedValue(Error('private database details'));const r=await GET(request()),body=await r.text();expect(r.status).toBe(200);expect(body).not.toContain('entryReadiness');expect(body).not.toContain('private database');expect(body).toContain('canReviewEntries')
})
it('never reads contacts for malformed or unauthenticated requests',async()=>{
 const invalid=new Request(request().url+'&owner=other',{headers:{'X-TenAceIQ-League-Entries':'1'}});expect((await GET(invalid)).status).toBe(400);expect(auth).not.toHaveBeenCalled()
 auth.mockResolvedValue({ok:false,response:Response.json({ok:false},{status:401})});expect((await GET(request())).status).toBe(401);expect(readiness).not.toHaveBeenCalled()
})
