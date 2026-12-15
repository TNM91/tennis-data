import {test,expect,type Page} from '@playwright/test'
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import path from 'node:path'

test.describe.configure({retries:0,timeout:20000})
const origin='http://127.0.0.1:4261',prefix='/__chat-management/'
const owner='11111111-1111-4111-8111-111111111111',member='22222222-2222-4222-8222-222222222222'
const room='33333333-3333-4333-8333-333333333333',group='44444444-4444-4444-8444-444444444444',coach='55555555-5555-4555-8555-555555555555'
const scope={teamName:'Baseline Aces',leagueName:'Private team '+room,flight:'4.5'}
let javascript='',stylesheet=''
let writes:Record<string,unknown>[],removed:boolean,closed:boolean,lost:boolean,reads:number

test.beforeAll(async()=>{
 const bundled=await build({stdin:{resolveDir:process.cwd(),sourcefile:'chat-management-fixture.ts',loader:'ts',contents:`
 import {showTeamRoom} from './mobile/src/team-room-view';
 import {openPlayerChats} from './mobile/src/player-chats-view';
 import {openChatManagement} from './mobile/src/chat-management';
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
 else if(query.get('mode')==='player')view=openPlayerChats(client,owner,current,()=>result('closed'),{room:group,preferences});
 else if(query.get('mode')==='manage')view=openChatManagement(client,owner,room,current,{hide:()=>preferences.hide('chat:'+room),invite:()=>result('invite'),closed:result});
 else{
  host.innerHTML=chatsInboxHtml({teams:[scope],room:null} as any);
  coachInbox=createCoachChatsInbox(client,owner,current,()=>null,()=>{},()=>organizer?.refreshCoach());coachInbox.mount(host.querySelector('[data-coach-chats]')!);
  organizer=mountChatInboxOrder(host,[scope],preferences,async()=>[{id:group,title:'Friday hits',group:true,unread:false}],()=>result('player'),()=>result('team'),{query:'',unreadOnly:false},{snapshot:()=>coachInbox.searchSnapshot(),open:()=>result('coach'),setPins:(keys,toggle)=>coachInbox.setPins(keys,toggle),setHidden:(keys,hide)=>coachInbox.setHidden(keys,hide)},async()=>{});
  organizer.updateUnread({owner,teams:[],coach:{available:true,connections:[]}} as any);
 }
 Object.assign((window as any).fixture,{invalidate:()=>{active=false;view?.dispose();organizer?.dispose();coachInbox?.dispose()},switchAccount:()=>{account=${JSON.stringify(member)}},back:()=>view?.back?.()});
 `},define:{TIQ_FIRST_PARTY_BUILD:'true',TIQ_TOURNAMENT_PRACTICE:'false'},bundle:true,minify:true,platform:'browser',format:'esm',outfile:'fixture.js',write:false,jsx:'automatic',loader:{'.module.css':'local-css'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},plugins:[{name:'fixture-live-only',setup(builder){
 builder.onResolve({filter:/^\.\/team-chat-live$/},()=>({path:'fixture-live',namespace:'fixture'}))
 builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'ts',contents:'export function watchTeamChat(){return {isForeground:()=>true,retry:()=>{},dispose:()=>{}}}'}))
 }}]})
 javascript=bundled.outputFiles.find(file=>file.path.endsWith('.js'))!.text
 stylesheet=(await Promise.all(['style.css','website-ui.css','app.css','website-parity.css','app-atmosphere.css','premium-surfaces.css'].map(file=>readFile('mobile/bundled/'+file,'utf8')))).join('\n')
})

test.beforeEach(async({page})=>{
 writes=[];removed=false;closed=false;lost=false;reads=0
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(url.origin==='https://www.tenaceiq.com'&&url.pathname.startsWith('/api/')){
   expect(request.headers().authorization).toBe('Bearer fixture-token')
   const query=new URL(page.url()).searchParams,ordinary=query.has('member'),direct=query.has('direct')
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
    return route.fulfill({json:{ok:true,releaseScope:'first-party',owner,room:selected,details:{room:selected,title:'Friday hits',kind:direct?'direct':selected===group?'group':'team',canDelete:!ordinary&&!direct,canLeave:ordinary&&!direct,canInvite:!ordinary&&!direct,members:[{id:owner,name:'Jordan Lee',removed:false,canRemove:false,canRestore:false},{id:member,name:'Alexandria <Serve> Rivera',removed,canRemove:!ordinary&&!direct&&!removed,canRestore:!ordinary&&!direct&&removed}]}}})
   }
   if(url.pathname==='/api/mobile/coach/messages')return route.fulfill({json:{ok:true,owner,connections:[{id:coach,name:'Coach Rivera',role:'player'}],more:false}})
   if(url.pathname.endsWith('/player-chats')){
    if(request.method()==='POST'){const action=request.postDataJSON();expect(action.action).toBe('read');return route.fulfill({json:{ok:true,owner,releaseScope:'first-party'}})}
    const summary={id:group,title:'Friday hits',group:true,unread:false}
    return route.fulfill({json:{ok:true,owner,releaseScope:'first-party',contacts:[{id:member,name:'Alex Rivera'}],rooms:closed?[]:[summary],...(url.searchParams.has('room')?{room:{...summary,manage:!ordinary,messages:[],more:false,members:[{id:member,name:'Alex Rivera'}]}}:{})}})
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
 for(const button of await dialog.locator('button').all()){const height=await button.evaluate(el=>el.getBoundingClientRect().height);expect(height).toBeGreaterThanOrEqual(44)}
}

for(const width of [320,390])test(`owner member controls and explicit delete confirmation at ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:width===320?568:844});await page.goto(origin+prefix+'?mode=manage')
 await expect(page.getByRole('button',{name:'Invite members',exact:true})).toBeVisible()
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
 await expect(page.locator('.chat-management-dialog')).toHaveCount(0)
 await expect(page.locator('[data-player-management]')).toHaveCount(0)
 expect(writes).toEqual([{action:'leave',room:group}])
})
