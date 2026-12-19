import {parseRecapText} from '../../lib/practice-recap-card'
import {html} from './html'
export function practiceCard(text:string){
 const data=parseRecapText(text)
 if(!data)return ''
 return `<span class="shared-practice" tabindex="-1"><strong>${html(data.title)}</strong>
  <span>${html([data.rounds,data.attendance].filter(Boolean).join(' · '))}</span>
  ${data.results.map(line=>{const [round,court,score]=line.split(' · ');return `<span class="shared-score">${html(round+' · '+court)}<b>${html(score)}</b></span>`}).join('')}</span>`
}
