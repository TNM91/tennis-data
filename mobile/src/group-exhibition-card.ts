import { exhibitionScore,type Exhibition,type ExhibitionAction } from '../../lib/chat-exhibition'
import { hittingPlanStart,hittingPlanTimeZone } from '../../lib/hitting-plan'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { buildTennisCalendarFeed } from '../../lib/tiq-league-schedule-calendar'
import { practiceDateTime } from './group-practice-card'
import {meetupAdvice} from './chat-safety-copy'
import { hittingClubOptions } from './hitting-club-picker'
import { readSavedCourts } from './explore-saved-courts'
import { html } from './html'

export type ExhibitionDraft =
  | {kind:'plan';date:string;time:string;clubId:string;spots:2|4;rematch?:string}
  | {kind:'score';id:string;partner:string;score:string}

const when=(game:Exhibition)=>new Intl.DateTimeFormat(undefined,{
  timeZone:hittingPlanTimeZone,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
}).format(new Date(game.startsAt))
const format=(game:Exhibition)=>game.spots===4?'Doubles':'Singles'
const club=(game:Exhibition)=>listedHittingClub(game.clubId)!
const action=(label:string,attr:string,primary=false)=>`<button type="button"${primary?'':' class="secondary"'} ${attr}>${label}</button>`
const privacy='<p>Only you see your score. It won’t affect TiQ or league standings.</p>'

export function exhibitionInvite(game:Exhibition) {
  return `We need one more for doubles at ${club(game).name} on ${when(game)}. Who’s in? Tap Join match to take the last spot.`
}

// Advance the club's calendar, not elapsed hours on the player's device.
// A missing spring-forward time needs a new choice before posting.
export function exhibitionRematch(game:Exhibition,now=Date.now()):ExhibitionDraft {
  const wall=new Intl.DateTimeFormat('en-US',{timeZone:hittingPlanTimeZone,year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const parts=(timestamp:number)=>Object.fromEntries(wall.formatToParts(timestamp).map(p=>[p.type,p.value]))
  const day=(p:ReturnType<typeof parts>)=>Date.UTC(+p.year,+p.month-1,+p.day)
  const original=parts(Date.parse(game.startsAt)),today=parts(now)
  const week=7*86400000,time=original.hour+':'+original.minute
  const weeks=Math.max(1,Math.ceil((day(today)-day(original))/week))
  const proposed=day(original)+weeks*week
  const dateAt=(stamp:number)=>new Date(stamp).toISOString().slice(0,10)
  const next=hittingPlanStart({date:dateAt(proposed),time})
  const date=dateAt(next&&next.getTime()<=now?proposed+week:proposed)
  return {kind:'plan',rematch:game.id,date,time:hittingPlanStart({date,time})?time:'',clubId:game.clubId,spots:game.spots}
}

export function exhibitionCalendar(game:Exhibition) {
  const venue=club(game),startsAt=new Date(game.startsAt)
  return buildTennisCalendarFeed([{
    id:'exhibition-'+game.id,title:format(game)+' exhibition',startsAt,
    date:startsAt.toISOString().slice(0,10),location:venue.name+', '+venue.destination,
  }],{calendarName:'TenAceIQ · Your tennis',timeZone:hittingPlanTimeZone,includeEventUrls:false})
}

export function exhibitionFields(form:HTMLFormElement):ExhibitionDraft {
  const data=new FormData(form)
  const field=(name:string)=>String(data.get(name)??'')
  if (form.dataset.exhibitionScore) return {kind:'score',id:form.dataset.exhibitionScore,score:field('score'),partner:field('partner')}
  return {kind:'plan',date:field('date'),time:field('time'),clubId:field('clubId'),spots:field('spots')==='2'?2:4,
    rematch:form.dataset.rematch}
}

export function exhibitionRequest(room:string,owner:string,cards:Exhibition[],draft:ExhibitionDraft):ExhibitionAction {
  if (draft.kind==='plan') {
    const {date,time,clubId,spots}=draft
    const start=hittingPlanStart({date,time})
    if (!listedHittingClub(clubId)||!start||start.getTime()<=Date.now()||start.getTime()>Date.now()+365*86400000) {
      throw Error('Pick a listed club and a Central time within the next year.')
    }
    return {action:'exhibition_create',room,id:crypto.randomUUID(),date,time,clubId,spots}
  }
  const match=cards.find(game=>game.id===draft.id&&!game.upcoming&&game.playing)
  if (!match) throw Error('Refresh this chat to check who joined.')
  const partner=match.spots===2?null:draft.partner
  if (partner!==null&&(partner===owner||!match.players.some(p=>p.id===partner))) throw Error('Choose your partner.')
  const result=exhibitionScore(draft.score)
  if (!result) throw Error('Enter one complete set or a best-of-three score, your side first.')
  return {action:'exhibition_score',room,id:match.id,score:result.score,partner}
}

function plan(owner:string,draft:Extract<ExhibitionDraft,{kind:'plan'}>) {
  return `<section class="chat-plan-card exhibition-card" aria-labelledby="exhibition-heading">
    <span class="exhibition-label">Group exhibition</span>
    <h3 id="exhibition-heading" tabindex="-1">${draft.rematch?'Plan a rematch':'Plan a match'}</h3>
    <form data-exhibition-plan${draft.rematch?' data-rematch="'+html(draft.rematch)+'"':''}>
      <fieldset class="exhibition-format"><legend class="sr-only">Match format</legend>
        ${([2,4] as const).map(spots=>`<label><input type="radio" name="spots" value="${spots}"${spots===draft.spots?' checked':''}><span>${spots===2?'Singles':'Doubles'}</span></label>`).join('')}
      </fieldset>
      ${practiceDateTime(draft,true)}
      <label>Club<select name="clubId" required><option value="">Choose a club</option>${hittingClubOptions(readSavedCourts(owner),draft.clubId)}</select></label>
      <p>${draft.rematch?'You’re in. Everyone else joins again.':'You take the first spot. Players in this chat can join.'} Book the court separately.</p>
      <button type="submit">${draft.rematch?'Post rematch':'Post match'}</button>${action('Back','data-exhibition-dismiss')}
    </form></section>`
}

function upcoming(game:Exhibition,owner:string,manage:boolean) {
  const {count,spots,playing,players}=game
  const full=count===spots
  const reply=playing?'You’re in':playing===false?'You declined':full?'Full':'Open'
  const find=slotsForFourth(game)
  const replacement=manage&&game.opening&&!full
  return `<section class="chat-plan-card exhibition-card" aria-labelledby="exhibition-heading">
    <div class="exhibition-meta"><span class="exhibition-label">Exhibition</span><span class="exhibition-reply">${reply}</span></div>
    <h3 id="exhibition-heading" tabindex="-1">${format(game)} · ${count} of ${spots} in</h3>
    <div class="exhibition-spots" aria-hidden="true">${Array.from({length:spots},(_,i)=>i<count?'<i class="filled"></i>':'<i></i>').join('')}</div>
    <time datetime="${html(game.startsAt)}">${html(when(game))}</time>
    <p>${html(club(game).name)}</p>
    <p class="exhibition-names">${html([...players.map(p=>p.id===owner?'You':p.name),...(players.length<count?['Other player']:[])].join(' · ')||'No players yet')}</p>
    ${!playing&&!full?meetupAdvice+action('Join match','data-exhibition-reply="in"',true):''}
    ${replacement?`<aside class="exhibition-vacancy">
      <strong>${game.requested?'Sub requested':'A spot opened'}</strong>
      <p>${game.requested?'The spot stays open until someone joins.':'Send a private alert to group members who haven’t replied.'}</p>
      ${game.requested?'':action('Request a sub','data-exhibition-sub',true)}
    </aside>`:''}
    ${find?`<aside class="exhibition-find" aria-label="One spot left">
      <strong>Find a fourth</strong>
      <p>Review a message with the club and time before you send it.</p>
      ${action('Ask this group','data-exhibition-ask')}
    </aside>`:''}
    ${manage&&(find||replacement)?`<details class="exhibition-more" data-exhibition-open="find-${game.id}">
      <summary>Invite someone else</summary>
      <p>Adding a player gives them access to this chat. They still need to join the match.</p>
      ${action('Choose a player or invite by link','data-exhibition-invite')}
    </details>`:''}
    <details data-exhibition-open="more-${game.id}"><summary>Match options</summary>
      ${playing?'<p>For a reminder in Updates two hours before play, keep schedule alerts on and this chat unmuted.</p>':''}
      <div class="exhibition-tools">
        ${action('Directions','data-exhibition-directions')}
        ${action('Add to calendar','data-exhibition-calendar')}
        ${playing!==false?action(playing?'Give up my spot':'Can’t play','data-exhibition-reply="out"'):''}
        ${manage?action('Cancel match','data-exhibition-cancel'):''}
      </div>
    </details>
  </section>`
}

export const slotsForFourth=(game:Exhibition)=>game.upcoming&&game.spots===4&&game.count===3

function recent(game:Exhibition,owner:string,canRematch:boolean,draft?:ExhibitionDraft) {
  const result=game.result,others=game.players.filter(p=>p.id!==owner)
  const editing=draft?.kind==='score'&&draft.id===game.id
  const partner=others.find(p=>p.id===result?.partner)
  const opponents=others.filter(p=>p!==partner).map(p=>p.name).join(' & ')
  const sets=result?exhibitionScore(result.score)?.score.split(', '):null
  return `<article class="exhibition-result"${result&&!editing?' data-scored':''}><strong>${format(game)} · ${html(when(game))}</strong><p>${html(club(game).name)}</p>
    ${editing?`<form data-exhibition-score="${game.id}">
      ${game.spots===4?`<label>Your partner<select required name="partner"><option value="">Choose a partner</option>${others.map(p=>`<option value="${p.id}"${draft.partner===p.id?' selected':''}>${html(p.name)}</option>`).join('')}</select></label>`:''}
      <label>Score · your side first<input required maxlength="64" name="score" value="${html(draft.score)}" placeholder="6-4 or 6-4, 3-6, 10-8"></label>
      ${privacy}<button type="submit">Save private score</button>${action('Back','data-exhibition-dismiss')}
      ${result?action('Delete my score','data-exhibition-clear="'+game.id+'"'):''}
    </form>`:`${result?`<h3>${exhibitionScore(result.score)?.won?'Won':'Lost'}<span class="sr-only"> · ${html(result.score)}</span></h3>
      ${sets?.length?`<div class="quick-score" aria-hidden="true">${sets.map((set,i)=>`<span><small>${i===2&&set.split('-').some(v=>Number(v)>=10)?'Decider':'Set '+(i+1)}</small><b>${html(set)}</b></span>`).join('')}</div>`:''}
      <p>${partner?'With '+html(partner.name)+' vs ':'Against '}${html(opponents)}</p>
      <p class="exhibition-record">Head-to-head in this group <b>${result.wins}W ${result.losses}L</b></p>`:`<p>${html(others.map(p=>p.name).join(' · '))}</p>`}
      <div class="exhibition-tools">
        ${action(result?'Edit my score':'Record score','data-exhibition-edit="'+game.id+'"')}
        ${canRematch?action('Rematch','data-exhibition-rematch="'+game.id+'"'):''}
      </div>`}
  </article>`
}

export function exhibitionMarkup(cards:Exhibition[],owner:string,manage:boolean,draft?:ExhibitionDraft) {
  const next=cards.find(game=>game.upcoming),past=cards.filter(game=>!game.upcoming)
  if (draft?.kind==='plan'&&!next&&manage) return plan(owner,draft)
  const open=draft?.kind==='score'
  return (next?upcoming(next,owner,manage):manage?action('Plan a match','data-exhibition-start'):'')+
    (past.length?`<details class="chat-plan-card exhibition-history" data-exhibition-open="history"${open?' open':''}>
      <summary>My exhibitions · ${past.length}</summary>
      <p>Recent matches in this group. Only you see your scores.</p>
      ${past.map(game=>recent(game,owner,manage&&!next&&!open,draft)).join('')}
    </details>`:'')
}
