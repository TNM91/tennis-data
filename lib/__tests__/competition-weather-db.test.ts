import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {it,expect} from 'vitest'
const uuid = (n: number) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0')
const [coordinator, captain, player, contact, unrelated, a, b, c, d, venue] = Array.from({length:10},(_,i)=>uuid(i+1))
const version = '2026-11-12T16:00:00Z'

it('moves a selected league set atomically, preserves conflict checks and deduplicates account notices',async()=>{
 const db=new PGlite()
 try{
    await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql', 'utf8'))
    await db.exec(`
      create schema private;
      grant usage on schema private to authenticated;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.account_deletion_requests(account_id uuid, status text);
      create table public.native_captain_court_results(fixture_id uuid);
      create view public.native_first_party_updates with (security_invoker=true) as
        select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
        from public.internal_notifications where false;
      grant select on public.native_first_party_updates, public.internal_notifications to authenticated;
    `)
    await db.exec(await readFile('supabase/migrations/20261113000400_native_first_party_league_schedule.sql', 'utf8'))
    // Keep dollar-quoted comparison strings consistent on Windows.
    for (const migration of [
      '20261113000600_native_league_score_review', '20261113000700_native_league_score_outcomes',
      '20261113000900_native_league_score_attention', '20261113001000_native_league_postponement',
    ]) await db.exec((await readFile('supabase/migrations/'+migration+'.sql', 'utf8')).replaceAll('\r\n', '\n'))
    await db.exec(`
      create function public.fixture_clock() returns trigger language plpgsql as $$begin new.updated_at=clock_timestamp();return new;end$$;
      create trigger fixture_clock before update on public.tiq_league_schedule_items for each row execute function public.fixture_clock();
    `)
    for (const id of [coordinator,captain,player,contact,unrelated]) {
      await db.query("insert into auth.users(id,email) values($1,$2)",[id,id+'@example.test'])
      await db.query("insert into profiles(id,email,role) values($1,$2,$3)",[id,id+'@example.test',id===coordinator?'admin':'member'])
    }
    await db.query(`insert into tiq_leagues (id,created_by_user_id,is_public,league_name,league_format,
      season_status,starts_on,ends_on,max_match_events,default_facility,default_match_time,updated_at)
      values ('demo',$1,true,'City League','team','active',current_date,current_date+10,20,'Court Club','18:00',$2),
      ('singles',$1,true,'Singles League','individual','active',current_date,current_date+10,20,'Court Club','18:00',$2)`, [coordinator,version])
    await db.query(`insert into tiq_team_league_entries(id,league_id,team_name,entry_status,created_by_user_id) values
      ($1,'demo','Aces','active',$5),($2,'demo','Rallies','active',$6),($3,'demo','Servers','active',$7),($4,'demo','Returners','active',$7)`,
      [a,b,c,d,contact,player,unrelated])
    await db.query(`insert into team_profile_links(profile_user_id,team_name,league_name,source_type,source_record_id,status,team_roles) values
      ($1,'Aces','City League','tiq_entry',$2,'accepted',array['captain']),
      ($3,'Aces','Other League','tiq_entry',$2,'accepted',array['captain'])`, [captain,a,unrelated])
    await db.query("insert into calendar_venue_directory(id,facility_name,name_keys,street_address,city,state_code) values($1,'Court Club',array['court club'],'123 Main St','St. Louis','MO')",[venue])
    const date = (await db.query<{date:string}>('select (current_date+3)::text as date')).rows[0].date

    await db.exec('alter table public.account_deletion_requests add column automatic_consent boolean not null default false')
    await db.exec((await readFile('supabase/migrations/20261204000200_native_league_weather_delay.sql','utf8')).replaceAll('\r\n','\n'))
    const rpc=async(fn:string,args:unknown[])=>(await db.query<{result:{code?:string;revision:string;receipt:string|null;match:{id:string};review:{matches:{time:string}[]}}}>('select public.'+fn+' as result',args)).rows[0].result
    const create=(request:number,one:string,two:string,time:string)=>rpc('native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,$7,$8,$9,$10,90,false)',[coordinator,'demo',version,uuid(request),one,two,date,time,venue,'3'])
    await db.exec('set role service_role')
    const first=await create(60,a,b,'18:00'),second=await create(61,c,d,'19:30')
    expect(first.code).toBe('saved');expect(second.code).toBe('saved')
    const get=(actor=coordinator,request:string|null=null)=>rpc('native_league_weather_delay($1,$2,$3,$4,null,$5)',[actor,'demo',version,'read',request])
    let current=await get()
    const write={source:'league',id:'demo',revision:current.revision,request:uuid(70),minutes:30,matches:[first.match.id,second.match.id].sort(),notify:true}
    const post=(intent:typeof write)=>rpc('native_league_weather_delay($1,$2,$3,$4,$5,$6,$7)',[coordinator,'demo',version,'delay',intent.revision,intent.request,JSON.stringify({intent})])
    const saved=await post(write)
    expect(saved.code).toBeUndefined();expect(saved.receipt).toBe(write.request)
    expect(saved.review.matches.map(m=>m.time)).toEqual(['18:30','20:00'])
    expect((await post(write)).receipt).toBe(write.request)
    await db.exec('reset role')
    const notices=await db.query<{recipient_profile_id:string;count:number}>('select recipient_profile_id,count(*)::int as count from internal_notifications group by recipient_profile_id')
    expect(notices.rows.every(row=>row.count===1)).toBe(true)
    await db.exec('set role service_role')
    const third=await create(62,a,c,'22:00');expect(third.code).toBe('saved')
    current=await get()
    const before=JSON.stringify(current.review.matches)
    const rejected=await post({...write,request:uuid(71),revision:current.revision,minutes:120})
    expect(rejected.code).toBe('overlap')
    expect(JSON.stringify((await get()).review.matches)).toBe(before)
    expect((await get(coordinator,uuid(71))).receipt).toBeNull()
    expect((await get(unrelated)).code).toBe('forbidden')
    await db.exec('reset role;set role authenticated')
    await expect(get()).rejects.toMatchObject({code:'42501'})
  }finally{await db.close()}
},30000)
