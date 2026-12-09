import type { SupabaseClient } from '@supabase/supabase-js'
import type { ScenarioSend } from '../../mobile/src/captain-scenarios-data'
import { mountCompetitionPublish } from '../../mobile/src/competition-publish-google'
import { GOOGLE_PLAY_PRODUCTS } from '../../lib/google-play-products'

const query=new URL(location.href).searchParams,kind=query.get('kind')==='tournament'?'tournament':'league'
const test=query.get('environment')!=='Production',owner='11111111-1111-4111-8111-111111111111',target='22222222-2222-4222-8222-222222222222'
const accountId='a'.repeat(64),profileId='b'.repeat(64),token='synthetic-google-browser-token'
const product=GOOGLE_PLAY_PRODUCTS.find(row=>row.kind===kind)!,workspace=(kind==='league'?'tiq-native-league-':'tiq-native-event-')+target
let state='ready',settled=false,workspaceAvailable=true,attemptId='',currentOwner=owner,purchases=0,checks=0,opened:unknown=null,lock:unknown=null
const listeners=new Set<()=>void>(),changed=()=>{for(const listener of listeners)listener()}
const secrets=new Map<string,string>(),proofStorage={getItem:async(key:string)=>secrets.get(key)??null,setItem:async(key:string,value:string)=>{secrets.set(key,value)},removeItem:async(key:string)=>{secrets.delete(key)}}
const store={
  products:async()=>({available:true,products:[{id:product.id,type:'inapp',currency:'USD',micros:product.amountCents*10000,price:kind==='league'?'$25.00':'$5.00'}]}),
  purchase:async()=>{purchases++;changed();return {productId:product.id,accountId,profileId,purchaseToken:token,state:'purchased',quantity:1,suspended:false,acknowledged:false}},
  pending:async()=>({transactions:[]}),manage:async()=>{},addListener:async(_name:'transactionsChanged',listener:()=>void)=>{listeners.add(listener);return {remove:async()=>{listeners.delete(listener)}}},
}
const globals=window as unknown as {googleEventFixture:{store:typeof store;proofStorage:typeof proofStorage;changed:()=>void;setWorkspaceAvailable:(available:boolean)=>void;refund:()=>void;switchOwner:()=>void;dispose:()=>void;snapshot:()=>unknown}}
const client={auth:{getSession:async()=>({data:{session:{user:{id:currentOwner},access_token:'synthetic-session'}},error:null})}} as unknown as SupabaseClient
const common=()=>({ok:true,googleEvents:1,ownerId:owner,accountId,targetId:target,productId:product.id,environment:test?'Test':'Production',enabled:true})
const resource=()=>!workspaceAvailable?{}:test?{publicId:null,privateId:state==='paid'||state==='refunded'?workspace:null}:{publicId:state==='paid'||state==='refunded'?workspace:null}
const send:ScenarioSend=async options=>{
  const body=options.data as Record<string,unknown>|undefined
  if(!body)checks++
  if(body?.action==='prepare'){state='pending';attemptId=String(body.attemptId)}
  if(body?.action==='reconcile'){
    state='paid';settled=true
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('')
    return {status:200,headers:{},url:options.url,data:{...common(),receipt:{ownerId:owner,targetId:target,productId:product.id,accountId,profileId,environment:test?'Test':'Production',delivered:true,active:true,consumed:true,settled:true,tokenHash:digest,...resource()}}}
  }
  return {status:200,headers:{},url:options.url,data:{...common(),checkout:{state,...(['pending','paid','refunded'].includes(state)?{attemptId,accountId,profileId,start:body?.action==='prepare',settled,...resource()}: {})}}}
}
const host=document.querySelector<HTMLElement>('#checkout')!
globals.googleEventFixture={store,proofStorage,changed,setWorkspaceAvailable:available=>{workspaceAvailable=available},refund:()=>{state='refunded';window.dispatchEvent(new Event('online'))},switchOwner:()=>{currentOwner=target},dispose:()=>dispose?.(),snapshot:()=>({purchases,checks,opened,lock,secrets:secrets.size})}
const dispose=mountCompetitionPublish(kind,host,client,owner,target,target,()=>true,send,(id,privateTest)=>{opened={id,privateTest:!!privateTest}},(locked,published,canStartAnother,privateTest)=>{lock={locked,published,canStartAnother,privateTest:!!privateTest}})
