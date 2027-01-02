import {privatePracticesHeader} from '../../lib/native-calendar-practices-contract'
import {courtFixture,arrivalFixture} from './mobile-school-match'
import {schoolMatchFixture,reportFixture,testSeason,testWeek,weekFixture,testLineup,planFixture,squadFixture,post as lineupPost,starts as lineupStarts} from './mobile-school-match'
import {coachUnreadFixture,coachUnreadCounts,coachUnreadMessages} from './mobile-coach-unread'
import {sandboxWorkspaceFixture} from './mobile-sandbox-workspaces'
Object.assign(window,{sandboxWorkspaceFixture})
import {coachAlertFixture} from './mobile-coach-alerts'
import {nativeCoachAlertFixture} from './mobile-native-coach-alerts'
import {coachChatFixture,coachChatPreview} from './mobile-coach-chats'
import {calendarFixture,calendarPreview,calendarPracticeFixture} from './mobile-calendar'
import {completionFixture,completionPreview,completionCalendarItem,completionSnapshot,restoreCompletionSnapshot} from './mobile-practice-completion'
import {openSyntheticLink} from './mobile-navigation-app'
import {calendarTeamFixture,calendarTeamPreview} from './mobile-calendar-practices'
import {practiceRsvpPath} from '../../lib/captain-practice-rsvp'
import {practiceAnnouncementText,privatePracticeChatPath} from '../../lib/native-practice-share-contract'
import {practiceReminderHref} from '../../lib/native-practice-reminder-contract'
import {stLouisHittingClubs} from '../../lib/hitting-clubs'
import {parsePracticePollAction,type PracticePoll} from '../../lib/group-practice-poll'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
import type {NativePractice} from '../../lib/native-captain-practices'
import type {PlayerPractice} from '../../lib/native-player-practice-contract'
import {firstPartyUpdatesFixture,firstPartyUpdatesPreview,updatesFixture,updateCoachStudent} from './mobile-updates-client'
import {coachActivityPreview} from './mobile-coach-activity'
import {clearCoachDeviceData} from '../../mobile/src/coach-device-cleanup'
import {coachResourcesPreview,coachMessagesPreview} from './native-coach-complete-browser'
import {navigationOwner,currentNavigationOwner,refreshNavigationSession,switchNavigationOwner,connectNavigationPlayer,emitChatSignal,labProfileFixture,labDataReads} from './mobile-navigation-client'
import {readCoachAssessmentDraft, type CoachAssessment} from '../../lib/native-coach-assessment-contract'
import {coachAssessmentHistoryFixture} from './mobile-coach-assessment-history'
import {competitionSnapshot,competitionDetail} from './competitions-data'
import {entryReviewFixture} from './league-entry-data'
import {decisionReviewFixture} from './league-decisions-data'
import {addEntryReadiness,entryReadinessFixture} from './mobile-league-entry-readiness'
import type {LeaguePostponement,LeagueScheduleChange,LeagueScheduleReview} from '../../lib/native-league-schedule-contract'
import {leagueCourtResultText,type LeagueScoreCard,type LeagueScoreChange} from '../../lib/native-league-score-contract'
import {readScoreReminder} from '../../lib/native-league-attention-contract'
import {createLeagueScoreQueue} from './mobile-league-score-queue'
import type {EntryReceipt} from '../../lib/native-league-entry-contract'
import {publicCompetitionOwner} from '../../lib/native-competitions-contract'
import {tournamentSnapshot} from './native-tournaments'
import {tournamentEntrySnapshot,tournamentReceipt} from './native-tournament-entry'
import type {MyTournamentEntry} from '../../lib/native-tournament-entry-contract'
import {DEFAULT_ENTITLEMENTS} from '../../lib/access-model-core'
import {coachPreviewControls,coachPreviewRequest,coachPreviewInvitesRequest,coachPreviewConnectionRequest,coachPreviewPlayerPractice} from './native-coach-browser'
import {tacticsPreviewControls,tacticsPreviewCopy,tacticsPreviewRequest} from './native-tactics-browser'
import type {TacticalBoardReference} from '../../lib/tactical/board-reference'
import type {SharedTacticsBoard} from '../../lib/shared-tactics'
import type {SavedTeamLineup,TeamLineupReply} from '../../lib/team-match-lineup-contract'
import {trainingInboxPreview} from './mobile-training-inbox'
import {personalMatchFixture} from './mobile-personal-matches'
import {captainCourtPreview,captainCourtsFixture,captainFixtureId} from './mobile-captain-courts'
import {shiftCalendarDay} from '../../mobile/src/calendar-data'
import {calendarTeamMatchesHeader} from '../../lib/native-calendar-contract'
import {chatHitChangesHeader,chatHitsHeader,hitOption,parseChatHitAction,type ChatHit} from '../../lib/chat-hit-contract'
import {exhibitionHeader,parseExhibitionAction,type Exhibition} from '../../lib/chat-exhibition'
import {weeklyPracticeHeader,parseGroupPracticeAction,type WeeklyPractice} from '../../lib/group-practice-contract'
import {groupPracticesHeader} from '../../lib/calendar-group-practices'
import {hittingPlanStart} from '../../lib/hitting-plan'
import type {LeagueDraftWrite,SavedLeagueDraft} from '../../lib/native-league-draft-contract'
import {readReviewedNextMatch} from '../../lib/team-fixtures-contract'
import {readTeamCourtScore,teamCourtScorecard,teamResultOutcome,teamScorecardLimit,teamScorecardsHeader,type TeamResultEntry,type TeamResultScore} from '../../lib/team-results-contract'
const previewAssessments = new Map<string, CoachAssessment>(coachAssessmentHistoryFixture.enabled ? coachAssessmentHistoryFixture.assessments.map(row => [row.id, row]) : [])
const originalFetch=window.fetch.bind(window)
const leagueDraftFixture={saved:null as SavedLeagueDraft|null,writes:[] as LeagueDraftWrite[]}
const organizerShortcutsFixture={requests:[] as {path:string;method:string}[]}
Object.assign(window,{organizerShortcutsFixture})
const signupJourneyFixture={codeRequests:[] as {email:string;acceptedTerms:boolean}[]}
Object.assign(window,{signupJourneyFixture})
const leagueCheckoutFixture={enabled:new URL(location.href).searchParams.has('league-checkout'),token:'',state:'ready',loseReceipt:true}
const leagueCheckoutEnvironment=new URL(location.href).searchParams.get('league-checkout')==='production'?'Production':'Sandbox'
const leaguePrivateWorkspace=new URL(location.href).searchParams.has('private-workspace')
const leagueCheckoutPublication='tiq-native-league-12345678-1234-4234-8234-123456789012'
Object.assign(window,{leagueDraftFixture})
const inboxSearchFixture=new URL(location.href).searchParams.has('chat-inbox-search')
const hasInboxActivity=new URL(location.href).searchParams.has('chat-inbox-activity')
const inboxActivityFixture={
 coach:'2026-11-13T18:00:00Z',team:'2026-11-13T19:00:00Z',teamUnread:0,
 player:'2026-11-13T20:00:00Z',playerUnread:inboxSearchFixture,playerReads:0,extraRooms:0,extraContacts:0,
}
Object.assign(window,{inboxActivityFixture})
const playerChatFixture={
 invitePreviewFailures:new URL(location.href).searchParams.has('invite-preview-fail')?1:0,
 failJoinedRead:false,
 failSafetyOnce:false,safetyCalls:[] as Record<string,unknown>[],
 inviteUnavailable:false,holdInvitePreview:false,invitePreviewPending:false,releaseInvitePreview:()=>{},
 holdInviteJoin:false,inviteJoinPending:false,releaseInviteJoin:()=>{},
 inviteCalls:[] as {action:string;token:string}[],
 personalCalls:[] as Record<string,unknown>[],
 personalInvites:[] as {id:string;expiresAt:string}[],
 connectionCards:false,connectionSeen:false,favorite:false,expired:true,
 matching:false,matchDenied:false,matchMine:[] as string[],matchOther:[] as string[],
 matchCalls:[] as Record<string,unknown>[],matchRevision:null as string|null,
 directVisits:[] as string[],failDirectRead:false,wrongPartner:false,
 holdRoomRead:false,releaseRoomRead:undefined as undefined|(()=>void),
 sharedRating:undefined as number|undefined,
 enabled:new URL(location.href).searchParams.has('player-chat'),
 practices:new URL(location.href).searchParams.has('group-practice'),
 exhibitions:[] as Exhibition[],
 hitEnabled:new URL(location.href).searchParams.has('chat-hit'),
 hit:null as ChatHit|null,
 partnerOffer:null as import('../../lib/partner-practice').PartnerOffer|null,
 partnerSessions:[] as import('../../lib/partner-practice').PartnerSession[],
 partnerActions:[] as Record<string,unknown>[],
 rematchSource:null as ChatHit|null,
 pastHits:[] as ChatHit[],
 confirmedHit:undefined as ChatHit|undefined,
 practice:null as import('../../lib/group-practice-contract').GroupPractice|null,
 weekly:new URL(location.href).searchParams.has('weekly')?{later:[],attendance:[]} as WeeklyPractice:undefined,
 practicePoll:null as PracticePoll|null,
 pollVotes:[] as unknown[],
 practiceGuest:false,
 room:'bb4f152f-bb10-4b30-a233-09f20121e463',
 player:'ca2592d5-8135-4d6c-86ff-aef07ff620f0',
 newContact:{id:'bcdcb9c8-bf8e-4420-a5ee-a06d0808450d',name:'Morgan'},
 thirdContact:{id:'b662b24f-27b8-43ef-b8c4-e7acfd11f172',name:'Riley'},
 savedNewContact:false,
 emptyContacts:new URL(location.href).searchParams.has('empty-player-contacts'),
 inviteGroup:new URL(location.href).searchParams.has('group-invite'),
 groupMembers:[] as string[],
 title:inboxSearchFixture?'Friday Rally':'',
 group:inboxSearchFixture,
 logo:'',
 outgoing:[] as {id:string;name:string;author:string;body:string;createdAt:string;scoreCheck?:string}[],
 checks:[] as {decision:string;text?:string}[],
 historyCheck:'',historyCursor:'',
 receive(id='45526ebf-561c-477e-a6f7-9546ebf52cf4'){
  this.outgoing.push({id,name:'Jamie',author:this.player,
   body:'I can make Friday.',createdAt:'2026-11-13T20:15:00Z'})
  emitChatSignal()
 },
}
Object.assign(window,{playerChatFixture})
const freeTraining=new URL(location.href).searchParams.has('free-training')
const nearbyExplore=new URL(location.href).searchParams.get('nearby-explore')
const fixtureState={requests:0,leagueReads:0,teamReads:0,trainingWrites:0,teamInviteActions:[] as string[],tournamentReads:[] as string[],unscopedTournamentReply:false,unscopedLeagueReply:false,competitionReads:[] as {path:string;query:string;audience:string|null;authenticated:boolean}[]}
const tournamentShortcutFixture={enabled:new URL(location.href).searchParams.has('tournament-shortcut-review'),approved:true,entryReads:[] as string[]}
const scopedRegistration={enabled:new URL(location.href).searchParams.has('scoped-tournament-entry'),status:'',published:false}
const tournamentScheduleAlert={
 enabled:new URL(location.href).searchParams.has('tournament-schedule-alert'),
 parent:'tiq-native-event-10000000-0000-4000-8000-000000000801',
 division:'tiq-native-division-10000000-0000-4000-8000-000000000802',
 matchId:'r2-m2',
 slot:{date:'2026-11-15',time:'14:30',court:'Court 7'},
 belongsToEntrant:true,
}
if(tournamentScheduleAlert.enabled){
 const {parent,division,matchId}=tournamentScheduleAlert
 firstPartyUpdatesFixture.tournamentNotices.push({
  id:'aaaa0000-0000-4000-8000-000000000805',recipient_profile_id:navigationOwner,notification_type:'schedule',
  title:'Tournament match rescheduled',body:'Northside Open · 4.0 Doubles · 2:30 PM · Court 7',
  href:'/compete?event='+parent+'&division='+division+'&match='+matchId+'&entry='+tournamentReceipt().id+'#tournament-schedule',
  conversation_id:null,schedule_event_id:null,read_at:null,created_at:'2026-11-10T12:00:00Z',
 })
}
Object.assign(window,{tournamentScheduleAlert})
const leagueEntryAlert=new URL(location.href).searchParams.get('league-entry-alert')
const leagueAlertId='tiq-native-league-20000000-0000-4000-8000-000000000089'
const leagueAlertReceipt='20000000-0000-4000-8000-000000000090'
const leagueAlertTime='2026-11-13T14:00:00Z'
if(leagueEntryAlert)firstPartyUpdatesFixture.leagueNotices.push({
 id:'aaaa0000-0000-4000-8000-000000000807',recipient_profile_id:navigationOwner,notification_type:'system',
 title:leagueEntryAlert==='reply'?'League entry needs information':'League entry approved',
 body:'Northside Singles Ladder',href:'/explore/leagues/tiq/'+leagueAlertId+'?entry='+leagueAlertReceipt+'#league-entry',
 conversation_id:null,schedule_event_id:null,read_at:null,created_at:leagueAlertTime,
})
const scopedLeagueEntry={
 enabled:new URL(location.href).searchParams.has('scoped-league-entry'),
 receipt:null as EntryReceipt|null,requests:[] as string[],unscoped:false,
 coordinator:new URL(location.href).searchParams.has('league-coordinator'),
 decisionRequests:[] as string[],
}
const scheduleId=(value:number)=>'20000000-0000-4000-8000-'+String(value).padStart(12,'0')
const scopedLeagueSchedule={
 enabled:new URL(location.href).searchParams.has('league-schedule'),requests:[] as LeagueScheduleChange[],
 match:null as LeagueScheduleReview['matches'][number]|null,lostReply:true,
}
const leagueScoreMode=new URL(location.href).searchParams.get('league-score-review')
const individualLeagueScore=leagueScoreMode==='individual'
const individualScoreLeagueId='tiq-native-league-'+scheduleId(16)
const scopedLeagueScore={
 enabled:leagueScoreMode!==null,coordinator:false,
 demo:leagueScoreMode==='demo',
 matchDay:individualLeagueScore||leagueScoreMode==='match-day'||leagueScoreMode==='postpone',
 postpone:leagueScoreMode==='postpone',
 moved:null as LeagueScheduleReview['matches'][number]|null,
 reminders:new Map<string,string>(),
 reminderRequests:0,
 scoreRequests:[] as LeagueScoreChange[],lostScoreReply:false,
 player:false,
 match:{id:scheduleId(10),a:individualLeagueScore?'Jamie Serve':'Baseline Aces',b:individualLeagueScore?'Morgan Return':'Rally Crew',date:'2026-11-12',time:'18:30'},
 card:null as LeagueScoreCard|null,
}
Object.assign(window,{scopedRegistration,scopedLeagueEntry,scopedLeagueSchedule,scopedLeagueScore})
const leagueScoreQueue=createLeagueScoreQueue(currentNavigationOwner,()=>scopedLeagueScore.coordinator)
Object.assign(window,{leagueScoreQueue})
const myEntriesFixture={
 enabled:new URL(location.href).searchParams.has('my-tournament-entries'),
 fail:true,
 missingReceipt:false,
 entries:[
  {id:tournamentReceipt().id,eventName:'Northside Open',divisionName:'4.0 Doubles',status:'approved',selection:{parent:'event-one',division:'division-one'}},
  {id:'20000000-0000-4000-8000-000000000003',eventName:'Northside Open',divisionName:'3.5 Singles',status:'pending',selection:{parent:'event-one',division:'division-pending'}},
  {id:'20000000-0000-4000-8000-000000000004',eventName:'Northside Open',divisionName:'5.0 Doubles',status:'declined',selection:{parent:'event-one',division:'division-declined'}},
 ] satisfies MyTournamentEntry[],
}
Object.assign(window,{myEntriesFixture})
const shortcutDate='2026-11-13'
if(tournamentShortcutFixture.enabled||scopedRegistration.enabled){
 const match={...calendarFixture.competitions[0],id:'tournament:division-one:r2-m1',kind:'tournament',competitionId:'division-one',competitionName:'Northside Open · 4.0 Doubles',
  date:shortcutDate,time:'10:00',title:'Northside Open: vs Jordan Serve',opponent:'Jordan Serve',detail:'Round 2 · Court 1',status:'Scheduled',publishedView:{id:'event-one',divisionId:'division-one'}}
 calendarFixture.competitions.push(match)
 Object.assign(window,{tournamentShortcutFixture})
}
if(new URL(location.href).searchParams.has('team-practice-review')){
 if(new URL(location.href).searchParams.has('private-calendar-invite'))calendarTeamFixture.items[0].scope.leagueName='Private team 22222222-2222-4222-8222-222222222222'
 calendarTeamFixture.enabled=true
 calendarTeamFixture.items[0].title='Return + first ball'
 if(location.search.includes('player-arrival=1'))calendarTeamFixture.items[0].response='in'
 if(location.search.includes('today-reply=1'))calendarTeamFixture.items[0].response='unanswered'
}
const calendarPaths:string[]=[]
if(location.search.includes('reschedule-hit=1')){
 const match=calendarFixture.competitions[0]
 Object.assign(match,{time:'18:00',timeZone:'America/Chicago'})
 calendarFixture.personal=[]
 const state=playerChatFixture
 state.title='Jamie'
 const slot={date:match.date,time:match.time,clubId:'vetta-west'}
 state.hit={...slot,id:crypto.randomUUID(),room:state.room,proposedBy:state.player,status:'accepted',startsAt:hittingPlanStart(slot)!.toISOString()}
}
if(location.search.includes('reply-timing=1')){
 const match=calendarFixture.competitions[0]
 Object.assign(calendarFixture.personal[0],{title:'Backhand tune-up',date:match.date,time:match.time,recurrenceRule:'',location:'Westside Tennis Club'})
}
if(new URL(location.href).searchParams.has('profile-prep')){
 const match=calendarFixture.competitions[0]
 calendarFixture.coach=[];calendarFixture.personal=[]
 Object.assign(match,{id:'tournament:draw-one:r1-m1',kind:'tournament',competitionId:'draw-one',competitionName:'City Open',
  date:'2026-12-25',title:'City Open · Taylor & Morgan',opponent:'Taylor & Morgan',status:'Confirmed',responseStatus:'available',
  responseUpdatedAt:'2026-12-23T12:00:00Z',publishedView:{id:'draw-one'},scorecardFormat:'doubles'})
 const scheduled=new URL(location.href).searchParams.get('serve-preview')
 if(scheduled)Object.assign(match,{date:scheduled==='today'?'2026-12-24':'2026-12-25',
  title:'City Open · Alex Chen',opponent:'Alex Chen',scorecardFormat:'singles'})
}
if(new URL(location.href).searchParams.has('empty-calendar')){
 calendarFixture.personal=[];calendarFixture.competitions=[];calendarFixture.coach=[]
}
if(new URL(location.href).searchParams.has('mixed-calendar')){
 const match=calendarFixture.competitions[0]
 calendarFixture.competitions.push({...match,id:'league:imported-league:match-one',competitionId:'imported-league',title:'Unreviewed league date'})
 calendarFixture.personal.push({...calendarFixture.personal[0],id:'team-schedule-external-copy',title:'Imported schedule copy'})
}
if(new URL(location.href).searchParams.has('calendar-scorecard')){
 const match=calendarFixture.competitions[0]
 const reviewed=Object.assign({...match,id:'tournament:draw-one:r1-m1',kind:'tournament',competitionId:'draw-one',
  title:'City Open: vs Casey & Drew',opponent:'Casey & Drew',status:'Completed'},
  {publishedView:{id:'draw-one'},scorecardFormat:'doubles'})
 calendarFixture.competitions.push(reviewed,{...reviewed,id:'tournament:draw-one:r2-m1',
  title:'City Open: future round',date:shiftCalendarDay(match.date,1),status:'Scheduled'})
}
const chatUnreadFixture={total:7,reads:0,fail:false,detailed:false,secondTeam:false,empty:false,denyRoom:false,captain:false,roomName:'Practice & match prep <img src=x>',opened:[] as string[],emit:emitChatSignal}
const matchDayFixture={enabled:new URL(location.href).searchParams.has('match-day-review'),published:false,finalSeen:false,response:'',posts:[] as string[]}
const chatTeam={teamName:'Baseline Aces',leagueName:'City League',flight:'4.0'},chatRoomId='33333333-3333-4333-8333-333333333333'
const namedChatsFixture=new URL(location.href).searchParams.has('team-channels')
const namedChats=new Map<string,{name:string;messages:typeof firstPartyTeamMessages;logo?:string}>()
const chatTeams=()=>chatUnreadFixture.empty?[]:[chatTeam,...(chatUnreadFixture.secondTeam?[{...chatTeam,leagueName:'Evening League',flight:'4.5'}]:[])]
const canManage=(team:typeof chatTeam)=>chatUnreadFixture.captain&&team.leagueName===chatTeam.leagueName
const firstPartyTeamFixture={requests:[] as string[],posts:[] as string[],integratedReads:0,unscoped:false,loseJoinReply:false,
 holdTeams:false,releaseTeams:null as (()=>void)|null,
 message:{reads:0,fail:false,removed:false,body:undefined as string|undefined,name:undefined as string|undefined,
  holdNextRead:false,releaseRead:undefined as (()=>void)|undefined},
 captainChatSetup:'needs-review',captainInviteTeams:undefined as (typeof chatTeam)[]|undefined}
const setupFixture={done:[] as string[],requests:0,unavailable:false,competitionProfileLinked:undefined as boolean|undefined,
 competitionTrophies:[
  {id:'city-league-award',kind:'league',placement:'first',name:'City League',division:'Fall · 4.5',awardedOn:'2026-11-10'},
  {id:'fall-open-award',kind:'tournament',placement:'first',name:'Fall Open',division:'Men’s 4.5',awardedOn:'2026-11-10'},
 ] as unknown}
const captainInvitesEnabled=new URL(location.href).searchParams.has('captain-invites')
const freeCaptainFixture=new URL(location.href).searchParams.has('free-captain')
const privateTeamFlow=new URL(location.href).searchParams.has('create-team')
const privateTools=new URL(location.href).searchParams.get('private-team-tools')
let privateTeam:(typeof chatTeam&{id:string;leagueLabel:string})|null=privateTools?{
 ...chatTeam,id:chatRoomId,leagueName:'Private team '+chatRoomId,leagueLabel:'Weekend Tennis',
}:null
const privateTeammate='22222222-2222-4222-8222-222222222222'
let practicePoll:import('../../lib/team-poll-contract').TeamPoll|undefined
const privateRoster=[{id:navigationOwner,playerId:'',name:'Sam'},{id:privateTeammate,playerId:'',name:'Alex'}]
const practiceCopyScenario=new URL(location.href).searchParams.get('practice-copy')
const practiceCopyFixture={roster:privateRoster,loseNextAnnouncement:false,replyOnAnnouncement:false,announcements:0,requests:[] as {path:string;method:string;body:unknown}[]}
Object.assign(window,{practiceCopyFixture})
const attendanceFixture=new Map<string,boolean|null>()
const impactFixture={extra:false,empty:false,conflict:false,hold:false,resume:()=>{}}
Object.assign(window,{impactFixture})
let privatePractice:NativePractice|null=null
let privateReply:PlayerPractice['mine']['response']='unanswered',privateReplyNote=''
const privateRsvpPath=practiceRsvpPath('44444444-4444-4444-8444-444444444444')
let privateLogoUrl=''
const linkedSchedule=new URL(location.href).searchParams.get('team-schedule')
const seasonPreview=new URL(location.href).searchParams.has('season-preview')
const seasonSharing=new URL(location.href).searchParams.has('season-sharing')
const seasonCollaboration={plans:[] as import('../../lib/team-season-lineups').SharedSeasonLineup[],writes:0,approvals:0}
if(seasonSharing)Reflect.set(window,'seasonCollaboration',seasonCollaboration)
let lineupWatch={needed:0,hours:0,stamp:null as string|null}
let seasonTestRows:{id:string;match:Record<string,string>;choice:string|null;counts:number[]}[]=[]
if(new URL(location.href).searchParams.has('season-reminder'))seasonTestRows=['Topspin Club','Net Rush'].map((opponent,i)=>({
 id:crypto.randomUUID(),choice:null,counts:[2,1,0],match:{opponent,date:i?'2027-03-09':'2027-03-02',facility:'Court 3',timeZone:'America/Chicago',time:'18:00'}
}))
const manualScheduleFixture={enabled:new URL(location.href).searchParams.has('manual-team-schedule'),captain:true,
 lineupGrant:null as import('../../lib/match-lineup-access').LineupAccess|null,
 captainBackups:{stamp:null,pairs:[]} as import('../../lib/match-lineup-backups').CaptainBackups,
 planReview:null as {lineup:string;stamp:string|null;reviewedAt:string}|null,reviewWrites:0,loseNextReview:false,
 partnerReview:'reviewed' as 'reviewed'|'waiting'|'off',loseNextReminder:false,
 reviewReminders:[] as {recipient:string;stamp:string|null;lineup:string}[],
 backupWrites:0,
 coverLinks:[] as {id:string;player:string;memberId:string|null;role:string}[],coverReads:{desk:0,roster:0},
 matchReads:{schedule:0,replies:0},holdNextMatch:false,releaseNextMatch:null as (()=>void)|null,
 revision:null as string|null,nextMatch:null as Record<string,unknown>|null,loseNextSave:true,writes:[] as string[],
 reply:null as {id:string;choice:string}|null,loseNextReply:true,replyWrites:[] as string[],
 extraPlayers:[] as {id:string;name:string;choice:string|null}[],
 rosterComplete:true,failReplies:false,caseyChoice:null as string|null,
 holdNextReplies:false,releaseNextReplies:null as (()=>void)|null,
 savedLineup:null as {version:string;courts:{format:string;players:string[]}[];names:Record<string,string>;tactics?:SharedTacticsBoard}|null,
 publishedLineup:undefined as SavedTeamLineup|null|undefined,
 lineupReplies:{} as Record<string,TeamLineupReply>,loseNextConfirmation:true,confirmationWrites:[] as string[],afterReply:null as (()=>void)|null,afterConfirmation:null as (()=>void)|null,
 loseNextLineupSave:true,lineupWrites:[] as string[],holdNextLineupSave:false,releaseNextLineupSave:null as (()=>void)|null}
const manualPublishedLineup=()=>manualScheduleFixture.publishedLineup===undefined
 ?manualScheduleFixture.savedLineup?.tactics?manualScheduleFixture.savedLineup:null:manualScheduleFixture.publishedLineup
const courtCheckInFixture={enabled:false,loseNextSave:false,matchStarted:false,writes:[] as string[],
 arrivals:{} as Record<string,{id:string;status:string}>}
const manualArrivals=(owner:string)=>({own:courtCheckInFixture.arrivals[owner]??null,
 ...(manualScheduleFixture.captain&&owner===navigationOwner?{team:Object.entries(courtCheckInFixture.arrivals).map(([player,row])=>({player,status:row.status}))}:{})})
const manualLineupRoster=()=>[{id:'10000000-0000-4000-8000-000000000001',name:'Alex',choice:manualScheduleFixture.reply?.choice??null},
 {id:'10000000-0000-4000-8000-000000000002',name:'Casey',choice:manualScheduleFixture.caseyChoice},...manualScheduleFixture.extraPlayers]
const teamResultFixture={
 lastScoreWrite:null as Record<string,unknown>|null,
 checks:[] as {messageId:string}[],checkReads:0,failChecks:false,
 fixtureId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
 match:{opponent:'Topspin Club',date:'2026-11-01',time:'18:00',facility:'Court 2',timeZone:'America/Chicago'},
 score:null as TeamResultScore|null,
 earlier:[] as TeamResultEntry[],
 failBeforeSave:false,loseNextSave:true,writes:[] as string[],
 reads:0,failReads:false,holdNextRead:false,releaseRead:null as (()=>void)|null,
}
let captainInvite:{id:string;token:string;expiresAt:string;revokedAt:string|null;acceptedCount:number;active:boolean}|null=null
let firstPartyTeamJoined=false
const firstPartyTeamMessages=[{id:'66666666-6666-4666-8666-666666666666',senderUserId:'77777777-7777-4777-8777-777777770E4A',senderName:'Teammate 0E4A',body:'Anyone up for a hit on Friday?',kind:'message',createdAt:'2026-11-06T10:00:00.000Z',isMine:false}]
if(new URL(location.href).searchParams.has('long-conversation')){
 for(let i=1;i<=18;i++)firstPartyTeamMessages.push({...firstPartyTeamMessages[0],
  id:'66666666-6666-4666-8666-'+String(i).padStart(12,'0'),
  body:'Court '+i+' is ready for warm-up.',createdAt:'2026-11-06T10:'+String(i).padStart(2,'0')+':00.000Z'})
}
const practiceTravelFixture={
 enabled:new URL(location.href).searchParams.has('practice-location'),opened:[] as string[],requests:[] as {path:string;method:string;body:unknown}[],
 failOpen:false,failNextCalendar:false,failNextRead:false,missingPractice:false,multiplePractices:false,listReads:0,holdRead:false,readWaiting:false,releaseRead:()=>{},holdCalendar:false,calendarWaiting:false,releaseCalendar:()=>{},
 patch:(fields:Partial<Pick<NativePractice,'facility'|'time'|'endTime'|'status'>>)=>{if(privatePractice)privatePractice={...privatePractice,...fields,updatedAt:new Date(Date.parse(privatePractice.updatedAt)+1000).toISOString()}},
 club:(id:string,label:string)=>{const club=stLouisHittingClubs.find(club=>club.id===id);if(club&&privatePractice)privatePractice={...privatePractice,facility:practiceCourtLocation(club,label),updatedAt:new Date(Date.parse(privatePractice.updatedAt)+1000).toISOString()}},
}
Object.assign(window,{practiceTravelFixture})
const practicePlayerFixture={mode:new URL(location.href).searchParams.get('practice-player'),loseNextReply:false,requests:[] as {method:string;body:unknown}[]}
Object.assign(window,{practicePlayerFixture})
let staleSeries=location.search.includes('stale-series=1')
let seriesReplies:PlayerPractice[]=[]
const practiceScores:Record<string,unknown>={}
let readinessReads=0
let practiceCoverState=''
let sharedPracticePlan:unknown[]=location.search.includes('cover-offer=1')?Array.from({length:4},(_,i)=>({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'+i,court:3,seat:i+1,round:1})):[],liveRound:Record<string,unknown>|null=null
let inviteSent=false
 let seriesDates:{date:string;time:string;upcoming:boolean;status:string}[]=[]
let plannedReminder:{id:string;date:string;count:number}|null=null
const practiceReminderScenario=new URL(location.href).searchParams.has('practice-reminder')
const practiceReminderFixture={
 requests:[] as {method:string;body:unknown}[],loseNextSend:false,
 reply:()=>{if(privatePractice?.roster[1]){privateReply='in';const person=privatePractice.roster[1];privatePractice.roster[1]={...person,response:'in',displayStatus:'in',respondedAt:privatePractice.updatedAt}}},
}
Object.assign(window,{practiceReminderFixture})
if(privateTeam&&(new URL(location.href).searchParams.has('posted-practice')||practiceReminderScenario)){
 const updatedAt='2026-11-13T00:00:00.000Z'
 privateReply=practiceReminderScenario?'unanswered':'in'
 privatePractice={
  id:'99999999-9999-4999-8999-999999999999',owner:navigationOwner,title:'Baseline Aces practice',
  date:location.search.includes('practice-roll=1')?'2020-06-09':'2030-06-09',time:'18:00',endTime:'19:00',facility:'Court 3',recurrence:'',focus:'',
  status:'confirmed',updatedAt,capacity:2,inviteId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  roster:privateRoster.map((person,index)=>{
   const response=index===1?privateReply:'unanswered'
   return {...person,...(practiceReminderScenario?{id:index===0?'88888888-8888-4888-8888-888888888881':'88888888-8888-4888-8888-888888888882'}:{}),response,displayStatus:response,respondedAt:response==='in'?updatedAt:null,confirmedAt:null,updatedAt}
  }),
 }
 const coverReply=new URL(location.href).searchParams.get('cover-reply')
 if(coverReply){
  practiceCoverState=coverReply
  const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa79'
  firstPartyUpdatesFixture.practiceReminders.push({id,recipient_profile_id:navigationOwner,notification_type:'schedule',
   title:coverReply==='expired'?'Cover offer expired':'Cover '+coverReply,body:'Drew · Court 3 · Round 1',
   href:'/team-room?practiceCoverReply='+privatePractice.id+'&room='+privateTeam.id+'&offer='+id,
   conversation_id:privateTeam.id,schedule_event_id:privatePractice.id,read_at:null,created_at:updatedAt})
 }
 if(location.search.includes('calendar-captain=1')){
  Object.assign(calendarTeamFixture.items[0],{organizer:true,id:privatePractice.id,scope:privateTeam})
  privatePractice.date=calendarTeamFixture.items[0].date
 }
 if(location.search.includes('captain-alert=1')){
  firstPartyUpdatesFixture.practiceReminders.push({
   id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa98',recipient_profile_id:navigationOwner,notification_type:'schedule',
   title:'Running late',body:'Alex is running late for Baseline Aces practice.',
   href:practiceReminderHref(privateTeam,privatePractice.id,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99').replace('?practiceReminder=','?practiceCaptain='),
   conversation_id:privateTeam.id,schedule_event_id:privatePractice.id,read_at:null,created_at:updatedAt,
  })
 }
 if(practiceTravelFixture.enabled)privatePractice.facility=practiceCourtLocation(stLouisHittingClubs.find(club=>club.id==='vetta-west')!,'Court 3')
 if(practicePlayerFixture.mode){
  if(practicePlayerFixture.mode==='waitlist'){
   privatePractice.capacity=1
   privatePractice.roster[0]={...privatePractice.roster[0],response:'in',displayStatus:'in',respondedAt:updatedAt,confirmedAt:updatedAt}
  }
  const person=privatePractice.roster[1]
  privatePractice.roster[1]={...person,displayStatus:practicePlayerFixture.mode==='waitlist'?'waitlist':'in',confirmedAt:practicePlayerFixture.mode==='confirmed'?updatedAt:null}
 }
 if(practiceCopyScenario){
  privatePractice.focus='Practice focus: Backhand returns\nPlease mark In, Out, or Maybe for the original practice.'
  privatePractice.recurrence=practiceCopyScenario==='completed'?'':'weekly'
  if(practiceCopyScenario==='completed')privatePractice.date='2026-12-02'
  if(practiceCopyScenario==='impact'){
   privatePractice.date='2026-10-28'
   privatePractice.focus='Practice focus: Match tiebreaks · 15 min\nStart at 6–6. Play to 10, win by two. Switch ends and repeat.\nPlease mark In, Out, or Maybe.'
  }
  privatePractice.roster[0]={...privatePractice.roster[0],response:'in',displayStatus:'in',respondedAt:updatedAt,confirmedAt:updatedAt}
 }
 firstPartyTeamMessages.push({
  id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',senderUserId:navigationOwner,senderName:'Sam',kind:'message',
  body:practiceAnnouncementText({practice:privatePractice,rsvpPath:privateRsvpPath},privateTeam,'invitation','',true),
  createdAt:'2026-11-13T00:01:00.000Z',isMine:true,
 })
 if(practiceCopyScenario==='completed')privatePractice.status='completed'
}
const chatNamesEnabled=new URL(location.href).searchParams.has('chat-display-name')
const chatNames=new Map([[firstPartyTeamMessages[0].senderUserId,'Sam']])
const chatSafetyFixture={actions:[] as Record<string,string>[],failNextReport:false,failNextBlock:false,blocked:false}
Object.assign(window,{chatSafetyFixture})
const teamMatchReminderFixture={requests:[] as {requestId:string;recipientIds:string[]}[],loseNextReply:true,
 sent:null as {requestId:string;count:number}|null}
const teamAssignmentReminderFixture={requests:[] as {requestId:string;recipientIds:string[]}[],loseNextReply:true,
 sent:new Map<string,{requestId:string;count:number}>()}
Object.assign(window,{firstPartyTeamFixture,setupFixture,manualScheduleFixture,teamResultFixture,teamMatchReminderFixture,teamAssignmentReminderFixture})
Object.assign(window,{courtCheckInFixture})
Object.assign(window,{chatUnreadFixture,matchDayFixture,calendarTeamFixture,coachChatFixture,coachUnreadFixture,coachAlertFixture,nativeCoachAlertFixture})
Object.assign(window,{navigationFixture:fixtureState,calendarFixture,calendarPracticeFixture,calendarPaths,clearSyntheticCoachCache:clearCoachDeviceData,openSyntheticLink,updatesFixture,firstPartyUpdatesFixture,refreshNavigationSession,switchNavigationOwner,labProfileFixture,labDataReads,personalMatchFixture})
Object.assign(window,{completionFixture,completionSnapshot,restoreCompletionSnapshot})
if (new URL(location.href).searchParams.has('practice-plan-review')) {
  if (new URL(location.href).searchParams.get('practice-plan-review') === 'late') {
    const ready = new Promise<void>(resolve => window.addEventListener('release-scorecards', () => resolve(), {once: true}))
    personalMatchFixture.beforeHistory = () => ready
  }
  const id = crypto.randomUUID(), match_date = '2026-11-20'
  personalMatchFixture.rows.push({id, revision: crypto.randomUUID(), owner_user_id: navigationOwner, calendar_match_id: null,
    match_date, created_at: match_date + 'T12:00:00.000Z', format: 'doubles', outcome: 'Won', score: '6-2 6-4', opponent: 'Practice pair'})
  localStorage.setItem('tiq:match-check:v1:' + navigationOwner + ':' + id, JSON.stringify({match: match_date + '|doubles|Won|6-2 6-4', work: 'net'}))
}
const familyFixture={band:new URL(location.href).searchParams.get('age')||'adult',calls:[] as Record<string,unknown>[],
  coachReads:0,lessonAnswer:null as string|null,
 status:new URL(location.href).searchParams.has('program')?'linked':'guardian',revoked:false,rollChanged:false,conflict:false,permission:false,ack:false,answer:null as string|null}
Object.assign(window,{familyFixture})
const trainingFixture={
 declined:false,pending:[] as string[],
 follow:new URL(location.href).searchParams.has('school-drills'),
 allow:false,report:null as string|null,response:null as string|null,revision:1,
 enabled:new URL(location.href).searchParams.has('school-practice'),shared:testSeason,
 last:'3e51802b-565e-409a-abf0-2129ac45ddc1',starts:'2028-03-10T21:00:00Z',
 plan:{focus:testSeason?'rally':'net',minutes:90,courts:4,honor:testSeason?'none':'teamwork',revision:1},
 entry:{attendance:'present',medal:new URL(location.href).searchParams.has('no-practice-medal')?'none':'effort',cue:'recover',drill:'wall-rally-rhythm',revision:1},
 marked:new Map<string,Record<string,unknown>>(),
}
window.fetch=async(input,init)=>{
 const tiqUrl=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href)
 if(tiqUrl.pathname==='/api/mobile/family'){
  const paired=(window as Window & {pairedFamily?:(token:string|null,body?:object)=>Promise<unknown>}).pairedFamily
  if(paired)return Response.json(await paired(new Headers(init?.headers).get('authorization'),init?.body?JSON.parse(String(init.body)):undefined))
  const owner=currentNavigationOwner()
  if(familyFixture.band==='offline')return Response.json({ok:false},{status:503})
  const schoolOffice=new URL(location.href).searchParams.has('school-office')
  if(init?.body){
   const event=JSON.parse(String(init.body))
   familyFixture.calls.push(event)
   if(event.action==='school'){
    if(familyFixture.revoked)return Response.json({ok:false},{status:403})
    if(event.intent==='reply'&&familyFixture.conflict)return Response.json({ok:false},{status:409})
    if(event.intent==='permission')familyFixture.permission=event.enabled
    if(event.intent==='ack')familyFixture.ack=true
    const privateLesson=event.scope==='b695be93-cf84-40f8-b81c-36fe59f69fc4'
    const responseKey=privateLesson?'lessonAnswer':'answer'
    if(event.intent==='reply')familyFixture[responseKey]=event.answer
    const answer=familyFixture[responseKey]
    const role=schoolOffice?'staff':familyFixture.band==='teen'?'athlete':'guardian'
    const t=trainingFixture
    if(event.intent==='guardianDecision'&&familyFixture.conflict)return Response.json({ok:false},{status:409})
    if(event.intent==='drillConsent'||event.intent==='guardianDecision'){t.allow=event.enabled;t.declined=!event.enabled;t.revision++}
    if(event.intent==='guardianReport')t.pending.push(event.topic)
    if(event.intent==='drillReport'){t.report=event.report;t.revision++}
    if(event.intent==='drillReply'){t.response=event.response;t.revision++}
    if(event.intent==='sharing')t.shared=event.enabled
    if(event.intent==='plan')t.plan={...event,revision:event.revision+1}
    if(event.intent==='record')t.marked.set(event.handle,{...event,revision:event.revision+1})
    const shared=t.enabled&&!schoolOffice&&(t.shared||role==='athlete'||t.follow)
    const recent=event.post===t.last||testWeek&&event.post==='a312a10b-aaaa-4aaa-9aaa-123456789012'
    const practice=['plan','record','practice','drillReport','drillConsent','drillReply'].includes(event.intent)?{
     post:event.post,starts:recent?t.starts:'2028-03-13T21:00:00Z',plan:t.plan,started:recent,checkIn:recent,
     members:Array.from({length:schoolOffice?125:shared?1:0},(_,i)=>{
      const code=((testWeek?0xb31d02f8:0xa31d02f8)+i).toString(16).toUpperCase()
      const mark=i?{attendance:testWeek&&i===2?'away':'unmarked',medal:'none',cue:'none',drill:'none',revision:0}:t.entry
      // The visible prefix is not a roster identity. Simulate a different link with the same prefix.
      const handle=code.toLowerCase()+(testWeek&&i===2&&familyFixture.rollChanged?'-0123-4123-9123-123456789013':'-0123-4123-9123-123456789012')
      if(t.follow&&recent&&!i){
       const allowed=role!=='guardian'||t.allow
       const report=allowed?(role==='athlete'?t.report:new URL(location.href).searchParams.has('drill-done')?'done':'help'):null
       const response=allowed?(role==='guardian'?'demo':t.response):null
       return {...mark,code,handle:schoolOffice?handle:null,hint:schoolOffice?'Al•••':null,revision:t.revision,
        followUp:{allowed,consent:role==='guardian'?t.allow:null,report,response,
         reportedAt:report?'2028-03-10T23:00:00Z':null,respondedAt:response?'2028-03-11T00:00:00Z':null}}
      }
      return {...(t.marked.get(handle)??mark),code,handle:schoolOffice?handle:null,hint:schoolOffice?'Al•••':null}
     }),
    }:null
    const common={posted:'2028-03-12T14:00:00Z',cancelled:false,answer:null,by:null,revision:0,seen:false,
     totals:schoolOffice?{going:21,maybe:4,out:2,seen:19}:null}
    const matches=schoolMatchFixture(role,event)
    return Response.json({ok:true,owner,board:{
     ...privateLesson&&event.intent==='center'?{center:{
      lesson:true,permission:false,canAnswer:false,feedback:[],question:null,
     }}:{},
     ...role==='guardian'&&event.intent.startsWith('guardian')?{guardianActivity:{
      pending:t.pending,items:shared?[{...t.entry,post:t.last,revision:t.revision,declined:t.declined,followUp:{
       allowed:t.allow,consent:t.allow,report:t.allow?'help':null,response:t.allow?'demo':null,
       reportedAt:t.allow?'2028-03-10T23:00:00Z':null,respondedAt:t.allow?'2028-03-11T00:00:00Z':null,
      }}]:[],
     }}:{},
     school:privateLesson?'Oak Park Tennis':event.scope==='ec99138c-f339-49b9-a129-991da1fc55ba'?'West Valley Academy of Arts & Sciences · Girls’ Junior Varsity Tennis':'North Ridge High',role,scope:event.scope,expires:'2030-01-05T00:00:00Z',
     planning:planFixture(role,event),
     roster:squadFixture(schoolOffice,event,!!matches.detail),
     ...courtFixture(role,event,!!matches.detail),
     arrivals:arrivalFixture(role,event,matches),
     matches,report:['season','week'].includes(event.intent)&&testSeason?reportFixture(schoolOffice,schoolOffice||matches.shared,schoolOffice||shared?t.last:null):null,
     week:event.intent==='week'&&schoolOffice&&testWeek?weekFixture(t.last):null,
     coaching:{enabled:t.enabled,shared,consent:role==='guardian'?shared:null,
      recent:t.enabled?[{post:t.last,starts:t.starts}]:[],detail:practice},
     schedule:schoolOffice&&!new URL(location.href).searchParams.has('announcements'),
     announce:schoolOffice&&new URL(location.href).searchParams.has('announcements'),students:schoolOffice?(testSeason||testLineup?125:35):null,guardians:schoolOffice?(testSeason||testLineup?148:44):null,
     permission:role==='guardian'?familyFixture.permission:null,athleteReplies:familyFixture.permission,
     posts:[
      ...!privateLesson&&new URL(location.href).searchParams.has('family-week')?[
       {...common,id:'2041cda4-dc09-4295-8c34-61f23414c786',topic:'match',starts:'2028-03-15T21:00:00Z'},
       {...common,id:'ad1a0f4a-45b5-4642-aa58-b04a84da6518',topic:'meeting',starts:'2028-03-15T17:00:00Z',answer:'going',by:'guardian',revision:1},
       {...common,id:'ca1af185-9c90-42ee-b9a4-856af6f83e40',topic:'practice',starts:'2028-03-17T22:00:00Z',cancelled:true},
       {...common,id:'6dce0033-b7cf-4436-be95-227aeb98e3ec',topic:'match',starts:'2028-03-28T20:00:00Z'},
      ]:[],
      ...testLineup?[{...common,id:lineupPost,topic:'match',starts:lineupStarts,answer:schoolOffice?null:'going',
       revision:schoolOffice?0:1,by:schoolOffice?null:'guardian',totals:schoolOffice?{going:125,maybe:0,out:0,seen:0}:null}]:[],
      {...common,id:privateLesson
       ?'c6eecc8a-a67b-4bdf-8e56-a6d12e78cb41':'12e8aaad-5592-42cc-96c0-560d1e78d122',topic:'practice',starts:'2028-03-13T21:00:00Z',
       answer,by:answer?role:null,revision:answer?1:0},
      ...privateLesson?[]:[{...common,id:'171b4c71-42c3-45d1-acae-5a529636b215',topic:'weather',starts:null,seen:familyFixture.ack}],
     ],
    }})
   }
   if(event.action==='safety'){
    const done=familyFixture.calls.some(call=>call.intent==='report_block')
    return Response.json({ok:true,owner,items:[{id:'34b66874-8ade-4649-bb9d-f3fe4ab78b13',name:'Earlier player',
     when:'2026-08-01T10:00:00Z',canLeave:false,reported:done,blocked:done}]})
   }
   if(event.action==='declare'&&familyFixture.band==='unknown')familyFixture.band=event.band
   if(event.action==='approve')familyFixture.status='linked'
   if(event.action==='request')familyFixture.status='athlete'
   if(event.action==='end')familyFixture.status='ended'
  }
  const showLink=schoolOffice?familyFixture.status==='athlete':new URL(location.href).searchParams.has('school-link')
  const links=['teen','adult'].includes(familyFixture.band)&&showLink&&familyFixture.status!=='ended'?[{
   id:'1fbb42fa-fda8-4199-bf05-5d10c08baf0f',school:'North Ridge High',athlete:'Al•••@example.test',guardian:'Pa•••@example.test',
   role:schoolOffice?'office':familyFixture.band==='teen'?'athlete':'guardian',status:familyFixture.status,expires:'2030-01-05T00:00:00Z',
  }]:[]
  const offices=schoolOffice?[{id:'ec99138c-f339-49b9-a129-991da1fc55b9',school:'North Ridge High'}]:[]
  if(schoolOffice&&new URL(location.href).searchParams.has('two-offices')){
   offices.push({id:'ec99138c-f339-49b9-a129-991da1fc55ba',school:'West Valley Academy of Arts & Sciences · Girls’ Junior Varsity Tennis'})
  }
  if(new URL(location.href).searchParams.has('older-lesson')&&links.length){
   const older={...links[0],id:'b695be93-cf84-40f8-b81c-36fe59f69fc4',athlete:'Jo•••@example.test',
    school:'Oak Park Tennis',status:'linked',lesson:true,feedback:1}
   links.unshift(older)
  }
  return Response.json({ok:true,owner,band:familyFixture.band,offices,links})
 }
 if(tiqUrl.pathname==='/api/mobile/email'&&new URL(location.href).searchParams.has('launch-audit'))return Response.json({ok:true},{status:202})
 if(tiqUrl.pathname==='/api/mobile/coach/overview'&&(new URL(location.href).searchParams.has('coach-challenge')||new URL(location.href).searchParams.get('studio')==='pro')){
  return Response.json({ok:true,owner:currentNavigationOwner(),day:tiqUrl.searchParams.get('day'),checkedAt:new Date().toISOString(),
   more:false,limited:false,counts:{feedback:0,plan:0,reassess:0},rows:[],priorities:[]})
 }
 if(new URL(location.href).searchParams.has('tiq-growth')&&['/api/mobile/first-party/tiq','/api/mobile/first-party/tiq/plans','/api/mobile/coach/overview','/api/mobile/coach/assessments','/api/mobile/coach/connection','/api/mobile/coach','/api/player/coach-assignments','/api/player/level-up-sessions','/api/mobile/coach/messages'].includes(tiqUrl.pathname)){
  const server=(window as unknown as {tiqGrowthServer:(request:{owner:string;method:string;url:string;write:unknown})=>Promise<{status:number;body:unknown}>}).tiqGrowthServer
  const result=await server({owner:currentNavigationOwner(),method:init?.method??'GET',url:tiqUrl.href,write:init?.body?JSON.parse(String(init.body)):null})
  return Response.json(result.body,{status:result.status})
 }
 if(tiqUrl.pathname==='/api/mobile/first-party/tiq-performance'){
  const api=(window as unknown as {performanceServer?:()=>Promise<unknown>}).performanceServer
  return api?Response.json(await api()):Response.json({ok:false},{status:503})
 }
 if(tiqUrl.pathname==='/api/mobile/first-party/tiq-progress'){
  if(tiqUrl.search==='?collection=skill-goals'){
   const service=(window as unknown as {skillGoalServer?:(write:unknown)=>Promise<{status:number;body:unknown}>}).skillGoalServer
   if(!service)return Response.json({ok:false},{status:503})
   const result=await service(init?.body?JSON.parse(String(init.body)):null)
   return Response.json(result.body,{status:result.status})
  }
  const server=(window as unknown as {privateProgressServer?:(write:unknown)=>Promise<{status:number;body:unknown}>}).privateProgressServer
  if(!server)return Response.json({ok:false},{status:503})
  const r=await server(init?.body?JSON.parse(String(init.body)):null)
  return Response.json(r.body,{status:r.status})
 }
 if(tiqUrl.pathname==='/api/mobile/first-party/tiq'&&new URL(location.href).searchParams.has('tiq-account')){
  const server=(window as unknown as {tiqAccountServer:(request:{owner:string;method:string;student:string|null;cursor:string|null;write:unknown})=>Promise<{status:number;body:unknown}>}).tiqAccountServer
  const result=await server({owner:currentNavigationOwner(),method:init?.method??'GET',student:tiqUrl.searchParams.get('student'),cursor:tiqUrl.searchParams.get('cursor'),write:init?.body?JSON.parse(String(init.body)):null})
  return Response.json(result.body,{status:result.status})
 }
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href)
 const completionReply=await completionPreview(currentNavigationOwner(),url,init?.method||'GET',init?.body)
 if(completionReply)return completionReply
 if(url.pathname==='/api/mobile/first-party/partner-challenge'&&new URL(location.href).searchParams.has('partner-week')){
  const f=Reflect.get(window,'partnerWeekFixture')
  const owner=currentNavigationOwner(),base={ok:true,releaseScope:'first-party',owner}
  if(url.searchParams.has('medals'))return Response.json({...base,best:3})
  const data=init?.body?JSON.parse(String(init.body)):Object.fromEntries(url.searchParams)
  const session=playerChatFixture.partnerSessions.find(s=>s.id===data.practice&&s.myEvent===data.event)
  if(!session)return Response.json({ok:false},{status:403})
  if(init?.body){
   f.writes.push(data)
   if(f.revision!==data.revision)return Response.json({ok:false},{status:409})
   f.mine=data.action==='count'
   f.revision=crypto.randomUUID()
   if(f.lost){f.lost=false;return Response.json({ok:false},{status:503})}
  }
  const run=f.mine&&f.partner?3:2
  return Response.json({...base,practice:data.practice,event:data.event,challenge:{mine:f.mine,partner:f.partner,
   revision:f.revision,thisWeek:run===3,streak:run,best:run,status:'ready'}})
 }
 if(url.origin===location.origin)return originalFetch(input,init)
 if(url.pathname==='/api/mobile/first-party/leagues/draft'){
  const owner=currentNavigationOwner()
  if(init?.method==='POST'){
   const write=JSON.parse(String(init.body)) as LeagueDraftWrite
   leagueDraftFixture.writes.push(write)
   if(leagueDraftFixture.writes.length===1&&!leagueCheckoutFixture.enabled){
    leagueDraftFixture.saved={draft:write.draft,revision:write.revision}
    return Response.json({ok:false,scope:'first-party'},{status:503})
   }
   if(leagueDraftFixture.saved&&leagueDraftFixture.saved.revision!==write.revision&&leagueDraftFixture.saved.revision!==write.expected){
    return Response.json({ok:false,scope:'first-party',code:'stale'},{status:409})
   }
   leagueDraftFixture.saved={draft:write.draft,revision:write.revision}
  }
  return Response.json({ok:true,scope:'first-party',owner,saved:leagueDraftFixture.saved})
 }
 if(url.pathname==='/api/mobile/first-party/leagues/publish'){
  const draft=url.searchParams.get('draft')
  const state=leagueCheckoutFixture
  const common={ok:true,scope:'first-party',owner:currentNavigationOwner(),draft}
  if(!state.enabled)return Response.json({...common,available:false})
  if(draft!==leagueDraftFixture.saved?.revision)return Response.json({ok:false,code:'stale'},{status:409})
  let start=false
  let transactionId:string|undefined
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body))
   if(body.action==='prepare'&&body.expected===draft&&state.state==='ready'){
    state.state='pending';state.token=body.token;start=true
   }
   if(body.action==='cancel'&&body.token===state.token&&state.state==='pending'){
    state.state='ready';state.token=''
   }
   if(body.action==='reconcile'&&body.signedTransaction==='fixture.checkout.'+state.token){
    state.state='paid';transactionId='102'
    if(state.loseReceipt){
     state.loseReceipt=false
     return Response.json({ok:false},{status:503})
    }
   }
  }
  return Response.json({...common,available:true,canStart:true,environment:leagueCheckoutEnvironment,productId:'com.tenaceiq.app.league.publish',
   checkout:{state:state.state,...(state.token?{token:state.token}:{}),...(start?{start:true}:{}),
    ...(state.state==='paid'?(leagueCheckoutEnvironment==='Production'?{publicId:leagueCheckoutPublication}:
      leaguePrivateWorkspace?{publicId:null,privateId:leagueCheckoutPublication}:{}):{})},transactionId})
 }
 if(playerChatFixture.enabled&&url.pathname==='/api/mobile/first-party/player-chats/branding'){
  const {room,preset}=JSON.parse(String(init?.body))
  if(!playerChatFixture.group||room!==playerChatFixture.room)return Response.json({ok:false},{status:403})
  playerChatFixture.logo=preset?'tiq-icon:'+preset:''
  return Response.json({ok:true,releaseScope:'first-party',owner:currentNavigationOwner(),roomId:room,hasLogo:Boolean(preset),preset})
 }
 if(playerChatFixture.enabled&&url.pathname==='/api/mobile/first-party/player-chats'){
  const state=playerChatFixture
  const owner=currentNavigationOwner()
  const base={ok:true,releaseScope:'first-party',owner}
  const contact={id:state.player,name:'Jamie'}
  const contacts=state.emptyContacts?[]:[contact,...(state.savedNewContact?[state.newContact]:[]),...(state.inviteGroup?[state.thirdContact]:[])]
  for(let i=0;i<inboxActivityFixture.extraContacts;i++){
   contacts.push({id:'1901ee10-317a-4eb5-a211-'+String(i+1).padStart(12,'0'),
    name:['Alex Rivera','Blair Chen','Cameron West','Daniela Ortiz'][i]??'Taylor '+String(i+1).padStart(2,'0')})
  }
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body)) as {action:string;token?:string;id?:string;text?:string;members?:string[];target?:string;startsAt?:string;court?:string;capacity?:number;response?:'in'|'out';request?:string;revision?:string;ticket?:string}
   // Only synthetic invitation tokens are recorded by this browser fixture.
   if(body.action.startsWith('time_')){
    state.matchCalls.push(body)
    if(state.matchDenied||!state.matching||body.id!==state.newContact.id)
     return Response.json({...base,ok:false,message:'Matching is unavailable for this connection.'},{status:403})
    if(body.action!=='time_check'){
     if(body.revision!==state.matchRevision)return Response.json({...base,ok:false},{status:409})
     state.matchRevision=crypto.randomUUID()
     state.matchMine=body.action==='time_stop'?[]:Reflect.get(body,'picks').map((p:{start:string})=>p.start)
    }
    return Response.json({...base,times:{id:body.id,mine:state.matchMine,shared:state.matchMine.filter(s=>state.matchOther.includes(s)),
     partnerIn:!!state.matchOther.length,revision:state.matchRevision,retryAt:state.matchRevision?new Date(Date.now()+86400000).toISOString():null}})
   }
   if((body.action==='preview'||body.action==='join')&&body.token)state.inviteCalls.push({action:body.action,token:body.token})
   if(body.action==='report'||body.action==='report_block'){
    state.safetyCalls.push(body)
    if(state.failSafetyOnce){
     state.failSafetyOnce=false
     return Response.json({...base,ok:false},{status:503})
    }
    return Response.json(base)
   }
   if(state.hitEnabled){
    const action=parseChatHitAction(body)
    if(action?.action==='hit_propose'||action?.action==='hit_suggest'){
     if(action.action==='hit_propose'&&action.matchedPlayer){
      const at=hittingPlanStart(action)!.toISOString()
      if(!state.matchMine.includes(at)||!state.matchOther.includes(at)||action.matchedPlayer!==state.newContact.id)
       return Response.json({...base,ok:false,message:'This time is no longer shared. Compare again in Contacts.'},{status:409})
     }
     if(action.action==='hit_suggest'&&state.hit?.status==='accepted')state.confirmedHit=state.hit
     state.hit={...action,startsAt:hittingPlanStart(action)!.toISOString(),proposedBy:owner,status:'proposed'}
    }
    if(action?.action==='hit_reply'&&state.hit){
     if(action.choice&&!state.hit.offeredStarts?.includes(action.choice))return Response.json({error:'Invalid choice'},{status:409})
     state.hit=action.response==='declined'&&state.confirmedHit?state.confirmedHit:{
       ...state.hit,...(action.choice?hitOption(action.choice):{}),offeredStarts:undefined,status:action.response}
     state.confirmedHit=undefined
    }
    if(action?.action==='hit_cancel'&&state.hit){
     state.hit=action.id===state.hit.id&&state.confirmedHit?state.confirmedHit:{...(state.confirmedHit??state.hit),status:'cancelled'}
     state.confirmedHit=undefined
    }
   }
   if(body.action==='group'||body.action==='direct'){
    if(body.action==='direct'&&body.target)state.directVisits.push(body.target)
    state.group=body.action==='group'
    state.title=state.group?body.text??'':contacts.find(player=>player.id===body.target)?.name??'Jamie'
    state.groupMembers=body.members??[]
    return Response.json({...base,roomId:state.room})
   }
   if(body.action==='share_rating'||body.action==='hide_rating'){
    state.personalCalls.push(body)
    state.sharedRating=body.action==='share_rating'?Reflect.get(body,'rating'):undefined
    return Response.json(base)
   }
   if(body.action==='favorite'||body.action==='unfavorite'||body.action==='seen_connection'){
    if(body.action==='seen_connection')state.connectionSeen=true
    else state.favorite=body.action==='favorite'
    return Response.json(base)
   }
   if(body.action==='personal_invite'||body.action==='renew_link'){
    if(body.action==='renew_link'){
     if(body.id==='ddee9876-1234-4321-9abc-000000000111')state.expired=false
     state.personalInvites=state.personalInvites.filter(item=>item.id!==body.id)
    }
    state.personalCalls.push(body)
    const link={id:crypto.randomUUID(),expiresAt:new Date(Date.now()+604800000).toISOString()}
    state.personalInvites.push(link)
    return Response.json({...base,inviteId:link.id,expiresAt:link.expiresAt})
   }
   if(body.action==='revoke_personal'){
    state.personalCalls.push(body)
    state.personalInvites=state.personalInvites.filter(link=>link.id!==body.id)
    return Response.json(base)
   }
   if(body.action==='invite')return Response.json({...base,expiresAt:'2026-11-20T10:00:00Z'})
   if(body.action==='preview'){
    const unavailable=state.inviteUnavailable,fail=state.invitePreviewFailures>0
    if(fail)state.invitePreviewFailures--
    if(state.holdInvitePreview){state.holdInvitePreview=false;state.invitePreviewPending=true;await new Promise<void>(resolve=>{state.releaseInvitePreview=resolve});state.invitePreviewPending=false}
    if(fail)return Response.json({...base,ok:false},{status:503})
    if(unavailable)return Response.json({...base,ok:false,message:'This invitation is no longer available. Ask the sender for a new link.'},{status:404})
    return Response.json({...base,invite:state.inviteGroup?{group:true,title:'Friday practice'}:{group:false,title:state.newContact.name}})
   }
   if(body.action==='join'){
    if(state.holdInviteJoin){state.holdInviteJoin=false;state.inviteJoinPending=true;await new Promise<void>(resolve=>{state.releaseInviteJoin=resolve});state.inviteJoinPending=false}
    if(state.inviteGroup){
     state.group=true
     state.title='Friday practice'
     return Response.json({...base,roomId:state.room})
    }
    state.savedNewContact=true
    return Response.json({...base,contact:state.newContact.id})
   }
   if(body.action==='add'&&body.target&&!state.groupMembers.includes(body.target))state.groupMembers.push(body.target)
   if (state.group&&body.action.startsWith('exhibition_')) {
    const op=parseExhibitionAction(body)
    if (!op) throw Error('Unknown exhibition action')
    const game=state.exhibitions.find(g=>g.id===op.id)
    const me={id:owner,name:'Avery'}
    if(op.action==='exhibition_create')state.exhibitions.unshift({id:op.id,clubId:op.clubId,spots:op.spots,upcoming:true,
     startsAt:hittingPlanStart(op)!.toISOString(),playing:true,count:1,players:[me],result:null})
    if(game&&op.action==='exhibition_reply'){
     game.playing=op.playing;game.players=game.players.filter(p=>p.id!==owner)
     if(op.playing)game.players.push(me)
     game.count=game.players.length
    }
    if(game&&op.action==='exhibition_score')game.result={partner:op.partner,score:op.score,wins:1,losses:0}
    if(game&&op.action==='exhibition_sub'){
     if(game.opening!==op.opening||game.count===game.spots)throw Error('Wrong opening')
     game.requested=true
    }
    if(game&&op.action==='exhibition_clear')game.result=null
    if(op.action==='exhibition_cancel')state.exhibitions=state.exhibitions.filter(g=>g!==game)
    return Response.json(base)
   }
   const pollAction=parsePracticePollAction(body)
   if(pollAction){
     const poll=state.practicePoll
     if(pollAction.action==='poll_create'){
       state.practicePoll={id:pollAction.id,court:stLouisHittingClubs.find(c=>c.id===pollAction.clubId)!.name,
         capacity:pollAction.capacity,replies:0,voted:false,options:pollAction.starts.map(startsAt=>({startsAt,count:0,mine:false}))}
     }else if(!poll||poll.id!==pollAction.id)return Response.json({...base,ok:false},{status:409})
     else if(pollAction.action==='poll_vote'){
       state.pollVotes.push(body)
       if(!poll.voted)poll.replies++
       poll.voted=true
       for(const slot of poll.options){
         const mine=pollAction.starts.includes(new Date(slot.startsAt).toISOString())
         slot.count+=Number(mine)-Number(slot.mine)
         slot.mine=mine
       }
     }else{
       if(pollAction.action==='poll_post'){
         state.practice={id:poll.id,revision:crypto.randomUUID(),startsAt:pollAction.choice,court:poll.court,
           capacity:poll.capacity,mine:null,inCount:0,players:[]}
       }
       state.practicePoll=null
     }
     return Response.json(base)
   }
   if(body.action==='practice_create'&&body.id&&body.startsAt&&body.court&&body.capacity){
    state.practice={id:body.id,revision:crypto.randomUUID(),startsAt:body.startsAt,court:body.court,capacity:body.capacity,mine:null,inCount:0,players:[]}
   }
   if(state.weekly&&body.action==='practice_join_dates'){
    const input=parseGroupPracticeAction(body)
    if(input?.action!=='practice_join_dates')return Response.json({ok:false},{status:400})
    const dates=[state.practice,...state.weekly.later]
    const picked=input.dates.map(({id,revision})=>dates.find(day=>day?.id===id&&day.revision===revision))
    if(picked.some(day=>!day||day.mine==='out'||day.queue?.mine||(!day.mine&&day.inCount+(day.queue?.held??0)>=day.capacity)))
      return Response.json({...base,ok:false,message:'A practice changed. No new dates were added.'},{status:409})
    for(const day of picked){
      if(!day||day.mine==='in')continue
      day.mine='in';day.inCount++
      day.players.push({id:owner,name:'Avery'})
      if(day.queue)day.queue.reminder={minutes:120,version:crypto.randomUUID(),muted:false,phone:true}
    }
    return Response.json(base)
   }
   if(state.weekly&&(body.action==='practice_weeks'||body.action==='practice_attendance')){
    const input=parseGroupPracticeAction(body)
    if(input?.action==='practice_weeks'){
     const [first,...later]=input.starts.map((startsAt,index)=>({
      id:index?crypto.randomUUID():input.id,revision:crypto.randomUUID(),startsAt,court:input.court,capacity:input.capacity,
      mine:null,inCount:0,players:[],queue:{waiting:0,held:0,mine:null},
     }))
     state.practice=first
     state.weekly.later=later
    }else if(input?.action==='practice_attendance'){
     const player=state.weekly.attendance.find(day=>day.id===input.id)?.players.find(person=>person.id===input.player)
     if(!player||player.attended!==input.previous)return Response.json({ok:false},{status:409})
     player.attended=input.attended
    }
    return Response.json(base)
   }
   const selectedPractice=[state.practice,...state.weekly?.later??[]].find(event=>event?.id===body.id)
   if(body.action==='practice_edit'&&selectedPractice&&body.request&&body.startsAt&&body.court&&body.capacity){
    Object.assign(selectedPractice,{revision:body.request,startsAt:body.startsAt,court:body.court,capacity:body.capacity})
   }
   if(body.action==='practice_reminder'){
    const event=selectedPractice,reminder=event?.queue?.reminder
    const value=body as unknown as {minutes:import('../../lib/group-practice-contract').PracticeLead;version:string}
    if(!event||event.mine!=='in'||!reminder||reminder.version!==value.version||event.id!==body.id||event.revision!==body.revision)
     return Response.json({...base,ok:false,message:'Practice changed. Review the latest details.'},{status:409})
    reminder.minutes=value.minutes
    reminder.version=crypto.randomUUID()
    return Response.json(base)
   }
   if(['practice_wait','practice_leave_queue','practice_claim'].includes(body.action)){
    const event=selectedPractice,q=event?.queue
    if(!q||!event||event.id!==body.id||event.revision!==body.revision)return Response.json({ok:false},{status:409})
    if(body.action==='practice_wait'){
     q.mine={ticket:crypto.randomUUID(),position:++q.waiting,until:null,notice:'phone'}
    }else{
     if(!q.mine||q.mine.ticket!==body.ticket)return Response.json({ok:false},{status:409})
     if(body.action==='practice_claim'){
      event.mine='in';event.inCount++;event.players.push({id:owner,name:'Avery'})
      q.reminder={minutes:120,version:crypto.randomUUID(),phone:true,muted:false}
     }
     if(q.mine.until)q.held--
     q.waiting--;q.mine=null
    }
    return Response.json(base)
   }
   if(body.action==='practice_reply'&&selectedPractice&&body.response){
    const going=body.response==='in'
    if(!going&&selectedPractice.queue)delete selectedPractice.queue.reminder
    if(going&&state.weekly&&selectedPractice.queue)selectedPractice.queue.reminder={minutes:60,version:crypto.randomUUID(),muted:false,phone:true}
    Object.assign(selectedPractice,{mine:body.response,inCount:Number(going),players:going?[{id:owner,name:'Avery'}]:[]})
   }
   if(body.action==='practice_cancel'&&selectedPractice){
    if(selectedPractice===state.practice)state.practice=state.weekly?.later.shift()??null
    else if(state.weekly)state.weekly.later=state.weekly.later.filter(event=>event!==selectedPractice)
   }
   if(body.action==='score_check_reply'){
    const post=state.outgoing.find(item=>item.id===body.id)
    const decision=Reflect.get(body,'decision')
    if(!post||post.scoreCheck!=='pending'||post.author===owner||state.group)return Response.json({...base,ok:false},{status:409})
    post.scoreCheck=decision
    teamResultFixture.checks=teamResultFixture.checks.filter(row=>row.messageId!==post.id)
    state.checks.push({decision,...(body.text?{text:body.text}:{})})
    return Response.json(base)
   }
   if(body.action==='partner_arrival'||body.action==='partner_reminder'||body.action==='partner_recap'||body.action==='partner_again'){
    const update=body as unknown as import('../../lib/partner-practice').PartnerUpdate
    const slot=state.partnerSessions.find(item=>item.id===update.practice)
    if(!slot||slot.revision!==update.revision)return Response.json({...base,ok:false,message:'This practice changed. Check the latest details.'},{status:409})
    state.partnerActions.push(body)
    if(update.action==='partner_again'){
     state.partnerOffer={id:update.id,by:owner,date:update.date,time:update.time,clubId:update.clubId,cardId:update.cardId,focus:update.focus}
     return Response.json({...base,messageId:update.id})
    }
    slot.revision=update.id
    slot.minutes=update.action==='partner_reminder'?update.minutes:0
    if(update.action==='partner_arrival')slot.arrival=update.arrival
    if(update.action==='partner_recap'){slot.shared=true;slot.nextFocus=update.next}
    if(update.action!=='partner_reminder'){
     const text=update.action==='partner_recap'?'Practice recap · Return Depth Lane\nWhat worked: '+update.win+'\nNext time: '+update.next
      :{way:'I’m on my way to practice.',here:'I’m here for practice.',late:'I’m running late for practice.'}[update.arrival]+' · Return Depth Lane'
     state.outgoing.push({id:update.id,name:'Avery',author:owner,body:text,createdAt:new Date().toISOString()})
    }
    return Response.json({...base,revision:update.id,messageId:update.id})
   }
   if(body.action==='partner_reply'&&body.id){
    const offer=state.partnerOffer
    const reply=body as unknown as import('../../lib/partner-practice').PracticeReply
    if(!offer||offer.id!==reply.offer)return Response.json({...base,ok:false,message:'That invitation changed or expired.'},{status:409})
    state.partnerActions.push(body)
    state.partnerOffer=reply.response==='suggest'?{...offer,id:body.id,by:owner,date:reply.date,time:reply.time}:null
    if(reply.response==='accept')state.partnerSessions.unshift({...offer,revision:offer.id,phase:'scheduled',phone:true,muted:false,minutes:0,shared:false,partnerShared:false})
    return Response.json({...base,messageId:body.id})
   }
   if(body.action==='send'&&body.id&&body.text){
    const share=Reflect.get(body,'practice')
    if(share){
     state.partnerActions.push(body)
     state.partnerOffer={id:body.id,by:owner,date:share.date,time:share.time,cardId:share.cardId,clubId:share.clubId}
    }
    state.outgoing.push({id:body.id,name:'Avery',author:owner,body:body.text,createdAt:'2026-11-13T19:00:00Z'})
    return Response.json({...base,messageId:body.id})
   }
   return Response.json(base)
  }
  if(state.failJoinedRead&&(state.savedNewContact||state.group&&url.searchParams.get('room')===state.room)){
   state.failJoinedRead=false
   return Response.json({...base,ok:false},{status:503})
  }
  if(url.searchParams.has('rematch')){
   const hit=state.rematchSource
   if(!hit||hit.id!==url.searchParams.get('rematch')||!personalMatchFixture.rows.some(row=>row.owner_user_id===owner&&row.chat_hit_id===hit.id)){
    return Response.json({...base,ok:false,message:'This hitting partner is no longer available in Chats.'},{status:404})
   }
   return Response.json({...base,rematch:{room:hit.room,clubId:hit.clubId}})
  }
  if(state.holdRoomRead&&url.searchParams.get('room')===state.room){
   state.holdRoomRead=false
   await new Promise<void>(resolve=>{state.releaseRoomRead=resolve})
  }
  const currentHit=state.hit&&Date.parse(state.hit.startsAt)>Date.now()?state.hit:null
  const confirmedHit=state.confirmedHit&&Date.parse(state.confirmedHit.startsAt)>Date.now()?state.confirmedHit:undefined
  if(state.failDirectRead&&url.searchParams.get('room')===state.room){
   state.failDirectRead=false
   return Response.json({...base,ok:false,message:'Connection interrupted.'},{status:503})
  }
  const partner=state.connectionCards&&!state.wrongPartner?contacts.find(p=>p.id===state.directVisits.at(-1)):undefined
  const earlier=state.historyCursor&&url.searchParams.get('before')===state.historyCursor
  if(url.searchParams.get('room')===state.room)return Response.json({...base,room:{
   id:state.room,title:state.title,group:state.group,manage:state.group&&!state.practiceGuest&&(!state.inviteGroup||!new URL(location.href).searchParams.has('link')),more:!!state.historyCheck&&!earlier,
   members:state.group?contacts.filter(player=>state.groupMembers.includes(player.id)):[partner??contact],
   messages:state.outgoing.filter(post=>earlier?post.id===state.historyCheck:post.id!==state.historyCheck),logo:state.logo,
   ...(!state.group&&new Headers(init?.headers).get('X-TiQ-Partner-Practice')==='1'?{partnerOffer:state.partnerOffer,partnerSessions:state.partnerSessions}:{}),
   ...(state.group&&state.practices?{practice:state.practice,practicePoll:state.practicePoll}:{}),
   ...(state.group&&state.practices&&new Headers(init?.headers).get(weeklyPracticeHeader)==='1'?{weekly:state.weekly}:{}),
   ...(state.group&&state.practices&&new Headers(init?.headers).get(exhibitionHeader)==='1'?{exhibitions:state.exhibitions}:{}),
   ...(!state.group&&state.hitEnabled&&new Headers(init?.headers).get(chatHitsHeader)==='1'?
    new Headers(init?.headers).get(chatHitChangesHeader)==='1'?{hit:currentHit,confirmedHit,canSuggestHit:true,canOfferTimes:true}:
      {hit:confirmedHit??currentHit}:{}),
  }})
  inboxActivityFixture.playerReads++
  const rooms=state.title?[{id:state.room,title:state.title,group:state.group,unread:inboxActivityFixture.playerUnread,
   logo:state.logo,activityAt:inboxActivityFixture.player}]:[]
  for(let index=0;index<inboxActivityFixture.extraRooms;index++){
   rooms.push({id:'91d60c11-2570-474f-8ff2-'+String(index+1).padStart(12,'0'),title:'Practice group '+(index+1),
    group:true,unread:false,logo:'',activityAt:new Date(Date.UTC(2026,10,13,22,-index)).toISOString()})
  }
  const connections=state.connectionCards?{
   cards:contacts.map(c=>({id:c.id,played:c.name==='Morgan'?3:0,favorite:c.name==='Morgan'&&state.favorite,
    ...(state.matching&&c.id===state.newContact.id&&new Headers(init?.headers).get('X-TiQ-Partner-Times')==='1'?
      {matching:state.matchMine.length?'waiting':state.matchOther.length?'invited':'ready'}:{}),
    ...(c.name==='Morgan'?{tiq:6.4,shared:state.sharedRating,lastPlayed:'2026-11-20T13:30:00.000Z'}:{})})),
   history:[{id:'eebb7890-1234-4321-9abc-000000000111',player:state.newContact.id,seen:state.connectionSeen,expiresAt:new Date().toISOString()},
    ...(state.expired?[{id:'ddee9876-1234-4321-9abc-000000000111',seen:false,expiresAt:new Date(Date.now()-86400000).toISOString()}]:[])]
  }:undefined
  return Response.json({...base,contacts,rooms,personalInvites:state.personalInvites,connections})
 }
 if(url.pathname==='/api/mobile/first-party/updates'){
  if(playerChatFixture.exhibitions.length&&new Headers(init?.headers).get(exhibitionHeader)!=='1')throw Error('Missing match alert capability')
  const hit=playerChatFixture.confirmedHit??playerChatFixture.hit,owner=currentNavigationOwner()
  const rows=firstPartyUpdatesFixture.hitReminders
  if(hit?.status!=='accepted')rows.length=0
  else if(rows[0]?.schedule_event_id!==hit.id){
   rows.splice(0,rows.length,{id:hit.id,recipient_profile_id:owner,notification_type:'schedule',title:'Hit coming up',
    body:'See the confirmed time and get directions to your club.',href:'/chats?room='+hit.room+'&hit='+hit.id,
    conversation_id:hit.room,schedule_event_id:hit.id,read_at:null,created_at:hit.startsAt})
  }
  return firstPartyUpdatesPreview(init?.method||'GET',url,init?.body,owner)
 }
 if(url.pathname==='/api/mobile/first-party/setup'){
  setupFixture.requests++
  if(setupFixture.unavailable)return Response.json({ok:false,releaseScope:'first-party'},{status:503})
  return Response.json({ok:true,owner:currentNavigationOwner(),releaseScope:'first-party',
   tracks:[{tier:'free',done:['account']},{tier:'captain',done:setupFixture.done}],
   ...(new URL(location.href).searchParams.has('medal-case')?{coachMedals:new URL(location.href).searchParams.has('medal-offline')?null:[
    {medal:'sportsmanship',title:'Mixed doubles match'},{medal:'improvement',title:'Baseline recovery drill',assignmentId:'training-new-review',awardedAt:'2026-12-03T12:00:00Z'},
    {medal:'performance',title:'Serve placement'},{medal:'consistency',title:'Crosscourt control'},
    {medal:'improvement',title:'Baseline recovery drill',assignmentId:'training-finished',reviewedAt:'2026-11-06T18:00:00Z'},{medal:'improvement',title:'Forehand depth & control'},
   ]}:{}),
   competitionProfileLinked:setupFixture.competitionProfileLinked,competitionTrophies:setupFixture.competitionTrophies})
 }
 if(url.pathname==='/api/mobile/email'){
  const body=JSON.parse(String(init?.body)) as {email:string;acceptedTerms:boolean}
  signupJourneyFixture.codeRequests.push(body)
  return Response.json({ok:body.acceptedTerms===true},{status:body.acceptedTerms===true?202:400})
 }
 if(url.pathname==='/api/mobile/account'&&(!init?.method||init.method==='GET'))return Response.json({
  ok:true,email:'captain@example.test',fulfillment:'automated',reviewDays:7,verificationRequired:false,request:null,
 })
 if(privateTeam&&url.pathname==='/api/team-rooms/polls'&&new URL(location.href).searchParams.has('practice-poll')){
  if(init?.method==='POST'){
   const a=JSON.parse(String(init.body))
   if(a.action!=='create'||practicePoll)return Response.json({ok:false},{status:409})
   practicePoll={id:a.id,roomId:privateTeam.id,question:a.question,options:a.options.map((label:string,index:number)=>({label,count:index===1?1:0})),total:1,mine:null,revision:1,closed:false,canClose:true}
  }
  return Response.json({ok:true,teamPoll:1,scope:privateTeam,owner:currentNavigationOwner(),poll:practicePoll})
 }
 if(url.pathname.includes('/calendar'))calendarPaths.push(url.pathname)
 if(/^\/api\/(team-rooms(?:\/|$)|mobile\/(team-invites|captain\/invites|chats\/unread)$)/.test(url.pathname))firstPartyTeamFixture.integratedReads++
 if(privateTeam&&url.pathname==='/api/mobile/practices/cover'){
  const {eventId,action,reserve}=JSON.parse(String(init?.body))
  const owner=currentNavigationOwner()
  if(action==='readiness')return Response.json({ok:true,owner,eventId,result:{
   signed:8,here:5,waiting:2,absent:2,open:0,pending:readinessReads++===0?1:0,covered:readinessReads>1?1:0,round:2
  }})
  if(action==='reply'||action==='next'){
   const next={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa74',name:'Taylor'}
   if(action==='next'&&reserve!==next.id)return Response.json({ok:false},{status:409})
   return Response.json({ok:true,owner,eventId,result:{court:3,round:1,team:'Baseline Aces',player:action==='next'?next.name:'Drew',
    status:action==='next'?'sent':practiceCoverState,next:practiceCoverState==='accepted'?null:next}})
  }
  if(action==='offer'){
   practiceCoverState='pending'
   const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa68'
   firstPartyUpdatesFixture.practiceReminders.push({id,recipient_profile_id:privateTeammate,notification_type:'schedule',title:'Practice cover',
    body:'Court 3',href:'/team-room?practiceCover='+eventId+'&room='+privateTeam.id+'&offer='+id,conversation_id:privateTeam.id,schedule_event_id:eventId,read_at:null,created_at:'2026-11-13T00:00:00.000Z'})
  }
  if(action==='accept'||action==='decline')practiceCoverState=action==='accept'?'accepted':'declined'
  const result=['offer','list'].includes(action)?practiceCoverState?[{absent:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',reserve:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',court:3,status:practiceCoverState}]:[]:
   {status:practiceCoverState,team:'Baseline Aces',court:3,round:1,expires:new Date(Date.now()+300000).toISOString()}
  return Response.json({ok:true,eventId,owner,result})
 }
 if(privateTools&&privateTeam&&['/api/mobile/captain/practices/season','/api/mobile/captain/practices/courts','/api/mobile/practices/series','/api/mobile/captain/practices/series','/api/mobile/captain/practices/attendance','/api/mobile/captain/practices','/api/mobile/captain/practices/create','/api/mobile/captain/practices/share','/api/mobile/captain/practices/reminder','/api/mobile/practices','/api/mobile/practices/calendar.ics'].includes(url.pathname)){
  if(practiceTravelFixture.enabled)practiceTravelFixture.requests.push({path:url.pathname,method:init?.method||'GET',body:init?.body?JSON.parse(String(init.body)):null})
  if(practiceCopyScenario)practiceCopyFixture.requests.push({path:url.pathname,method:init?.method||'GET',body:init?.body?JSON.parse(String(init.body)):null})
  const owner=currentNavigationOwner(),scope=privateTeam
  const params=url.pathname.endsWith('/captain/practices/series')||url.pathname.endsWith('/captain/practices/season')||url.pathname.endsWith('/captain/practices/courts')?new URLSearchParams(JSON.parse(String(init?.body))):url.searchParams
  if(params.get('team')!==scope.teamName||params.get('league')!==scope.leagueName||
     params.get('flight')!==scope.flight)return Response.json({ok:false},{status:403})
  const base={ok:true,owner,scope,more:false}
  if(url.pathname.endsWith('/captain/practices/season')){
   if(params.has('roster'))return Response.json({...base,pairs:[
    {ids:['10000000-0000-4000-8000-000000000001','77777777-7777-4777-8777-777777777777'],played:4,wins:2,losses:1,ties:1,won:19,total:32},
    {ids:['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'],played:5,wins:5,losses:0,ties:0,won:30,total:32}
   ]})
   if(params.get('start')==='2026-12-14'&&params.get('end')==='2026-12-19'){
    const target=params.get('eventId')===privatePractice?.id&&params.get('revision')===privatePractice?.updatedAt
    const suggested=target?{name:'Sam & Kai',met:1,ids:['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa0','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2']}:undefined
    return Response.json({...base,rotation:target?{eventId:privatePractice?.id,snapshot:(location.search.includes('stale-pair')?'d':'c').repeat(32)}:undefined,result:{suggested,start:'2026-12-14',end:'2026-12-19',today:'2026-12-19',
     count:2,rounds:2,present:7,marked:8,months:[{month:'2026-12',present:7,marked:8}],
     players:['Sam','Alex','Kai','Rae'].map((name,i)=>({name,marked:2,present:i===3?1:2})),
     pairs:[{name:'Sam & Alex',played:1,wins:1,losses:0,ties:0,won:6,total:10},{name:'Kai & Rae',played:1,wins:0,losses:1,ties:0,won:4,total:10}],
     mix:[{name:'Sam & Kai',played:0,met:1}]}})
   }
   return Response.json({...base,result:{start:params.get('start')||'2026-09-27',end:params.get('end')||'2026-12-19',today:'2026-12-19',
    count:params.has('start')?0:2,rounds:2,present:7,marked:8,months:[{month:'2026-10',present:3,marked:4},{month:'2026-12',present:4,marked:4}],
    pairs:[{name:'Sam & Alex',played:2,wins:1,losses:1,ties:0,won:10,total:19}],
    players:[{name:'Alex',marked:2,present:2,won:10,total:19,early:{won:4,total:10},late:{won:6,total:9}}]}})
  }
  if(url.pathname.endsWith('/captain/practices/courts')){
   const {eventId,plan}=JSON.parse(String(init?.body))
   const players=['Sam','Alex','Kai','Rae'].map((name,i)=>({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'+i,name}))
   const multi=location.search.includes('practice-rotations=1')
   if(plan&&(!plan.every((x:{court:number;round?:number},i:number)=>x.court===3&&Object.keys(x).length===(multi?4:3)&&(!multi||x.round===1+Math.floor(i/4)))||plan.length!==(multi?12:4)))return Response.json({ok:false},{status:409})
   const {action,minutes,score}=JSON.parse(String(init?.body))
   if(action==='share')return Response.json({...base,eventId,result:{posted:crypto.randomUUID()}})
   if(action==='score'){
    const key=score.round+'-'+score.court
    if(score.clear)delete practiceScores[key]
    else practiceScores[key]={a:score.a,b:score.b}
   }
   if(multi){
    if(plan)sharedPracticePlan=plan
    if(action==='start')liveRound={round:1,endsAt:Date.now()+minutes*60000,finished:false}
    if(action==='pause')liveRound={round:1,pausedMs:420000,finished:false}
    if(action==='resume')liveRound={round:1,endsAt:Date.now()+420000,finished:false}
    if(action==='next')liveRound={round:2,endsAt:Date.now()+600000,finished:false}
    if(action==='finish')liveRound={round:2,finished:true}
   }
   return Response.json({...base,eventId,result:plan?{sent:3}:{players,date:'2030-06-09',archive:location.search.includes('practice-roll=1'),scores:practiceScores,attendance:{present:4,absent:1,unmarked:0},today:multi,live:liveRound,plan:sharedPracticePlan,snapshot:'c'.repeat(32)}})
  }
  if(url.pathname==='/api/mobile/practices/series'){
   if(init?.method==='PATCH'){
    if(staleSeries){staleSeries=false;return Response.json({ok:false},{status:409})}
    const changes=JSON.parse(String(init.body)).changes
    for(const change of changes){
     const row=seriesReplies.find(r=>r.id===change.eventId)!
     if(row.mine.note!==change.note)return Response.json({ok:false},{status:409})
     row.mine.response=change.response;row.mine.displayStatus=change.response
     if(row.id===privatePractice?.id)privateReply=change.response
    }
   }
   return Response.json({...base,practices:seriesReplies})
  }
  if(privatePractice&&url.pathname.endsWith('/series')){
   const revision=privatePractice.updatedAt,snapshot='a'.repeat(32)
   const {step,total,action,eventId}=JSON.parse(String(init?.body))
   const dates=Array.from({length:total},(_,i)=>({date:new Date(Date.parse('2030-06-09')+step*(i+1)*86400000).toISOString().slice(0,10),time:'18:00',conflict:false}))
   if(action==='create'){
    seriesDates=dates.map(d=>({...d,status:'proposed',upcoming:true}))
    return Response.json({...base,eventId,result:{mode:'created',count:total,alerts:1}})
   }
   if(action==='stop'){
    seriesDates=seriesDates.map(d=>({...d,status:'cancelled',upcoming:false}))
    return Response.json({...base,eventId,result:{mode:'stopped',count:seriesDates.length}})
   }
   if(action==='offers')return Response.json({...base,eventId,result:{mode:'offers',people:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Alex',waitingDate:seriesDates[1].date}]}})
   if(action==='offer'&&JSON.parse(String(init?.body)).personId==='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'){inviteSent=true;return Response.json({...base,eventId,result:{mode:'offered'}})}
   const dashboard=[{id:privatePractice.id,date:privatePractice.date,time:'18:00',status:'confirmed',upcoming:false,active:true,original:true,capacity:2,expected:0,confirmed:0,unanswered:2,waiting:0,maybe:0},
    ...seriesDates.map((d,i)=>({...d,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb'+i,invitations:inviteSent&&!i?[{name:'Alex',reply:'unanswered'}]:[],active:d.upcoming,offerable:true,original:false,capacity:i?1:2,expected:1,confirmed:0,unanswered:i?0:1,maybe:0,waiting:i?1:0}))]
   return Response.json({...base,eventId,result:seriesDates.length?{mode:'existing',dates:dashboard,snapshot}:{mode:'preview',revision,snapshot,dates,names:['Sam','Alex']}})
  }
  if(privatePractice&&url.pathname.endsWith('/attendance')){
   if(practiceCopyScenario==='impact'&&(params.get('eventId')!==privatePractice.id||params.get('stamp')!==privatePractice.updatedAt))return Response.json({ok:false},{status:409})
   if(practiceCopyScenario==='impact'&&impactFixture.conflict)return Response.json({ok:false},{status:409})
   if(practiceCopyScenario==='impact'&&impactFixture.hold)await new Promise<void>(resolve=>{impactFixture.resume=resolve})
   if(location.search.includes('practice-rotations=1')&&init?.method==='GET')return Response.json({ok:true,owner,eventId:privatePractice.id,marks:[true,true,false,null,true].map((present,i)=>({arrival:i===3?'late':null,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'+i,present}))})
   if(init?.method==='PATCH')for(const x of JSON.parse(String(init.body)).changes)attendanceFixture.set(x.id,x.present)
   return Response.json({ok:true,owner,eventId:privatePractice.id,marks:privatePractice.roster.map(p=>({id:p.id,present:attendanceFixture.get(p.id)??null,marked:3,attended:2}))})
  }
  if(url.pathname==='/api/mobile/practices/calendar.ics'){
   if(!privatePractice||owner!==privateTeammate||init?.method!=='POST')return Response.json({ok:false},{status:403})
   if(practiceTravelFixture.holdCalendar){practiceTravelFixture.holdCalendar=false;practiceTravelFixture.calendarWaiting=true;await new Promise<void>(resolve=>{practiceTravelFixture.releaseCalendar=()=>{practiceTravelFixture.calendarWaiting=false;resolve()}})}
   const intent=JSON.parse(String(init.body))
   if(intent.eventId!==privatePractice.id||intent.eventUpdatedAt!==privatePractice.updatedAt||privatePractice.status==='cancelled')return Response.json({ok:false},{status:409})
   if(practiceTravelFixture.failNextCalendar){practiceTravelFixture.failNextCalendar=false;return Response.json({ok:false},{status:503})}
   return Response.json({ok:true,owner,eventId:privatePractice.id,eventUpdatedAt:privatePractice.updatedAt,expiresAt:new Date(Date.now()+120000).toISOString(),icsUrl:'https://www.tenaceiq.com/api/mobile/practices/calendar.ics?ticket=1.'+'I'.repeat(16)+'.'+'A'.repeat(64)+'.'+'T'.repeat(22)})
  }
  if(url.pathname==='/api/mobile/practices'){
   if((init?.method||'GET')==='GET'&&practiceTravelFixture.enabled){
    if(practiceTravelFixture.failNextRead){practiceTravelFixture.failNextRead=false;return Response.json({ok:false},{status:503})}
    if(practiceTravelFixture.missingPractice)return Response.json({...base,practices:[]})
   }
   if(practiceTravelFixture.holdRead){practiceTravelFixture.holdRead=false;practiceTravelFixture.readWaiting=true;await new Promise<void>(resolve=>{practiceTravelFixture.releaseRead=()=>{practiceTravelFixture.readWaiting=false;resolve()}})}
   if(practicePlayerFixture.mode)practicePlayerFixture.requests.push({method:init?.method||'GET',body:init?.body?JSON.parse(String(init.body)):null})
   if(!privatePractice||owner!==privateTeammate)return Response.json({...base,practices:[]})
   const requestedEvent=url.searchParams.get('eventId')
   if(url.searchParams.has('invite')||requestedEvent&&requestedEvent!==privatePractice.id)return Response.json({ok:false},{status:404})
   const {id,title,date,time,endTime,facility,focus,status,updatedAt,capacity}=privatePractice
   let person=privatePractice.roster[1]
   if(init?.method==='PATCH'){
    const reply=JSON.parse(String(init.body))
    if(reply.eventId!==id||reply.personId!==person.id||status==='cancelled'||reply.eventUpdatedAt!==updatedAt)
     return Response.json({ok:false},{status:409})
    privateReply=reply.response;privateReplyNote=reply.note
    person={...person,response:privateReply,displayStatus:privateReply,respondedAt:updatedAt,confirmedAt:null}
    privatePractice.roster[1]=person
    if(practicePlayerFixture.loseNextReply){practicePlayerFixture.loseNextReply=false;return Response.json({ok:false},{status:503})}
   }
   const practice:PlayerPractice={id,title,date,time,endTime,facility,focus,status,updatedAt,capacity,
    inCount:privatePractice.roster.filter(p=>p.displayStatus==='in').length,waitlistCount:privatePractice.roster.filter(p=>p.displayStatus==='waitlist').length,mine:{...(location.search.includes('practice-recap=1')?{attended:true,rounds:[{court:3,side:'Team B'},{court:4,side:'Singles'}],live:{round:2,finished:true},court:3,side:'Team B',results:[{round:1,court:3,won:4,lost:6},{round:2,court:4,won:5,lost:3}]}:location.search.includes('practice-rotations=1')?{live:{round:2,finished:false,endsAt:Date.now()+420000},court:3,side:'Team B',rounds:[{court:3,side:'Team B'},{court:5,side:'Team A'},{court:4,side:'Team B'}]}:location.search.includes('practice-court=1')?{court:3,side:'Team B'}:{}),id:person.id,name:person.name,response:privateReply,
     displayStatus:person.displayStatus,note:privateReplyNote,confirmedAt:person.confirmedAt,updatedAt}}
   if(location.search.includes('player-series=1')){
    practice.seriesDate=true
    if(!seriesReplies.length)seriesReplies=[practice,{...practice,id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',date:'2030-06-16',mine:{...practice.mine,id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeef',note:'Bring balls'}}]
    if(staleSeries){seriesReplies[0].mine={...practice.mine,response:'in',displayStatus:'in',confirmedAt:updatedAt};seriesReplies[1].inCount=2}
    return Response.json({...base,practices:[seriesReplies[0]]})
   }
   const practices=[practice]
   if(!requestedEvent&&(init?.method||'GET')==='GET'){
    practiceTravelFixture.listReads++
    if(practiceTravelFixture.multiplePractices)practices.push({...practice,id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',title:'Saturday team practice',date:'2030-06-16',mine:{...practice.mine,id:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeef'}})
   }
   return Response.json({...base,practices})
  }
  if(privateTools!=='captain'||owner!==navigationOwner)return Response.json({ok:false},{status:403})
  if(url.pathname.endsWith('/reminder')){
   practiceReminderFixture.requests.push({method:init?.method||'GET',body:init?.body?JSON.parse(String(init.body)):null})
   if(!privatePractice||url.searchParams.get('eventId')!==privatePractice.id)return Response.json({ok:false},{status:404})
   const eventId=privatePractice.id,updatedAt=privatePractice.updatedAt
   const captainInviteeId=privatePractice.roster[0]?.id
   const recipients=privatePractice.roster.filter(person=>person.id!==captainInviteeId&&person.response==='unanswered')
    .map(({id,name})=>({id,name}))
   const saved=firstPartyUpdatesFixture.practiceReminders[0]
   if(init?.method==='PATCH'){
    const plan=JSON.parse(String(init.body))
    if(plan.cancelId&&plan.cancelId!==plannedReminder?.id)return Response.json({ok:false},{status:409})
    plannedReminder=plan.cancelId?null:{id:plan.requestId,date:new Date(Date.parse(privatePractice.date)-plan.days*86400000).toISOString().slice(0,10),count:plan.recipientIds.length}
   }
   if(init?.method!=='POST')return Response.json({...base,eventId,updatedAt,date:privatePractice.date,recipients,alreadySent:Boolean(saved),today:'2030-06-01',scheduled:plannedReminder})
   const intent=JSON.parse(String(init.body))
   const href=practiceReminderHref(scope,eventId,intent.requestId)
   if(saved)return saved.href===href?Response.json({...base,eventId,count:1}):Response.json({ok:false},{status:409})
   if(intent.updatedAt!==updatedAt)return Response.json({ok:false},{status:409})
   if(!recipients.some(person=>intent.recipientIds.includes(person.id)))return Response.json({...base,eventId,count:0})
   firstPartyUpdatesFixture.practiceReminders.push({
    id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa99',recipient_profile_id:privateTeammate,notification_type:'schedule',
    title:'Practice RSVP reminder',body:'Open practice to mark In, Out, or Maybe.',href,
    conversation_id:scope.id,schedule_event_id:eventId,read_at:null,created_at:updatedAt,
   })
   if(practiceReminderFixture.loseNextSend){practiceReminderFixture.loseNextSend=false;return Response.json({ok:false},{status:503})}
   return Response.json({...base,eventId,count:1})
  }
  if(url.pathname.endsWith('/share')){
   if(!privatePractice||url.searchParams.get('eventId')!==privatePractice.id)return Response.json({ok:false},{status:404})
   if(init?.method!=='POST')return Response.json({...base,practice:privatePractice,rsvpPath:privateRsvpPath})
   const {action,body,clientMessageId,expectedUpdatedAt}=JSON.parse(String(init.body))
   if(typeof body!=='string'||!body.endsWith('https://www.tenaceiq.com'+privatePracticeChatPath(privatePractice.id))||body.includes(privateRsvpPath))
    return Response.json({ok:false},{status:409})
   const chatRoomId=url.searchParams.get('chatRoom')
   const named=chatRoomId?namedChats.get(chatRoomId):undefined
   if(chatRoomId&&!named)return Response.json({ok:false},{status:404})
   const messages=named?.messages??firstPartyTeamMessages
   const existing=messages.find(message=>message.id===clientMessageId)
   if(existing?existing.body!==body:action!=='announce'||expectedUpdatedAt!==privatePractice.updatedAt)
    return Response.json({ok:false},{status:409})
   if(!existing){
    messages.push({id:clientMessageId,senderUserId:owner,senderName:'Sam',body,kind:'message',
     createdAt:new Date(Date.UTC(2026,10,13,0,1,messages.length)).toISOString(),isMine:true})
    if(practiceCopyScenario){
     practiceCopyFixture.announcements++
     if(practiceCopyFixture.replyOnAnnouncement&&privatePractice.roster[1]){
      const repliedAt='2026-11-13T00:00:01.000Z'
      privatePractice.roster[1]={...privatePractice.roster[1],response:'in',displayStatus:'in',respondedAt:repliedAt,updatedAt:repliedAt}
     }
    }
   }
   if(practiceCopyScenario&&practiceCopyFixture.loseNextAnnouncement&&action==='announce'){
    practiceCopyFixture.loseNextAnnouncement=false
    return Response.json({ok:false},{status:503})
   }
   return Response.json({...base,eventId:privatePractice.id,announcementId:clientMessageId,body,...(chatRoomId?{chatRoomId}:{})})
  }
  if(url.pathname.endsWith('/create')){
   if(init?.method!=='POST')return Response.json({...base,roster:practiceCopyFixture.roster})
   const {draft}=JSON.parse(String(init.body))
   const stamp='2026-11-13T00:00:00.000Z'
   privatePractice={...draft.fields,id:draft.requestId,owner,title:scope.teamName+' practice',status:'proposed',
    updatedAt:stamp,capacity:draft.capacity,inviteId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    roster:practiceCopyFixture.roster.map(person=>({...person,response:'unanswered',displayStatus:'unanswered',respondedAt:null,confirmedAt:null,updatedAt:stamp}))}
   return Response.json({...base,practice:privatePractice,requestId:draft.requestId,
    rsvpPath:privateRsvpPath})
  }
  if(init?.method==='PATCH'){
   const {action,eventId,expectedUpdatedAt,requestId,fields}=JSON.parse(String(init.body))
   if(!privatePractice||privatePractice.id!==eventId||privatePractice.updatedAt!==expectedUpdatedAt||
      !['edit_details','cancel_occurrence'].includes(action))return Response.json({ok:false},{status:409})
   const receipt={requestId,expectedUpdatedAt}
   const updatedAt=new Date(Date.parse(privatePractice.updatedAt)+1000).toISOString()
   privatePractice=action==='edit_details'
    ?{...privatePractice,...fields,editReceipt:receipt,updatedAt}
    :{...privatePractice,status:'cancelled',cancelReceipt:receipt,updatedAt}
   return Response.json({...base,practice:privatePractice})
  }
  if(privatePractice&&seriesDates.length){
   const children=seriesDates.map((d,i)=>({...privatePractice,...d,capacity:i?1:2,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb'+i,roster:privatePractice!.roster.map((r,j)=>({...r,id:'cccccccc-cccc-4ccc-8ccc-cccccccccc'+i+j,...(j===0||i?{response:'in',displayStatus:i&&j?'waitlist':'in',respondedAt:privatePractice!.updatedAt}:{})}))}))
   const requested=url.searchParams.get('eventId')
   return Response.json({...base,practices:[privatePractice,...children].filter(row=>!requested||row.id===requested)})
  }
  if(privatePractice&&location.search.includes('practice-rotations=1')){
   const roster=['Sam','Alex','Kai','Rae','Drew'].map((name,i)=>({
    id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'+i,name,response:'in',displayStatus:i===4?'waitlist':'in',
    confirmedAt:null,respondedAt:privatePractice!.updatedAt,updatedAt:privatePractice!.updatedAt
   }))
   return Response.json({...base,practices:[{...privatePractice,capacity:4,roster}]})
  }
  if(practiceCopyScenario==='impact'&&privatePractice){
   if(impactFixture.empty)return Response.json({...base,practices:[]})
   if(impactFixture.extra)return Response.json({...base,practices:[privatePractice,{
    ...privatePractice,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',date:'2026-10-27',roster:[],status:'completed',inviteId:null,
    title:'Earlier team practice with a deliberately long name to test narrow screens',focus:'Returns & recovery',
   }]})
  }
  return Response.json({...base,practices:privatePractice?[privatePractice]:[]})
 }
 if(privateTools&&privateTeam&&url.pathname==='/api/mobile/first-party/team-rooms/branding'){
  const {roomId,preset}=JSON.parse(String(init?.body))
  if(privateTools!=='captain'||roomId!==privateTeam.id)return Response.json({ok:false},{status:403})
  privateLogoUrl=preset?'tiq-icon:'+preset:''
  return Response.json({ok:true,releaseScope:'first-party',owner:currentNavigationOwner(),roomId,hasLogo:Boolean(preset),preset})
 }
 if(namedChatsFixture&&url.pathname==='/api/mobile/first-party/team-rooms/branding'){
  const {roomId,chatRoomId,preset}=JSON.parse(String(init?.body))
  const named=namedChats.get(chatRoomId),owner=currentNavigationOwner()
  if(owner!==navigationOwner||!named||roomId!==chatRoomId)return Response.json({ok:false},{status:403})
  named.logo=preset?'tiq-icon:'+preset:undefined
  return Response.json({ok:true,releaseScope:'first-party',owner,roomId,hasLogo:Boolean(preset),preset})
 }
 if(url.pathname==='/api/mobile/first-party/team-match-reminder'){
  const owner=currentNavigationOwner(),revision=url.searchParams.get('matchReminder')
  if(owner!==navigationOwner||!manualScheduleFixture.captain)return Response.json({ok:false},{status:403})
  const seasonId=url.searchParams.get('seasonReminder')
  if(seasonId&&seasonTestRows.some(r=>r.id===seasonId)){
   const data={ok:true,owner,revision:seasonId,roomId:chatRoomId,releaseScope:'first-party',season:true}
   if(init?.method!=='POST')return Response.json({...data,alreadySent:false,recipients:[{id:privateTeammate,name:'Alex'}]})
   const delivery=JSON.parse(String(init.body))
   if(delivery.recipientIds.join(',')!==privateTeammate)return Response.json({ok:false},{status:400})
   firstPartyUpdatesFixture.matchReminders.push({id:crypto.randomUUID(),recipient_profile_id:privateTeammate,notification_type:'schedule',
    title:'Season RSVP reminder',body:'Can you play on March 9?',href:'/team-room'+url.search,conversation_id:chatRoomId,
    schedule_event_id:null,read_at:null,created_at:'2027-03-01T15:00:00Z'})
   return Response.json({...data,requestId:delivery.requestId,count:1})
  }
  if(!revision||revision!==manualScheduleFixture.revision)return Response.json({ok:false},{status:409})
  const base={ok:true,owner,revision,roomId:chatRoomId,releaseScope:'first-party'}
  if(init?.method==='POST'){
   const {automatic}=JSON.parse(String(init.body))
   if(automatic)return Response.json({...base,automatic:automatic.hours?{...automatic,stamp:chatRoomId}:{hours:[],changes:false,stamp:null}})
  }
  const lineupVersion=url.searchParams.get('lineupVersion')
  if(lineupVersion){
   const lineup=manualPublishedLineup(),fixture=teamAssignmentReminderFixture
   if(!lineup||lineup.version!==lineupVersion)return Response.json({ok:false},{status:409})
   const waiting=manualLineupRoster().filter(player=>{
    const reply=manualScheduleFixture.lineupReplies[player.id]
    return player.id!==owner&&Object.hasOwn(lineup.names,player.id)&&player.choice!=='out'&&reply?.version!==lineupVersion
   })
   const result={...base,lineupVersion},sent=fixture.sent.get(lineupVersion)
   if(init?.method!=='POST')return Response.json({...result,alreadySent:Boolean(sent),
    recipients:sent?[]:waiting.map(({id,name})=>({id,name}))})
   const action=JSON.parse(String(init.body)) as (typeof fixture.requests)[number]
   fixture.requests.push(action)
   if(sent)return sent.requestId===action.requestId?Response.json({...result,...sent}):Response.json({ok:false},{status:409})
   const targets=waiting.filter(player=>action.recipientIds.includes(player.id))
   if(!targets.length)return Response.json({ok:false},{status:409})
   const receipt={requestId:action.requestId,count:targets.length}
   fixture.sent.set(lineupVersion,receipt)
   for(const target of targets)firstPartyUpdatesFixture.matchReminders.push({
    id:crypto.randomUUID(),recipient_profile_id:target.id,notification_type:'schedule',
    title:'Court assignment reminder',body:'Review your court for the match vs Topspin Club.',
    href:'/team-room'+url.search,conversation_id:chatRoomId,schedule_event_id:null,
    read_at:null,created_at:'2026-12-03T18:00:00Z',
   })
   if(fixture.loseNextReply){fixture.loseNextReply=false;return Response.json({ok:false},{status:503})}
   return Response.json({...result,...receipt})
  }
  const recipients=manualLineupRoster().filter(player=>!player.choice&&player.id!=='10000000-0000-4000-8000-000000000001')
  const sent=teamMatchReminderFixture.sent
  if(init?.method!=='POST')return Response.json({...base,alreadySent:Boolean(sent),recipients:sent?[]:recipients.map(({id,name})=>({id,name}))})
  const action=JSON.parse(String(init.body)) as (typeof teamMatchReminderFixture.requests)[number]
  teamMatchReminderFixture.requests.push(action)
  if(sent)return sent.requestId===action.requestId?Response.json({...base,...sent}):Response.json({ok:false},{status:409})
  const target=recipients.find(player=>player.name==='Casey'&&action.recipientIds.includes(player.id))
  if(!target)return Response.json({ok:false},{status:409})
  const receipt={requestId:action.requestId,count:1}
  teamMatchReminderFixture.sent=receipt
  firstPartyUpdatesFixture.matchReminders.push({
   id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa95',recipient_profile_id:privateTeammate,notification_type:'schedule',
   title:'Match RSVP reminder',body:'Open your team’s Next match to reply.',href:'/team-room'+url.search,
   conversation_id:chatRoomId,schedule_event_id:null,read_at:null,created_at:'2026-12-03T18:00:00Z',
  })
  if(teamMatchReminderFixture.loseNextReply){teamMatchReminderFixture.loseNextReply=false;return Response.json({ok:false},{status:503})}
  return Response.json({...base,...receipt})
 }
 if(url.pathname==='/api/mobile/first-party/team-rooms'){
  const op=url.searchParams.get('op')||'room',owner=currentNavigationOwner()
  firstPartyTeamFixture.requests.push(op)
  if(op==='teams'&&firstPartyTeamFixture.holdTeams){
   firstPartyTeamFixture.holdTeams=false
   await new Promise<void>(resolve=>{firstPartyTeamFixture.releaseTeams=resolve})
  }
  const base={ok:true,owner,releaseScope:firstPartyTeamFixture.unscoped?undefined:'first-party'}
  const roomSummaries=Array.from(namedChats,([id,value])=>({id,name:value.name,unread:inboxSearchFixture?2:0,muted:false,activityAt:'2026-11-14T20:00:00Z',logo:value.logo}))
  if(op==='unread'){
   const total=roomSummaries.reduce((sum,room)=>sum+room.unread,0)
   if(hasInboxActivity&&owner===navigationOwner){
    const coach=coachUnreadCounts(owner)
    const unread=inboxActivityFixture.teamUnread
    return Response.json({...base,total:unread,teams:[{...chatTeam,unread,activityAt:inboxActivityFixture.team}],
     coach:{...coach,connections:[...coach.connections,{id:updateCoachStudent,unread:0,activityAt:inboxActivityFixture.coach}]}})
   }
   return Response.json({...base,total,teams:namedChatsFixture?[{...(privateTeam??chatTeam),unread:total,generalUnread:0,rooms:roomSummaries}]:[],coach:coachUnreadCounts(owner)})
  }
  if(op==='team-plan'&&!freeCaptainFixture)return Response.json({...base,captainPlan:'pro'})
  if((op==='captain-setup'||op==='team-plan')&&freeCaptainFixture)return Response.json({...base,captainPlan:'free',freeTeamInUse:!!privateTeam,
   captainChatSetup:privateTeam?'ready':'needs-team',captainInviteTeams:privateTeam?[privateTeam]:[]})
  if(op==='captain-setup')return Response.json({...base,captainChatSetup:firstPartyTeamFixture.captainChatSetup,
   captainInviteTeams:firstPartyTeamFixture.captainInviteTeams})
  const teams=(privateTeam?[privateTeam]:privateTeamFlow?[]:chatTeams()).map(team=>({...team,canManage:false,
   activityAt:'2026-11-13T19:00:00Z',
   ...(privateLogoUrl?{teamLogoUrl:privateLogoUrl}:{})}))
  if(init?.method==='POST'){
   const action=JSON.parse(String(init.body))
   if(namedChatsFixture&&['create_chat_room','lookup_chat_room'].includes(action.action)){
    const parent=privateTeam??chatTeam
    if(owner!==navigationOwner||action.teamName!==parent.teamName||action.leagueName!==parent.leagueName||action.flight!==parent.flight)
     return Response.json({ok:false},{status:403})
    if(action.action==='create_chat_room'&&!namedChats.has(action.clientRoomId))namedChats.set(action.clientRoomId,{name:action.roomName,messages:[]})
    const saved=namedChats.get(action.clientRoomId)
    if(!saved||saved.name!==action.roomName)return Response.json({ok:false},{status:404})
    return Response.json({...base,namedRooms:1,parentId:chatRoomId,teamMuted:false,id:action.clientRoomId,name:saved.name})
   }
   if(action.action==='set_chat_display_name'){
    if(!chatNamesEnabled||action.roomId!==chatRoomId)return Response.json({ok:false},{status:403})
    chatNames.set(owner,action.displayName)
    return Response.json({...base,roomId:chatRoomId,chatDisplayName:action.displayName})
   }
   if(action.action==='report_chat_message'){
    if(action.messageId!==firstPartyTeamMessages[0].id)return Response.json({ok:false},{status:404})
    chatSafetyFixture.actions.push(action)
    if(chatSafetyFixture.failNextReport){chatSafetyFixture.failNextReport=false;return Response.json({ok:false},{status:503})}
    return Response.json(base)
   }
   if(action.action==='block_chat_member'||action.action==='unblock_chat_member'){
    if(action.memberId!==firstPartyTeamMessages[0].senderUserId)return Response.json({ok:false},{status:404})
    chatSafetyFixture.actions.push(action)
    if(chatSafetyFixture.failNextBlock){chatSafetyFixture.failNextBlock=false;return Response.json({ok:false},{status:503})}
    chatSafetyFixture.blocked=action.action==='block_chat_member'
    return Response.json(base)
   }
   if(action.action==='match_day'){
    const {revision,lineupVersion,change}=action
    if(change.kind==='read'&&Reflect.get(window,'matchAlreadyPosted')&&teamResultFixture.score&&revision===teamResultFixture.fixtureId)
     return Response.json({...base,roomId:chatRoomId,revision,lineupVersion,posted:true})
    const f=window as unknown as {dayData:import('../../lib/team-match-day').MatchDay;dayFailure?:'before'|'after'|'conflict';dayWrites?:string[]}
    if(change.kind!=='read'){
     f.dayWrites?.push(change.kind)
     if(f.dayFailure==='before'||f.dayFailure==='conflict'){
      const status=f.dayFailure==='conflict'?409:503
      f.dayFailure=undefined
      return Response.json({ok:false},{status})
     }
    }
    const day=f.dayData??{captain:manualScheduleFixture.captain&&owner===navigationOwner,draft:false,progress:[],requests:[],reserves:[]}
    const board=day.board
    if(board){
     const stamp=crypto.randomUUID()
     if(change.kind==='post'){
      const won=day.progress.filter(p=>p.won).length
      teamResultFixture.score={revision:stamp,won,lost:change.scores.length-won,courtScores:change.scores}
      return Response.json({...base,roomId:chatRoomId,revision,lineupVersion,posted:true})
     }
     if(change.kind==='report')board.reports=[{player:owner,stamp,court:change.court,score:change.score,won:change.won,returned:false}]
     if(change.kind==='returnScore')Object.assign(board.reports.find(r=>r.court===change.court)!,{returned:true,reason:change.reason,stamp})
     if(change.kind==='approve'){
      const r=board.reports.find(report=>report.court===change.court&&!report.returned&&report.stamp===change.expected)
      if(!r)return Response.json({ok:false},{status:409})
      board.reports=board.reports.filter(report=>report!==r)
      day.progress=[...day.progress.filter(p=>p.court!==r.court),{court:r.court,phase:'finished',stamp,won:r.won,score:r.score}]
      board.decisions.push(r.court)
     }
     if(change.kind==='assign')board.locations=[{court:change.court,stamp,number:change.number}]
     if(change.kind==='games')board.games=[{court:change.court,stamp,score:change.score}]
     if(change.kind==='announce')board.notice={...change.update,mine:false,seen:[],stamp,paused:change.update.reason==='weather'?'weather':undefined}
     if(change.kind==='ack'&&board.notice)board.notice.mine=true
    }
    if(change.kind==='invite')day.invitations=[{player:change.player,stamp:crypto.randomUUID(),mine:false,state:'waiting',name:'Morgan'}]
    if((change.kind==='available'||change.kind==='unavailable')&&day.invitations?.[0])day.invitations[0].state=change.kind
    if(change.kind==='stage')day.progress=[...day.progress.filter(p=>p.court!==change.court),{...change,stamp:crypto.randomUUID(),won:change.score?true:null}]
    if(change.kind!=='read'&&f.dayFailure==='after'){
     f.dayFailure=undefined
     return Response.json({ok:false},{status:503})
    }
    if(change.kind==='offer')Object.assign(day.requests[0],{pending:true,name:'Morgan'})
    if(change.kind==='accept'){
     const plan=manualPublishedLineup()!
     plan.courts[change.court-1].players=[owner]
     Object.assign(plan.names,{[owner]:'You'})
     Reflect.deleteProperty(plan.names,change.player)
     plan.version=crypto.randomUUID()
     return Response.json({...base,revision,lineupVersion,roomId:chatRoomId,accepted:true})
    }
    return Response.json({...base,roomId:chatRoomId,revision,lineupVersion,day})
   }
   if(action.action==='check_in_match'){
    const fixture=manualScheduleFixture,shared=manualPublishedLineup(),prior=courtCheckInFixture.arrivals[owner]
    if(!courtCheckInFixture.enabled||!fixture.nextMatch||!shared||!Object.hasOwn(shared.names,owner)||
       action.roomId!==chatRoomId||action.revision!==fixture.revision||action.lineupVersion!==shared.version||
       (prior?.id!==action.id&&(prior?.id??null)!==action.expected))return Response.json({ok:false},{status:409})
    courtCheckInFixture.writes.push(action.id)
    courtCheckInFixture.arrivals[owner]={id:action.id,status:action.status}
    if(courtCheckInFixture.loseNextSave){courtCheckInFixture.loseNextSave=false;return Response.json({ok:false},{status:503})}
    return Response.json({...base,roomId:chatRoomId,
     snapshot:{revision:fixture.revision,match:fixture.nextMatch,lineup:shared,arrivals:manualArrivals(owner)}})
   }
   if(action.action==='lineup_backups'){
    const f=manualScheduleFixture
    const {change}=action
    if(!f.captain||action.roomId!==chatRoomId||action.revision!==f.revision)return Response.json({ok:false},{status:403})
    if(change.kind==='status'||change.kind==='review'||change.kind==='remind'){
     const stamp=f.captainBackups.stamp
     if(f.savedLineup?.version!==change.lineup||change.kind!=='status'&&change.stamp!==stamp)return Response.json({ok:false},{status:409})
     const partner='22222222-2222-4222-8222-222222222222'
     const reminded=()=>f.reviewReminders.some(r=>r.recipient===partner&&r.stamp===stamp&&r.lineup===change.lineup)
     if(change.kind==='remind'){
      if(f.partnerReview==='off'||change.recipient!==partner)return Response.json({ok:false},{status:409})
      if(f.partnerReview==='waiting'&&!reminded()){
       f.reviewReminders.push({recipient:partner,stamp,lineup:change.lineup})
       if(f.loseNextReminder){f.loseNextReminder=false;return Response.json({ok:false},{status:503})}
      }
     }
     const current=()=>f.planReview?.lineup===change.lineup&&f.planReview?.stamp===stamp
     if(change.kind==='review'&&!current()){
      f.planReview={lineup:change.lineup,stamp,reviewedAt:new Date().toISOString()}
      f.reviewWrites++
      if(f.loseNextReview){f.loseNextReview=false;return Response.json({ok:false},{status:503})}
     }
     const captains=[
      {id:owner,reviewedAt:current()?f.planReview?.reviewedAt:null,changed:!!f.planReview&&!current()},
      {id:partner,reviewedAt:f.partnerReview==='reviewed'?'2030-06-09T19:10:00Z':null,changed:false,
       reminder:f.partnerReview==='waiting'?(reminded()?'sent':'ready'):undefined},
     ]
     return Response.json({...base,roomId:chatRoomId,revision:f.revision,plan:{...f.captainBackups,review:{lineup:change.lineup,captains}}})
    }
    if(change.kind==='save'){
     if(change.stamp!==f.captainBackups.stamp||change.lineup!==f.savedLineup?.version)return Response.json({ok:false},{status:409})
     f.captainBackups={stamp:crypto.randomUUID(),pairs:change.pairs}
     f.backupWrites++
    }
    return Response.json({...base,roomId:chatRoomId,revision:f.revision,plan:f.captainBackups})
   }
   if(action.action==='lineup_access'){
    const fixture=manualScheduleFixture,grant=fixture.lineupGrant
    const {change}=action
    if(!grant||grant.stamp!==change.stamp||action.revision!==fixture.revision)return Response.json({ok:false},{status:403})
    if(grant.mode==='lead'&&change.kind==='set'){
     Object.assign(grant,{stamp:crypto.randomUUID(),editor:change.editor,edited:null,changes:[]})
    }else if(grant.mode==='editor'&&change.kind==='save'){
     if(change.expected!==(fixture.savedLineup?.version??null))return Response.json({ok:false},{status:409})
     const ids=change.courts.flatMap((c:{players:string[]})=>c.players)
     const names=Object.fromEntries(manualLineupRoster().filter(p=>ids.includes(p.id)).map(p=>[p.id,p.name]))
     fixture.savedLineup={courts:change.courts,version:change.version,names}
     grant.edited=change.version
     grant.changes=[1]
    }else return Response.json({ok:false},{status:403})
    return Response.json({...base,roomId:chatRoomId,revision:fixture.revision})
   }
   if(action.action==='save_match_lineup'){
    const fixture=manualScheduleFixture
    if(!fixture.captain||owner!==navigationOwner||action.roomId!==chatRoomId)return Response.json({ok:false},{status:403})
    if(!fixture.nextMatch||action.revision!==fixture.revision)return Response.json({ok:false},{status:409})
    if(action.reviewedReplies&&Reflect.get(window,'latePublishReply')){
     Reflect.deleteProperty(window,'latePublishReply')
     fixture.extraPlayers[0].choice='maybe'
     return Response.json({ok:false},{status:412})
    }
    fixture.lineupWrites.push(action.version)
    Reflect.set(window,'notifyOnPublish',action.notifyChanges===true)
    if(fixture.holdNextLineupSave){fixture.holdNextLineupSave=false;await new Promise<void>(resolve=>{fixture.releaseNextLineupSave=resolve})}
    if(action.version!==fixture.savedLineup?.version){
     const before=manualPublishedLineup()
     if(action.expected!==(fixture.savedLineup?.version??null))return Response.json({ok:false},{status:409})
     const players=new Set<string>(action.courts.flatMap((court:{players:string[]})=>court.players))
     const names=Object.fromEntries(manualLineupRoster().filter(player=>players.has(player.id)&&player.choice!=='out')
      .map(player=>[player.id,player.name]))
     if(Object.keys(names).length!==players.size)return Response.json({ok:false},{status:409})
     const tactics=action.tactics===undefined?fixture.savedLineup?.tactics
      :action.tactics?tacticsPreviewCopy(action.tactics as TacticalBoardReference):null
     if(action.tactics&&!tactics)return Response.json({ok:false},{status:409})
     fixture.savedLineup={version:action.version,courts:action.courts,names,...(tactics?{tactics}:{})}
     fixture.publishedLineup=(action.publish===true?fixture.savedLineup:action.publish===false?before:tactics?fixture.savedLineup:null) as SavedTeamLineup|null
     if(fixture.publishedLineup?.version!==before?.version)fixture.lineupReplies={}
     if(fixture.loseNextLineupSave){fixture.loseNextLineupSave=false;return Response.json({ok:false},{status:503})}
    }
    return Response.json({...base,roomId:chatRoomId,revision:fixture.revision,lineup:fixture.savedLineup,sharedLineup:manualPublishedLineup()})
   }
   if(action.action==='reply_match_lineup'){
    const fixture=manualScheduleFixture,shared=manualPublishedLineup()
    if(!shared||action.roomId!==chatRoomId||action.revision!==fixture.revision||action.version!==shared.version||!Object.hasOwn(shared.names,owner))return Response.json({ok:false},{status:409})
    fixture.confirmationWrites.push(action.id)
    const existing=fixture.lineupReplies[owner]
    if(existing?.id!==action.id){
     if((existing?.id??null)!==action.expected)return Response.json({ok:false},{status:409})
     fixture.lineupReplies[owner]={id:action.id,version:action.version,choice:action.choice}
     if(fixture.loseNextConfirmation){fixture.loseNextConfirmation=false;return Response.json({ok:false},{status:503})}
    }
    const result={...base,roomId:chatRoomId,revision:fixture.revision,lineupReply:{...fixture.lineupReplies[owner]}},after=fixture.afterConfirmation
    fixture.afterConfirmation=null;after?.()
    return Response.json(result)
   }
   if(action.action==='request_score_check'){
    const state=playerChatFixture
    if(!state.enabled||!manualScheduleFixture.captain||action.target!==state.player||action.roomId!==chatRoomId)return Response.json({ok:false},{status:403})
    if(!teamResultFixture.score||teamResultFixture.score.revision!==action.revision||action.fixtureId!==teamResultFixture.fixtureId)
      return Response.json({ok:false},{status:409})
    state.title='Jamie'
    const existing=state.outgoing.some(post=>post.scoreCheck==='pending')
    if(!existing)state.outgoing.push({id:crypto.randomUUID(),author:owner,name:'Avery',
     body:'Score check requested\nBaseline Aces vs Topspin Club\nSunday, November 1, 2026\nWon 2–1 on courts'+
      (action.full?'\nCourt 1 · 6-3, 6-4\nCourt 2 · 3-6, 4-6\nCourt 3 · 6-1, 6-2':'')+'\n\nBaseline Aces scores are listed first. Please confirm or request a correction.',
     createdAt:'2026-11-13T19:00:00Z',scoreCheck:'pending'})
    return Response.json({ok:true,owner,releaseScope:'first-party',roomId:chatRoomId,chatId:state.room,state:'pending',existing,revision:action.revision})
   }
   if(action.action==='save_team_result'){
    const fixture=teamResultFixture
    if(!manualScheduleFixture.enabled||!manualScheduleFixture.captain||owner!==navigationOwner||action.roomId!==chatRoomId||
       action.teamName!==chatTeam.teamName||action.leagueName!==chatTeam.leagueName||action.flight!==chatTeam.flight)
     return Response.json({ok:false},{status:403})
    if(action.fixtureId!==fixture.fixtureId)return Response.json({ok:false},{status:409})
    fixture.lastScoreWrite=action
    fixture.writes.push(action.revision)
    if(fixture.failBeforeSave){fixture.failBeforeSave=false;return Response.json({ok:false},{status:503})}
    if(action.revision!==fixture.score?.revision){
     if(action.expected!==(fixture.score?.revision??null))return Response.json({ok:false},{status:409})
     const players=new Map(manualLineupRoster().map(({id,name})=>[id,{id,name}]))
     const courtPlayers=Array.isArray(action.courtPlayerIds)?action.courtPlayerIds.map((ids:string[])=>ids.flatMap(id=>{
      const player=players.get(id)
      return player?[player]:[]
     })):undefined
     fixture.score={revision:action.revision,won:action.won,lost:action.lost,
      ...(Array.isArray(action.courtScores)?{courtScores:action.courtScores}:{}),
      ...(courtPlayers?{courtPlayers}:{})}
     if(fixture.loseNextSave){fixture.loseNextSave=false;return Response.json({ok:false},{status:503})}
    }
    return Response.json({...base,roomId:chatRoomId,fixtureId:fixture.fixtureId,score:{...fixture.score,
     ...(Array.isArray(action.courtPlayerIds)?{courtPlayerIds:action.courtPlayerIds}:{})}})
   }
   if(seasonPreview&&action.action==='lineup_watch'){
    if(!manualScheduleFixture.captain||owner!==navigationOwner)return Response.json({ok:false},{status:403})
    if(action.change){
     lineupWatch={...action.change,stamp:crypto.randomUUID()}
     if(new URL(location.href).searchParams.has('promote-gap'))Object.assign(manualScheduleFixture,{
      revision:seasonTestRows[1].id,nextMatch:seasonTestRows[1].match,
      reply:{id:crypto.randomUUID(),choice:'in'},
     })
     if(lineupWatch.hours&&seasonTestRows[1])firstPartyUpdatesFixture.matchReminders.push({
      id:crypto.randomUUID(),recipient_profile_id:owner,notification_type:'schedule',title:'Lineup shortage',body:'Need 6 more',
      href:'/team-room?'+new URLSearchParams({team:action.teamName,league:action.leagueName,flight:action.flight,shortage:seasonTestRows[1].id}),
      conversation_id:chatRoomId,schedule_event_id:null,read_at:null,created_at:'2027-03-01T15:00:00Z'})
    }
    return Response.json({...base,roomId:chatRoomId,watch:lineupWatch})
   }
   const links=manualScheduleFixture.coverLinks
   if((seasonPreview||links.length)&&action.action==='captain_roster'&&action.change.kind==='list'){
    if(!manualScheduleFixture.captain||owner!==navigationOwner)return Response.json({ok:false},{status:403})
    manualScheduleFixture.coverReads.roster++
    const contacts=links.map(({id,player,role})=>({id,player,role,email:'private@example.org',phone:''}))
    return Response.json({...base,roomId:chatRoomId,roster:{contacts,joined:[]}})
   }
   if((seasonPreview||links.length)&&action.action==='season_hub'&&(action.change.kind==='desk'||seasonSharing&&['sync-lineup','approve-lineup'].includes(action.change.kind))){
    if(!manualScheduleFixture.captain||owner!==navigationOwner)return Response.json({ok:false},{status:403})
    manualScheduleFixture.coverReads.desk++
    const contacts=links.map(({id,player,memberId})=>({id,player,memberId,invited:false,hasEmail:true}))
    const members=manualLineupRoster().map(({id,name})=>({id,name}))
    const replies=seasonTestRows.flatMap(row=>members.map(m=>({matchId:row.id,memberId:m.id,choice:'in'})))
    const plans=seasonCollaboration.plans
    const write=action.change.kind==='sync-lineup'||action.change.kind==='approve-lineup'
    if(seasonSharing&&action.change.kind==='approve-lineup'){
     const plan=plans.find(s=>s.id===action.change.id)
     if(!plan?.mayApprove||plan.version!==action.change.expected)return Response.json({ok:false},{status:409})
     plan.approvedBy=owner;plan.mayApprove=false;seasonCollaboration.approvals++
    }else if(seasonSharing&&write){
     const change=action.change,prior=plans.find(s=>s.id===change.id)
     if((prior?.version??null)!==change.expected)return Response.json({ok:false},{status:409})
     const edit={id:change.id,version:crypto.randomUUID(),author:owner,courts:change.courts,mayApprove:false,approvedBy:undefined}
     if(prior)Object.assign(prior,edit)
     else plans.push(edit)
     seasonCollaboration.writes++
    }
    if(seasonSharing&&!plans.length&&seasonTestRows[1]){
     const id=seasonTestRows[new URL(location.href).searchParams.has('season-approval')?0:1].id
     plans.push({id,version:crypto.randomUUID(),author:members[1].id,mayApprove:true,courts:[{format:'singles',players:[members[1].id]}]})
     firstPartyUpdatesFixture.matchReminders.push({
      id:crypto.randomUUID(),recipient_profile_id:owner,notification_type:'schedule',title:'Captain lineup updated',body:'Review the draft for March 9.',
      href:'/team-room?'+new URLSearchParams({team:action.teamName,league:action.leagueName,flight:action.flight,seasonLineup:id}),
      conversation_id:chatRoomId,schedule_event_id:null,read_at:null,created_at:'2027-03-01T15:00:00Z'})
    }
    return Response.json({...base,roomId:chatRoomId,...(write?{alerted:1}:{}),desk:{contacts,members,replies,rows:seasonTestRows,
     ...(seasonSharing?{sharedLineups:plans}:{})}})
   }
   if(seasonPreview&&action.action==='season_hub'&&action.change.kind==='answers'){
    for(const answer of action.change.answers){
     const row=seasonTestRows.find(r=>r.id===answer.id)
     if(!row||row.choice!==answer.previous)return Response.json({ok:false},{status:409})
     row.choice=answer.choice
    }
    return Response.json({...base,roomId:chatRoomId,saved:action.change.answers.length})
   }
   if(seasonPreview&&action.action==='team_season'){
    const change=action.change
    if(change.kind==='activate'){
     const fixture=manualScheduleFixture,first=seasonTestRows[0]
     if(!fixture.captain||owner!==navigationOwner||action.roomId!==chatRoomId||!first||first.id!==change.id||
        fixture.nextMatch||fixture.revision!==change.expected)return Response.json({ok:false},{status:409})
     fixture.revision=first.id;fixture.nextMatch=first.match
     fixture.reply={id:crypto.randomUUID(),choice:'in'};fixture.caseyChoice='in'
     seasonTestRows=seasonTestRows.slice(1)
    }
    if(change.kind==='publish')seasonTestRows=change.matches.map((match:Record<string,string>)=>({match,id:crypto.randomUUID(),choice:null,counts:[0,0,0]}))
    if(change.kind==='reply'){
     const row=seasonTestRows.find(s=>s.id===change.id)!
     row.choice=change.choice
     row.counts=['in','maybe','out'].map(c=>Number(c===row.choice))
    }
    if(change.kind==='cancel')seasonTestRows=seasonTestRows.filter(s=>s.id!==change.id)
    return Response.json({...base,roomId:chatRoomId,rows:seasonTestRows})
   }
   if(action.action==='create_private_team'){
    if(!privateTeamFlow||owner!==navigationOwner)return Response.json({ok:false},{status:403})
    firstPartyTeamFixture.requests.push('create:'+action.id)
    if(!privateTeam){
     privateTeam={id:action.id,teamName:action.teamName,leagueName:'Private team '+action.id,leagueLabel:action.leagueLabel,flight:action.flight}
     return Response.json({ok:false},{status:503})
    }
    if(action.id!==privateTeam.id)return Response.json({ok:false},{status:409})
    return Response.json({...base,roomId:privateTeam.id,team:privateTeam})
   }
   if(action.action==='set_next_match'){
    const fixture=manualScheduleFixture
    const scope=privateTeam??chatTeam,roomId=privateTeam?.id??chatRoomId
    if(!fixture.enabled||!fixture.captain||owner!==navigationOwner||action.roomId!==roomId||
       action.teamName!==scope.teamName||action.leagueName!==scope.leagueName||action.flight!==scope.flight)
     return Response.json({ok:false},{status:403})
    fixture.writes.push(action.revision)
    if(action.revision!==fixture.revision){
     if(action.expected!==fixture.revision)return Response.json({ok:false},{status:409})
     if(fixture.nextMatch?.opponent!==action.nextMatch?.opponent||fixture.nextMatch?.date!==action.nextMatch?.date)fixture.savedLineup=null
     fixture.revision=action.revision
     fixture.nextMatch=action.nextMatch
     fixture.reply=null
     if(fixture.loseNextSave){fixture.loseNextSave=false;return Response.json({ok:false},{status:503})}
    }
    return Response.json({...base,roomId,revision:fixture.revision,nextMatch:fixture.nextMatch})
   }
   if(action.action==='share_match_strength'&&location.search.includes('strengths=1')){
    const change=Reflect.get(action,'change')
    const strength={version:change.id,skill:change.skill,reply:change.reply}
    Reflect.set(manualScheduleFixture,'note',strength)
    return Response.json({...base,roomId:chatRoomId,revision:manualScheduleFixture.revision,strength})
   }
   if(action.action==='reply_next_match'){
    const fixture=manualScheduleFixture
    if(!fixture.enabled||action.roomId!==chatRoomId||!fixture.nextMatch||fixture.revision!==action.revision)
     return Response.json({ok:false},{status:409})
    fixture.replyWrites.push(action.id)
    if(fixture.reply?.id!==action.id){
     if((fixture.reply?.id??null)!==action.expected)return Response.json({ok:false},{status:409})
     fixture.reply={id:action.id,choice:action.choice}
     if(fixture.lineupReplies[owner])delete fixture.lineupReplies[owner]
     if(fixture.loseNextReply){fixture.loseNextReply=false;return Response.json({ok:false},{status:503})}
    }
    const reply=fixture.reply,revision=fixture.revision,after=fixture.afterReply
    fixture.afterReply=null;after?.()
    return Response.json({...base,roomId:chatRoomId,revision,reply})
   }
   if(action.action==='mark_chat_read')return Response.json(base)
   if(action.action!=='send')return Response.json({ok:false},{status:400})
   firstPartyTeamFixture.posts.push(action.body)
   const message={id:action.clientMessageId,senderUserId:owner,senderName:'You',body:action.body,kind:'message',createdAt:'2026-11-06T10:05:00.000Z',isMine:true,canManageOwn:true,replyToMessageId:action.replyToMessageId}
   const named=action.chatRoomId?namedChats.get(action.chatRoomId):null
   if(action.chatRoomId&&!named)return Response.json({ok:false},{status:404})
   const messages=named?.messages??firstPartyTeamMessages
   if(!messages.some(item=>item.id===message.id))messages.push(message)
   return Response.json({...base,message})
  }
  const team=teams.find(item=>item.teamName===url.searchParams.get('team')&&item.leagueName===url.searchParams.get('league')&&item.flight===url.searchParams.get('flight'))
  if(namedChatsFixture&&team&&op==='chats'){
   return Response.json({...base,namedRooms:1,parentId:chatRoomId,teamMuted:false,canCreate:owner===navigationOwner,generalUnread:0,rooms:roomSummaries})
  }
  const selectedRoom=url.searchParams.get('chatRoom')
  if(op==='message'){
   const state=firstPartyTeamFixture.message
   state.reads++
   if(state.holdNextRead){state.holdNextRead=false;await new Promise<void>(resolve=>{state.releaseRead=resolve})}
   const id=url.searchParams.get('message'),view=url.searchParams.get('view')
   const message=(selectedRoom?namedChats.get(selectedRoom)?.messages:firstPartyTeamMessages)?.find(message=>message.id===id)
   if(!team||owner!==navigationOwner||!message||state.removed||state.fail||view!=='message')return Response.json({ok:false},{status:state.fail?503:404})
   return Response.json({...base,messageView:1,roomId:selectedRoom||chatRoomId,requestedId:id,view,
    message:{id:message.id,senderName:state.name??message.senderName,body:state.body??message.body,
     kind:message.kind,createdAt:message.createdAt,editedAt:'',hasAttachment:false,truncated:false}})
  }
  if(namedChatsFixture&&team&&selectedRoom){
   const named=namedChats.get(selectedRoom)
   if(!named)return Response.json({ok:false},{status:404})
   const room={...team,id:selectedRoom,subject:named.name,chatLogoUrl:named.logo,canManageTeamLogo:owner===navigationOwner,
    chatRoom:{id:selectedRoom,parentId:chatRoomId,name:named.name,teamMuted:false},
    teamPractices:Boolean(privateTools),canPlanPractice:privateTools==='captain'&&owner===navigationOwner,
    scheduleLinked:Boolean(linkedSchedule),manualFixture:manualScheduleFixture.enabled,canScheduleMatch:manualScheduleFixture.captain&&owner===navigationOwner,
    chatReady:true,lastReadAt:'',members:[],messages:named.messages.map(message=>({
     ...message,isMine:message.senderUserId===owner,canManageOwn:message.senderUserId===owner,
    })),blockedUserIds:[],blockedMembers:[]}
   return Response.json(op==='updates'?{...base,room,chatUpdate:true,beforeCursor:'',nextCursor:''}:{...base,teams,room,nextCursor:''})
  }
  if(op==='result-roster'){
   if(!team||!manualScheduleFixture.enabled||!manualScheduleFixture.captain||owner!==navigationOwner)return Response.json({ok:false},{status:403})
   return Response.json({...base,roomId:chatRoomId,players:manualLineupRoster().map(({id,name})=>({id,name}))})
  }
  if(op==='score-checks'){
   if(!team||!manualScheduleFixture.enabled||!manualScheduleFixture.captain||owner!==navigationOwner)return Response.json({ok:false},{status:403})
   teamResultFixture.checkReads++
   if(teamResultFixture.failChecks)return Response.json({ok:false},{status:503})
   return Response.json({...base,roomId:chatRoomId,checks:teamResultFixture.checks})
  }
  if(op==='team-results'||op==='season-history'){
   if(!team||!manualScheduleFixture.enabled)return Response.json({ok:false},{status:403})
   teamResultFixture.reads++
   if(teamResultFixture.holdNextRead){
    teamResultFixture.holdNextRead=false
    await new Promise<void>(resolve=>{teamResultFixture.releaseRead=resolve})
    teamResultFixture.releaseRead=null
   }
   if(teamResultFixture.failReads)return Response.json({ok:false},{status:503})
   const canEdit=manualScheduleFixture.captain&&owner===navigationOwner
   const record={wins:0,losses:0,ties:0}
   const entries=[teamResultFixture,...teamResultFixture.earlier].filter(({score})=>canEdit||score).map(({fixtureId,match,score:saved})=>{
    const myCourt=(saved?.courtPlayers?.findIndex(players=>players.some(player=>player.id===owner))??-1)+1
    const score=saved?{...saved,...(myCourt?{myCourt}:{}),...(saved.courtPlayers&&!canEdit?{
     courtPlayers:saved.courtPlayers.map(players=>players.map(({name})=>({name}))),
    }:{})}:null
    const plannedLineup=canEdit&&fixtureId===manualScheduleFixture.revision?manualScheduleFixture.savedLineup:null
    if(score)record[teamResultOutcome(score)]++
    return {fixtureId,match,score,plannedLineup}
   })
   if(op==='season-history'){
    if(!canEdit)return Response.json({ok:false},{status:403})
    const after=url.searchParams.get('after')??''
    const scored=entries.filter(e=>e.score&&e.fixtureId>after).sort((a,b)=>a.fixtureId.localeCompare(b.fixtureId))
    return Response.json({...base,roomId:chatRoomId,results:{canEdit,entries:scored.slice(0,20).map(e=>({...e,plannedLineup:null})),more:scored.length>20}})
   }
   return Response.json({...base,roomId:chatRoomId,results:{canEdit,entries:entries.slice(0,20),more:entries.length>20,record}})
  }
  if(op==='match-check-in'){
   const fixture=manualScheduleFixture,shared=manualPublishedLineup()
   if(!team||!courtCheckInFixture.enabled)return Response.json({ok:false},{status:403})
   if(url.searchParams.has('revision')&&(url.searchParams.get('revision')!==fixture.revision||url.searchParams.get('lineupVersion')!==shared?.version))
    return Response.json({ok:false},{status:409})
   return Response.json({...base,roomId:chatRoomId,snapshot:fixture.nextMatch&&shared?
    {revision:fixture.revision,match:fixture.nextMatch,lineup:shared,arrivals:manualArrivals(owner)}:null})
  }
  if(op==='match-replies'){
   const fixture=manualScheduleFixture
   fixture.matchReads.replies++
   if(fixture.holdNextReplies){await new Promise<void>(resolve=>{fixture.releaseNextReplies=resolve});fixture.releaseNextReplies=null}
   if(fixture.failReplies)return Response.json({ok:false},{status:503})
   if(!team||!fixture.enabled||!fixture.nextMatch||fixture.revision!==url.searchParams.get('revision'))return Response.json({ok:false},{status:409})
   const lineupRoster=manualLineupRoster()
   const opt=location.search.includes('strengths=1')&&new Headers(init?.headers).get('X-TiQ-Match-Strength')==='1'
   const strength=opt?(Reflect.get(fixture,'note')??{reply:fixture.reply?.id,skill:null,version:null}):undefined
   if(opt)for(const p of lineupRoster){
    if(p.name==='Alex'||p.name==='Morgan')Object.assign(p,{strength:p.name==='Alex'?'serve':'net'})
   }
   const teamReplies=lineupRoster.filter(player=>player.choice).map(({name,choice})=>({name,choice}))
   const awaiting=lineupRoster.filter(player=>player.choice===null).map(player=>player.name)
   const shared=manualPublishedLineup()
   const grant=fixture.lineupGrant
   const collaboration=grant&&new Headers(init?.headers).get('X-TiQ-Lineup-Access')==='1'?
    {grant,...(grant.mode==='editor'?{roster:lineupRoster,draft:fixture.savedLineup??undefined}:{})}:undefined
   return Response.json({...base,roomId:chatRoomId,revision:fixture.revision,collaboration,replies:{strength,own:fixture.reply,
    ...(shared?{sharedLineup:shared,...(courtCheckInFixture.enabled&&url.searchParams.has('arrivals')?{arrivals:manualArrivals(owner)}:{})}:{}),lineupReply:fixture.lineupReplies[owner]??null,
    ...(fixture.captain&&owner===navigationOwner?{team:teamReplies,awaiting,awaitingTeammates:awaiting.length,rosterComplete:fixture.rosterComplete,lineupRoster,
     savedLineup:fixture.savedLineup,...(shared?{revisedCourts:Reflect.get(fixture,'revisedCourts'),lineupReplies:Object.entries(fixture.lineupReplies).map(([profileId,reply])=>({...reply,profileId}))}:{})}:{})}})
  }
  if(op==='next-match'){
   manualScheduleFixture.matchReads.schedule++
   if(manualScheduleFixture.holdNextMatch){
    await new Promise<void>(resolve=>{manualScheduleFixture.releaseNextMatch=resolve})
    manualScheduleFixture.releaseNextMatch=null
   }
   if(team&&linkedSchedule)return Response.json({...base,roomId:chatRoomId,revision:null,
    nextMatch:{opponent:'Topspin Club',date:'2030-06-09',time:'18:00',facility:'Court 2',timeZone:'America/Chicago'}})
   if(team&&manualScheduleFixture.enabled)return Response.json({...base,roomId:privateTeam?.id??chatRoomId,
    revision:manualScheduleFixture.revision,nextMatch:courtCheckInFixture.matchStarted?null:manualScheduleFixture.nextMatch})
   return Response.json({ok:false},{status:403})
  }
  const room=team?{...team,...(freeCaptainFixture?{captainPlan:'free'}:{}),id:privateTeam?.id??chatRoomId,chatReady:true,canInviteTeammates:(captainInvitesEnabled||privateTeamFlow)&&owner===navigationOwner,
   ...(privateTools?{teamPractices:true,canPlanPractice:privateTools==='captain'&&owner===navigationOwner,
    canManageTeamLogo:privateTools==='captain'&&owner===navigationOwner}:{}),
   scheduleLinked:Boolean(linkedSchedule),manualFixture:manualScheduleFixture.enabled,canScheduleMatch:manualScheduleFixture.captain&&owner===navigationOwner,
   lastReadAt:'2026-11-06T10:00:00.000Z',members:[],
   ...(chatNamesEnabled?{chatDisplayName:chatNames.get(owner)||''}:{}),
   blockedMembers:chatSafetyFixture.blocked?[{id:firstPartyTeamMessages[0].senderUserId,name:firstPartyTeamMessages[0].senderName}]:[],
   messages:privateTeamFlow?[]:firstPartyTeamMessages.map((message,index)=>chatSafetyFixture.blocked&&index===0
    ?{...message,body:'',deletedAt:'1970-01-01T00:00:00.000Z'}
    :privateTools?{...message,isMine:message.senderUserId===owner,canManageOwn:message.senderUserId===owner}
    :chatNamesEnabled&&!message.isMine?{...message,senderName:chatNames.get(message.senderUserId)||message.senderName}:message)}:null
  return Response.json({...base,teams,room,nextCursor:''})
 }
 // Track tool-driven traffic separately from the independent live unread counter.
 if(url.pathname==='/api/mobile/chats/unread'){chatUnreadFixture.reads++;return Response.json(chatUnreadFixture.fail?{ok:false}:{ok:true,owner:currentNavigationOwner(),total:chatUnreadFixture.total,...(coachUnreadFixture.enabled?{coach:coachUnreadCounts(currentNavigationOwner())}:{}),teams:chatTeams().map((team,i)=>({...team,unread:i?0:chatUnreadFixture.total,...(chatUnreadFixture.detailed?{generalUnread:i?0:Math.min(2,chatUnreadFixture.total),rooms:i?[]:[{id:chatRoomId,name:chatUnreadFixture.roomName,unread:Math.max(0,chatUnreadFixture.total-2)}]}:{})}))},{status:chatUnreadFixture.fail?503:200})}
 fixtureState.requests++
 if(url.pathname==='/api/mobile/team-invites'||url.pathname==='/api/mobile/first-party/team-invites'){
  const command=JSON.parse(String(init?.body))
  const release=url.pathname.includes('/first-party/')?{releaseScope:'first-party',owner:currentNavigationOwner()}:{}
  if(release.releaseScope)firstPartyTeamFixture.requests.push('invite:'+command.action)
  if(['list','create','revoke'].includes(command.action)){
   const inviteScope=privateTeam??chatTeam
   if(!release.releaseScope||!(captainInvitesEnabled||privateTeamFlow)||release.owner!==navigationOwner||
    command.teamName!==inviteScope.teamName||command.leagueName!==inviteScope.leagueName||command.flight!==inviteScope.flight)
    return Response.json({ok:false},{status:403})
   const receipt={...release,ok:true,nativeCaptainInvites:1,action:command.action,scope:inviteScope}
   if(command.action==='list')return Response.json({...receipt,invites:captainInvite?[captainInvite]:[]})
   if(command.action==='create'&&!captainInvite)captainInvite={id:command.id,token:'44444444-4444-4444-8444-444444444444',
    expiresAt:'2030-01-01T00:00:00Z',revokedAt:null,acceptedCount:0,active:true}
   if(!captainInvite||captainInvite.id!==command.id)return Response.json({ok:false},{status:409})
   if(command.action==='revoke')captainInvite={...captainInvite,revokedAt:'2026-11-10T12:00:00Z',active:false}
   return Response.json({...receipt,operationId:command.id,invite:captainInvite})
  }
  const auditTeam=new URL(location.href).searchParams.has('launch-audit')?privateTeam:null
  const scope={...(auditTeam??chatTeam),roomId:auditTeam?.id??chatRoomId,expiresAt:'2027-06-30T18:00:00Z'}
  const expected={...scope,inviteId:'55555555-5555-4555-8555-555555555555',creatorId:navigationOwner}
  if(command.token!=='44444444-4444-4444-8444-444444444444')return Response.json({ok:false,message:'Invite unavailable.'},{status:404})
  fixtureState.teamInviteActions.push(command.action)
  if(command.action==='preview')return Response.json({ok:true,nativeTeamInvite:1,review:{...scope,expected,linkVersion:'v1',alreadyJoined:!!release.releaseScope&&firstPartyTeamJoined},...release})
  if(command.action!=='join'||JSON.stringify(command.expected)!==JSON.stringify({invite:expected,linkVersion:'v1'}))return Response.json({ok:false,message:'Invite changed.'},{status:409})
  chatUnreadFixture.detailed=true
  if(release.releaseScope){
   firstPartyTeamJoined=true;chatUnreadFixture.empty=false
   if(firstPartyTeamFixture.loseJoinReply){firstPartyTeamFixture.loseJoinReply=false;return Response.json({...release,ok:false},{status:503})}
  }
  return Response.json({ok:true,nativeTeamInvite:1,joined:true,roomId:scope.roomId,scope,...release})
 }
 if(url.pathname==='/api/mobile/coach/activity')return coachActivityPreview(url,currentNavigationOwner())
 if(url.pathname==='/api/mobile/coach/alerts'){if(init?.method==='POST'){nativeCoachAlertFixture.enabled=JSON.parse(String(init.body)).enabled;nativeCoachAlertFixture.writes.push(nativeCoachAlertFixture.enabled)}return Response.json({ok:true,owner:currentNavigationOwner(),enabled:nativeCoachAlertFixture.enabled,available:true})}
 if(url.pathname==='/api/team-rooms/teams')return coachChatFixture.teamFail?Response.json({ok:false},{status:503}):Response.json({ok:true,owner:currentNavigationOwner(),teams:chatTeams().map(team=>({...team,canManage:canManage(team)}))})
 if(url.pathname==='/api/team-rooms'){
  if(matchDayFixture.enabled&&init?.method==='POST'){
   const action=JSON.parse(String(init.body))
   matchDayFixture.posts.push(action.action)
   if(action.action==='respond'&&action.messageId==='match-card'){
    matchDayFixture.response=action.response
    return Response.json({ok:true,response:action.response})
   }
   if(action.action==='ack_final_lineup'&&action.messageId==='lineup-announcement'){
    matchDayFixture.finalSeen=true
    return Response.json({ok:true,seen:true})
   }
   return Response.json({ok:false},{status:409})
  }
  fixtureState.teamReads++
  if(coachChatFixture.teamFail)return Response.json({ok:false},{status:503})
  const roomId=url.searchParams.get('chatRoom'),selected=url.searchParams.get('team')
  if(selected)chatUnreadFixture.opened.push(url.search)
  if(selected&&chatUnreadFixture.denyRoom)return Response.json({ok:false},{status:403})
  const team=chatTeams().find(team=>team.teamName===selected&&team.leagueName===url.searchParams.get('league')&&team.flight===url.searchParams.get('flight'))
  if(team&&matchDayFixture.enabled&&!roomId){
   const nextScheduledMatch={matchDate:'2026-11-08',opponent:'River Returners',facility:'Northside Tennis Center',matchTime:'18:00'}
   const card={...nextScheduledMatch,state:'active',cardType:'projected_lineup',lineupVersion:2,finalLineup:matchDayFixture.published?{id:'final-lineup'}:null,
    lineup:[{label:'D1',players:['Jordan Lee','Casey Rivera']},{label:'D2',players:['Taylor Morgan','Sam Return']}]}
   return Response.json({ok:true,teams:chatTeams(),room:{...team,id:'22222222-2222-4222-8222-222222222222',subject:team.teamName,activeCardId:'match-card',
    chatReady:true,canManage:canManage(team),nextScheduledMatch,members:[{id:navigationOwner,name:'Jordan Lee',playerName:'Jordan Lee',roles:['player']}],
    messages:[{id:'match-card',kind:'match_card',card,response:matchDayFixture.response}],
    finalLineupReview:matchDayFixture.published?{announcementMessageId:'lineup-announcement',currentUserRequired:true,currentUserSeen:matchDayFixture.finalSeen}:null}})
  }
  return Response.json({ok:true,teams:chatTeams(),room:chatUnreadFixture.detailed&&team?{...team,id:roomId||'22222222-2222-4222-8222-222222222222',subject:team.teamName,messages:[],members:[],chatReady:false,canManage:!roomId&&canManage(team),...(roomId?{chatRoom:{id:roomId,parentId:'22222222-2222-4222-8222-222222222222',name:chatUnreadFixture.roomName,teamMuted:false}}:{})}:null})
 }
 if(url.pathname==='/api/team-rooms/search')return Response.json({ok:true,chatSearch:1,roomId:'22222222-2222-4222-8222-222222222222',query:url.searchParams.get('q'),kind:url.searchParams.get('kind'),beforeCursor:'',nextCursor:'',results:[]})
 if(url.pathname==='/api/mobile/captain')return Response.json({ok:true,scope:chatTeam,roster:[],matches:[],drafts:[]})
 if(url.pathname==='/api/mobile/calendar/practices'||url.pathname==='/api/mobile/practices'||url.pathname==='/api/mobile/practices/arrival')return calendarTeamPreview(init?.method||'GET',url,init?.body)
 if(url.pathname==='/api/mobile/calendar'||url.pathname==='/api/mobile/first-party/calendar'){
  if(location.search.includes('player-series=1')&&url.searchParams.has('from')){
   return Response.json({ok:true,owner:currentNavigationOwner(),releaseScope:'first-party',range:{from:url.searchParams.get('from'),to:url.searchParams.get('to')},
    personal:[{...calendarFixture.personal[0],date:'2030-06-09',time:'18:20',recurrenceRule:''}],coach:[],competitions:[],warnings:[],practices:[]})
  }
  const {enabled,revision,nextMatch}=manualScheduleFixture
  const match=readReviewedNextMatch(nextMatch)
  const include=new Headers(init?.headers).get(calendarTeamMatchesHeader)==='1'
  const teamMatches=include&&enabled&&revision&&match?[{roomId:chatRoomId,revision,match,scope:chatTeam}]:undefined
  const response=await calendarPreview(init?.method||'GET',url,init?.body,teamMatches,init?.headers)
  const hit=playerChatFixture.confirmedHit??playerChatFixture.hit,from=url.searchParams.get('from'),to=url.searchParams.get('to')
  if(response.ok&&from&&to&&playerChatFixture.group&&playerChatFixture.practices&&
     new Headers(init?.headers).get(groupPracticesHeader)==='1'){
   const f=playerChatFixture
   const groupPractices=[f.practice,...f.weekly?.later??[]].flatMap(p=>
    p?.mine==='in'&&Date.parse(p.startsAt)>Date.now()&&Date.parse(p.startsAt)>=Date.parse(from)-86400000&&
    Date.parse(p.startsAt)<Date.parse(to)+2*86400000?[{id:p.id,room:f.room,title:f.title,court:p.court,startsAt:p.startsAt}]:[])
   return Response.json({...await response.json(),groupPractices})
  }
  if(response.ok&&from&&to&&seasonPreview&&new Headers(init?.headers).get('X-TenAceIQ-Team-Season')==='1'){
   return Response.json({...await response.json(),seasonMatches:seasonTestRows.filter(s=>s.match.date>=from&&s.match.date<=to)
    .map(s=>({roomId:chatRoomId,revision:s.id,match:s.match,choice:s.choice,scope:chatTeam}))})
  }
  const includePractice=url.pathname==='/api/mobile/first-party/calendar'&&new Headers(init?.headers).get(privatePracticesHeader)==='1'&&new URL(location.href).searchParams.has('private-calendar-invite')
  const includeHit=hit?.status==='accepted'&&from&&to&&hit.date>=from&&hit.date<=to&&new Headers(init?.headers).get(chatHitsHeader)==='1'
  if(response.ok&&from&&to&&(includePractice||includeHit)){
   const f=calendarTeamFixture
   const earlier=playerChatFixture.pastHits.filter(p=>p.date>=from&&p.date<=to)
   return Response.json({...await response.json(),
    ...(includePractice?{practices:f.deny?[]:f.items.slice(0,1).filter(p=>p.date>=from&&p.date<=to)}:{}),
    ...(includeHit?{chatHits:[hit,...earlier].map(p=>({...p,partner:Reflect.get(p,'matchedPlayer')===playerChatFixture.newContact.id?playerChatFixture.newContact.name:'Jamie'}))}:{})})
  }
  if(response.ok&&new URL(location.href).searchParams.has('practice-completion-review')){
   const data=await response.json()
   return Response.json({...data,...(data.item?{item:completionCalendarItem(data.item)}:{}),...(data.personal?{personal:data.personal.map(completionCalendarItem)}:{})})
  }
  return response
 }
 if(url.pathname==='/api/mobile/first-party/court-results'){
  const owner=currentNavigationOwner()
  const include=!url.search&&new Headers(init?.headers).get(teamScorecardsHeader)==='1'
  const cards=include&&manualScheduleFixture.enabled?[teamResultFixture,...teamResultFixture.earlier]
   .sort((a,b)=>b.match.date.localeCompare(a.match.date))
   .flatMap(entry=>{
    const index=entry.score?.courtPlayers?.findIndex(players=>players.some(player=>player.id===owner))??-1
    if(index<0)return []
    const court=readTeamCourtScore(entry.score?.courtScores?.[index])
    const card=court&&teamCourtScorecard(chatRoomId,entry,index+1,court,entry.score?.courtPlayers?.[index]?.length??0)
    return card?[card]:[]
   }).slice(0,teamScorecardLimit):undefined
  return captainCourtPreview(url,owner,init?.body,cards)
 }
 if(url.pathname==='/api/mobile/coach/resources')return coachResourcesPreview(init?.method||'GET',url,init?.body)
 if(url.pathname==='/api/mobile/coach/assessments'){
  const owner=currentNavigationOwner(), student=url.searchParams.get('student')
  if(coachAssessmentHistoryFixture.enabled && init?.method!=='POST'){
   coachAssessmentHistoryFixture.reads++
   if(coachAssessmentHistoryFixture.failed)return Response.json({ok:false},{status:403})
  }
  if(init?.method==='POST'){
   const draft=readCoachAssessmentDraft(JSON.parse(String(init.body)))
   if(owner!==navigationOwner||draft.student!=='student-one')return Response.json({ok:false},{status:403})
   if(!previewAssessments.has(draft.id)){
    previewAssessments.set(draft.id,{id:draft.id,coach:'Morgan Courts',createdAt:'2026-11-17T18:00:00Z',observation:draft.observation})
    return Response.json({ok:false},{status:503})
   }
   return Response.json({ok:true,owner,student:draft.student,id:draft.id})
  }
  const ownsCoachHistory=student==='student-one'&&owner===navigationOwner
  const ownsPlayerHistory=student===null&&(owner==='22222222-2222-4222-8222-222222222222'
   ||owner===navigationOwner&&new URL(location.href).searchParams.has('player-progress'))
  return Response.json({ok:true,owner,student,assessments:ownsCoachHistory||ownsPlayerHistory?[...previewAssessments.values()]:[]})
 }
 if(url.pathname==='/api/mobile/coach/messages'){
  const unreadReply=await coachUnreadMessages(currentNavigationOwner(),init?.method||'GET',url,init?.body);if(unreadReply)return unreadReply
  const coachReply=coachChatPreview(currentNavigationOwner(),init?.method||'GET',url,init?.body);if(coachReply)return coachReply
  if(url.searchParams.get('student')===updateCoachStudent)return Response.json({ok:true,owner:navigationOwner,student:updateCoachStudent,messages:[{id:'preview-note',mine:false,body:'Bring your return notes to our next lesson.',createdAt:'2026-10-31T12:00:00Z'}],more:false,checked:null})
  const response=coachMessagesPreview(init?.method||'GET',url,init?.body)
  if(!url.searchParams.has('student')){const value=await response.json();value.connections.push({id:updateCoachStudent,name:'Taylor Morgan',role:'coach'});return Response.json(value)}
  return response
 }
 if(url.pathname==='/api/mobile/coach')return coachPreviewRequest(init?.method||'GET',url,init?.body,new Headers(init?.headers).get('X-TenAceIQ-Roster'))
 if(url.pathname==='/api/mobile/coach/invites')return coachPreviewInvitesRequest(init?.method||'GET',url,init?.body)
 if(url.pathname==='/api/mobile/coach/connection'){
  familyFixture.coachReads++
  const response=coachPreviewConnectionRequest(init?.body)
  if(coachChatFixture.empty&&response.ok&&(await response.clone().json()).state==='connected')coachChatFixture.empty=false
  return response
 }
 if(url.pathname==='/api/mobile/coach/tactics')return tacticsPreviewRequest(init?.method||'GET',url,init?.body)
 if(url.pathname==='/api/player/level-up-sessions'&&init?.method==='POST')fixtureState.trainingWrites++
 const trainingReply=coachPreviewPlayerPractice(currentNavigationOwner(),url,init?.method||'GET',init?.body)
  ??trainingInboxPreview(url,init?.method||'GET',init?.body);if(trainingReply)return trainingReply
 let reply:unknown={ok:false,error:'Synthetic preview does not provide this service'}
 if(url.pathname==='/api/leagues/summary'&&new URL(location.href).searchParams.has('explore-return')){
  fixtureState.leagueReads++
  const fall={key:'northside',leagueName:'Northside League',flight:'4.0',year:'2026',season:'Fall',teamCount:4,matchCount:6,districtArea:'Northside'}
  const leagues=[fall]
  if(new URL(location.href).searchParams.has('guest-handoff'))leagues.push({...fall,season:'Spring',matchCount:3})
  reply={leagues}
 }
 if(url.pathname==='/api/profile/link'){
  connectNavigationPlayer()
  const legacy=new URL(location.href).searchParams.has('legacy-player-link')
  const profile=legacy?{linked_player_id:navigationOwner}:{linked_player_id:navigationOwner,linked_player_name:'Jordan Lee',linked_team_name:'Baseline Aces',linked_league_name:'City Tennis League'}
  reply={ok:true,profile}
 }
 if(url.pathname==='/api/auth/access')reply={ok:true,access:{role:freeTraining?'member':'admin',entitlements:{...DEFAULT_ENTITLEMENTS}}}
 if(url.pathname==='/api/mobile/competitions'||url.pathname==='/api/mobile/first-party/competitions'){
  const snapshot=competitionSnapshot(),audience=url.searchParams.get('audience')
  snapshot.scope=url.searchParams.get('scope')==='discover'?'discover':'mine'
  snapshot.query=url.searchParams.get('q')||''
  if(url.searchParams.get('league'))snapshot.detail=competitionDetail()
  if(nearbyExplore){
   const upcoming={...snapshot.leagues[0],location:nearbyExplore==='away'?'Kansas City, MO':'Saint Louis, MO',startsOn:'2026-11-13'}
   snapshot.leagues=[upcoming,{...upcoming,id:'past-season',name:'Past season',startsOn:'2026-10-01'}]
   if(snapshot.detail)snapshot.detail.league=upcoming
  }
  if(captainCourtsFixture.enabled&&snapshot.detail)snapshot.detail.fixtures[0].id=captainFixtureId
  if(audience==='public')snapshot.owner=publicCompetitionOwner
  const scoped=url.pathname==='/api/mobile/first-party/competitions'
  if(scoped&&(snapshot.scope==='discover'||snapshot.detail))snapshot.connections=[]
  const publication=leagueDraftFixture.saved?.draft
  if(scoped&&publication&&leagueCheckoutFixture.state==='paid'&&url.searchParams.get('league')===leagueCheckoutPublication){
   const league={...snapshot.leagues[0],id:leagueCheckoutPublication,name:publication.name,format:publication.format,
    ...(leaguePrivateWorkspace?{testMode:true as const}:{})}
   snapshot.leagues=[league]
   snapshot.detail={...competitionDetail(),league,fixtures:[],results:[],participants:[],standings:[],standingsAvailable:false}
   snapshot.connections=[{leagueId:league.id,kind:'organizer',status:'active'}]
   snapshot.canReviewEntries=true
   snapshot.canScheduleMatches=true
  }
  if(scopedLeagueEntry.enabled){
   const league={...snapshot.leagues[0],name:'Northside Singles Ladder',format:'individual' as const}
   snapshot.leagues=[league]
   if(snapshot.detail)snapshot.detail.league=league
   snapshot.connections=!snapshot.detail&&snapshot.scope==='mine'&&scopedLeagueEntry.receipt
    ? [{leagueId:league.id,kind:'player',status:scopedLeagueEntry.receipt.status}] : []
   if(snapshot.detail&&scopedLeagueEntry.coordinator&&audience!=='public'){
    snapshot.connections=[{leagueId:league.id,kind:'organizer',status:'active'}]
    snapshot.canReviewEntries=true
    if(scopedLeagueSchedule.enabled)snapshot.canScheduleMatches=true
   }
   if(snapshot.detail&&scopedLeagueSchedule.enabled){
    snapshot.detailsUnderReview=true
    snapshot.detail={...snapshot.detail,participants:[],fixtures:[],results:[],standings:[],standingsAvailable:false}
    const match=scopedLeagueSchedule.match
    if(match)snapshot.publishedSchedule=[{id:match.id,a:match.a,b:match.b,date:match.date,time:match.time,facility:match.facility,status:match.status}]
   }
   if(snapshot.detail&&scopedLeagueEntry.receipt?.status==='active'){
    snapshot.detailsUnderReview=true
    snapshot.detail={...snapshot.detail,participants:[],fixtures:[],results:[],standings:[],standingsAvailable:false}
   }
  }
  if(scoped&&scopedLeagueScore.demo&&audience!=='public'){
   const id='tiq-testflight-scores-'+currentNavigationOwner()
   snapshot.leagues=[{...snapshot.leagues[0],id,name:'TestFlight Score Review'}]
   snapshot.connections=[{leagueId:id,kind:'organizer',status:'active'}]
   if(snapshot.detail){snapshot.detail.league=snapshot.leagues[0];snapshot.scoreReviewDemo=true}
  }
  if(scoped&&individualLeagueScore){
   const league={...snapshot.leagues[0],id:individualScoreLeagueId,format:'individual' as const,name:'Winter Singles League'}
   snapshot.leagues=[league]
   snapshot.connections=[]
   if(snapshot.detail){
    snapshot.detail.league=league
    snapshot.detail.participants=[{name:scopedLeagueScore.match.a,status:'active'},{name:scopedLeagueScore.match.b,status:'active'}]
    snapshot.detail.standingsAvailable=false
    snapshot.detail.playerStandings=[]
   }
  }
  if(scoped&&snapshot.detail&&scopedLeagueScore.enabled){
   const {match,card,coordinator,matchDay,player}=scopedLeagueScore
   snapshot.detail.fixtures=[{...match,facility:'Northside Tennis Center · Court 1',status:'coordinator_set'}]
   if(!player&&audience!=='public')snapshot.canOpenLeagueScores=true
   if(coordinator){
    snapshot.connections=[{leagueId:snapshot.detail.league.id,kind:'organizer',status:'active'}]
    snapshot.canReviewEntries=true
    if(scopedLeagueScore.postpone){snapshot.canScheduleMatches=true;snapshot.canPostponeMatches=true}
   }
   if(card?.state==='approved'){
    const [line]=card.lines,winner=line.winner==='A'?match.a:match.b,loser=winner===match.a?match.b:match.a
    snapshot.detail.results=[{...match,id:scheduleId(11),winner,score:individualLeagueScore?leagueCourtResultText(line):'',
     courts:individualLeagueScore?[]:card.lines.map((court,i)=>({
     label:'Line '+(i+1),a:'',b:'',winner:'Side '+court.winner,score:leagueCourtResultText(court),
    }))}]
    if(individualLeagueScore){
     snapshot.detail.playerStandings=[{name:winner,wins:1,losses:0},{name:loser,wins:0,losses:1}]
     snapshot.detail.standings=[]
    }else snapshot.detail.standings=[{teamName:winner,wins:1,losses:0,ties:0,lineWins:1,lineLosses:0,points:1},
     {teamName:loser,wins:0,losses:1,ties:0,lineWins:0,lineLosses:1,points:0}]
   }else{
    snapshot.detail.results=[]
    snapshot.detail.standings=[]
   }
   if(matchDay){
    const outcome=card?.state
    const action=outcome==='pending'?(coordinator?'review':'pending'):outcome==='changes_requested'?'fix':'enter'
    const otherMatch=scopedLeagueScore.moved??{...snapshot.detail.fixtures[0],id:scheduleId(13),date:'2026-11-11',a:'Topspin Club',b:'Deuce Crew'}
    if(!individualLeagueScore)snapshot.detail.fixtures.push(otherMatch)
    snapshot.matchDay={
     matches:outcome==='approved'?[{id:match.id,action:'result',resultId:scheduleId(11)}]:
      player||(!['pending'].includes(outcome??'')&&coordinator)?[]:[{id:match.id,action}],
     ...(coordinator?{pendingReviews:outcome==='pending'?1:0}:{}),
    }
    if(!individualLeagueScore&&coordinator&&!player&&audience!=='public'&&new Headers(init?.headers).get('X-TenAceIQ-League-Attention')==='1'){
     const next=(id:string)=>scopedLeagueScore.reminders.get(id)??null
     snapshot.attention=[...(scopedLeagueScore.moved?[]:[{id:otherMatch.id,fixtureDigest:'a'.repeat(64),since:'2026-11-12T06:00:00Z',
      revision:null,note:'',nextReminderAt:next(otherMatch.id)}]),
      ...(card?.state==='changes_requested'?[{id:match.id,fixtureDigest:'b'.repeat(64),since:'2026-11-13T15:00:00Z',
       revision:card.revision,note:card.note,nextReminderAt:next(match.id)}]:[])]
    }
   }
  }
  if(scoped&&audience!=='public'&&new Headers(init?.headers).get('X-TenAceIQ-League-Entries')==='1')addEntryReadiness(snapshot)
  fixtureState.competitionReads.push({
   path:url.pathname,query:snapshot.query,audience,authenticated:new Headers(init?.headers).has('Authorization'),
  })
  reply={ok:true,releaseScope:scoped&&!fixtureState.unscopedLeagueReply?'first-party':undefined,...snapshot}
 }
 if(scopedLeagueScore.postpone&&url.pathname==='/api/mobile/first-party/competitions/schedule'){
  const owner=currentNavigationOwner(),leagueId='league-one',aId=scheduleId(21),bId=scheduleId(22),venueId=scheduleId(23)
  const base={ok:true,releaseScope:'first-party',owner,leagueId}
  const current=scopedLeagueScore.moved??{id:scheduleId(13),a:'Topspin Club',b:'Deuce Crew',aId,bId,venueId,
   date:'2026-11-11',time:'18:30',court:'1',facility:'Northside Tennis Center · Court 1',duration:120,
   status:'coordinator_set',canPostpone:true as const,version:'2026-11-12T12:00:00Z'}
  if(!scopedLeagueScore.coordinator)return Response.json({...base,ok:false},{status:403})
  if(init?.method!=='POST')return Response.json({...base,format:'team',name:'Northside Night League',zone:'America/Chicago',
   startsOn:'2026-11-01',endsOn:'2026-12-31',defaultTime:'18:30',defaultVenueId:venueId,
   entries:[{id:aId,name:current.a},{id:bId,name:current.b}],venues:[{id:venueId,name:'Northside Tennis Center',detail:''}],matches:[current]})
  const body=JSON.parse(String(init.body)) as LeaguePostponement|LeagueScheduleChange
  if(body.leagueId!==leagueId||body.matchId!==current.id||body.version!==current.version)return Response.json({...base,ok:false},{status:409})
  const match='action' in body?{...current,status:'postponed',canPostpone:undefined,version:'2026-11-13T15:00:00Z'}:
   {...current,date:body.date,time:body.time,court:body.court,duration:body.duration,facility:'Northside Tennis Center · Court '+body.court,
    status:'coordinator_set',canPostpone:true as const,version:'2026-11-13T15:01:00Z'}
  scopedLeagueScore.moved=match
  firstPartyUpdatesFixture.leagueNotices=[{
   id:scheduleId(25),recipient_profile_id:owner,notification_type:'schedule',
   title:match.status==='postponed'?'League match postponed':'League match rescheduled',
   body:match.a+' vs '+match.b,href:'/explore/leagues/tiq/'+leagueId+'?scheduledMatch='+match.id+'#league-schedule',
   conversation_id:null,schedule_event_id:null,read_at:null,created_at:'2026-11-13T15:00:00Z',
  }]
  return Response.json({...base,requestId:body.requestId,match,notified:2,unreachable:0})
 }
 if(scopedLeagueSchedule.enabled&&url.pathname==='/api/mobile/first-party/competitions/schedule'){
  const review={
   owner:currentNavigationOwner(),leagueId:'league-one',name:'Northside Singles Ladder',format:'individual',zone:'America/Chicago',
   startsOn:'2026-11-01',endsOn:'2026-12-31',defaultTime:'18:00',defaultVenueId:scheduleId(3),
   entries:[{id:scheduleId(1),name:'Alex Server'},{id:scheduleId(2),name:'Drew Return'}],
   venues:[{id:scheduleId(3),name:'Northside Tennis Club',detail:'123 Court Drive, St. Louis, MO'}],
   matches:scopedLeagueSchedule.match?[scopedLeagueSchedule.match]:[],
  } satisfies LeagueScheduleReview
  if(init?.method!=='POST')return Response.json({ok:true,releaseScope:'first-party',...review})
  const body=JSON.parse(String(init.body)) as LeagueScheduleChange
  const repeated=scopedLeagueSchedule.requests.some(request=>request.requestId===body.requestId)
  scopedLeagueSchedule.requests.push(body)
  if(!repeated){
   const [a,b]=review.entries
   scopedLeagueSchedule.match={id:body.matchId??scheduleId(4),a:a.name,b:b.name,aId:body.a,bId:body.b,
    date:body.date,time:body.time,venueId:body.venueId,court:body.court,duration:body.duration,
    facility:review.venues[0].name+' · Court '+body.court,status:'coordinator_set',version:'2026-11-14T00:00:00Z'}
   firstPartyUpdatesFixture.leagueNotices=body.notify?[{
    id:scheduleId(5),recipient_profile_id:review.owner,notification_type:'schedule',title:body.matchId?'League match rescheduled':'League match scheduled',
    body:a.name+' vs '+b.name+' · '+scopedLeagueSchedule.match.facility,
    href:'/explore/leagues/tiq/league-one?scheduledMatch='+scopedLeagueSchedule.match.id+'#league-schedule',
    conversation_id:null,schedule_event_id:null,read_at:null,created_at:'2026-11-13T15:00:00Z',
   }]:[]
  }
  if(scopedLeagueSchedule.lostReply){
   scopedLeagueSchedule.lostReply=false
   return Response.json({ok:false,releaseScope:'first-party'},{status:503})
  }
  return Response.json({ok:true,releaseScope:'first-party',owner:review.owner,leagueId:review.leagueId,requestId:body.requestId,
   match:scopedLeagueSchedule.match,notified:body.notify?2:0,unreachable:0})
 }
 if(scopedLeagueScore.enabled&&url.pathname==='/api/mobile/first-party/competitions/scores'){
  if(leagueScoreMode==='queue')return leagueScoreQueue.handle(url,init)
  const {match,card,coordinator,demo}=scopedLeagueScore
  const owner=currentNavigationOwner(),leagueId=demo?'tiq-testflight-scores-'+owner:individualLeagueScore?individualScoreLeagueId:'league-one'
  const base={ok:true,releaseScope:'first-party',owner,leagueId}
  if(init?.method!=='POST'){
   if(!url.searchParams.has('match'))return Response.json({...base,matches:(coordinator||demo)&&card?.state==='pending'?[match]:[]})
   return Response.json({...base,desk:{match,fixtureVersion:'2026-11-13T12:00:00Z',card,
    canSubmit:!coordinator||demo,canReview:coordinator||demo,thirdSetRule:'either',...(individualLeagueScore?{leagueFormat:'individual'}:{}),
    slots:demo?[{label:'Singles 1',format:'singles'},{label:'Doubles 1',format:'doubles'},{label:'Doubles 2',format:'doubles'}]:
     [{label:individualLeagueScore?'Singles match':'Singles 1',format:'singles'}]}})
  }
  const body=JSON.parse(String(init.body)) as LeagueScoreChange | ReturnType<typeof readScoreReminder>
  if(body.action==='remind'){
   const correction=body.matchId===match.id&&card?.state==='changes_requested'&&body.revision===card.revision
   const missing=body.matchId===scheduleId(13)&&body.revision===null
   if(!coordinator||body.leagueId!==leagueId||!correction&&!missing){
    return Response.json({ok:false,releaseScope:'first-party',message:'Match access changed.'},{status:409})
   }
   scopedLeagueScore.reminderRequests++
   const nextReminderAt='2026-11-14T15:00:00Z'
   const code=scopedLeagueScore.reminders.has(body.matchId)?'recent':'sent'
   scopedLeagueScore.reminders.set(body.matchId,nextReminderAt)
   return Response.json({...base,matchId:body.matchId,code,count:correction?1:2,nextReminderAt})
  }
  scopedLeagueScore.scoreRequests.push(body)
  if(card?.revision===body.requestId)return Response.json({...base,matchId:match.id,card})
  if(body.leagueId!==leagueId||body.matchId!==match.id||body.revision!==(card?.revision??null)||!demo&&coordinator===(body.action==='submit')){
   return Response.json({ok:false,releaseScope:'first-party',message:'Match access changed.'},{status:409})
  }
  scopedLeagueScore.card={revision:body.requestId,state:body.action==='submit'?'pending':body.action==='return'?'changes_requested':'approved',
   lines:body.action==='submit'?body.lines:card!.lines,note:body.note}
  firstPartyUpdatesFixture.leagueNotices=body.action==='return'?[{
   id:scheduleId(12),recipient_profile_id:base.owner,notification_type:'system',title:'League score needs corrections',
   body:match.a+' vs '+match.b,href:'/explore/leagues/tiq/'+leagueId+'?scoreMatch='+match.id+'#league-scores',
   conversation_id:null,schedule_event_id:null,read_at:null,created_at:'2026-11-13T15:00:00Z',
  }]:[]
  if(scopedLeagueScore.lostScoreReply){scopedLeagueScore.lostScoreReply=false;throw Error('Synthetic lost score receipt')}
  return Response.json({...base,matchId:match.id,card:scopedLeagueScore.card})
 }
 if(entryReadinessFixture.enabled&&url.pathname.endsWith('/competitions/decisions')){
  const review={...decisionReviewFixture(),owner:currentNavigationOwner(),format:'team',leagueName:'Northside Night League'}
  const entries=Array.from({length:entryReadinessFixture.pending},(_,i)=>({...review.entries[0],id:`10000000-0000-4000-8000-${String(i+4).padStart(12,'0')}`,name:'New Team '+(i+1)}))
  if(entryReadinessFixture.removed)return Response.json({ok:false,releaseScope:'first-party'},{status:403})
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body)),entry=entries.find(e=>e.id===body.entryId)
   if(!entry||body.leagueId!==review.leagueId||body.decision!=='active'||body.confirmed!==true||!body.note)return Response.json({ok:false,releaseScope:'first-party'},{status:400})
   entryReadinessFixture.pending--
   return Response.json({ok:true,releaseScope:'first-party',owner:review.owner,leagueId:review.leagueId,receipt:{...entry,status:'active'},notified:false})
  }
  return Response.json({ok:true,releaseScope:'first-party',...review,entries})
 }
 if(scopedLeagueEntry.enabled&&url.pathname.endsWith('/competitions/decisions')){
  scopedLeagueEntry.decisionRequests.push(url.pathname)
  if(!scopedLeagueEntry.coordinator)return Response.json({ok:false,releaseScope:'first-party'},{status:403})
  const review={...decisionReviewFixture(),owner:currentNavigationOwner(),leagueName:'Northside Singles Ladder'}
  const entry=review.entries[0]
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body)) as {leagueId:string;entryId:string;decision:string;confirmed:boolean}
   if(body.leagueId!==review.leagueId||body.entryId!==entry.id||body.decision!=='active'||!body.confirmed){
    return Response.json({ok:false,releaseScope:'first-party'},{status:400})
   }
   scopedLeagueEntry.receipt={id:entry.id,name:entry.name,status:'active'}
   return Response.json({ok:true,releaseScope:'first-party',owner:review.owner,leagueId:review.leagueId,receipt:{...entry,status:'active'}})
  }
  return Response.json({ok:true,releaseScope:'first-party',...review,entries:scopedLeagueEntry.receipt?.status==='active'?[]:[entry]})
 }
 if(leagueEntryAlert&&url.pathname==='/api/mobile/first-party/competitions/entry'){
  const review={...entryReviewFixture(),owner:currentNavigationOwner(),leagueId:leagueAlertId,leagueName:'Northside Singles Ladder'}
  const envelope={ok:true,releaseScope:'first-party',owner:review.owner,leagueId:review.leagueId}
  const receipt:EntryReceipt={id:leagueAlertReceipt,name:'Alex Serve',status:leagueEntryAlert==='reply'?'pending':'active'}
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body)) as {leagueId:string;entryId:string;updatedAt:string;information:boolean}
   if(leagueEntryAlert!=='reply'||body.leagueId!==leagueAlertId||body.entryId!==leagueAlertReceipt||
      body.updatedAt!==leagueAlertTime||!body.information)return Response.json({ok:false},{status:409})
   firstPartyUpdatesFixture.leagueNotices=[]
   scopedLeagueEntry.receipt=receipt
   return Response.json({...envelope,receipt,alreadySubmitted:false})
  }
  if(url.searchParams.get('league')!==leagueAlertId)return Response.json({ok:false},{status:404})
  const another:EntryReceipt={id:scheduleId(91),name:'Unrelated entry',status:'active'}
  const receipts=leagueEntryAlert==='stale'?[another]:leagueEntryAlert==='reply'?
   [scopedLeagueEntry.receipt??{...receipt,information:{updatedAt:leagueAlertTime,note:'Please confirm your age division.'}}]:
   [another,receipt]
  return Response.json({...review,...envelope,receipts})
 }
 if(scopedLeagueEntry.enabled&&url.pathname.endsWith('/competitions/entry')){
  scopedLeagueEntry.requests.push(url.pathname)
  const review={...entryReviewFixture(),owner:currentNavigationOwner(),leagueName:'Northside Singles Ladder'}
  review.player={id:'',name:'',location:'',rating:null,ratingSource:'unknown',hasAgeEvidence:false,hasDivisionEvidence:false}
  const releaseScope=scopedLeagueEntry.unscoped?undefined:'first-party'
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body)) as {draft:{name:string}}
   scopedLeagueEntry.receipt={id:'entry-demo',name:body.draft.name,status:'pending'}
   return Response.json({ok:true,releaseScope,owner:review.owner,leagueId:review.leagueId,
    receipt:scopedLeagueEntry.receipt,alreadySubmitted:false})
  }
  return Response.json({ok:true,releaseScope,...review,receipts:scopedLeagueEntry.receipt?[scopedLeagueEntry.receipt]:[]})
 }
 if(tournamentScheduleAlert.enabled&&url.pathname==='/api/mobile/first-party/tournaments/entry'){
  const {parent,division}=tournamentScheduleAlert
  if(url.searchParams.get('parent')!==parent||url.searchParams.get('division')!==division||currentNavigationOwner()!==navigationOwner){
   return Response.json({ok:false},{status:404})
  }
  const snapshot=tournamentEntrySnapshot()
  Object.assign(snapshot.context,{parent,division,owner:navigationOwner})
  return Response.json({ok:true,scope:'first-party',...snapshot,receipt:{...tournamentReceipt(),status:'approved',inDraw:true}})
 }
 if(scopedRegistration.enabled&&['/api/mobile/first-party/tournaments/entry','/api/mobile/first-party/tournaments/entries'].includes(url.pathname)){
  const receipt={...tournamentReceipt(),status:scopedRegistration.status,inDraw:scopedRegistration.status==='approved'}
  if(url.pathname.endsWith('/entries'))return Response.json({ok:true,scope:'first-party',owner:currentNavigationOwner(),more:false,
   entries:scopedRegistration.status?[{...myEntriesFixture.entries[0],status:receipt.status}]:[]})
  if(init?.method==='POST'){
   const command=JSON.parse(String(init.body))
   if(command.action!=='submit'||command.parent!=='event-one'||command.division!=='division-one'||command.data.two!=='Sam Return'||!command.data.partnerAttested){
    return Response.json({ok:false},{status:400})
   }
   scopedRegistration.status='pending'
   receipt.status='pending'
  }
  const snapshot=tournamentEntrySnapshot()
  snapshot.context.owner=currentNavigationOwner()
  return Response.json({ok:true,scope:'first-party',...snapshot,receipt:scopedRegistration.status?receipt:null,
   ...(init?.method==='POST'?{alreadySubmitted:false}:{})})
 }
 if(myEntriesFixture.enabled&&url.pathname==='/api/mobile/tournaments/entries'){
  if(myEntriesFixture.fail)return Response.json({ok:false},{status:503})
  const division=url.searchParams.get('division')
  const entries=division?myEntriesFixture.entries.filter(item=>item.selection?.division===division):myEntriesFixture.entries
  return Response.json({ok:true,owner:currentNavigationOwner(),entries,more:false})
 }
 if(myEntriesFixture.enabled&&url.pathname==='/api/mobile/tournaments/entry'){
  const entry=myEntriesFixture.entries.find(item=>item.selection?.division===url.searchParams.get('division')&&item.selection?.parent===url.searchParams.get('parent'))
  if(!entry?.selection||init?.method&&init.method!=='GET')return Response.json({ok:false},{status:404})
  const snapshot=tournamentEntrySnapshot()
  Object.assign(snapshot.context,{owner:currentNavigationOwner(),...entry.selection,name:entry.divisionName})
  snapshot.receipt=myEntriesFixture.missingReceipt?null:{
   ...tournamentReceipt(),id:entry.id,status:entry.status,inDraw:entry.status==='approved',
   note:entry.status==='declined'?'The division is full.': '',
  }
  return Response.json({ok:true,...snapshot})
 }
 if(url.pathname==='/api/mobile/tournaments/entry'&&tournamentShortcutFixture.enabled){
  tournamentShortcutFixture.entryReads.push(url.search)
  const snapshot=tournamentEntrySnapshot()
  if(url.searchParams.get('parent')!==snapshot.context.parent||url.searchParams.get('division')!==snapshot.context.division||init?.method&&init.method!=='GET')return Response.json({ok:false},{status:404})
  snapshot.context.owner=navigationOwner
  snapshot.receipt=tournamentShortcutFixture.approved?{...tournamentReceipt(),status:'approved',inDraw:true}:null
  return Response.json({ok:true,...snapshot})
 }
 if(['/api/mobile/first-party/tournaments/desk','/api/mobile/first-party/tournaments/draft'].includes(url.pathname)){
  const method=init?.method??'GET'
  organizerShortcutsFixture.requests.push({path:url.pathname,method})
  if(method!=='GET')return Response.json({ok:false},{status:503})
  return Response.json({ok:true,scope:'first-party',owner:navigationOwner,...(url.pathname.endsWith('/desk')?{events:[],next:null}:{saved:null,expected:null})})
 }
 if(url.pathname==='/api/mobile/tournaments'||url.pathname==='/api/mobile/first-party/tournaments'){
  fixtureState.tournamentReads.push(url.pathname)
  const snapshot=tournamentSnapshot(url.searchParams.get('tournament')||'',url.searchParams.get('division')||'')
  if(nearbyExplore){
   snapshot.tournaments[0].location='Kansas City, MO'
   if(snapshot.detail)snapshot.detail.root.location='Kansas City, MO'
  }
  snapshot.owner=navigationOwner;snapshot.query=url.searchParams.get('q')||''
  if((tournamentShortcutFixture.enabled||myEntriesFixture.enabled)&&snapshot.detail?.active){
   const match=snapshot.detail.matches.find(match=>match.id==='r2-m1')!
   match.a=tournamentReceipt().name;match.date=shortcutDate
  }
  if(scopedRegistration.enabled&&snapshot.detail?.active){
   if(scopedRegistration.status==='approved'&&!scopedRegistration.published)return Response.json({ok:false},{status:503})
   snapshot.detail.entryAvailable=true
   const match=snapshot.detail.matches.find(match=>match.id==='r2-m1')!
   match.a=tournamentReceipt().name
   match.date=shortcutDate
  }
  if(tournamentScheduleAlert.enabled&&snapshot.detail?.active){
   const detail=snapshot.detail
   const {parent,division,matchId,slot,belongsToEntrant}=tournamentScheduleAlert
   if(snapshot.selected!==parent||snapshot.division!==division)return Response.json({ok:false},{status:404})
   detail.root.id=parent
   detail.divisions=[detail.active!]
   snapshot.tournaments=[detail.root]
   const regularMatch=detail.matches.find(match=>match.id==='r2-m1')!
   regularMatch.a=tournamentReceipt().name
   detail.matches.push({...regularMatch,...slot,id:matchId,a:belongsToEntrant?regularMatch.a:'Different Pair',b:'Taylor Topspin'})
  }
  const scope=url.pathname==='/api/mobile/first-party/tournaments'&&!fixtureState.unscopedTournamentReply?'first-party':undefined
  reply={ok:true,scope,...snapshot}
 }
 return new Response(JSON.stringify(reply),{status:200,headers:{'Content-Type':'application/json'}})
}
void import('../../mobile/src/main').then(()=>{
 const controls=document.createElement('aside');controls.setAttribute('aria-label','Preview test controls');controls.className='preview-controls'
 controls.innerHTML='<p>Synthetic account preview</p><button type="button" data-preview-refresh>Simulate token refresh</button><button type="button" data-preview-owner>Switch synthetic account</button><button type="button" data-preview-online>Simulate reconnect</button>'
 document.body.append(controls);controls.querySelector('[data-preview-refresh]')?.addEventListener('click',refreshNavigationSession);controls.querySelector('[data-preview-owner]')?.addEventListener('click',()=>switchNavigationOwner());controls.querySelector('[data-preview-online]')?.addEventListener('click',()=>window.dispatchEvent(new Event('online')))
 coachPreviewControls(controls)
 tacticsPreviewControls(controls)
})
