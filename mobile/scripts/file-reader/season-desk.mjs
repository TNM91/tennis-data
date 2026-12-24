import {check,venueText,correctPlace} from './interpret.mjs'

const needsReview=card=>['fix','possible','duplicate','link','change'].includes(card.state)
const status={new:'New',possible:'Check name',duplicate:'Duplicate',fix:'Check row',saved:'On file',link:'Check date',
  change:'Changed',approved:'Approved',same:'On file',held:'Protected',skipped:'Skipped',past:'Past',notice:'Excluded'}
const changedFields={date:'Date',time:'Time',timeZone:'Time zone',side:'Home / away',facility:'Court or venue',opponent:'Team name'}
const differences=(before,after)=>Object.keys(changedFields).filter(field=>before[field]!==after[field])
const replies=saved=>saved?.counts?.reduce((total,n)=>total+n,0)||0
const inReview=card=>needsReview(card)||['new','approved','notice'].includes(card.state)
const side=m=>m.side==='home'?'Home':m.side==='away'?'Away':''
const dateText=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const dateLabel=date=>/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))?dateText.format(new Date(date+'T12:00Z')):'Check date'
function when(m){
  const [hour,min]=m.time?.split(':')||[]
  const clock=min?(+hour%12||12)+':'+min+(+hour<12?' AM':' PM'):'Time TBD'
  return [side(m),dateLabel(m.date),clock].filter(Boolean).join(' · ')
}
const tally=(items,state)=>items.filter(c=>c.state===state).length
const plural=(n,label)=>n+' '+label+(n===1?'':'s')
const key=value=>value.trim().replace(/\s+/g,' ').toLowerCase()
const linkMaps=place=>{
  const q=encodeURIComponent(place)
  return `<div class="map-links"><a href="https://maps.apple.com/?q=${q}" target="_blank" rel="noopener noreferrer">Apple Maps ↗</a>
    <a href="https://www.google.com/maps/search/?api=1&amp;query=${q}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a></div>`
}

export function seasonDesk(draft,ui){
  const {$,team,show,esc,editRow,run,report,reset}=ui
  const api=team.setup
  const {roster,schedule,zone}=draft
  let tab=roster.length?'players':'matches',page=0
  const changesOnly={players:false,matches:false}
  const go=next=>{tab=next;page=0;render()}
  const act=(label,action,cls='')=>`<button class="${cls}" data-action="${action}">${esc(label)}</button>`
  function playerCard({row,state,note,player}){
    const {phone,email}=row.data
    const details=[email,phone].filter(Boolean).join(' · ')
    return `<h3>${esc(player||'Missing name')}</h3><p>${esc(note)}</p>
      ${['saved','skipped'].includes(state)?'':`<p class="hint">${esc(details||'No contact details selected')}</p>`}
      ${state==='possible'?act('Add as a different player','new'):''}`
  }
  function compare(before,after){
    const fields=differences(before,after)
    const detail=m=>[fields.includes('opponent')&&m.opponent,when(m),fields.includes('timeZone')&&m.timeZone.replaceAll('_',' '),m.facility].filter(Boolean).map(esc).join('<br>')
    return `<div class="revision">
      <div><small>On file</small>${detail(before)}</div>
      <div><small>In this file</small>${detail(after)}</div>
    </div>`
  }
  function gameCard({match,previous,candidates,state,note},repeats){
    const change=state==='change'||state==='approved'
    const suggested=state==='link'&&candidates.length===1?candidates[0]:null
    const earlier=change?previous:suggested
    const count=replies(earlier)
    if(state==='notice')return `<h3>${esc(match.opponent||note)}</h3>
      <p>${esc(dateLabel(match.date))}</p>
      <p class="warn">${esc(note)} in file · won’t publish.</p>`
    return `<h3>${esc(match.opponent||'Missing opponent')}${repeats>1?` <span class="series">× ${repeats}</span>`:''}</h3>
      ${earlier?`<p class="change-fields">${differences(earlier.match,match).map(field=>changedFields[field]).join(' · ')}</p>
        ${compare(earlier.match,match)}
        <p class="reply-note">${count?plural(count,'RSVP')+' stay'+(count===1?'s':'')+' with this match.':'No replies yet.'}</p>`:
        `<p>${esc(when(match))}<br>${esc(match.facility||'Missing location')}</p>`}
      ${needsReview({state})&&!change?`<p class="warn">${esc(suggested?'Is this the same match on a new date?':note)}</p>`:''}
      ${state==='link'?`<div class="options">${candidates.map((s,i)=>act(suggested?'Review move':'Move '+when(s.match)+' · '+plural(replies(s),'RSVP'),'move-'+i)).join('')}${act('Add as rematch','new','plain')}</div>`:''}
      ${state==='change'?act('Approve update','approve','primary'):''}
      ${state==='approved'?act('Undo approval','undo'):''}`
  }
  function groups(games){
    const places=new Map()
    for(const {state,row} of games){
      const label=venueText(row.data)
      if(!label||['held','skipped','past','notice'].includes(state))continue
      const id=key(label)
      if(!places.has(id)){
        const suggestions=api.courts(row.data.venue||label).filter(c=>key(c.name+', '+c.address)!==id)
        places.set(id,{label,suggestions,rows:[]})
      }
      places.get(id).rows.push(row)
    }
    return [...places.values()]
  }
  function locationCards(places){
    if(!places.length)return '<p>Add a location under Matches to see it here.</p>'
    return `<p class="hint">Check the pin before using a suggested St. Louis area venue. Maps opens with the place only.</p>
    ${places.map(({label,suggestions,rows},i)=>`<article class="season-card" data-index="${i}">
      <small>${rows.length} match${rows.length===1?'':'es'}</small><h3>${esc(label)}</h3>
      ${linkMaps(label)}
      ${suggestions.map((s,j)=>`<div class="candidate"><b>${esc(s.name)}</b><p>${esc(s.address)}</p>
        ${linkMaps(s.address)}${act('Use for '+rows.length+(rows.length===1?' match':' matches'),'place-'+j)}</div>`).join('')}
      ${act('Edit location','edit','plain')}</article>`).join('')}`
  }
  function render(focusRow){
    check(roster,'roster');check(schedule,'schedule')
    const plan=api.plan(roster,schedule,zone)
    const {cards,games,edits,players,missing,reviewDates,problems,limit}=plan
    const places=groups(games)
    const pending=edits.filter(e=>e.id).length
    const added=edits.length-pending
    const count=edits.length+players.length
    const unlinked=players.filter(c=>!c.phone&&!c.email).length
    const playing=games.filter(g=>!['skipped','past','held','notice'].includes(g.state))
    const notices=tally(games,'notice')
    const revised=games.filter(g=>['change','approved','link'].includes(g.state)).length
    const metrics=[[players.length,players.length===1?'New player':'New players'],[added,added===1?'New match':'New matches'],
      [revised,revised===1?'Update':'Updates']]
    if(!cards.length)metrics[0]=[tally(games,'same'),'Unchanged']
    if(notices&&!revised)metrics[2]=[notices,'Excluded']
    const reviewIds=reviewDates.map(s=>s.id)
    const kept=reviewDates.length?`<details class="season-card kept-dates">
      <summary>${missing.length===reviewDates.length?'Missing dates · '+missing.length+' kept':plural(reviewDates.length,'saved date')+' to check'}</summary>
      <p>These matches and replies stay on file. Open each date after you finish to check for cancellations.</p>
      ${reviewDates.map(s=>`<div><b>${esc(s.match.opponent)}</b> · ${esc(dateLabel(s.match.date))}
        <p>${missing.includes(s)?'Absent from file':'Flagged in file'} · ${plural(replies(s),'RSVP')}</p></div>`).join('')}
    </details>`:''
    const series=new Map()
    for(const {match} of playing){
      const name=key(match.opponent)
      if(name)series.set(name,(series.get(name)||0)+1)
    }
    const tabs=[...(cards.length?[['players','Players']]:[]),...(games.length?[['matches','Matches'],['courts','Courts']]:[]),['finish','Finish']]
    const firstIssue=cards.some(needsReview)?'players':'matches'
    const display=tab==='players'?cards:games
    const rank=c=>needsReview(c)?0:['approved','new'].includes(c.state)?1:['same','saved'].includes(c.state)?2:3
    const changes=display.filter(inReview)
    const filterable=changes.length<display.length
    const filtered=filterable&&changesOnly[tab]
    const sorted=(filtered?changes:display.slice()).sort((a,b)=>rank(a)-rank(b))
    if(focusRow){
      const position=sorted.findIndex(c=>c.row.number===focusRow)
      if(position>=0)page=Math.floor(position/8)
    }
    const pages=Math.ceil(sorted.length/8)
    page=Math.max(0,Math.min(page,pages-1))
    const body=()=>{
      if(tab==='courts')return locationCards(places)
      if(tab==='finish')return `${kept}<article class="season-card">
        <small>Final review</small><h3>${esc(team.name)}</h3>
        <p>${plural(players.length,'private contact')} · ${added} new match${added===1?'':'es'} · ${plural(pending,'update')}</p>
        ${count?`<details class="change-list"><summary>What will be saved</summary>
          ${players.map(c=>`<p><b>New player</b> · ${esc(c.player)}</p>`).join('')}
          ${edits.map(e=>`<p><b>${esc(e.match.opponent)}</b> · ${e.id?differences(e.expected,e.match).map(f=>changedFields[f]).join(' · '):'New match'}<br>
            ${esc(when(e.match))}<br>${esc(e.match.facility)}</p>`).join('')}
        </details>`:''}
        ${notices?`<p class="warn">${plural(notices,'flagged row')} excluded. No matches will be cancelled.</p>`:''}
        <p>${count?'Teammates see published dates. Contacts stay private. No invitations are sent.':'No changes to save. You can still open your team’s launch tools.'}</p>
        ${pending?'<hr><label class="check"><input type="checkbox" id="notify-changes">Send a private in-app update to eligible teammates who replied to each changed match.</label>':''}
        ${problems||limit?'':count?`<hr><label class="check"><input type="checkbox" id="season-confirm">I reviewed the names, dates and locations and can share these changes with this team.</label>
        <div class="buttons"><button class="primary" id="publish-season" disabled>${pending?'Save season changes':edits.length?'Save &amp; publish season':'Save roster'}</button></div>`:act(reviewIds.length?'Review saved dates':'Open launch tools','tools','primary')}</article>`
      const summary=tab==='players'?
        [tally(cards,'saved')+' on file',plural(unlinked,'new player')+' without email or phone',tally(cards,'skipped')+' skipped']:
        [playing.filter(g=>g.match.side==='home').length+' home',playing.filter(g=>g.match.side==='away').length+' away',
          tally(games,'same')+' unchanged',tally(games,'past')+' past',tally(games,'held')+' protected',tally(games,'skipped')+' skipped']
      if(tab==='matches')summary.push(zone.replaceAll('_',' '))
      return `<p class="hint">${esc(summary.filter(s=>!s.startsWith('0 ')).join(' · '))}</p>
        ${tab==='matches'?kept:''}
        ${filterable?`<div class="review-filter" role="group" aria-label="Show rows">
          <button data-action="all-rows" aria-pressed="${!filtered}">All · ${display.length}</button>
          <button data-action="changes" aria-pressed="${!!filtered}">Changes · ${changes.length}</button></div>`:''}
        ${filtered&&!changes.length?'<p>No changes left here. Choose All to see every row.</p>':''}
        ${sorted.slice(page*8,page*8+8).map(({row,state,...rest},i)=>{
          const item={row,state,...rest}
          const muted=['past','skipped','same','saved','held'].includes(state)
          return `<article class="season-card" data-row="${row.number}" data-index="${page*8+i}" data-state="${state}" data-check="${needsReview(item)}">
            <div class="row"><small>${status[state]}</small><span>Row ${row.number}</span></div>
            ${tab==='players'?playerCard(item):gameCard(item,series.get(key(item.match.opponent)))}
            ${state==='held'?'<p>Managed in Match Day</p>':`<div class="buttons">
              ${state!=='skipped'?act('Edit','edit'):''}
              ${row.resolve?act('Reset choice','undo','plain'):''}
              ${state==='skipped'?act('Include','include'):muted?'':act(state==='possible'?'Same player · skip':'Skip','skip','plain')}</div>`}</article>`
        }).join('')}
        ${pages>1?`<div class="row">${page?act('Previous','prev'):''} <span>${page+1} / ${pages}</span> ${page+1<pages?act('More','more'):''}</div>`:''}`
    }
    const next=tabs[tabs.findIndex(([id])=>id===tab)+1]
    show(`<section class="season">
      <div class="season-board"><small>03 &nbsp; / &nbsp; Season review</small>
        <h2>${problems?plural(problems,'item')+' to review':limit?'Check team limits':count?'Ready to confirm':reviewIds.length?'Check saved dates':notices?'No dates to add':'Up to date'}</h2>
        <div class="metrics">${metrics.map(([n,l])=>`<div><strong>${n}</strong><span>${l}</span></div>`).join('')}</div>
        ${notices?'<p class="hint">No matches will be cancelled by this import.</p>':''}
        ${limit?`<p class="warn">${esc(limit)} Skip rows to continue.</p>`:''}
        ${problems&&tab!==firstIssue?act('Review '+firstIssue+' →',firstIssue):''}
      </div>
      <nav aria-label="Season review">${tabs.map(([id,label])=>`<button data-action="${id}" aria-pressed="${id===tab}">${label}</button>`).join('')}</nav>
      ${body()}
      <div class="buttons">${next?act('Next · '+next[1]+' →',next[0],'primary'):''}${act('Start over','reset','plain')}</div>
    </section>`)
    if(focusRow)$(`[data-row="${focusRow}"]`)?.scrollIntoView({block:'center'})
    for(const button of $('.season').querySelectorAll('[data-action]'))button.onclick=()=>{
      const action=button.dataset.action
      if(action==='reset')return reset()
      if(action==='tools')return run(async()=>{
        const {roster,season}=await api.refresh()
        launch({roster,rows:season},ui,reviewIds)
      })
      if(action==='all-rows'||action==='changes'){
        changesOnly[tab]=action==='changes';go(tab)
        $('.review-filter [aria-pressed=true]')?.focus()
        return
      }
      if(action==='prev'||action==='more'){page+=action==='more'?1:-1;return render()}
      if(tabs.some(([id])=>id===action))return go(action)
      const i=Number(button.closest('[data-index]').dataset.index)
      if(tab==='courts'){
        const group=places[i]
        if(action==='edit')return editRow('schedule',group.rows[0])
        const s=group.suggestions[Number(action.slice(6))]
        correctPlace(group.rows,{venue:s.name,address:s.address})
        for(const row of group.rows)delete row.approved
        return go('matches')
      }
      const {row,candidates}=sorted[i]
      if(action==='edit')return editRow(tab==='players'?'roster':'schedule',row)
      row.approved=action==='approve'
      if(action==='new')row.resolve='new'
      if(action.startsWith('move-'))row.resolve=candidates[Number(action.slice(5))].id
      if(['skip','include','undo'].includes(action)){row.skip=action==='skip';delete row.resolve}
      render(row.number)
    }
    if($('#season-confirm')){
      const confirm=$('#season-confirm'),publish=$('#publish-season')
      confirm.onchange=()=>{publish.disabled=!confirm.checked}
      publish.onclick=()=>run(async()=>{
        if(!confirm.checked)return
        const notify=!!$('#notify-changes')?.checked
        let result
        try{result=await api.apply(roster,schedule,zone,notify,true)}
        catch(error){
          if(error.message.startsWith('Use a smaller batch.')){render();report(error.message);return}
          show(`<section class="panel"><small>Season review</small><h2>Check the latest team data</h2>
            <p>We couldn’t confirm the save. Compare your draft again before retrying. Your row edits are still here.</p>
            <div class="buttons"><button id="recheck" class="primary">Compare again</button></div></section>`)
          $('#recheck').onclick=()=>run(async()=>{
            await api.refresh()
            for(const row of [...roster,...schedule]){delete row.approved;delete row.resolve}
            go(roster.length?'players':'matches')
          })
          return
        }
        launch(result,ui,reviewIds)
      })
    }
  }
  return {render}
}

function launch({roster,rows,notified=0},{team,$,show,esc,opt,exit,run,report,release},reviewIds){
  release()
  const review=rows.filter(r=>reviewIds.includes(r.id))
  const api=team.setup
  const joined=new Set(roster.joined.map(key))
  const contacts=roster.contacts.filter(c=>!joined.has(key(c.player)))
  show(`<section class="season">
    <div class="season-board"><small>04 &nbsp; / &nbsp; Season launch</small>
      <h2>${esc(team.name)}</h2><p>${plural(roster.contacts.length,'private contact')} · ${plural(rows.length,'team date')}</p>
      ${notified?`<p>${plural(notified,'in-app update')} sent</p>`:''}
    </div>
    ${review.length?`<article class="season-card"><h3>Check saved dates</h3>
      <p>These dates are still scheduled. Open a match to check replies or confirm a cancellation.</p>
      ${review.map((s,i)=>`<button data-review-date="${i}">${esc(s.match.opponent)} · ${dateLabel(s.match.date)} ›</button>`).join('')}
    </article>`:''}
    ${api.canInvite&&contacts.length?`<article class="season-card"><h3>Invite a teammate</h3>
      <p>Choose a player to prepare a team link. You review and send it.</p>
      <label>Player<select id="invite-player">${opt('','Choose a player','')+contacts.map(p=>opt(p.id,p.player)).join('')}</select></label>
      <div class="buttons"><button id="share-invite" disabled>Share link</button><button id="mail-invite" hidden>Draft email</button></div>
      <button id="track-invite" hidden>Mark invited</button>
      <p id="invite-help">After sending, mark the player invited. Confirm connections in Team season → Captain center.</p>
    </article>`:''}
    ${rows.length?`<article class="season-card"><h3>Request availability</h3>
      <p>Check who still needs to reply before sending a reminder.</p>
      <label>Match<select id="availability-date">${rows.map(r=>opt(r.id,[dateLabel(r.match.date),side(r.match),r.match.opponent].filter(Boolean).join(' · '))).join('')}</select></label>
      <div class="buttons"><button id="availability">Review recipients</button></div>
    </article>
    <article class="season-card"><h3>Take your schedule with you</h3>
      <p>Export a copy or open Team season → Sync calendar for automatic updates.</p>
      <div class="buttons"><button id="export-season">Export calendar (.ics)</button></div>
    </article>`:''}
    <div class="buttons"><button class="primary" id="done">Back to team</button></div>
  </section>`)
  const handle=(action,text)=>run(async()=>{
    try{await action();$('#message').textContent=''}catch{report(text)}
  })
  if($('#invite-player')){
    const player=$('#invite-player')
    const sent=new Set()
    player.onchange=()=>{
      const person=contacts.find(p=>p.id===player.value)
      $('#mail-invite').hidden=!person?.email
      $('#share-invite').disabled=!person
      $('#track-invite').hidden=!person
      $('#track-invite').textContent=sent.has(player.value)?'Undo invited':'Mark invited'
      $('#invite-help').textContent=sent.has(player.value)?'Marked invited.':'Mark invited only after you send the link.'
    }
    $('#track-invite').onclick=()=>handle(async()=>{
      const id=player.value
      const invited=!sent.has(id)
      await api.markInvited(id,invited)
      if(invited)sent.add(id)
      else sent.delete(id)
      if(player.value!==id)return
      $('#track-invite').textContent=invited?'Undo invited':'Mark invited'
      $('#invite-help').textContent=invited?'Marked invited. Confirm the connection in Captain center once they join.':'Invitation status cleared.'
    },'Couldn’t update this player. Refresh the roster.')
    for(const mode of ['share','email'])$(mode==='share'?'#share-invite':'#mail-invite').onclick=()=>
      handle(()=>api.invite(player.value,mode),'Couldn’t prepare an invitation. Check the roster and team access.')
  }
  if(rows.length){
    $('#availability').onclick=()=>handle(()=>api.remind($('#availability-date').value,sent=>{
      if(sent)report('Reminder sent for this match.')
      $('#availability').focus({preventScroll:true})
    }),'Check the latest match in Team season.')
    $('#export-season').onclick=()=>handle(()=>api.calendar(),'Couldn’t export the calendar. Check the schedule and try again.')
  }
  for(const button of $('.season').querySelectorAll('[data-review-date]')){
    button.onclick=()=>exit(review[Number(button.dataset.reviewDate)].id)
  }
  $('#done').onclick=()=>exit()
}
