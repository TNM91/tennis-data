// Show the message before creating a live invitation.
export function invitePreview(api,esc){
  return `<div class="invite-preview">
    <img src="brand/social/invites/team-v1.jpg" alt="Join the team" width="1200" height="630">
    <strong>From you</strong>
    <p>${esc(api.invitePreview)}</p>
    <span>Includes a private team link.</span>
  </div>`
}

// Contacts belong to the captain's roster. Only verified membership unlocks team chat.
export async function teamRoster(ui,saved,notice='',filters){
  const {$,team,esc,show,run,report,exit,home,add,ready,modal}=ui
  const reload=(data,message,selection)=>teamRoster(ui,data,message,selection)
  const [roster,desk]=await Promise.all([saved||team.load('roster'),team.links().catch(()=>undefined)])
  if(!team.active())return
  const {contacts,joined}=roster
  const links=new Map(desk?.contacts.map(c=>[c.id,c]))
  const linked=new Set(desk?.contacts.filter(c=>c.memberId).map(c=>c.memberId))
  const members=desk?desk.members.filter(m=>!linked.has(m.id)):joined.map(name=>({name}))
  const key=name=>name.trim().replace(/\s+/g,' ').toLowerCase()
  const joinedNames=new Set(joined.map(key))
  const rows=contacts.map(c=>{
    const link=links.get(c.id)
    const status=!link?'Connection unavailable':link.memberId?'Joined':joinedNames.has(key(c.player))?'Check connection':link.invited?'Invited':'To invite'
    return {c,name:c.player,status,link}
  }).concat(members.map(m=>({name:m.name,status:'Joined'})))
  const count=status=>rows.filter(r=>r.status===status).length
  const summary=[(desk?.members.length??joined.length)+' joined']
  if(desk)summary.push(count('To invite')+' to invite',count('Invited')+' invited')
  if(count('Check connection'))summary.push(count('Check connection')+' to check')
  const unavailable=!desk||count('Connection unavailable')>0
  show(`<section class="roster-page">
    <div class="row"><h2>Team roster</h2><button id="again">Import file</button></div>
    <p class="counts">${summary.join(' · ')}</p>
    ${notice?`<p class="roster-receipt" role="status">${esc(notice)}</p>`:''}
    <div class="roster-tools">
      ${team.canPickPlayers()?'<button id="phone-add" class="primary">From contacts</button>':''}
      <button id="new-player" class="${team.canPickPlayers()?'':'primary'}">Add player</button>
      <button id="schedule-team">Team schedule</button><button id="answer-team">My availability</button>
    </div>
    <p class="hint">Only team captains see saved phone numbers and emails. You choose whom to invite.</p>
    ${unavailable?'<p class="warn">Couldn’t verify all chat connections. Refresh the roster to check again.</p>':''}
    ${count('Check connection')?'<p class="hint">A teammate has the same name. Use Player connections to confirm the match.</p>':''}
    <div class="roster-links"><button id="connect-team">Player connections</button><button id="send-app">Share app links</button></div>
    <div class="roster-search"><input type="search" placeholder="Find a player" aria-label="Find a player" autocomplete="off">
      <select aria-label="Roster filter"><option value="">All players</option><option>To invite</option><option>Invited</option><option>Joined</option>${count('Check connection')?'<option>Check connection</option>':''}${count('Connection unavailable')?'<option>Connection unavailable</option>':''}</select>
    </div>
    <div id="players"></div>
    ${contacts.length?'':'<p>No imported players yet.</p>'}
    <button id="refresh-roster" class="plain">Refresh roster</button>
  </section>`)
  const list=$('#players')
  const search=$('.roster-search input'),filter=$('.roster-search select')
  if(filters){
    search.value=filters.query
    if([...filter.options].some(o=>o.value===filters.status))filter.value=filters.status
  }
  const render=()=>{
    const query=search.value.trim().toLowerCase()
    list.innerHTML=rows.map(({name,c,status,link},i)=>{
      if(filter.value&&filter.value!==status||query&&!name.toLowerCase().includes(query))return ''
      const send=c&&link&&!link.memberId&&status!=='Check connection'&&team.setup.canInvite
      const details=c?[c.role,c.phone,c.email].filter(Boolean).join(' · '):''
      const initials=name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()
      return `<article class="player-line">
        <div class="player-row">
          <span class="player-mark" aria-hidden="true">${esc(initials)}</span>
          <div><strong>${esc(name)}</strong><small>${status}${c?.role?' · '+esc(c.role):''}</small></div>
          ${send?`<button data-invite="${i}" aria-label="${link.invited?'Resend invite to':'Invite'} ${esc(name)}">${link.invited?'Resend':'Invite'}</button>`:''}
        </div>
        ${c?`<details><summary>Contact details</summary><p>${esc(details||'No contact details saved. Import the roster again to fill missing details.')}</p>
          <button class="plain" data-remove="${i}">Remove contact</button></details>`:''}
      </article>`
    }).join('')||(rows.length?'<p>No matching players.</p>':'')
  }
  search.oninput=filter.onchange=render
  render()
  $('#again').onclick=home
  $('#new-player').onclick=()=>add(false)
  if($('#phone-add'))$('#phone-add').onclick=()=>add(true)
  $('#schedule-team').onclick=()=>exit(undefined,undefined,'schedule')
  $('#answer-team').onclick=()=>exit(undefined,undefined,'answers')
  $('#connect-team').onclick=ready
  $('#refresh-roster').onclick=()=>run(()=>reload())
  $('#send-app').onclick=()=>run(async()=>{
    try{await team.shareApp();$('#message').textContent=''}catch{report('Couldn’t share the app links. Try again.')}
  })
  list.onclick=event=>{
    const button=event.target.closest('button')
    if(!button)return
    if(button.dataset.remove){
      const {c}=rows[Number(button.dataset.remove)]
      modal.innerHTML=`<h2>Remove ${esc(c.player)}?</h2><p>This deletes the imported contact for all captains. Team membership stays unchanged.</p><div class="buttons"><button id="cancel">Cancel</button><button id="remove">Remove contact</button></div>`
      $('#cancel').onclick=()=>modal.close()
      $('#remove').onclick=()=>{modal.close();run(async()=>reload(await team.remove(c.id)))}
      modal.showModal()
      return
    }
    const {c,link}=rows[Number(button.dataset.invite)]
    const text=c.phone&&team.canTextPlayer()
    modal.innerHTML=`<div class="invite-heading"><div><small>Team roster</small><h2 id="invite-name" tabindex="-1">Invite ${esc(c.player)}</h2></div><button id="cancel">Close</button></div>
      ${invitePreview(team.setup,esc)}
      <div class="invite-choices" role="group" aria-label="Send invitation">
       ${text?`<button class="primary" data-method="text">Text <bdi>${esc(c.phone)}</bdi></button>`:''}
       ${c.email?`<button class="${text?'':'primary'}" data-method="email">Email <bdi>${esc(c.email)}</bdi></button>`:''}
       <button class="${text||c.email?'':'primary'}" data-method="share">Share team link</button>
      </div>
      <p class="invite-result" role="status" tabindex="-1" aria-atomic="true"></p>
      <div class="invite-tracking">
        <span id="invite-help">${link.invited?'Already marked as invited. Changing this won’t revoke the link.':'After sending, update the roster here.'}</span>
        <button id="track-invite" aria-describedby="invite-help">${link.invited?'Mark as not invited':'Mark as invited'}</button>
      </div>`
    modal.setAttribute('aria-labelledby','invite-name')
    modal.onclose=()=>{modal.removeAttribute('aria-labelledby');modal.onclose=null}
    modal.showModal()
    $('#invite-name').focus()
    $('#cancel').onclick=()=>modal.close()
    const act=(action,tracking=false)=>run(async()=>{
      const status=modal.querySelector('[role=status]')
      const controls=modal.querySelectorAll('button')
      controls.forEach(b=>{b.disabled=true})
      modal.oncancel=e=>e.preventDefault()
      status.textContent=tracking?'Updating roster…':'Checking invitation…'
      try{
        await action()
        if(!tracking)status.textContent=link.invited?'Already marked as invited.':'If you sent the invitation, tap Mark as invited.'
        $('#message').textContent=''
      }
      catch{
        const error=tracking?'Check the roster and try again.':'Couldn’t confirm. Check the connection or try sharing the team link.'
        if(!modal.open){report(error);return}
        status.textContent=error
        $('#message').textContent=''
      }
      finally{
        controls.forEach(b=>{b.disabled=false})
        modal.oncancel=null
        if(modal.open)status.focus()
      }
    })
    for(const choice of modal.querySelectorAll('[data-method]'))choice.onclick=()=>act(()=>team.setup.invite(c.id,choice.dataset.method,c))
    $('#track-invite').onclick=async()=>{
      const selection={query:search.value,status:filter.value}
      await act(async()=>{
        await team.setup.markInvited(c.id,!link.invited)
        modal.close()
        await reload(roster,link.invited?'Invitation status cleared.':'Marked as invited.',selection)
      },true)
      if(modal.open||!team.active())return
      const next=$(`[data-invite="${button.dataset.invite}"]`)||$('[data-invite]')||$('.roster-search select')
      next?.focus()
    }
  }
}
