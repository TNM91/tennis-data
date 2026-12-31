import {competitionPlacements,type CompetitionTrophy} from '../../lib/competition-trophies'
import {shareArtwork} from './player-week-card'
import {courtStory} from './court-recap'
import {matchDate} from './recent-results'
import {exportCoachFile} from './native-coach-files'
import type {PersonalMatch} from './personal-match-data'

type MatchResult=Pick<PersonalMatch,'score'|'format'|'match_date'|'outcome'>

export async function victoryCard(result:CompetitionTrophy|MatchResult,run=0){
 const honor='kind' in result
 const [scene,logo]=await shareArtwork(honor?(result.kind==='league'?'pennants-v2':'results-v1'):'match-v1')
 const title=honor?competitionPlacements[result.placement]:result.outcome==='Won'?'Match win':'Match recap'
 const category=honor?(result.kind==='league'?'League':'Tournament'):(result.format==='singles'?'Singles':'Doubles')
 const date=matchDate(honor?result.awardedOn:result.match_date)
 const main=honor?result.name:result.score.trim().replace(/[,\s]+/g,'   ')
 const story=honor?undefined:courtStory(result.score,result.outcome)
 const moment=honor?undefined:result.outcome==='Lost'?['Lost',story?.title].filter(Boolean).join(' · '):story?.title
 const detail=honor?result.division:[moment,run>=3?run+' straight wins':''].filter(Boolean).join(' · ')||'My match log'
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1080
 canvas.setAttribute('role','img')
 canvas.setAttribute('aria-label',[category,title,main,detail,date].filter(Boolean).join(' · '))
 const ctx=canvas.getContext('2d')!
 const bg=ctx.createLinearGradient(0,340,900,1080)
 bg.addColorStop(0,'#153a77')
 bg.addColorStop(1,'#040f21')
 ctx.fillStyle=bg
 ctx.fillRect(0,0,1080,1080)
 ctx.drawImage(scene,0,0,1080,1080*scene.height/scene.width)
 ctx.drawImage(logo,58,60,345,345*logo.height/logo.width)
 const ink=(text:string,y:number,size:number,color:string,weight=750)=>{
  ctx.fillStyle=color
  ctx.font=weight+' '+size+'px system-ui, sans-serif'
  ctx.fillText(text,60,y,960)
 }
 ink(category.toUpperCase(),454,44,'#c1f951')
 ink(title.toUpperCase(),593,136,'white',900)
 ctx.fillStyle='#6283b5'
 ctx.fillRect(60,648,960,3)
 // Keep long competition names legible. The full message remains available as text.
 const fit=(text:string,size:number)=>{
  ctx.font='750 '+size+'px system-ui, sans-serif'
  const letters=Array.from(text)
  while(letters.length&&ctx.measureText(letters.join('')+'…').width>960)letters.pop()
  return letters.length===Array.from(text).length?text:letters.join('')+'…'
 }
 let size=honor?70:112
 if(!honor){
  ctx.font='750 '+size+'px system-ui, sans-serif'
  size=Math.min(size,Math.floor(size*960/Math.max(1,ctx.measureText(main).width)))
 }
 ink(honor?fit(main,size):main,792,size,'#c1f951')
 ink(fit(detail,50),876,50,'#fff')
 ink(date,1008,42,'#bcd7fa')
 return canvas
}

export async function shareVictory(owner:string,current:()=>boolean,canvas:HTMLCanvasElement){
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'))
 if(!blob)throw Error('Graphic unavailable')
 await exportCoachFile(owner,()=>current()&&canvas.isConnected,blob,'TenAceIQ-result.png')
}
