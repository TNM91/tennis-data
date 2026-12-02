import {readFile} from 'node:fs/promises'
import {googleEventLedgerFixture} from './google-event-ledger'
export async function googleLifecycleLedgerFixture(){
 const f=await googleEventLedgerFixture()
 try{
  await f.db.exec(`reset role;
   create table public.tiq_leagues(id text primary key,league_name text,league_format text,season_label text,season_status text,location_label text,starts_on date,ends_on date,schedule_time_zone text,max_weeks int check(max_weeks between 1 and 12),is_public boolean,created_by_user_id uuid references auth.users,updated_by_user_id uuid);
   create table public.tiq_tournaments(id text primary key,event_id text references public.tiq_tournaments(id),name text,format text,entrant_type text,status text,starts_on text,location_label text,is_public boolean,is_event boolean default false,created_by_user_id uuid references auth.users,updated_by_user_id uuid,event_details jsonb);
   create table private.native_league_purchases(token uuid primary key,owner_id uuid,draft_revision uuid,environment text,state text);
   create table private.native_tournament_purchases(token uuid primary key,owner_id uuid,event_id uuid,environment text,status text);
  `)
  await f.db.exec(await readFile(new URL('../../../supabase/migrations/20261202005000_google_purchase_lifecycle.sql',import.meta.url),'utf8'))
  await f.db.exec(await readFile(new URL('../../../supabase/migrations/20261202006000_google_legacy_test_recovery.sql',import.meta.url),'utf8'))
  await f.db.exec('set role service_role')
  const failures:string[]=[]
  const service={async rpc(name:string,args:Record<string,unknown>={}){
   const keys=Object.keys(args)
   try{return {data:(await f.db.query<{r:unknown}>('select public.'+name+'('+keys.map((key,index)=>key+'=>$'+(index+1)).join(',')+') r',keys.map(key=>args[key]))).rows[0].r,error:null}}
   catch(error){failures.push(name+': '+(error as Error).message);return {data:null,error:{code:'database_unavailable'}}}
  }} as unknown as typeof f.service
  return {...f,service,failures}
 }catch(error){await f.db.close();throw error}
}
