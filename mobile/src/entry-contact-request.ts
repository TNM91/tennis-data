import {html} from './html'

export function entryContactRequestHtml(message:string){
 return `<section class="entry-review-card entry-contact-request" aria-label="Contact request"><h3>Contact request</h3><pre class="schedule-followup-preview">${html(message)}</pre></section>`
}
