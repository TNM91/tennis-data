import { APP_STORY } from '../../lib/product-story'
import type { NativeCoachSnapshot } from '../../lib/native-coach-contract'
import { tiqSkills } from '../../lib/tiq-assessment-skills'
import { html } from './match-details'

export function studioRoster(snapshot:NativeCoachSnapshot, filtered:boolean) {
  const {studio,students,moreStudents}=snapshot
  if(!studio)return ''
  const free=studio.plan==='free'
  const first=students[0]
  const empty=!first&&!filtered
  const full=free&&studio.occupied
  const title=empty?'Your first student':free&&first?html(first.name):filtered?'Search results':'Your roster'
  const count=students.length+(moreStudents?'+':'')
  const caption=empty?'Add their name now. Invite them when you’re ready.':
    free&&first?first.status==='paused'?'Paused · Resume in Edit student':first.linked?'Connected · Review practice and feedback':'Roster only · Ready to invite':
    count+' shown · '+students.filter(s=>s.linked).length+' connected'
  return `<section class="studio-roster" aria-label="Coaching plan">
    <div class="studio-scene"><small>${free?'Free · '+(full?'1 of 1 active':'One student'):'Pro · Full roster'}</small>
      <h3>${title}</h3></div>
    <p>${caption}</p>
    ${free&&first?'<button type="button" data-coach-student="0">Open student</button>':''}
    ${!full?'<button type="button" data-coach-add>Add a student</button>':''}
    ${empty?'<p class="studio-guide">Coach a teen through Family links. Private invitations are for adults.</p>':''}
  </section>
  ${free&&studio.more?'<p class="studio-history">Your other student records are saved. Free gives you access to your earliest active student.</p>':''}
  ${full?`<details class="studio-upgrade"><summary>Add another student</summary>
    <h3>Coach more players with Pro</h3><p>${html(APP_STORY.pro)}</p>
    <p>You can also pause a student in Edit student. Their history stays saved.</p>
    <button type="button" class="secondary" data-studio-pro>View Pro in Account</button></details>`:''}`
}

export function studioNext(detail:NonNullable<NativeCoachSnapshot['detail']>,quick=false){
  if(detail.student.status==='paused')return ''
  const connected=detail.student.linked
  const first=!detail.assignments.length
  const picker=`<div class="studio-picker">
    <label for="studio-drill">Practice focus</label>
    <select id="studio-drill">${tiqSkills.map(skill=>`<option value="${skill.id}">${html(skill.skill)}</option>`).join('')}</select>
    <p data-studio-target aria-live="polite">${html(tiqSkills[0].target)}</p>
    <button type="button" data-studio-drill class="${connected?'':'secondary'}">${connected?'Review drill':'Plan this drill'}</button>
  </div>`
  return `<section class="studio-next" aria-label="Next coaching step">
    ${!connected?`<small>Next step</small><h3>Connect your student</h3>
    <p>Invite an adult to see assignments and send check-ins. For ages 13–17, use Family links.</p>
    <button type="button" data-studio-invite>Invite student</button>`:''}
    ${connected&&(first||quick)?'<small>'+(first?'First practice':'Next practice')+'</small><h3>Pick a drill</h3>'+picker:
      '<details><summary>'+(connected?'Plan a drill':'Prepare a drill before they join')+'</summary>'+picker+'</details>'}
  </section>`
}
