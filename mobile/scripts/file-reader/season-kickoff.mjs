const steps=['Invite','Replies','Calendar']
const clock=({row:{match},start})=>{
  if(!match.time)return 'Time TBD'
  return new Intl.DateTimeFormat('en-US',{timeZone:match.timeZone,timeZoneName:'short',hour:'numeric',minute:'2-digit'}).format(start)
}

export function openKickoff(ui,{dates,players,notice,matchLabel,plural,bind,back,needsInvites}){
  const {team,$,show,esc,run,report}=ui
  const api=team.setup
  const selected=new Set(),completed=new Set()
  const remaining=()=>dates.filter(d=>d.awaiting.length&&!completed.has(d.row.id))
  const shell=(index,title,content)=>{
    show(`<section class="season kickoff">
      <div class="kick-heading"><small>Season kickoff · ${index+1} / 3</small>
        <button id="kick-back" class="plain">‹ Readiness</button></div>
      <h2 tabindex="-1">${title}</h2>
      <nav aria-label="Season kickoff">${steps.map((label,i)=>`<button data-phase="${i}" aria-pressed="${index===i}">${label}</button>`).join('')}</nav>
      ${content}</section>`)
    $('#kick-back').onclick=back
    $('.kickoff nav').querySelectorAll('button').forEach((b,i)=>{b.onclick=[invite,choose,calendar][i]})
    const heading=$('.kickoff h2')
    requestAnimationFrame(()=>{if(heading.isConnected)heading.focus({preventScroll:true})})
  }
  function invite(){
    shell(0,'Bring your team in',`<div class="season-card kick-invites">
      ${notice?`<p role="status" class="kick-good">${esc(notice)}</p>`:''}
      ${players}</div>
      <button class="primary kick-action" id="kick-replies">Next · Request availability</button>`)
    notice=''
    bind()
    $('#kick-replies').onclick=choose
  }
  function choose(){
    const candidates=remaining()
    shell(1,'Request availability',candidates.length?`
      <p>Pick up to ${api.kickoffLimit} matches. Review names before sending private reminders.</p>
      <div class="kick-dates">${candidates.map(({row,awaiting},i)=>`
        <label class="kick-date">
          <input type="checkbox" data-date="${i}" ${selected.has(row.id)?'checked':''}>
          <span><strong>${esc(matchLabel({row}))}</strong>
            <span>${esc(clock(candidates[i]))} · ${awaiting.length} awaiting</span></span>
        </label>`).join('')}</div>
      <div class="kick-actions"><button id="kick-preview" disabled class="primary">Review recipients</button></div>`:
      `<div class="season-card"><p>${!dates.length?'Add upcoming matches to request replies.':completed.size?'No more dates to review.':'No teammates are waiting to reply.'}</p></div>
      <button class="primary kick-action" id="kick-next">Next · Calendar</button>`)
    if(!candidates.length){$('#kick-next').onclick=calendar;return}
    const inputs=$('.kick-dates').querySelectorAll('input')
    const preview=$('#kick-preview')
    const update=()=>{
      for(const input of inputs)input.disabled=!input.checked&&selected.size>=api.kickoffLimit
      preview.disabled=!selected.size
      preview.textContent='Review recipients'+(selected.size?' · '+plural(selected.size,'match'):'')
    }
    inputs.forEach((input,i)=>{input.onchange=()=>{
      const id=candidates[i].row.id
      if(input.checked)selected.add(id)
      else selected.delete(id)
      update()
    }})
    update()
    preview.onclick=()=>run(async()=>{
      try{
        const batch=await api.reviewKickoff(candidates.filter(d=>selected.has(d.row.id)))
        review(batch)
      }catch{report('Couldn’t check those matches. Refresh Season readiness and try again.')}
    })
  }
  function review(batch){
    const items=batch.snapshot()
    const changed=items.some(d=>d.status==='changed')
    const retry=items.some(d=>d.status==='unconfirmed')
    const pending=items.filter(d=>d.status==='ready'||d.status==='unconfirmed')
    const people=pending.flatMap(d=>d.selected)
    const total=items.reduce((n,d)=>n+d.count,0)
    const unique=new Set(people.map(p=>p.id)).size
    for(const {row,status} of items)if(status==='sent'||status==='already'){
      completed.add(row.id)
      selected.delete(row.id)
    }
    const details=items.map(({row,selected:members,status,count})=>{
      const result=status==='sent'?plural(count,'reminder')+' sent':status==='already'?'Already reminded':
        status==='empty'?'No eligible recipients':status==='changed'?'Check the latest match and replies':
        (status==='unconfirmed'?'Delivery unconfirmed · ':changed?'Not sent · ':'')+members.map(m=>m.name).join(', ')
      return `<div class="kick-review"><strong>${esc(matchLabel({row}))}</strong>
        <p class="${status==='sent'?'kick-good':status==='unconfirmed'||status==='changed'?'warn':''}">${esc(result)}</p></div>`
    }).join('')
    const sending=!changed&&people.length>0
    shell(1,changed?'Review changes':retry?'Check delivery':sending?'Review reminders':total?'Reminders sent':'No reminders needed',`
      <div class="season-card">
        ${total?`<p class="kick-good" role="status">${plural(total,'private reminder')} sent.</p>`:''}
        ${sending?`<h3>${plural(people.length,'reminder')} · ${plural(unique,'teammate')}</h3>
          <p>${retry?'Retry uses the same requests and skips confirmed deliveries.':'One private reminder per player per match in Updates. Anyone who replies before sending is skipped.'}</p>`:''}
        ${details}
      </div>
      ${changed?'<button class="primary kick-action" id="kick-refresh">Refresh readiness</button>':
        sending?`<button class="primary kick-action" id="kick-send">${retry?'Retry remaining reminders':'Send '+plural(people.length,'reminder')}</button>`:
        '<button class="primary kick-action" id="kick-next">Next · Calendar</button>'}
      ${!changed?`<button class="plain kick-action" id="kick-edit">${sending?'Change dates':'Review other dates'}</button>`:''}`)
    if($('#kick-send'))$('#kick-send').onclick=()=>run(async()=>{
      try{await batch.send();review(batch)}catch{report('Couldn’t check the schedule. Retry when connected.')}
    })
    if($('#kick-refresh'))$('#kick-refresh').onclick=back
    if($('#kick-edit'))$('#kick-edit').onclick=choose
    if($('#kick-next'))$('#kick-next').onclick=calendar
  }
  function calendar(){
    const venues=dates.filter(d=>d.needsVenue).length
    shell(2,'Share your season',`
      <div class="season-card">
        ${dates.length?`<h3>${plural(dates.length,'upcoming match')}</h3>
          <p>Share a calendar file with your team. It includes opponents, times and locations. Player names and replies stay private.</p>
          ${venues?`<p class="warn">Check locations for ${plural(venues,'date')} in Season readiness before sharing.</p>`:''}
          <details><summary>Preview dates</summary>
            ${dates.map(item=>`<div class="kick-review"><strong>${esc(matchLabel(item))}</strong>
              <p>${esc([clock(item),item.row.match.facility].filter(Boolean).join(' · '))}</p></div>`).join('')}
          </details>`:'<p>Add a schedule to share a season calendar.</p>'}
      </div>
      ${dates.length?`<button class="primary kick-action" id="kick-share">Share calendar (.ics)</button>
        <p class="hint">This copy won’t update automatically. For live changes, teammates can open Team season → Sync calendar.</p>`:''}
      <button class="kick-action" id="kick-finish">Back to readiness</button>`)
    if($('#kick-share'))$('#kick-share').onclick=()=>run(async()=>{
      try{await api.calendar(dates.map(d=>d.row));$('#message').textContent=''}
      catch(error){
        if(error?.name==='AbortError')$('#message').textContent=''
        else report('Couldn’t share these dates. Refresh Season readiness to check the schedule.')
      }
    })
    $('#kick-finish').onclick=back
  }
  if(needsInvites||notice)invite()
  else if(remaining().length)choose()
  else calendar()
}
