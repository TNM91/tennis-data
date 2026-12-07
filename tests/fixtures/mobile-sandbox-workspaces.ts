import type {SupabaseClient} from '@supabase/supabase-js'
import type {HttpResponse} from '@capacitor/core'
import {openCompetitions} from '../../mobile/src/competitions-view'
import {openTournamentPlan} from '../../mobile/src/tournament-plan'
import {openSandboxEntries} from '../../mobile/src/sandbox-entries-view'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import {createClient,currentNavigationOwner,navigationOwner} from './mobile-navigation-client'
import {competitionSnapshot,competitionDetail} from './competitions-data'

const uuid='70000000-0000-4000-8000-000000000030'
const leagueId='tiq-native-league-'+uuid,root='tiq-native-event-'+uuid,division='tiq-native-division-'+uuid
const state={seeded:false,inserts:0,failOnce:false,wrongOwner:false,mismatched:false,requests:[] as {kind:string;id:string}[]}
let frame=0
let view:{dispose:()=>void}|null=null
let trigger:HTMLButtonElement|null=null
const base=createClient() as unknown as SupabaseClient
const client={...base,auth:{...base.auth,getSession:()=>state.wrongOwner?
  Promise.resolve({data:{session:{user:{id:'other'},access_token:'synthetic-only'}},error:null}):base.auth.getSession()}} as unknown as SupabaseClient
const send:ScenarioSend=async options=>{
  const url=new URL(options.url),body=options.data as {kind:string;id:string}|undefined
  let data:object
  if(url.pathname==='/api/mobile/first-party/sandbox/entries'){
    if(!body)throw Error('Missing sample request')
    state.requests.push({...body})
    if(!state.seeded){state.seeded=true;state.inserts++}
    if(state.failOnce){state.failOnce=false;throw Error('Synthetic lost receipt')}
    data={ok:true,scope:'first-party',owner:navigationOwner,kind:body.kind,id:state.mismatched?'other-resource':body.id,seeded:true}
  }else if(url.pathname==='/api/mobile/first-party/competitions'){
    const snapshot=competitionSnapshot(),league={...snapshot.leagues[0],id:leagueId,testMode:true as const}
    data={...snapshot,owner:navigationOwner,ok:true,releaseScope:'first-party',scope:'mine',query:'',leagues:[league],
      detail:{...competitionDetail(),league,fixtures:[],results:[],standings:[],participants:state.seeded?[
        {name:'Sample Aces',status:'active'},{name:'Sample Rallies',status:'active'},
      ]:[],standingsAvailable:false},connections:[{leagueId,kind:'organizer',status:'active'}],
      canReviewEntries:true,canScheduleMatches:true}
  }else if(url.pathname==='/api/mobile/first-party/tournaments/plan'){
    data={ok:true,scope:'first-party',owner:navigationOwner,event:uuid,plan:{
      id:root,name:'Private test open',date:'2027-01-05',zone:'America/Chicago',revision:'a'.repeat(32),testMode:true,
      division,divisions:[{id:division,name:'Singles',format:'round_robin',status:'open',entries:state.seeded?2:0,
        pending:state.seeded?1:0,drawNotice:state.seeded?'':'At least two confirmed entries are needed.'}],
      matches:state.seeded?[{id:'r1-m1',label:'Round 1',round:1,a:'Sample Avery',b:'Sample Casey',winner:'',score:'',date:'',time:'',court:''}]:[],
    }}
  }else throw Error('Unexpected Sandbox preview request: '+url.pathname)
  return {data,status:200,headers:{},url:options.url} as HttpResponse
}

export const sandboxWorkspaceFixture={
  state,
  open(kind:'league'|'tournament'|'direct'){
    view?.dispose();trigger?.remove();state.seeded=false;state.inserts=0;state.requests=[];state.failOnce=false;state.wrongOwner=false;state.mismatched=false
    const version=++frame,current=()=>frame===version&&currentNavigationOwner()===navigationOwner
    trigger=document.createElement('button');trigger.textContent='Private test launcher';document.body.append(trigger)
    const close=()=>{view=null}
    view=kind==='league'?openCompetitions(client,navigationOwner,current,'mine',undefined,send,trigger,leagueId):
      kind==='tournament'?openTournamentPlan(client,navigationOwner,uuid,current,send,trigger,close):
      openSandboxEntries(client,navigationOwner,'league',leagueId,current,trigger,close,send)
  },
  close(){frame++;view?.dispose();view=null;trigger?.remove();trigger=null},
}
