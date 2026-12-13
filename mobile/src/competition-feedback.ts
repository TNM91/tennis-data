import websiteUi from '../generated/website-ui.json'
import {html} from './match-details'

type CompetitionFeedbackIcon='leagues'|'tournaments'|'calendar'|'explore'

export function competitionEmptyHtml({icon,title,detail,heading='h4',actions=''}:{
 icon:CompetitionFeedbackIcon;title:string;detail:string;heading?:'h3'|'h4';actions?:string
}){
 return `<div class="competition-empty competition-feedback">
  <span class="competition-feedback-icon" aria-hidden="true">${websiteUi.icons[icon]}</span>
  <div class="competition-feedback-copy"><${heading}>${html(title)}</${heading}><p>${html(detail)}</p></div>
  ${actions?`<div class="competition-feedback-actions">${actions}</div>`:''}
 </div>`
}

export function competitionLoadNoticeHtml(kind:'league'|'tournament',notice:string,busy:boolean,scope?:'league-evidence'){
 const attribute=scope==='league-evidence'?'data-league-evidence-notice':kind==='league'?'data-competition-notice':'data-tournament-notice'
 const retryAttribute=scope==='league-evidence'?'data-league-evidence-retry':kind==='league'?'data-competition-retry':'data-tournament-retry'
 if(!notice)return `<p role="status" tabindex="-1" ${attribute}></p>`
 return `<div class="competition-feedback competition-load-notice" data-feedback="${busy?'loading':'error'}" role="${busy?'status':'alert'}" tabindex="-1" ${attribute}>
  <span class="competition-feedback-icon" aria-hidden="true">${websiteUi.icons[kind==='league'?'leagues':'tournaments']}</span>
  <div class="competition-feedback-copy"><p>${html(notice)}</p></div>
  ${busy?'':`<div class="competition-feedback-actions"><button type="button" class="secondary" ${retryAttribute}>Try again</button></div>`}
 </div>`
}

export function competitionReceiptIconHtml(kind:'league'|'tournament'){
 return `<span class="competition-receipt-icon" aria-hidden="true">${websiteUi.icons[kind==='league'?'leagues':'tournaments']}</span>`
}
