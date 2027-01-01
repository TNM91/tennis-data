import { beforeEach, expect, it, vi } from 'vitest'
import { getCaptainApiAuth } from '../captain-api-auth'
import { privateTeamLeagueKey } from '../private-team-contract'

const fixture = vi.hoisted(() => ({
  room: '4c17f081-73a2-4a37-bd01-196c043f663d',
  owner: '256c1eef-dead-4ea9-a549-b3a903dc9b66',
  rpc: vi.fn(),
  allowed: true,
}))
vi.mock('server-only', () => ({}))
vi.mock('../supabase', () => ({ supabaseKey: 'local', supabaseUrl: 'https://local.invalid' }))
vi.mock('../native-social-access', () => ({
  requiresSocialAccess: () => true, socialAccess: async () => fixture.allowed,
  restrictedSocialResponse: () => new Response(null, {status: 403}),
}))
vi.mock('../server-account-role-cache', () => ({ readCachedServerAccountRole: async () => 'member' }))
vi.mock('../apple-effective-access', () => ({ withAppleAccess: async (_db: unknown, _user: string, access: object) => access }))
vi.mock('../captain-availability-request-server', () => ({
  getCaptainAvailabilityServiceClient: () => ({ rpc: fixture.rpc }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: fixture.owner } } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: {role:'member'} }) }) }) }),
  }),
}))

const scope = { teamName:'Aces', leagueName:privateTeamLeagueKey(fixture.room), flight:'' }
const request = new Request('https://local.invalid/api/mobile/captain/practices', { headers: { authorization:'Bearer local' } })
beforeEach(() => {
  fixture.allowed=true
  fixture.rpc.mockReset().mockReturnValue({ retry: async () => ({ data:fixture.room,error:null }) })
})

it('allows the practice check only for the private team owned by the signed-in Free member', async () => {
  expect(await getCaptainApiAuth(request,scope)).toMatchObject({ok:true,userId:fixture.owner,isAdmin:false})
  expect(fixture.rpc).toHaveBeenCalledWith('native_free_captain_room',{p_owner:fixture.owner})
  expect(await getCaptainApiAuth(request,{...scope,leagueName:privateTeamLeagueKey(fixture.owner)})).toMatchObject({ok:false,response:{status:403}})
  expect(await getCaptainApiAuth(request,{...scope,leagueName:'City league'})).toMatchObject({ok:false,response:{status:403}})
  expect(await getCaptainApiAuth(request)).toMatchObject({ok:false,response:{status:403}})
  expect(fixture.rpc).toHaveBeenCalledTimes(2)
})

it('retains social restrictions before team lookup and fails closed if lookup is unavailable', async () => {
  fixture.allowed=false
  expect(await getCaptainApiAuth(request,scope)).toMatchObject({ok:false,response:{status:403}})
  expect(fixture.rpc).not.toHaveBeenCalled()
  fixture.allowed=true
  fixture.rpc.mockReturnValueOnce({ retry: async () => ({ error:{message:'offline'} }) })
  expect(await getCaptainApiAuth(request,scope)).toMatchObject({ok:false,response:{status:503}})
})
