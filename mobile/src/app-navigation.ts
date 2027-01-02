import websiteUi from '../generated/website-ui.json'
import {nativeActionIcon} from './native-action-icons'
import {html} from './match-details'
import {APP_STORY} from '../../lib/product-story'
import {rememberCoachLane} from './coach-shortcut'
import {firstPartyBuild} from './build-scope'
import './compete-finder.css'
import {bindMoreShortcuts,moreShortcutsHtml} from './more-tools'
import './more-tools.css'
import {bindTabSearch} from './tab-search'

export type AppScreen='lab'|'explore'|'following'|'matchup'|'teams'|'compete'|'more'|'coach'
export type AppDestination=AppScreen|'schools'|'leagues'|'browse-leagues'|'tournaments'|'tournament-entries'|'tournament-desk'|'league-office'|'league-draft'|'imports'|'account'|'training'|'training-inbox'|'training-progress'|'coach-workspace'|'coach-connection'|'coach-tactics'|'coach-lessons'|'coach-calendar'|'coach-weeks'|'coach-proof'|'coach-video'|'coach-messages'|'coach-dates'|'updates'|'calendar'|'competition-calendar'
declare global {const TIQ_SCHOOLS_PILOT:boolean}
declare global {const TIQ_SCHOOLS_DEMO:boolean}
export type AppHub='compete'|'more'|'coach'
export const mainTabs=[{screen:'lab',label:'My Lab'},{screen:'explore',label:'Explore'},{screen:'teams',label:'Chats'},{screen:'compete',label:'Compete'},{screen:'more',label:'More'}] as const
export function currentTab(screen:AppScreen){return screen==='following'||screen==='matchup'||screen==='coach'?'more':screen}
export function navigationHtml(){
 return mainTabs.map(({screen,label})=>{
  const badge=screen==='teams'?'<span class="chat-unread-badge" data-chat-badge hidden></span>':''
  const glyph=nativeActionIcon(`tab-${screen}` as const)
  return `<button type="button" data-screen="${screen}"><span class="nav-tab-icon" aria-hidden="true">${glyph}${badge}</span><span>${label}</span></button>`
 }).join('')
}
type Tool={destination:AppDestination;title:string;detail:string;icon:keyof typeof websiteUi.icons;web?:boolean;keywords?:string}
const tools:Record<string,Tool>={
 ...(typeof TIQ_SCHOOLS_PILOT!=='undefined'&&TIQ_SCHOOLS_PILOT ? {
  schools:{destination:'schools',title:'Schools',detail:typeof TIQ_SCHOOLS_DEMO!=='undefined'&&TIQ_SCHOOLS_DEMO?'Girls’ varsity demo · Coach, athlete & family':'Team practices, drills & awards. Sign in separately.',icon:'teams',keywords:'school varsity JV family'} as Tool
 } : {}),
 personalCalendar:{destination:'calendar',title:'Calendar',detail:'Matches, lessons and practice.',icon:'calendar',keywords:'agenda schedule dates availability events personal plans competition coach sessions'},
 competitionCalendar:{destination:'competition-calendar',title:'Competition calendar',detail:'Review league and tournament dates and update availability.',icon:'calendar'},
 updates:{destination:'updates',title:'Updates',detail:'Your unread messages, schedule changes and account news.',icon:'alerts',keywords:'notifications unread alerts'},
 leagues:{destination:'leagues',title:'Leagues',detail:'Your entries, schedules, results and standings.',icon:'leagues'},
 leagueDiscovery:{destination:'browse-leagues',title:'Browse leagues',detail:'Find public TiQ seasons.',icon:'leagues'},
 leagueEntries:{destination:'leagues',title:'Your league entries',detail:'Check entry status, schedules and results.',icon:'inbox'},
 tournamentEntries:{destination:'tournament-entries',title:'My Tournament Entries',detail:'Check your entry status and open match details.',icon:'inbox'},
 tournaments:{destination:'tournaments',title:'Tournaments',detail:'Events, entries and draws.',icon:'tournaments',keywords:'enter a division'},
 tournamentDiscovery:{destination:'tournaments',title:'Browse tournaments',detail:'Find events, divisions and draws.',icon:'tournaments'},
 tournamentDesk:{destination:'tournament-desk',title:'Tournament Desk',detail:'Set up events, manage entries and plan courts.',icon:'tournaments',keywords:'organize organizer director create tournament schedule draw results'},
 coach:{destination:'coach',title:'Coach & training',detail:'Lessons, drills and check-ins.',icon:'coach',keywords:'coaching students assignments weekly plans practice accept invitation invite'},
 following:{destination:'following',title:'Following',detail:'Players, teams and leagues you follow.',icon:'following',keywords:'saved favorites'},
 matchup:{destination:'matchup',title:'Matchup',detail:'Compare players before you play.',icon:'matchup',keywords:'prepare opponent'},
 office:{destination:'league-office',title:'League Office',detail:'Manage your league seasons, entries and match desk.',icon:'leagues'},
 leagueDraft:{destination:'league-draft',title:'Set up a league',detail:'Choose season dates and save a private draft.',icon:'leagues'},
 imports:{destination:'imports',title:'Uploads & imports',detail:'Review your scorecards, schedules and roster uploads.',icon:'imports'},
 account:{destination:'account',title:'Account',detail:'Membership, Face ID, sign-in and account settings.',icon:'account',keywords:'login log in logout log out subscription billing password'},
 teams:{destination:'teams',title:firstPartyBuild?'Team chats':'Teams & captain tools',detail:firstPartyBuild?'Check the time and court, then tell your team if you can play.':'Open Chats, then your team’s match-day and captain tools.',icon:'teams'},
 training:{destination:'training',title:'Practice & drills',detail:'Build a focused session for your next step.',icon:'catalog'},
 inbox:{destination:'training-inbox',title:'Your coach & weekly plans',detail:'Open assignments, send a check-in and review saved weeks.',icon:'inbox'},
 connection:{destination:'coach-connection',title:'Accept coach invitation',detail:'Connect your account using the link your coach shared.',icon:'inbox'},
 progress:{destination:'training-progress',title:'Training progress',detail:'Review the sessions and proof you have saved.',icon:'progress'},
 coachDesk:{destination:'coach-workspace',title:'Students & assignments',detail:APP_STORY.freeCoach,icon:'coach'},
 tactics:{destination:'coach-tactics',title:'Tactics',detail:'A full-screen court for patterns, movement and match plans.',icon:'tactics'},
 lessons:{destination:'coach-lessons',title:'Lesson planner',detail:'Session plans, development lessons and practice packs.',icon:'inbox'},
 lessonDates:{destination:'coach-dates',title:'Lesson dates',detail:'Shared lessons and follow-up dates.',icon:'calendar'},
 calendar:{destination:'coach-calendar',title:'Coach calendar',detail:'Lessons, follow-up dates and calendar subscriptions.',icon:'calendar'},
 weeks:{destination:'coach-weeks',title:'Shared weeks',detail:'Guide the next rep, answer questions and adjust practice.',icon:'catalog'},
 proof:{destination:'coach-proof',title:'Player proof',detail:'Shared sessions, player reflections and progress.',icon:'progress'},
 video:{destination:'coach-video',title:'Video review',detail:'Record, slow down and mark up a player’s clip.',icon:'coach'},
 coachMessages:{destination:'coach-messages',title:'Coach messages',detail:'Private chats with your coach or players.',icon:'teams'},
}
const settings:Record<string,Tool>={
 membership:{destination:'account',title:'Membership',detail:'Manage Pro or restore purchases.',keywords:'subscriptions renew plan payment billing price upgrade settings',icon:'inbox'},
 opening:{destination:'account',title:'Opening screen',detail:'Choose which tab opens first.',keywords:'start home startup launch default settings',icon:'lab'},
 notifications:{destination:'account',title:'Notifications',detail:'Manage push alerts on this device.',keywords:'preferences permission settings reminders messages',icon:'alerts'},
 signin:{destination:'account',title:'Saved sign-in',detail:'Manage Face ID or Touch ID.',keywords:'login unlock biometric sign in settings',icon:'account'},
 controls:{destination:'account',title:'Account controls',detail:'Reset your password or manage your account.',keywords:'change delete deletion remove close privacy web billing security settings',icon:'account'},
}
const moreLabels:Record<string,string>={
 coach:'Coaching',training:'Drills',teams:'Chats',leagueDraft:'League setup',tournamentDesk:'Event desk',tournaments:'Events',
 membership:'Pro plan',opening:'Start tab',signin:'Sign-in',controls:'Controls',notifications:'Alerts',
}
function toolHtml(t:Tool,moreKey?:string){
 const route=moreKey&&settings[moreKey]?'data-more-section="'+moreKey+'"':'data-app-destination="'+t.destination+'"'
 const key=moreKey?' data-more-key="'+moreKey+'"':''
 const label=moreKey?moreLabels[moreKey]||t.title:''
 return '<button type="button" class="secondary app-tool" '+route+key+' data-tool-search="'+html([t.title,t.detail,t.keywords||'',label].join(' '))+'">'
  +'<span class="app-tool-icon" aria-hidden="true">'+(t.destination==='coach-workspace'?nativeActionIcon('members'):t.destination==='coach-video'?nativeActionIcon('camera'):moreKey==='controls'?nativeActionIcon('settings'):moreKey==='account'?nativeActionIcon('profile'):websiteUi.icons[t.icon])+'</span>'
  +(moreKey?'<span class="more-label">'+html(label)+'</span>':'')+'<span class="app-tool-copy">'
  +'<strong>'+t.title+'</strong><span>'+t.detail+'</span>'+(t.web?'<small>Opens website</small>':'')+'</span>'
  +'<span class="app-tool-arrow" aria-hidden="true">'+(t.web?'↗':'›')+'</span></button>'
}
export function homeShortcutsHtml(){
 const shortcuts=[
  [tools.leagues,'Schedules & standings'],
  [tools.tournaments,'Events & draws'],
  [tools.coach,'Lessons, drills & check-ins'],
 ] as const
 return `<nav class="lab-shortcuts" aria-label="Play and improve">${shortcuts.map(([tool,detail])=>{
  const id=`lab-shortcut-${tool.destination}`
  return `<button type="button" class="secondary app-tool lab-action-row${tool.destination==='coach'?' lab-shortcut-coach':''}" data-app-destination="${tool.destination}" aria-labelledby="${id}-title" aria-describedby="${id}-detail">
   <span class="lab-action-icon" aria-hidden="true">${websiteUi.icons[tool.icon]}</span>
   <span class="app-tool-copy"><strong id="${id}-title">${html(tool.title)}</strong><span id="${id}-detail">${html(detail)}</span></span>
   <span class="app-tool-arrow" aria-hidden="true">›</span>
  </button>`
 }).join('')}</nav>`
}
type HubOptions={fromLab?:boolean;browseFirst?:boolean;role?:'coach'|'organizer';notifications?:boolean;platform?:string}
// Parse static icons and controls once per variant. Only the detached template
// is reused. Each visit binds its own actions, preferences and live data.
const hubShells=new Map<AppHub,{key:string;template:HTMLTemplateElement}>()
export function appHubContent(hub:AppHub,options:HubOptions={}){
 const key=JSON.stringify([options.fromLab,options.browseFirst,options.role,options.notifications,options.platform])
 let shell=hubShells.get(hub)
 if(shell?.key!==key){
  const template=document.createElement('template')
  template.innerHTML=buildHubHtml(hub,options)
  shell={key,template}
  hubShells.set(hub,shell)
 }
 return shell.template.content.cloneNode(true)
}
function buildHubHtml(hub:AppHub,{fromLab=false,browseFirst=false,role,notifications=false,platform}:HubOptions){
 const more=hub==='more'&&firstPartyBuild
 const discoveryFirst=hub==='compete'&&browseFirst
 const studioFirst=hub==='coach'&&role==='coach'
 const organizeFirst=hub==='compete'&&role==='organizer'
 const groups:{title:string;keys:string[];lane?:'player'|'studio';lead?:boolean}[]=hub==='compete'
  ?[{title:'Browse competitions',keys:['leagueDiscovery','tournamentDiscovery'],lead:(discoveryFirst||firstPartyBuild)&&!organizeFirst},
    {title:'Your season',keys:['competitionCalendar','leagueEntries','tournamentEntries']},
    {title:'Organize',keys:firstPartyBuild?['leagueDraft','tournamentDesk']:['office'],lead:organizeFirst}]
  :hub==='coach'
   ?[{title:'Your game plan',keys:['lessonDates','inbox','connection','training','progress'],lane:'player'},{title:'Coach studio',keys:['coachDesk','tactics','lessons','calendar','weeks','proof','video'],lane:'studio'}]
   :more?[{title:'Play & improve',keys:['personalCalendar','training','teams','coach','tactics']},
     {title:'Account & settings',keys:['account',...(platform==='ios'||platform==='android'?['membership']:[]),'opening',...(notifications?['notifications']:[]),...(platform==='ios'?['signin']:[]),'controls','updates']},
     {title:'Competitions',keys:['leagues','tournaments','leagueDraft','tournamentDesk']}]
   :[{title:'Your game',keys:['personalCalendar','following','matchup','coach']},{title:'Your competitions',keys:['leagues','tournaments','office','teams']},{title:'Your account',keys:['updates','imports','account']}]
 const directory:Record<string,Tool>=more?{...tools,...settings,
  account:{...tools.account,detail:'Your tennis tools, profile and sign-in.',keywords:'app settings login log in sign in log out logout sign out family guardian'},
  teams:{...tools.teams,detail:'Message teammates or check availability.',keywords:'captain roster lineup schedule rsvp match day invitations contacts'},
  tactics:{...tools.tactics,icon:'matchup',detail:'Map out shots and player movement.',keywords:'board strategy positions court'},
  training:{...tools.training,detail:'Pick a drill for your next session.',keywords:'workout catalog'},
  updates:{...tools.updates,detail:'Catch up on messages and schedule changes.'},
 }:tools
 const title=hub==='compete'?'Compete':hub==='coach'?'Coach & training':'More'
 if(typeof TIQ_SCHOOLS_PILOT!=='undefined'&&TIQ_SCHOOLS_PILOT&&hub==='more')groups[0].keys.unshift('schools')
 const finder=firstPartyBuild&&hub==='compete'
 const note=organizeFirst?'Start a league or run a tournament.':finder?'Find your next match.':discoveryFirst?'Find a league or tournament to play.':hub==='compete'?'Find events and follow your season.':'Plan lessons and track practice.'
 if (firstPartyBuild) {
  const unavailable = new Set(['imports','following','matchup','office'])
  for (const group of groups) group.keys = group.keys.filter(key => !unavailable.has(key))
 }
 const total=groups.reduce((count,group)=>count+group.keys.length,0)
 const coachControls=hub==='coach'?`<div class="coach-hub-messages">${toolHtml(tools.coachMessages)}</div>
  <div class="coach-hub-lanes" role="group" aria-label="Coach and training tools">
   <button type="button" class="secondary" aria-controls="coach-player-tools" aria-pressed="${!studioFirst}">For players</button>
   <button type="button" class="secondary" aria-controls="coach-studio-tools" aria-pressed="${studioFirst}">For coaches</button>
  </div>`:''
 const groupHtml=groups.map((group,index)=>{
  const discovery=hub==='compete'&&index===0
  if(discovery&&finder)return `<section class="native-section-group compete-picks" data-compete-discovery aria-label="Browse competitions">
   <div class="play-shortcuts">
    ${group.keys.map(key=>{
     const tool=tools[key],league=key==='leagueDiscovery'
     return `<button type="button" class="secondary" data-app-destination="${tool.destination}" aria-label="${tool.title}" aria-haspopup="dialog" aria-describedby="compete-${key}">
      <img src="./brand/tennis/${league?'leagues-v4':'results-v1'}.webp" alt="" width="1200" height="400" decoding="async">
      <strong>${league?'Leagues':'Tournaments'}</strong>
      <span id="compete-${key}">${league?'Teams & players':'Divisions & draws'}</span>
     </button>`
    }).join('')}
   </div>
  </section>`
  const studio=group.lane==='studio'
  const lane=group.lane?` id="coach-${group.lane}-tools" data-coach-lane${studio===studioFirst?'':' hidden'}`:''
  return `<section class="native-section-group app-hub-group"${lane}${discovery?' data-compete-discovery aria-labelledby="compete-discovery-title"':''}>
   ${group.lane==='player'?'<div class="coach-next-assignment" data-coach-next-assignment hidden></div><div class="coach-latest-feedback" data-coach-latest-feedback hidden></div>':''}
   <h2${discovery?' id="compete-discovery-title"':''}>${group.title}</h2>${finder&&group.keys.includes('leagueDraft')?`<p class="rating-context">Enter a league or tournament without Pro. ${html(APP_STORY.organizer)}</p>`:''}
   <div class="app-hub-tools">${group.keys.map(key=>toolHtml(directory[key],more?key:undefined)).join('')}</div></section>`
 })
 const toolFinder=hub==='more'?`<div class="app-tool-finder" role="search" aria-label="Tools">
  <label for="app-tool-query" class="sr-only">Find a tool</label>
  <div class="app-tool-search">
   <span aria-hidden="true">${nativeActionIcon('search')}</span>
   <input id="app-tool-query" type="search" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Find a tool" aria-controls="app-tool-results">
   <button type="button" class="secondary" data-clear-tool-search data-clear-query hidden>Clear</button>
  </div>
  <p role="status" class="sr-only" data-tool-count>${total} tools</p>
 </div>`:''
 return `<div class="app-tools-hub" data-hub="${hub}"${finder?' data-compete-finder':''}${more?' data-more-tools':''}>
  <header class="app-hub-heading${hub==='more'?' app-hub-heading-compact':hub==='compete'?' tab-hero tab-hero-court':' tab-hero'}${more||finder?' tab-discovery':''}">
   ${hub==='coach'&&fromLab?`<button type="button" class="secondary coach-hub-back" data-coach-back><span aria-hidden="true">${nativeActionIcon('back')}</span>Back to My Lab</button>`:''}
   <h1 tabindex="-1">${title}</h1>${more?'<p>Tools & settings</p>'+toolFinder:hub==='more'?'':'<p>'+note+'</p>'}
   ${finder?`<form class="tennis-lookup" role="search" aria-label="Find competitions">
    <label class="sr-only" for="compete-query">League or tournament name</label>
    <input type="search" id="compete-query" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="Search by name" aria-controls="compete-results">
    <button type="button" data-clear-query aria-label="Clear competition search" hidden>Clear</button>
    <button type="submit" aria-label="Search competitions">${websiteUi.actionIcons.search}</button>
   </form>`:''}
  </header>
  ${finder?`<section class="native-section-group compete-results" id="compete-results" aria-label="Competition results" hidden>
   <div class="compete-search-summary"><p role="status" tabindex="-1"></p><button type="button" class="secondary" data-compete-clear>Clear</button></div>
   <div data-event-list="league"></div><div data-event-list="tournament"></div>
  </section>`:''}
  ${groupHtml.filter((_,index)=>groups[index].lead).join('')}
  ${hub==='compete'?`<div class="compete-next-match" data-compete-next-match hidden></div><button type="button" class="secondary compete-replies" data-compete-replies hidden><b data-reply-count aria-hidden="true"></b> Matches that need a reply <span aria-hidden="true">›</span></button>
   <button type="button" class="secondary app-tool compete-my-event" data-compete-my-event aria-labelledby="compete-my-event-title" aria-describedby="compete-my-event-name" hidden>
    <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.tournaments}</span><span class="app-tool-copy"><strong id="compete-my-event-title">My Event</strong><span id="compete-my-event-name" data-compete-event-name></span></span><span class="app-tool-arrow" aria-hidden="true">›</span>
   </button>
   <section class="native-section-group compete-teams" data-compete-teams aria-labelledby="compete-teams-title"><h2 id="compete-teams-title">My Teams</h2><div data-compete-team-list></div></section>`:''}
  ${coachControls}${more?moreShortcutsHtml:toolFinder}<div id="app-tool-results">${groupHtml.filter((_,index)=>!groups[index].lead).join('')}</div>
  ${hub==='more'?'<p class="app-tools-empty" data-tools-empty hidden>No tools found. Try coach, leagues or account.</p>':''}
  <p role="alert" class="app-hub-notice"></p>
 </div>`
}
function bindToolFinder(host:HTMLElement,owner?:string){
 const input=host.querySelector<HTMLInputElement>('#app-tool-query')
 if(!input)return
 const buttons=Array.from(host.querySelectorAll<HTMLButtonElement>('.app-tool[data-tool-search]'))
 const count=host.querySelector<HTMLElement>('[data-tool-count]')!,empty=host.querySelector<HTMLElement>('[data-tools-empty]')!
 const normalize=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ')
 const shortcuts=owner&&host.querySelector('[data-more-tools]')?bindMoreShortcuts(host,owner,buttons,()=>render()):null
 const groups=host.querySelectorAll<HTMLElement>('.app-hub-group')
 let index:string[]|undefined
 function render(){
  if(!input)return
  const words=normalize(input.value).split(' ').filter(Boolean)
  shortcuts?.arrange(words.length>0)
  let found=0
  if(words.length)index??=buttons.map(button=>normalize(button.dataset.toolSearch||''))
  for(const [i,button] of buttons.entries()){
   const hidden=words.some(word=>!index![i].includes(word))
   if(button.hidden!==hidden)button.hidden=hidden
   if(!hidden)found++
  }
  for(const group of groups){
   const hidden=!group.querySelector('.app-tool:not([hidden])')
   if(group.hidden!==hidden)group.hidden=hidden
  }
  empty.hidden=found!==0
  count.classList.toggle('sr-only',!!shortcuts||words.length===0)
  count.textContent=found+' '+(found===1?'tool':'tools')+(words.length?' found':'')
 }
 input.oninput=render
 bindTabSearch(input,{live:true})
 render()
}
export function bindAppDestinations(host:HTMLElement,open:(destination:AppDestination,trigger:HTMLButtonElement)=>void,owner?:string){
 const valid=new Set<AppDestination>([...mainTabs.map(t=>t.screen),...Object.values(tools).map(t=>t.destination)])
 host.querySelectorAll<HTMLButtonElement>('[data-app-destination]').forEach(button=>{button.onclick=()=>{const destination=button.dataset.appDestination as AppDestination;if(valid.has(destination))open(destination,button)}})
 const lanes=Array.from(host.querySelectorAll<HTMLButtonElement>('.coach-hub-lanes button'))
 const panels=host.querySelectorAll<HTMLElement>('[data-coach-lane]')
 for(const lane of lanes)lane.onclick=()=>{
  lanes.forEach(button=>button.setAttribute('aria-pressed',String(button===lane)))
  panels.forEach(panel=>panel.hidden=panel.id!==lane.getAttribute('aria-controls'))
  if(owner)rememberCoachLane(owner,lane.getAttribute('aria-controls')==='coach-studio-tools')
  lane.focus({preventScroll:true})
 }
 for(const button of host.querySelectorAll<HTMLButtonElement>('[data-more-section]'))button.onclick=()=>open('account',button)
 bindToolFinder(host,owner)
}
