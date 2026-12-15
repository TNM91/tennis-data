import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {afterAll,afterEach,beforeAll,beforeEach,expect,it} from 'vitest'
import {buildTeamRoomScopeId} from '../team-room'
import {privateTeamLeagueKey} from '../private-team-contract'

const id=(n:number)=>'33333333-3333-4333-8333-'+String(n).padStart(12,'0')
const [owner,member,stranger,captain]=[1,2,3,4].map(id),[group,direct,root,child,other]=[100,101,102,103,104].map(id)
const scope={teamName:'Aces',leagueName:privateTeamLeagueKey(root),flight:'4.5'}
let db:PGlite
const sql=(file:string)=>readFileSync(file,'utf8')
const call=async(who:string,action:string,room=group,target:string|null=null)=>(await db.query<{value:Record<string,unknown>}>('select public.native_chat_management($1,$2,$3,$4) as value',[who,room,action,target])).rows[0].value
const allowed=async(room:string,who:string)=>(await db.query<{value:boolean}>('select private.can_access_team_conversation($1,$2) as value',[room,who])).rows[0].value
beforeAll(async()=>{
 db=new PGlite();await db.exec(sql('lib/__tests__/fixtures/account-erasure-audited-schema.sql'))
 await db.exec(`create schema private;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table public.account_deletion_requests(account_id uuid,status text);alter table auth.users add column raw_user_meta_data jsonb;
  alter table public.internal_conversation_participants add unique(conversation_id,profile_id);
  alter table public.team_room_member_removals add unique(conversation_id,profile_id);
  alter table public.team_chat_blocks add unique(owner_user_id,blocked_user_id);alter table public.team_chat_reports add unique(reporter_user_id,message_id);
  create view public.native_first_party_updates as select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at from public.internal_notifications where false;
  create function private.is_profile_team_member(uuid,text,text,text) returns boolean language sql as $$select true$$;
  create function private.named_room_unread(uuid,uuid) returns integer language sql as $$select 0$$;
  create table public.native_private_teams(room_id uuid primary key,team_name text,league_label text,flight text);
  alter table public.team_chat_rooms add primary key(conversation_id);
  alter table public.team_chat_rooms add constraint team_chat_rooms_parent_conversation_id_name_key_key unique(parent_conversation_id,name_key);
 `)
 await db.exec(sql('supabase/migrations/20261113001100_native_player_chats.sql'))
 await db.exec(sql('supabase/migrations/20261114000200_native_first_party_team_chats.sql'))
 await db.exec(sql('supabase/migrations/20261215000100_chat_management.sql'))
 await db.exec(`grant usage on schema private,auth to authenticated,service_role;grant select on public.internal_messages to authenticated;
  alter table public.internal_messages enable row level security;
  create policy team_read on public.internal_messages for select to authenticated using(private.can_access_team_conversation(conversation_id,auth.uid()));
  grant all on all tables in schema public to service_role;`)
 for(const [who,name]of [[owner,'Owner'],[member,'Member'],[stranger,'Stranger'],[captain,'Captain']]){
  await db.query('insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3)',[who,who+'@example.test',JSON.stringify({first_name:name})])
  await db.query('insert into public.profiles(id,email,message_display_name) values($1,$2,$3)',[who,who+'@example.test',name])
 }
},30000)
beforeEach(async()=>{
 await db.exec('begin')
 for(const [room,type,title]of [[group,'player_group','Friday hits'],[direct,'player_chat','Direct chat'],[root,'team_room','Aces'],[child,'team_room_chat','Practice'],[other,'player_group','Other group']]){
  await db.query('insert into internal_conversations(id,conversation_type,subject,status,created_by_user_id,related_entity_type,related_entity_id,metadata) values($1,$2,$3,$4,$5,$6,$7,$8)',[room,type==='player_chat'?'direct':'team',title,'open',owner,type,room===root?buildTeamRoomScopeId(scope):room,JSON.stringify({entityType:type,teamName:scope.teamName,leagueName:scope.leagueName,flight:scope.flight})])
  for(const who of [owner,member])await db.query('insert into internal_conversation_participants(conversation_id,profile_id,participant_role) values($1,$2,$3)',[room,who,who===owner?'coordinator':'member'])
 }
 for(const [who,role]of [[owner,'captain'],[member,'player'],[captain,'co_captain']]){
  await db.query('insert into team_profile_links(profile_user_id,team_name,normalized_team_name,league_name,flight,status,source_type,team_role,team_roles) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[who,scope.teamName,'aces',scope.leagueName,scope.flight,'accepted','manual_invite',role,[role]])
 }
 await db.query('insert into internal_conversation_participants(conversation_id,profile_id,participant_role) values($1,$2,$3)',[root,captain,'coordinator'])
 await db.query('insert into native_private_teams values($1,$2,$3,$4)',[root,scope.teamName,'Club league',scope.flight])
 await db.query('insert into team_chat_rooms(conversation_id,parent_conversation_id,team_name,league_name,flight,name,name_key,created_by,first_party) values($1,$2,$3,$4,$5,$6,$7,$8,true)',[child,root,scope.teamName,scope.leagueName,scope.flight,'Practice','practice',owner])
 await db.query('insert into private.native_player_contacts values($1,$2),($2,$1)',[owner,member])
 await db.query("insert into internal_messages(id,conversation_id,sender_user_id,body,message_kind,metadata) values($1,$2,$3,'Private team message','message','{}')",[id(500),child,owner])
})
afterEach(async()=>{await db.exec('rollback')})
afterAll(async()=>{await db?.close()})

it('gives creators owner actions and ordinary members only their own exit',async()=>{
 expect((await call(owner,'view')).details).toMatchObject({kind:'group',canDelete:true,canLeave:false,canInvite:true})
 expect((await call(member,'view')).details).toMatchObject({canDelete:false,canLeave:true,canInvite:false})
 for(const action of ['delete','remove','restore'])expect(await call(member,action,group,action==='delete'?null:owner)).toEqual({code:'forbidden'})
 expect(await call(stranger,'view')).toEqual({code:'forbidden'})
 expect(await call(owner,'remove',group,owner)).toEqual({code:'forbidden'})
})
it('never permits either side to erase a direct chat for the other person',async()=>{
 expect((await call(owner,'view',direct)).details).toMatchObject({kind:'direct',canDelete:false,canLeave:false,canInvite:false})
 expect(await call(owner,'delete',direct)).toEqual({code:'forbidden'})
 expect(await call(member,'leave',direct)).toEqual({code:'forbidden'})
})
it('removes a group member without closing the group, and restores only consensual contacts',async()=>{
 expect(await call(owner,'remove',group,member)).toEqual({code:'ok'})
 expect(await call(member,'view')).toEqual({code:'forbidden'})
 expect((await call(owner,'view')).details).toMatchObject({members:expect.arrayContaining([expect.objectContaining({id:member,removed:true,canRestore:true})])})
 await db.query('delete from private.native_player_contacts where owner_id=$1',[member])
 expect(await call(owner,'restore',group,member)).toEqual({code:'forbidden'})
 await db.query('insert into private.native_player_contacts values($1,$2)',[member,owner])
 expect(await call(owner,'restore',group,member)).toEqual({code:'ok'})
 expect((await call(member,'view')).code).toBe('ok')
})
it('lets a group member leave without affecting the owner or another group',async()=>{
 expect(await call(member,'leave')).toEqual({code:'ok'})
 expect(await call(member,'view')).toEqual({code:'forbidden'})
 expect((await call(owner,'view')).code).toBe('ok')
 expect((await call(member,'view',other)).code).toBe('ok')
})
it('enforces child exclusions through old open calls, retained participants and message RLS',async()=>{
 expect(await call(owner,'remove',child,member)).toEqual({code:'ok'})
 expect(await allowed(child,member)).toBe(false);expect(await allowed(root,member)).toBe(true)
 const opened=await db.query<{value:{ok:boolean;status:number}}>('select native_first_party_team_chat_rooms($1,$2,$3,$4,$5,$6,null,$7) as value',[member,scope.teamName,scope.leagueName,scope.flight,'open',child,root])
 expect(opened.rows[0].value).toMatchObject({ok:false,status:403})
 await db.query('insert into internal_conversation_participants(conversation_id,profile_id,participant_role) values($1,$2,$3) on conflict do nothing',[child,member,'member'])
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[member]);await db.exec('set role authenticated')
 expect((await db.query('select body from internal_messages where conversation_id=$1',[child])).rows).toEqual([])
 await db.exec('reset role')
 expect(await call(owner,'restore',child,member)).toEqual({code:'ok'});expect(await allowed(child,member)).toBe(true)
})
it('keeps a named-room departure separate from team access',async()=>{
 expect(await call(member,'leave',child)).toEqual({code:'ok'});expect(await call(member,'leave',child)).toEqual({code:'ok'})
 expect(await allowed(child,member)).toBe(false);expect(await allowed(root,member)).toBe(true)
 expect((await call(owner,'view',child)).code).toBe('ok')
})
it('removes team-chat access from every room but preserves roster links and captain protections',async()=>{
 expect(await call(owner,'remove',root,captain)).toEqual({code:'forbidden'})
 expect(await call(owner,'remove',root,member)).toEqual({code:'ok'})
 expect(await allowed(root,member)).toBe(false);expect(await allowed(child,member)).toBe(false)
 expect((await db.query('select status from team_profile_links where profile_user_id=$1',[member])).rows[0]).toEqual({status:'accepted'})
 expect(await call(owner,'restore',root,member)).toEqual({code:'ok'});expect(await allowed(root,member)).toBe(true)
})
it('closes an owned room, frees its name and slot, and preserves stored messages',async()=>{
 expect(await call(owner,'delete',child)).toEqual({code:'ok'});expect(await call(owner,'delete',child)).toEqual({code:'ok'})
 expect(await allowed(child,member)).toBe(false);expect(await allowed(root,member)).toBe(true)
 expect((await db.query('select * from team_chat_rooms where conversation_id=$1',[child])).rows).toHaveLength(0)
 expect((await db.query('select body from internal_messages where conversation_id=$1',[child])).rows).toHaveLength(1)
})
it('closes a private General and its rooms, while official league chats remain protected',async()=>{
 expect(await call(owner,'delete',root)).toEqual({code:'ok'})
 expect(await allowed(root,member)).toBe(false);expect(await allowed(child,member)).toBe(false)
 expect((await call(member,'view',other)).code).toBe('ok')
})
it('does not turn an imported or mismatched link into first-party team access',async()=>{
 await db.query("update team_profile_links set source_type='usta_import' where profile_user_id=$1",[member])
 expect(await call(member,'view',root)).toEqual({code:'forbidden'});expect(await call(member,'view',child)).toEqual({code:'forbidden'})
 await db.query("update team_profile_links set source_type='manual_invite',flight='5.0' where profile_user_id=$1",[member])
 expect(await call(member,'view',child)).toEqual({code:'forbidden'})
 await db.query('delete from native_private_teams where room_id=$1',[root])
 expect(await call(owner,'delete',root)).toEqual({code:'forbidden'})
})
it('keeps management RPCs off authenticated and anonymous direct access',async()=>{
 expect((await db.query<{allowed:boolean}>("select has_function_privilege('authenticated','public.native_chat_management(uuid,uuid,text,uuid)','execute') as allowed")).rows[0].allowed).toBe(false)
 expect((await db.query<{allowed:boolean}>("select has_function_privilege('service_role','public.native_chat_management(uuid,uuid,text,uuid)','execute') as allowed")).rows[0].allowed).toBe(true)
 expect((await db.query<{allowed:boolean}>("select has_function_privilege('service_role','private.native_chat_management_access(uuid,uuid)','execute') as allowed")).rows[0].allowed).toBe(false)
})

it('works through the actual server role without exposing private contacts',async()=>{
 await db.exec('set role service_role')
 try{
  expect((await call(owner,'view')).code).toBe('ok')
  expect(await call(owner,'remove',group,member)).toEqual({code:'ok'})
  expect(await call(member,'view')).toEqual({code:'forbidden'})
  expect(await call(owner,'restore',group,member)).toEqual({code:'ok'})
  expect(await call(owner,'delete',child)).toEqual({code:'ok'})
 }finally{await db.exec('reset role')}
 expect((await db.query<{allowed:boolean}>("select has_table_privilege('service_role','private.native_player_contacts','select') as allowed")).rows[0].allowed).toBe(false)
})

it('lets a member leave General without changing roster membership or other conversations',async()=>{
 expect(await call(member,'leave',root)).toEqual({code:'ok'})
 expect(await allowed(root,member)).toBe(false);expect(await allowed(child,member)).toBe(false)
 expect((await call(member,'view',other)).code).toBe('ok')
 expect((await db.query('select status from team_profile_links where profile_user_id=$1',[member])).rows[0]).toEqual({status:'accepted'})
})

it('respects a co-captain’s own departure without changing the saved team role',async()=>{
 expect(await call(captain,'leave',root)).toEqual({code:'ok'})
 expect(await allowed(root,captain)).toBe(false);expect(await allowed(child,captain)).toBe(false)
 expect((await db.query('select team_role from team_profile_links where profile_user_id=$1',[captain])).rows[0]).toEqual({team_role:'co_captain'})
})

it('revokes invite links when the creator deletes a group and never reopens it on replay',async()=>{
 await db.query('insert into private.native_player_chat_invites(token_digest,room_id,owner_id,expires_at) values($1,$2,$3,now()+interval \'1 day\')',['a'.repeat(64),group,owner])
 expect(await call(owner,'delete')).toEqual({code:'ok'});expect(await call(owner,'delete')).toEqual({code:'ok'})
 expect(await call(member,'view')).toEqual({code:'forbidden'})
 expect((await db.query('select revoked_at is not null as revoked from private.native_player_chat_invites where room_id=$1',[group])).rows[0]).toEqual({revoked:true})
})
