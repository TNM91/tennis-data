import {nativeCalendarPractices} from './native-calendar-practices'
import {privatePracticesHeader,practicesWarning} from './native-calendar-practices-contract'
import { verifiedAccount, accountClient, accountResponse, readAccountJson } from './mobile-account-auth'
import { supabaseKey } from './supabase-public-config'
import { matchDayHeader, seasonHeader, calendarId, calendarIntent, calendarRange, calendarTeamMatchesHeader, firstPartyPersonalCalendarId, TEAM_MATCH_DATES_UNAVAILABLE, CHAT_HIT_DATES_UNAVAILABLE } from './native-calendar-contract'
import { CalendarFault, calendarPersonal, loadNativeCalendar, respondNativeCalendar, writeCalendarPersonal } from './native-calendar'
import {leagueSubCalendarHeader} from './league-sub-contract'
import { loadFirstPartyCalendarCompetitions } from './first-party-calendar'
import { loadCalendarTeamMatches, loadSeasonCalendar } from './first-party-team-schedule'
import { chatHitsHeader, readCalendarChatHits } from './chat-hit-contract'
import {groupPracticesHeader,groupPracticesWarning,readCalendarGroupPractices} from './calendar-group-practices'
import {calendarPracticeFocusHeader,calendarPracticeFocusVersion,scorecardFocusOptions} from './level-up/scorecard-practice'
import type {PlayerCalendarItem} from './player-calendar-items'
import {practiceCompletionHeader} from './practice-completion-contract'
import {enrichPracticeCompletions} from './practice-completion'

export async function handleNativeCalendar(request: Request, write: boolean, firstParty = false) {
  const supportsCompletion=firstParty&&request.headers.get(practiceCompletionHeader)==='1'
  let completionClient:ReturnType<typeof accountClient>|undefined
  const supportsTiqPractice = request.headers.get(calendarPracticeFocusHeader) === String(calendarPracticeFocusVersion)
  const compatibleItem = (item:PlayerCalendarItem|null) => {
    if (!item?.practiceFocus || supportsTiqPractice || scorecardFocusOptions.some(option=>option.cardId===item.practiceFocus!.cardId)) return item
    // Older binaries reject unknown drill IDs. Keep the date usable while the server
    // retains its private focus, including when an older client reschedules it.
    const rest = {...item}
    delete rest.practiceFocus
    return rest
  }
  const json = async (body:{item?:PlayerCalendarItem|null;personal?:PlayerCalendarItem[];[key:string]:unknown}, status = 200) => {
   if(supportsCompletion&&completionClient&&status===200&&body.ok===true&&typeof body.owner==='string'){
    const completionOwner=body.owner
    if(body.personal)body={...body,personal:await enrichPracticeCompletions(completionClient,completionOwner,body.personal)}
    if(body.item)body={...body,item:(await enrichPracticeCompletions(completionClient,completionOwner,[body.item]))[0]}
   }
   return accountResponse({
    ...body,
    ...(body.item!==undefined?{item:compatibleItem(body.item)}:{}),
    ...(body.personal?{personal:body.personal.map(item=>compatibleItem(item))}:{}),
    ...(supportsTiqPractice&&status===200&&body.ok===true?{practiceFocusVersion:calendarPracticeFocusVersion}:{}),
    ...(firstParty?{releaseScope:'first-party'}:{}),
  }, status, { 'Referrer-Policy': 'no-referrer' })
  }
  const account = await verifiedAccount(request)
  if (!account) return json({ ok: false }, 401)
  const owner = account.user.id
  const params = new URL(request.url).searchParams
  if ([...params.keys()].some(key => !['from', 'to', 'item'].includes(key) || params.getAll(key).length !== 1) ||
      write && params.size) return json({ ok: false }, 400)
  let intent, range, id = ''
  try {
    if (write) intent = calendarIntent(await readAccountJson(request, 12000))
    else if (params.has('item')) {
      if (params.size !== 1) throw Error()
      id = calendarId(params.get('item'))
    } else range = calendarRange(params.get('from'), params.get('to'))
  } catch {
    return json({ ok: false, message: 'Review the calendar date and change before trying again.' }, 400)
  }
  if (!supportsTiqPractice && intent && (intent.action==='create'||intent.action==='update') &&
      intent.item.practiceFocus && !scorecardFocusOptions.some(option=>option.cardId===intent.item.practiceFocus!.cardId)) {
    return json({ok:false,message:'Update TenAceIQ before scheduling this drill.'},400)
  }
  if (firstParty) {
    if (id && !firstPartyPersonalCalendarId(id)) return json({ ok: true, owner, item: null })
    if (intent && intent.action !== 'respond' && !firstPartyPersonalCalendarId(intent.action === 'delete' ? intent.id : intent.item.id)) {
      return json({ ok: false, message: 'This date is unavailable in your personal calendar.' }, 404)
    }
  }
  try {
    const client = accountClient(supabaseKey, account.token)
    completionClient=client
    const competitionDates:typeof loadFirstPartyCalendarCompetitions=request.headers.get(leagueSubCalendarHeader)==='1'
      ? (db,user)=>loadFirstPartyCalendarCompetitions(db,user,true) : loadFirstPartyCalendarCompetitions
    if (intent?.action === 'respond') {
      const result = firstParty
        ? await respondNativeCalendar(client, owner, intent, competitionDates)
        : await respondNativeCalendar(client, owner, intent)
      return json({ ok: true, owner, ...result })
    }
    if (intent) return json({ ok: true, owner, ...await writeCalendarPersonal(client, owner, intent) })
    if (id) return json({ ok: true, owner, item: await calendarPersonal(client, owner, id) })
    if (!firstParty) return json({ ok: true, ...await loadNativeCalendar(client, owner, range!) })
    const withSeason=request.headers.get(seasonHeader)==='1'&&request.headers.get(calendarTeamMatchesHeader)==='1'
    const withMatchDay=withSeason&&request.headers.get(matchDayHeader)==='1'
    const [base, legacyMatches, chatHits, practiceDates, shared, groupPractices] = await Promise.all([
      loadNativeCalendar(client, owner, range!, competitionDates),
      !withSeason&&request.headers.get(calendarTeamMatchesHeader) === '1' ? (async () => {
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        return key ? loadCalendarTeamMatches(accountClient(key), owner, range!) : null
      })().catch(() => null) : undefined,
      request.headers.get(chatHitsHeader)==='1' ? (async () => {
        const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        if (!key) return null
        const {data,error} = await accountClient(key).rpc('native_chat_hits_for_calendar',{
          p_owner:owner,p_from:range!.from,p_to:range!.to,
        }).retry(false)
        return error ? null : readCalendarChatHits(data,range!.from,range!.to)
      })().catch(()=>null) : undefined,
      request.headers.get(privatePracticesHeader)==='1' ? (async()=>{
        const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        if(!key)return null
        return (await nativeCalendarPractices(accountClient(key),owner,range!,true)).practices
      })().catch(()=>null) : undefined,
      withSeason ? (async()=>{
        const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        return key?loadSeasonCalendar(accountClient(key),owner,range!,new Date(),withMatchDay):null
      })().catch(()=>null) : undefined,
      request.headers.get(groupPracticesHeader)==='1' ? (async()=>{
        const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
        if(!key)return null
        const {data,error}=await accountClient(key).rpc('native_group_practices_for_calendar',{
          p_owner:owner,p_from:range!.from,p_to:range!.to,
        }).retry(false)
        return error?null:readCalendarGroupPractices(data,range!)
      })().catch(()=>null) : undefined,
    ])
    const result={...base}
    const teamMatches=withSeason?shared?.live??null:legacyMatches
    if(shared?.season)result.seasonMatches=shared.season
    if(withMatchDay&&shared?.started?.length)result.startedTeamMatches=shared.started
    if(practiceDates===null)result.warnings=[...result.warnings,practicesWarning]
    if(practiceDates)result.practices=practiceDates
    if (teamMatches === null||shared?.season===null) result.warnings = [...result.warnings, TEAM_MATCH_DATES_UNAVAILABLE]
    if (teamMatches) result.teamMatches = teamMatches
    if (chatHits === null) result.warnings = [...result.warnings, CHAT_HIT_DATES_UNAVAILABLE]
    if (chatHits) result.chatHits = chatHits
    if(groupPractices===null)result.warnings=[...result.warnings,groupPracticesWarning]
    if(groupPractices)result.groupPractices=groupPractices
    return json({ ok: true, ...result })
  } catch (error) {
    return json({ ok: false, message: error instanceof CalendarFault ? error.message : 'The calendar result couldn’t be confirmed. Refresh before trying again.' },
      error instanceof CalendarFault ? error.status : 503)
  }
}
