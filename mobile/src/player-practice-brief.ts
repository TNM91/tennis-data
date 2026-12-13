import type {PlayerPractice} from './player-practices-data'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {practiceCourtFromLocation,practiceCourtDisplayLocation} from './practice-court'
import {html} from './html'

export const playerPracticeStateLabel={proposed:'Proposed',confirmed:'Scheduled',completed:'Completed',cancelled:'Cancelled'}

/** The same current session details in RSVP, reply review, and travel. */
export function playerPracticeBrief(p:PlayerPractice,showAddress=false,replyHtml=''){
 const choice=showAddress?practiceCourtFromLocation(p.facility):undefined
 return `<section class="player-practice-brief" data-practice-state="${p.status}">
  <p class="stat-eyebrow">${playerPracticeStateLabel[p.status]}</p>
  <h2>${html(p.title)}</h2>
  ${replyHtml}
  <dl>
   <div><dt>When</dt><dd><time class="player-practice-date" datetime="${html(p.date)}">${html(formatCaptainPracticeDate(p.date))} · ${html(p.date.slice(0,4))}</time><span class="player-practice-time">${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time not set')}</span></dd></div>
   <div><dt>Where</dt><dd>${html(practiceCourtDisplayLocation(p.facility)||'Location not set')}${choice?`<span class="player-practice-address">${html(choice.club.destination)}</span>`:''}</dd></div>
  </dl>
 </section>`
}
