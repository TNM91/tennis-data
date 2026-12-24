import type {ChatReportReason} from '../../lib/chat-report-reasons'

const labels: Record<ChatReportReason,string> = {
 youth_safety:'Safety of a minor',
 harassment:'Harassment or bullying',
 inappropriate:'Inappropriate content',
 spam:'Spam',
 other:'Unsafe meetup or other',
}
export const reportReasons='<option value="" selected disabled>Choose a reason</option>'+
 Object.entries(labels).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')

export const reportAdvice=`<p class="chat-safety-help">Choose <strong>Safety of a minor</strong> for pressure to meet alone, keep secrets or share private photos. Tell a trusted adult. For immediate danger, contact local emergency services.</p>`
export const meetupAdvice=`<p class="chat-safety-help"><strong>Under 18?</strong> Check with a parent or guardian and bring a trusted adult. Never meet someone from chat alone.</p>`
