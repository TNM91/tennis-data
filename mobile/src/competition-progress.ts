import {html} from './match-details'

/** Counts describe the loaded published view, never inferred fixtures or qualification. */
export function competitionProgressHtml(label:string,complete:number,total:number,recorded='results recorded',remaining='awaiting results'){
 if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(complete)||complete<0||complete>total)return ''
 const pending=total-complete,doneLabel=complete===1?recorded.replace(/^results /,'result '):recorded
 const pendingLabel=pending===1?remaining.replace(/^awaiting results$/,'awaiting a result').replace(/^need /,'needs '):remaining
 return `<section class="competition-progress" aria-label="${html(label)}">
  <div class="competition-progress-heading"><span>${html(label)}</span><strong>${complete}<small> / ${total}</small></strong></div>
  <progress value="${complete}" max="${total}" aria-label="${html(label)}: ${complete} ${html(doneLabel)}, ${pending} ${html(pendingLabel)}"></progress>
  <p><span>${complete} ${html(doneLabel)}</span><span>${pending} ${html(pendingLabel)}</span></p>
 </section>`
}
