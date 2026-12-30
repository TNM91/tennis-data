import {test,expect,type Page,type TestInfo} from '@playwright/test'
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import type {CaptainInvite} from '../../lib/native-captain-invite-contract'

test.describe.configure({retries:0,timeout:20000})
const origin='http://127.0.0.1:4261',prefix='/__chat-management/'
const owner='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222'
const room='33333333-3333-4333-8333-333333333333',group='44444444-4444-4444-8444-444444444444',coach='55555555-5555-4555-8555-555555555555'
const scope={teamName:'Baseline Aces',leagueName:'Private team '+room,flight:'4.5'}
let javascript='',stylesheet=''
let writes:Record<string,unknown>[],removed:boolean,closed:boolean,lost:boolean,reads:number,failedReads:number
let inviteRows:CaptainInvite[],inviteWrites:{action:string;id:string}[],inviteReads:number,loseInviteReply:boolean,failInviteRead:boolean,holdInviteWrite:boolean,inviteWriteHeld:boolean,releaseInviteWrite:()=>void
const longTeam='Baseline Aces – Friday doubles and weekend match crew'
const activeInvite='66666666-6666-4666-8666-666666666661'

test.beforeAll(async()=>{
 const bundled=await build({stdin:{resolveDir:process.cwd(),sourcefile:'chat-management-fixture.ts',loader:'ts',contents:`
 import {showTeamRoom} from './mobile/src/team-room-view';
 import {openPlayerChats} from './mobile/src/player-chats-view';
 import {openChatManagement} from './mobile/src/chat-management';
 import {openCaptainInvites} from './mobile/src/captain-invite-view';
 import {openPresetChatIcon} from './mobile/src/chat-icon-picker';
 import {chatsInboxHtml} from './mobile/src/chats-inbox';
 import {createCoachChatsInbox} from './mobile/src/coach-chats-inbox';
 import {chatInboxOrder,mountChatInboxOrder} from './mobile/src/chat-inbox-order';
 const query=new URL(location.href).searchParams,owner=${JSON.stringify(owner)},scope=${JSON.stringify(scope)},room=${JSON.stringify(room)},group=${JSON.stringify(group)};
 let active=true,account=owner,view:any,organizer:any,coachInbox:any;
 const current=()=>active,client={auth:{getSession:async()=>({error:null,data:{session:{user:{id:account},access_token:'fixture-token'}}})}} as any;
 (window as any).fixture={};
 const host=document.querySelector<HTMLElement>('#app')!,preferences=chatInboxOrder(owner);
 const result=(value:string)=>{document.querySelector('#result')!.textContent=value};
 if(query.get('mode')==='team')view=showTeamRoom(host,client,owner,current,scope);
 else if(query.get('mode')==='player')view=openPlayerChats(client,owner,current,()=>result('closed'),{room:group,preferences,browser:query.has('browser')});
 else if(query.get('mode')==='manage')view=openChatManagement(client,owner,room,current,{hide:()=>preferences.hide('chat:'+room),invite:()=>result('invite'),closed:result});
 else if(query.get('mode')==='invites')view=openCaptainInvites(client,owner,{...scope,teamName:query.has('long-team')?${JSON.stringify(longTeam)}:scope.teamName},current,()=>result('closed'));
 else if(query.get('mode')==='icons'){
  const state=(window as any).fixture;state.iconSaves=[];state.iconClosed=[];
  let logo=query.has('preset')?'tiq-icon:rally':undefined;
  host.innerHTML='<button type="button" id="edit-icon">Edit icon</button>';
  host.querySelector<HTMLButtonElement>('#edit-icon')!.onclick=()=>{
   result('');const kind=query.get('kind')==='Group'?'Group':query.get('kind')==='Channel'?'Channel':'Team';
   view=openPresetChatIcon({name:query.has('long-team')?${JSON.stringify(longTeam)}:'Friday hits',kind,logo},current,async preset=>{
    state.iconSaves.push(preset);if(state.failIcon)throw Error('The icon could not be saved. Try again.');
    if(state.holdIcon)await new Promise<void>(resolve=>{state.releaseIcon=resolve});
    logo=preset?'tiq-icon:'+preset:undefined;
   },changed=>{state.iconClosed.push(changed);result(changed?'saved':'closed');host.querySelector<HTMLButtonElement>('#edit-icon')!.focus({preventScroll:true})});
  };
 }
 else{
  host.innerHTML=chatsInboxHtml({teams:[scope],room:null} as any);
  coachInbox=createCoachChatsInbox(client,owner,current,()=>null,()=>{},()=>organizer?.refreshCoach());coachInbox.mount(host.querySelector('[data-coach-chats]')!);
  organizer=mountChatInboxOrder(host,[scope],preferences,async()=>({contacts:[],rooms:[{id:group,title:'Friday hits',group:true,unread:false}]}),()=>result('player'),()=>result('team'),{query:'',unreadOnly:false},{snapshot:()=>coachInbox.searchSnapshot(),open:()=>result('coach'),setPins:(keys,toggle)=>coachInbox.setPins(keys,toggle),setHidden:(keys,hide)=>coachInbox.setHidden(keys,hide)},async()=>{},()=>result('contact'));
  organizer.updateUnread({owner,teams:[],coach:{available:true,connections:[]}} as any);
 }
 Object.assign((window as any).fixture,{invalidate:()=>{active=false;view?.dispose();organizer?.dispose();coachInbox?.dispose()},switchAccount:()=>{account=${JSON.stringify(member)}},back:()=>view?.back?.()});
 `},define:{TIQ_FIRST_PARTY_BUILD:'true',TIQ_TOURNAMENT_PRACTICE:'false'},bundle:true,minify:true,platform:'browser',format:'esm',outfile:'fixture.js',write:false,jsx:'automatic',loader:{'.module.css':'local-css'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},plugins:[{name:'fixture-live-only',setup(builder){
 builder.onResolve({filter:/^\.\/team-chat-live$/},()=>({path:'fixture-live',namespace:'fixture'}))
 builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'ts',contents:'export function watchTeamChat(){return {isForeground:()=>true,retry:()=>{},dispose:()=>{}}}'}))
 builder.onResolve({filter:/^@capacitor\/(clipboard|share)$/},args=>({path:args.path,namespace:'fixture-sharing'}))
 builder.onLoad({filter:/.*/,namespace:'fixture-sharing'},()=>({loader:'ts',contents:`export const Clipboard={write:async(value:any)=>{const state=(window as any).fixture;if(state.clipboardFail)throw Error('clipboard unavailable');(state.copied??=[]).push(value.string)}};export const Share={canShare:async()=>({value:!(window as any).fixture.shareUnavailable}),share:async(value:any)=>{const state=(window as any).fixture;(state.shared??=[]).push(value.url);return {activityType:''}}}` }))
 }}]})
 javascript=bundled.outputFiles.find(file=>file.path.endsWith('.js'))!.text
 stylesheet=(await Promise.all(['style.css','website-ui.css','app.css','website-parity.css','app-atmosphere.css','premium-surfaces.css'].map(file=>readFile('mobile/bundled/'+file,'utf8')))).join('\n')
})

test.beforeEach(async({page})=>{
 writes=[];removed=false;closed=false;lost=false;reads=0;failedReads=0
 inviteRows=[];inviteWrites=[];inviteReads=0;loseInviteReply=false;failInviteRead=false;holdInviteWrite=false;inviteWriteHeld=false;releaseInviteWrite=()=>{}
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if((url.origin==='https://www.tenaceiq.com'||url.origin===origin)&&url.pathname.startsWith('/api/')){
   expect(request.headers().authorization).toBe('Bearer fixture-token')
   const query=new URL(page.url()).searchParams,ordinary=query.has('member'),direct=query.has('direct')
   if(url.pathname.endsWith('/team-invites')){
    const command=request.postDataJSON(),inviteScope={...scope,teamName:query.has('long-team')?longTeam:scope.teamName}
    expect({teamName:command.teamName,leagueName:command.leagueName,flight:command.flight}).toEqual(inviteScope)
    const receipt={ok:true,nativeCaptainInvites:1,owner,releaseScope:'first-party',action:command.action,scope:inviteScope}
    if(command.action==='list'){
     if(inviteReads===0&&query.has('invite-history'))inviteRows=[{id:activeInvite,token:activeInvite,expiresAt:'2099-12-31T18:00:00Z',revokedAt:null,acceptedCount:3,active:true},{id:'66666666-6666-4666-8666-666666666662',token:'77777777-7777-4777-8777-777777777772',expiresAt:'2000-01-01T18:00:00Z',revokedAt:null,acceptedCount:2,active:true},{id:'66666666-6666-4666-8666-666666666663',token:'77777777-7777-4777-8777-777777777773',expiresAt:'2099-12-31T18:00:00Z',revokedAt:'2026-12-01T18:00:00Z',acceptedCount:1,active:false}]
     inviteReads++;if(failInviteRead)return route.fulfill({status:503,json:{ok:false}})
     return route.fulfill({json:{...receipt,invites:inviteRows,more:false}})
    }
    expect(['create','revoke']).toContain(command.action);inviteWrites.push({action:command.action,id:command.id})
    if(command.action==='create'&&!inviteRows.some(row=>row.id===command.id))inviteRows.unshift({id:command.id,token:command.id,expiresAt:'2099-12-31T18:00:00Z',revokedAt:null,acceptedCount:0,active:true})
    if(command.action==='revoke')inviteRows=inviteRows.map(row=>row.id===command.id?{...row,active:false,revokedAt:'2026-12-15T18:00:00Z'}:row)
    const invite=inviteRows.find(row=>row.id===command.id);if(!invite)return route.fulfill({status:409,json:{ok:false}})
    if(holdInviteWrite){inviteWriteHeld=true;await new Promise<void>(resolve=>{releaseInviteWrite=resolve});inviteWriteHeld=false}
    if(loseInviteReply){loseInviteReply=false;return route.abort('failed')}
    return route.fulfill({json:{...receipt,operationId:command.id,invite}})
   }
   if(url.pathname.endsWith('/chat-management')){
    const selected=url.searchParams.get('room')??request.postDataJSON()?.room
    if(request.method()==='POST'){
     const action=request.postDataJSON();writes.push(action)
     if(action.action==='remove')removed=true
     if(action.action==='restore')removed=false
     if(action.action==='delete'||action.action==='leave')closed=true
     if(lost)return route.abort('failed')
     return route.fulfill({json:{ok:true,releaseScope:'first-party',owner,room:selected,action:action.action,...(action.target?{target:action.target}:{})}})
    }
    reads++
    if(closed)return route.fulfill({status:403,json:{ok:false}})
    if(failedReads>0){failedReads--;return route.fulfill({status:503,json:{ok:false}})}
    const extras=query.has('large-team')?Array.from({length:18},(_,index)=>({id:'60000000-0000-4000-8000-'+String(index+1).padStart(12,'0'),name:index===0?'Zoë Court':index===1?'Andre\u0301 Baseline':'Teammate '+String(index+1).padStart(2,'0'),removed:index>=15,canRemove:!ordinary&&!direct&&index<15,canRestore:!ordinary&&!direct&&index>=15})):[]
    return route.fulfill({json:{ok:true,releaseScope:'first-party',owner,room:selected,details:{room:selected,title:'Friday hits',kind:direct?'direct':selected===group?'group':'team',canDelete:!ordinary&&!direct,canLeave:ordinary&&!direct,canInvite:!ordinary&&!direct,members:[{id:owner,name:'Jordan Lee',removed:false,canRemove:false,canRestore:false},{id:member,name:'Alexandria <Serve> Rivera',removed,canRemove:!ordinary&&!direct&&!removed,canRestore:!ordinary&&!direct&&removed},...extras]}}})
   }
   if(url.pathname==='/api/mobile/coach/messages')return route.fulfill({json:{ok:true,owner,connections:[{id:coach,name:'Coach Rivera',role:'player'}],more:false}})
   if(url.pathname.endsWith('/player-chats')){
    if(request.method()==='POST'){const action=request.postDataJSON();expect(action.action).toBe('read');return route.fulfill({json:{ok:true,owner,releaseScope:'first-party'}})}
    const summary={id:group,title:'Friday hits',group:!direct,unread:false}
    return route.fulfill({json:{ok:true,owner,releaseScope:'first-party',contacts:[{id:member,name:'Alex Rivera'}],rooms:closed?[]:[summary],...(url.searchParams.has('room')?{room:{...summary,manage:!ordinary&&!direct,messages:[],more:false,members:removed?[]:[{id:member,name:'Alex Rivera'}]}}:{})}})
   }
   if(url.pathname.endsWith('/team-rooms'))return route.fulfill({json:{ok:true,releaseScope:'first-party',owner,teams:closed?[]:[scope],room:closed?null:{...scope,id:room,subject:scope.teamName,messages:[],members:[{id:owner,name:'Jordan',roles:['captain']}],nextScheduledMatch:null,activeCardId:'',muted:false,chatReady:true,lastReadAt:'',blockedMembers:[],blockedUserIds:[],canManage:true}}})
   return route.fulfill({json:{ok:true,owner,releaseScope:'first-party',teams:[],coach:{available:true,connections:[]},notifications:[]}})
  }
  if(url.origin!==origin||!url.pathname.startsWith(prefix))return route.abort()
  if(url.pathname.endsWith('app.js'))return route.fulfill({contentType:'text/javascript',body:javascript})
  if(url.pathname.endsWith('style.css'))return route.fulfill({contentType:'text/css',body:stylesheet})
  return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="./style.css"></head><body data-screen="teams"><main id="app"></main><p id="result" role="status"></p><script type="module" src="./app.js"></script></body></html>'})
 })
})

async function bounded(page:Page){
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 const dialog=page.locator('.chat-management-dialog')
 const box=await dialog.boundingBox();expect(box).toBeTruthy()
 expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
 expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 for(const button of await dialog.locator('button:visible').all()){const height=await button.evaluate(el=>el.getBoundingClientRect().height);expect(height).toBeGreaterThanOrEqual(44)}
}

async function managementPathsPhone(page:Page,info:TestInfo,state:string,width:number){
 const dialog=page.locator(state.endsWith('-options')?'dialog.player-chats-dialog':'dialog.chat-management-dialog:not(.player-chats-dialog)')
 for(const size of [16,22]){
  const url=origin+prefix+`phone-${state}-${width}-${size}.css`
  await page.route(url,route=>route.fulfill({contentType:'text/css',body:`:root{font-size:${size}px!important}body{font-family:Arial,sans-serif!important}`}))
  const text=await page.addStyleTag({url})
  try{
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
   expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
   const bounds=await dialog.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.y).toBeGreaterThanOrEqual(0)
   expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
   const controls=dialog.locator(state.endsWith('-options')?'.player-chat-room-actions button,.player-chat-options button,.player-chat-options summary':'[data-management-close],[data-management-invite],[data-management-hide],[data-management-action]')
   for(const control of await controls.all()){
    expect(await control.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
    expect(await control.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await control.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));await expect(control).toBeInViewport({ratio:1})
   }
   if(state.endsWith('-options'))await dialog.locator('.player-chat-content').evaluate(el=>{el.scrollTop=0})
   else await dialog.evaluate(el=>{el.scrollTop=0})
   await page.screenshot({path:info.outputPath(`chat-management-paths-${state}-${width}-${size}.png`)})
  }finally{await text.evaluate(el=>{el.parentNode?.removeChild(el)})}
 }
}

for(const width of [320,390])for(const role of ['owner','member','direct'])test(`native ${role} conversation settings use one membership path at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844})
  await page.goto(origin+prefix+'?mode=player'+(role==='owner'?'&large-team=1':role==='member'?'&member=1':'&direct=1'))
  const roomView=page.locator('dialog.player-chats-dialog'),options=roomView.locator('.player-chat-options'),manage=roomView.getByRole('button',{name:'Manage chat',exact:true})
  await options.locator('summary').click()
  await expect(options.locator('[data-player-hide],[data-player-remove],[data-player-leave]')).toHaveCount(0)
  await expect(options.getByRole('heading',{name:'Message safety',exact:true})).toBeVisible()
  await expect(options.getByRole('button',{name:'Block Alex Rivera',exact:true})).toBeVisible()
  await expect(options.locator('.player-chat-management-hint')).toContainText('Manage chat')
  await managementPathsPhone(page,info,role+'-options',width)
  await manage.click()
  const access=page.getByRole('dialog',{name:'Manage chat',exact:true})
  await expect(access.getByRole('button',{name:'Hide from my chats',exact:true})).toBeVisible()
  await expect(access.locator('[data-management-action=delete]')).toHaveCount(role==='owner'?1:0)
  await expect(access.locator('[data-management-action=leave]')).toHaveCount(role==='member'?1:0)
  if(role==='owner'){
   expect(await access.evaluate(el=>Boolean(el.querySelector('.chat-management-exit')!.compareDocumentPosition(el.querySelector('.chat-management-finder')!)&Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
   await access.getByRole('button',{name:'Delete for everyone',exact:true}).click();expect(writes).toHaveLength(0)
   await access.getByRole('button',{name:'Keep chat unchanged',exact:true}).click()
  }
  await managementPathsPhone(page,info,role+'-management',width)
  await access.getByRole('button',{name:'Close',exact:true}).click();await expect(manage).toBeFocused()
  expect(writes).toHaveLength(0)
})

test('native reviewed member changes return to Manage chat after the conversation refresh',async({page})=>{
 await page.goto(origin+prefix+'?mode=player')
 const roomView=page.locator('dialog.player-chats-dialog'),manage=roomView.getByRole('button',{name:'Manage chat',exact:true})
 await manage.click();const access=page.getByRole('dialog',{name:'Manage chat',exact:true})
 await access.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true}).click();expect(writes).toHaveLength(0)
 await access.getByRole('button',{name:'Remove member',exact:true}).click()
 await expect(access.getByRole('button',{name:'Add back Alexandria <Serve> Rivera',exact:true})).toBeVisible()
 await access.getByRole('button',{name:'Close',exact:true}).click();await expect(manage).toBeFocused()
 await roomView.locator('.player-chat-options>summary').click()
 await expect(roomView.getByRole('list',{name:'Chat members'}).getByRole('listitem')).toHaveCount(0)
 expect(writes).toEqual([{action:'remove',room:group,target:member}])
})

test('browser conversation settings retain their existing group controls',async({page})=>{
 await page.goto(origin+prefix+'?mode=player&browser=1')
 const options=page.locator('.player-chat-options');await options.locator('summary').click()
 await expect(options.getByRole('button',{name:'Hide from my chats',exact:true})).toBeVisible()
 await expect(options.getByRole('button',{name:'Remove Alex Rivera',exact:true})).toBeVisible()
 await expect(options.getByRole('button',{name:'Delete group',exact:true})).toBeVisible()
 expect(writes).toHaveLength(0)
})

for(const width of [320,390])test(`owner member controls and explicit delete confirmation at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844});await page.goto(origin+prefix+'?mode=manage')
 await expect(page.getByRole('button',{name:'Invite members',exact:true})).toBeVisible()
 await expect(page.getByRole('searchbox',{name:'Find a member'})).toHaveCount(0)
 await page.screenshot({path:info.outputPath(`chat-experience-owner-management-${width}-default.png`),fullPage:true})
 await page.addStyleTag({content:'html {font-size:20px} body {font-family:Arial,sans-serif}'})
 await bounded(page);await page.screenshot({path:info.outputPath('chat-experience-owner-management.png'),fullPage:true})
 await page.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true}).click()
 expect(writes).toHaveLength(0)
 await page.getByRole('button',{name:'Keep chat unchanged'}).click();expect(writes).toHaveLength(0)
 await page.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true}).click()
 await page.getByRole('button',{name:'Remove member',exact:true}).click()
 await expect(page.getByRole('button',{name:'Add back Alexandria <Serve> Rivera',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Add back Alexandria <Serve> Rivera',exact:true}).click()
 await page.getByRole('button',{name:'Add member back',exact:true}).click()
 await expect(page.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true})).toBeVisible()
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 expect(writes.map(row=>row.action)).toEqual(['remove','restore'])
 await expect(page.locator('.chat-management-confirm')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
 await expect(page.locator('.chat-management-confirm')).toHaveCSS('border-top-width','0px')
 await bounded(page);await page.screenshot({path:info.outputPath('chat-experience-confirm-delete.png'),fullPage:true})
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await expect(page.locator('#result')).toHaveText('deleted')
 expect(writes).toEqual([{action:'remove',room,target:member},{action:'restore',room,target:member},{action:'delete',room}])
})

test('members can leave, direct conversations have personal hide only, and stale accounts cannot write',async({page})=>{
 await page.goto(origin+prefix+'?mode=manage&member=1')
 await expect(page.getByRole('button',{name:'Leave chat',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Delete for everyone',exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'Leave chat',exact:true}).click();expect(writes).toHaveLength(0)
 await page.getByRole('button',{name:'Leave chat',exact:true}).click();await expect(page.locator('#result')).toHaveText('left')
 await page.goto(origin+prefix+'?mode=manage&direct=1');closed=false;await page.reload()
 await expect(page.getByRole('button',{name:'Hide from my chats',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Delete for everyone',exact:true})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Leave chat',exact:true})).toHaveCount(0)
 closed=false;await page.goto(origin+prefix+'?mode=manage')
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await page.evaluate(()=>{(window as unknown as {fixture:{switchAccount:()=>void}}).fixture.switchAccount()})
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await expect(page.getByRole('alert')).toContainText('Refresh chat access')
 expect(writes.map(row=>row.action)).toEqual(['leave'])
})

test('a lost deletion response requires an access refresh and never automatically retries',async({page})=>{
 await page.goto(origin+prefix+'?mode=manage')
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click();lost=true
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await expect(page.getByRole('alert')).toContainText('may already be saved')
 await expect(page.getByRole('button',{name:'Delete for everyone',exact:true})).toHaveCount(0)
 expect(writes).toHaveLength(1)
 await page.getByRole('button',{name:'Refresh chat access',exact:true}).click()
 await expect(page.locator('#result')).toHaveText('access');expect(writes).toHaveLength(1);expect(reads).toBe(2)
})

test('Hide and Restore work across teams, groups and coaching, preserve pins, and survive reload',async({page},info)=>{
 await page.setViewportSize({width:320,height:568});await page.goto(origin+prefix)
 await expect(page.getByRole('button',{name:'Chat options for Coach Rivera',exact:true})).toBeVisible()
 for(const title of ['Baseline Aces','Friday hits','Coach Rivera']){
  await page.getByRole('button',{name:'Chat options for '+title,exact:true}).click()
  await page.getByRole('button',{name:'Hide from my chats',exact:true}).click()
  await expect(page.getByRole('button',{name:'Chat options for '+title,exact:true})).toHaveCount(0)
 }
 await page.reload();await page.getByRole('button',{name:'Hidden chats',exact:true}).click()
 for(const title of ['Baseline Aces','Friday hits','Coach Rivera'])await expect(page.getByRole('button',{name:'Restore '+title+' to chats',exact:true})).toBeVisible()
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:info.outputPath('chat-experience-hidden-inbox.png'),fullPage:true})
 await page.getByRole('button',{name:'Restore Friday hits to chats',exact:true}).click()
 await page.getByRole('button',{name:'Restore to chats',exact:true}).click()
 await page.getByRole('button',{name:'Back to chats',exact:true}).click()
 await page.getByRole('button',{name:'Pin Friday hits',exact:true}).click()
 await page.getByRole('button',{name:'Chat options for Friday hits',exact:true}).click()
 await page.getByRole('button',{name:'Hide from my chats',exact:true}).click()
 await page.getByRole('button',{name:'Hidden chats',exact:true}).click()
 await page.getByRole('button',{name:'Restore Friday hits to chats',exact:true}).click();await page.getByRole('button',{name:'Restore to chats',exact:true}).click()
 await page.getByRole('button',{name:'Back to chats',exact:true}).click()
 await expect(page.locator('[data-chats-pinned]').getByRole('button',{name:'Unpin Friday hits',exact:true})).toBeVisible()
 expect(writes).toHaveLength(0)
})

test('the real team tools expose Manage chat and confirmed deletion returns to the inbox',async({page})=>{
 await page.goto(origin+prefix+'?mode=team');await page.locator('summary[aria-label="Team tools"]').click()
 await page.locator('#chat-manage-members').click()
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await page.getByRole('button',{name:'Delete for everyone',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Chats',exact:true})).toBeVisible()
 await expect(page.locator('.chat-management-dialog')).toHaveCount(0)
 expect(writes).toEqual([{action:'delete',room}])
})

test('the real player group exposes Manage chat and leaving returns without the old conversation',async({page})=>{
 await page.goto(origin+prefix+'?mode=player&member=1')
 await page.getByRole('button',{name:'Manage chat',exact:true}).click()
 await page.getByRole('button',{name:'Leave chat',exact:true}).click()
 await page.getByRole('button',{name:'Leave chat',exact:true}).click()
 await expect(page.locator('.chat-management-dialog:not(.player-chats-dialog)')).toHaveCount(0)
 await expect(page.getByRole('dialog',{name:'Players & groups',exact:true})).toBeVisible()
 await expect(page.locator('[data-management-close]')).toHaveCount(0)
 await expect(page.locator('[data-player-management]')).toHaveCount(0)
 expect(writes).toEqual([{action:'leave',room:group}])
})

for(const width of [320,390])test(`member finder preserves names, filters and focus through reviewed changes at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844});await page.goto(origin+prefix+'?mode=manage&large-team=1')
 const finder=page.getByRole('region',{name:'Chat members'}),search=finder.getByRole('searchbox',{name:'Find a member'})
 await expect(finder).toHaveCSS('background-color','rgba(0, 0, 0, 0)');await expect(finder).toHaveCSS('border-top-width','0px');await expect(finder).toHaveCSS('box-shadow','none')
 await expect(finder.getByRole('button',{name:'In chat 17',exact:true})).toBeVisible()
 await search.fill('zoe');await expect(finder.locator('[data-management-member-row]')).toHaveCount(1)
 await expect(finder.locator('.chat-management-person>strong').filter({hasText:/^Zoë Court$/})).toBeVisible();await expect(search).toBeFocused()
 await finder.getByRole('button',{name:'Removed 3',exact:true}).click()
 await expect(finder.locator('[data-management-member-empty]')).toContainText('No members match')
 await search.fill('baseline andre');await finder.getByRole('button',{name:'In chat 17',exact:true}).click()
 await expect(finder.locator('.chat-management-person>strong').filter({hasText:'Andre\u0301 Baseline'})).toBeVisible()
 await finder.getByRole('button',{name:'Clear filters',exact:true}).click()
 await expect(search).toHaveValue('');await expect(search).toBeFocused()
 await expect(finder.locator('[data-management-member-row]')).toHaveCount(20)
 expect(reads).toBe(1);expect(writes).toHaveLength(0)
 await search.fill('Alexandria <Serve>');await finder.getByRole('button',{name:'In chat 17',exact:true}).click()
 const remove=finder.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true})
 await remove.click();await page.getByRole('button',{name:'Keep chat unchanged',exact:true}).click()
 await expect(search).toHaveValue('Alexandria <Serve>');await expect(remove).toBeFocused();expect(writes).toHaveLength(0)
 await page.screenshot({path:info.outputPath(`chat-experience-member-finder-${width}-default.png`),fullPage:true})
 await page.addStyleTag({content:'html{font-size:22px}body{font-family:Arial,sans-serif}'})
 await remove.scrollIntoViewIfNeeded()
 await expect(remove).toBeInViewport({ratio:1})
 for(const filter of await finder.locator('[data-member-filter]').all())expect(await filter.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await bounded(page);await page.screenshot({path:info.outputPath(`chat-experience-member-finder-${width}.png`),fullPage:true})
 await remove.click();await page.getByRole('button',{name:'Remove member',exact:true}).click()
 await expect(page.locator('[data-management-notice]')).toHaveText('Alexandria <Serve> Rivera removed from chat.')
 await expect(search).toHaveValue('Alexandria <Serve>')
 await expect(finder.getByRole('button',{name:'In chat 16',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(finder.locator('[data-management-member-status]')).toBeFocused()
 await expect(finder.locator('[data-management-member-row]')).toHaveCount(0)
 await finder.getByRole('button',{name:'Removed 4',exact:true}).click()
 await finder.getByRole('button',{name:'Add back Alexandria <Serve> Rivera',exact:true}).click()
 await page.getByRole('button',{name:'Add member back',exact:true}).click()
 await expect(finder.getByRole('button',{name:'Removed 3',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(finder.locator('[data-management-member-row]')).toHaveCount(0)
 await expect(page.locator('[data-management-notice]')).toHaveText('Alexandria <Serve> Rivera added back to chat.')
 await search.fill('Teammate');await finder.getByRole('button',{name:'Refresh members',exact:true}).click()
 await expect(search).toBeEnabled();await expect(search).toHaveValue('Teammate')
 await expect(finder.getByRole('button',{name:'Refresh members',exact:true})).toBeFocused()
 await expect(finder.getByRole('button',{name:'Removed 3',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(finder.locator('[data-management-member-row]')).toHaveCount(3)
 await bounded(page)
 expect(reads).toBe(4);expect(writes).toEqual([{action:'remove',room,target:member},{action:'restore',room,target:member}])
})

test('lost member changes retain finder context and require a read before another write',async({page})=>{
 await page.goto(origin+prefix+'?mode=manage&large-team=1')
 const finder=page.getByRole('region',{name:'Chat members'}),search=finder.getByRole('searchbox',{name:'Find a member'})
 await search.fill('Alexandria');await finder.getByRole('button',{name:'In chat 17',exact:true}).click()
 await finder.getByRole('button',{name:'Remove Alexandria <Serve> Rivera',exact:true}).click();lost=true
 await page.getByRole('button',{name:'Remove member',exact:true}).click()
 await expect(page.getByRole('alert')).toContainText('may already be saved')
 expect(reads).toBe(1);expect(writes).toHaveLength(1)
 await expect(page.getByRole('button',{name:'Remove member',exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'Refresh chat access',exact:true}).click()
 await expect(search).toHaveValue('Alexandria');await expect(search).toBeEnabled()
 await expect(finder.getByRole('button',{name:'In chat 16',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(finder.locator('[data-management-member-row]')).toHaveCount(0)
 await finder.getByRole('button',{name:'Removed 4',exact:true}).click()
 await expect(finder.getByRole('button',{name:'Add back Alexandria <Serve> Rivera',exact:true})).toBeVisible()
 expect(reads).toBe(2);expect(writes).toEqual([{action:'remove',room,target:member}])
})

test('failed member refresh hides stale actions and restores the finder only after a successful read',async({page})=>{
 await page.goto(origin+prefix+'?mode=manage&large-team=1')
 const finder=page.getByRole('region',{name:'Chat members'}),search=finder.getByRole('searchbox',{name:'Find a member'})
 await search.fill('zoe');await finder.getByRole('button',{name:'In chat 17',exact:true}).click();failedReads=1
 await finder.getByRole('button',{name:'Refresh members',exact:true}).click()
 await expect(page.getByRole('alert')).toContainText('could not be checked')
 await expect(finder).toHaveCount(0);await expect(page.locator('[data-management-member]')).toHaveCount(0)
 expect(reads).toBe(2);expect(writes).toHaveLength(0)
 await page.getByRole('button',{name:'Refresh members',exact:true}).click()
 await expect(search).toHaveValue('zoe');await expect(search).toBeEnabled()
 await expect(finder.getByRole('button',{name:'In chat 17',exact:true})).toHaveAttribute('aria-pressed','true')
 await expect(finder.locator('.chat-management-person>strong').filter({hasText:/^Zoë Court$/})).toBeVisible()
 expect(reads).toBe(3);expect(writes).toHaveLength(0)
})

async function boundedInvites(page:Page){
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 const box=await dialog.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width)
 expect(box!.y).toBeGreaterThanOrEqual(0);expect(box!.y+box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
 for(const button of await dialog.locator('button:visible').all())expect(await button.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
}
const deliveries=(page:Page)=>page.evaluate(()=>{const state=(window as unknown as {fixture:{copied?:string[];shared?:string[]}}).fixture;return {copied:state.copied??[],shared:state.shared??[]}})

for(const width of [320,390])test(`captain invite sheet separates link states and preserves reviewed actions at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844});await page.goto(origin+prefix+'?mode=invites&invite-history=1&long-team=1')
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 await expect(dialog.locator('.captain-invite-list h3')).toHaveText('Active links 1')
 await dialog.getByText('Past links (2)',{exact:true}).click()
 await expect(dialog.locator('.captain-invite-history')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
 await dialog.locator('[data-captain-invite="1"]').click()
 await expect(dialog.getByRole('heading',{name:'Expired invite',exact:true})).toBeVisible()
 await expect(dialog.getByRole('button',{name:'Copy link',exact:true})).toHaveCount(0)
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 await expect(dialog.locator('[data-captain-invite="1"]')).toBeFocused()
 await dialog.locator(`[data-invite-id="${activeInvite}"]`).click()
 await expect(dialog.getByRole('heading',{name:'Invite ready',exact:true})).toBeVisible()
 await expect(dialog.locator('.captain-invite-detail')).toHaveCSS('border-top-width','0px')
 await expect(dialog.locator('.captain-invite-detail')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
 await page.screenshot({path:info.outputPath(`chat-experience-captain-invite-${width}-default.png`),fullPage:true})
 await page.addStyleTag({content:'html{font-size:22px}body{font-family:Arial,sans-serif}'})
 const share=dialog.getByRole('button',{name:'Share invite',exact:true})
 const facts=await dialog.locator('.captain-invite-facts dd').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().y));expect(facts[0]).toBeCloseTo(facts[1],0)
 await share.scrollIntoViewIfNeeded();await expect(share).toBeInViewport({ratio:1});await boundedInvites(page)
 await page.screenshot({path:info.outputPath(`chat-experience-captain-invite-${width}.png`),fullPage:true})
 await dialog.getByRole('button',{name:'Review revocation',exact:true}).click()
 await expect(dialog.locator('.captain-invite-review')).toContainText('3 joins recorded')
 await expect(dialog.getByRole('button',{name:'Share invite',exact:true})).toHaveCount(0)
 expect(inviteWrites).toHaveLength(0)
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(dialog.getByRole('button',{name:'Review revocation',exact:true})).toBeFocused()
 await dialog.getByRole('button',{name:'Review revocation',exact:true}).click()
 await dialog.getByRole('button',{name:'Revoke this link',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Revoked invite',exact:true})).toBeVisible()
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 await expect(dialog.locator(`[data-invite-id="${activeInvite}"]`)).toBeFocused()
 await expect(dialog.locator('.captain-invite-list h3')).toHaveText('Active links 0')
 expect(inviteReads).toBe(1)
 await dialog.getByRole('button',{name:'Review new invite',exact:true}).click()
 await expect(dialog).toContainText('Nothing is sent until you choose to share it.')
 await dialog.getByRole('button',{name:'Create invite',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Invite ready',exact:true})).toBeVisible()
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click()
 await expect(dialog.getByRole('status')).toHaveText('Invite link copied.')
 await dialog.getByRole('button',{name:'Share invite',exact:true}).click()
 await expect(dialog.getByRole('status')).toContainText('Share sheet closed.')
 const delivered=await deliveries(page),created=inviteWrites.find(row=>row.action==='create')!
 expect(delivered).toEqual({copied:['https://www.tenaceiq.com/team-room/join?token='+created.id],shared:['https://www.tenaceiq.com/team-room/join?token='+created.id]})
 expect(inviteReads).toBe(3);expect(inviteWrites).toEqual([{action:'revoke',id:activeInvite},{action:'create',id:created.id}])
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click();await expect(dialog.locator(`[data-invite-id="${created.id}"]`)).toBeFocused()
 await boundedInvites(page)
})

test('captain sharing rejects expired and revoked links and removes unconfirmed actions after failed reads',async({page})=>{
 await page.goto(origin+prefix+'?mode=invites&invite-history=1')
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 await dialog.locator(`[data-invite-id="${activeInvite}"]`).click()
 await page.clock.setFixedTime('2100-01-01T00:00:00Z')
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Expired invite',exact:true})).toBeVisible()
 expect(inviteReads).toBe(1);expect(await deliveries(page)).toEqual({copied:[],shared:[]})
 await page.clock.setFixedTime(new Date())
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 await dialog.locator(`[data-invite-id="${activeInvite}"]`).click()
 inviteRows[0]={...inviteRows[0],active:false,revokedAt:'2026-12-15T18:00:00Z'}
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Revoked invite',exact:true})).toBeVisible()
 await expect(dialog.getByRole('button',{name:'Share invite',exact:true})).toHaveCount(0)
 expect(await deliveries(page)).toEqual({copied:[],shared:[]});expect(inviteWrites).toHaveLength(0)
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 inviteRows[0]={...inviteRows[0],active:true,revokedAt:null};failInviteRead=true
 await dialog.getByRole('button',{name:'Refresh your links',exact:true}).click()
 await expect(dialog.getByRole('alert')).toContainText('could not be confirmed')
 await expect(dialog.getByRole('button',{name:'Review new invite',exact:true})).toHaveCount(0)
 await expect(dialog.locator('[data-captain-invite]')).toHaveCount(0)
 failInviteRead=false;await dialog.getByRole('button',{name:'Refresh your links',exact:true}).click()
 await dialog.locator(`[data-invite-id="${activeInvite}"]`).click();failInviteRead=true
 await dialog.getByRole('button',{name:'Share invite',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Check invite status',exact:true})).toBeVisible()
 await expect(dialog.getByRole('button',{name:'Share invite',exact:true})).toHaveCount(0)
 await expect(dialog.getByLabel('Team invite link')).toHaveCount(0)
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 await expect(dialog.locator('[data-captain-invite]')).toHaveCount(0)
 expect(await deliveries(page)).toEqual({copied:[],shared:[]});expect(inviteReads).toBe(5);expect(inviteWrites).toHaveLength(0)
})

test('captain invite recovery retries only the same saved creation identity',async({page})=>{
 await page.goto(origin+prefix+'?mode=invites')
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 await dialog.getByRole('button',{name:'Review new invite',exact:true}).click();loseInviteReply=true
 await dialog.getByRole('button',{name:'Create invite',exact:true}).click()
 await expect(dialog.getByRole('button',{name:'Retry same create',exact:true})).toBeEnabled()
 expect(inviteWrites).toHaveLength(1);expect(inviteReads).toBe(1)
 await expect(dialog.getByRole('button',{name:'Share invite',exact:true})).toHaveCount(0)
 await dialog.getByRole('button',{name:'Retry same create',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'Invite ready',exact:true})).toBeVisible()
 expect(inviteWrites).toHaveLength(2);expect(inviteWrites[0]).toEqual(inviteWrites[1]);expect(inviteRows).toHaveLength(1)
 await dialog.getByRole('button',{name:'All invite links',exact:true}).click()
 await expect(dialog.locator('[data-captain-invite]')).toHaveCount(1)
 expect(inviteReads).toBe(1);expect(await deliveries(page)).toEqual({copied:[],shared:[]})
})

test('captain invite writes keep the sheet open until the receipt arrives',async({page})=>{
 await page.goto(origin+prefix+'?mode=invites')
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 await dialog.getByRole('button',{name:'Review new invite',exact:true}).click();holdInviteWrite=true
 await dialog.getByRole('button',{name:'Create invite',exact:true}).click()
 try{await expect.poll(()=>inviteWriteHeld).toBe(true);await expect(dialog.locator('#captain-invite-close')).toBeDisabled();await page.keyboard.press('Escape');await expect(dialog).toBeVisible()}
 finally{releaseInviteWrite()}
 await expect(dialog.getByRole('heading',{name:'Invite ready',exact:true})).toBeVisible()
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(page.locator('#result')).toHaveText('closed')
 expect(inviteWrites).toHaveLength(1)
})

test('captain clipboard failure keeps the verified link, while an account change blocks delivery',async({page})=>{
 await page.goto(origin+prefix+'?mode=invites&invite-history=1')
 const dialog=page.getByRole('dialog',{name:'Captain team invites',exact:true})
 await dialog.locator(`[data-invite-id="${activeInvite}"]`).click()
 await page.evaluate(()=>{(window as unknown as {fixture:{shareUnavailable:boolean}}).fixture.shareUnavailable=true})
 await dialog.getByRole('button',{name:'Share invite',exact:true}).click()
 await expect(dialog.getByRole('status')).toContainText('copy the invite link')
 await page.evaluate(()=>{(window as unknown as {fixture:{shareUnavailable:boolean}}).fixture.shareUnavailable=false})
 await page.evaluate(()=>{(window as unknown as {fixture:{clipboardFail:boolean}}).fixture.clipboardFail=true})
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click()
 await expect(dialog.getByRole('alert')).toContainText('Select the link')
 await expect(dialog.getByLabel('Team invite link')).toBeVisible()
 await page.evaluate(()=>{(window as unknown as {fixture:{clipboardFail:boolean}}).fixture.clipboardFail=false})
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click();await expect(dialog.getByRole('status')).toHaveText('Invite link copied.')
 await page.evaluate(()=>{(window as unknown as {fixture:{switchAccount:()=>void}}).fixture.switchAccount()})
 await dialog.getByRole('button',{name:'Copy link',exact:true}).click()
 await expect(dialog.getByRole('alert')).toContainText('Sign in again')
 await expect(dialog.getByLabel('Team invite link')).toHaveCount(0)
 expect(await deliveries(page)).toEqual({copied:['https://www.tenaceiq.com/team-room/join?token='+activeInvite],shared:[]})
 expect(inviteReads).toBe(4);expect(inviteWrites).toHaveLength(0)
})

async function boundedIconPicker(page:Page){
 const dialog=page.locator('.chat-preset-dialog')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 const box=await dialog.boundingBox();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.y).toBeGreaterThanOrEqual(0)
 expect(box!.x+box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);expect(box!.y+box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
 for(const target of await dialog.locator('button:visible,.chat-preset-options label').all())expect(await target.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 const saveBox=await dialog.locator('button[type=submit]').boundingBox()
 for(const option of await dialog.locator('.chat-preset-options label').all()){
  const optionBox=await option.boundingBox()
  expect(await option.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  expect(Math.max(0,Math.min(saveBox!.y+saveBox!.height,optionBox!.y+optionBox!.height)-Math.max(saveBox!.y,optionBox!.y))).toBeLessThanOrEqual(1)
 }
}
const iconActivity=(page:Page)=>page.evaluate(()=>{const state=(window as unknown as {fixture:{iconSaves:unknown[];iconClosed:boolean[]}}).fixture;return {saves:state.iconSaves,closed:state.iconClosed}})

for(const width of [320,390])test(`chat icon preview stays local until Save and preserves phone controls at ${width}px`,async({page},info)=>{
 const kind=width===320?'Group':'Team'
 await page.setViewportSize({width,height:width===320?568:844});await page.goto(origin+prefix+`?mode=icons&preset=1&long-team=1&kind=${kind}`)
 const edit=page.getByRole('button',{name:'Edit icon',exact:true});await edit.click()
 const dialog=page.getByRole('dialog',{name:kind+' chat icon',exact:true}),save=dialog.getByRole('button',{name:'Save '+kind.toLowerCase()+' icon',exact:true})
 await expect(save).toBeDisabled();await expect(dialog.getByRole('radio')).toHaveCount(7);await expect(dialog.locator('input[type=file]')).toHaveCount(0)
 await dialog.getByRole('radio',{name:'Doubles',exact:true}).check()
 await expect(dialog.locator('[data-icon-preview] [data-chat-preset=doubles]')).toBeVisible();await expect(dialog.locator('[data-icon-description]')).toHaveText('Doubles · Preview')
 expect((await iconActivity(page)).saves).toEqual([])
 await dialog.getByRole('radio',{name:'Rally',exact:true}).check();await expect(save).toBeDisabled();await expect(dialog.locator('[role=status]')).toBeEmpty()
 await dialog.getByRole('radio',{name:'Champion',exact:true}).check();await boundedIconPicker(page)
 await page.screenshot({path:info.outputPath(`chat-experience-icon-picker-${width}-default.png`),fullPage:true})
 await page.addStyleTag({content:'html{font-size:22px}body{font-family:Arial,sans-serif}'})
 await save.scrollIntoViewIfNeeded();await expect(save).toBeInViewport({ratio:1});await boundedIconPicker(page)
 await page.screenshot({path:info.outputPath(`chat-experience-icon-picker-${width}-large.png`),fullPage:true})
 await save.click();await expect(dialog).toHaveCount(0);await expect(edit).toBeFocused()
 expect(await iconActivity(page)).toEqual({saves:['champion'],closed:[true]})
 await edit.click();await expect(dialog.getByRole('radio',{name:'Champion',exact:true})).toBeChecked()
 await dialog.getByRole('radio',{name:'Initials',exact:true}).check();await save.click()
 expect(await iconActivity(page)).toEqual({saves:['champion',null],closed:[true,true]})
 await edit.click();await expect(dialog.getByRole('radio',{name:'Initials',exact:true})).toBeChecked();await expect(save).toBeDisabled()
 await page.keyboard.press('Escape');await expect(edit).toBeFocused()
 expect(await iconActivity(page)).toEqual({saves:['champion',null],closed:[true,true,false]})
})

test('chat icon failures keep the preview and in-flight saves block dismissal without late callbacks',async({page})=>{
 await page.goto(origin+prefix+'?mode=icons&preset=1&kind=Channel');const edit=page.getByRole('button',{name:'Edit icon',exact:true});await edit.click()
 const dialog=page.getByRole('dialog',{name:'Chat icon',exact:true}),save=dialog.getByRole('button',{name:'Save channel icon',exact:true})
 await dialog.getByRole('radio',{name:'Doubles',exact:true}).check()
 await page.evaluate(()=>{(window as unknown as {fixture:{failIcon:boolean}}).fixture.failIcon=true});await save.click()
 await expect(dialog.getByRole('alert')).toContainText('could not be saved');await expect(save).toBeEnabled()
 await expect(dialog.getByRole('radio',{name:'Doubles',exact:true})).toBeChecked();await expect(dialog.locator('[data-icon-description]')).toHaveText('Doubles · Preview')
 await dialog.getByRole('radio',{name:'Champion',exact:true}).check()
 await page.evaluate(()=>{const state=(window as unknown as {fixture:{failIcon:boolean;holdIcon:boolean}}).fixture;state.failIcon=false;state.holdIcon=true});await save.click()
 await expect(dialog.getByRole('button',{name:'Close channel icon editor',exact:true})).toBeDisabled();await expect(dialog.getByRole('radio',{name:'Champion',exact:true})).toBeDisabled()
 await page.keyboard.press('Escape');await expect(dialog).toBeVisible()
 await page.evaluate(()=>{(window as unknown as {fixture:{releaseIcon:()=>void}}).fixture.releaseIcon()});await expect(dialog).toHaveCount(0)
 expect(await iconActivity(page)).toEqual({saves:['doubles','champion'],closed:[true]})
 await edit.click();await dialog.getByRole('radio',{name:'Doubles',exact:true}).check();await save.click();await expect(dialog.getByRole('status')).toHaveText('Saving icon…')
 await page.evaluate(()=>{const state=(window as unknown as {fixture:{invalidate:()=>void;releaseIcon:()=>void}}).fixture;state.invalidate();state.releaseIcon()})
 await expect(dialog).toHaveCount(0);await expect(page.locator('#result')).toBeEmpty();expect((await iconActivity(page)).closed).toEqual([true])
})
