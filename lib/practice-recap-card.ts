export type RecapOptions={attendance:boolean;scores:boolean}
export type RecapSource={date:string;live?:{round:number;finished:boolean};archive:boolean;attendance:{present:number;absent:number};scores:Record<string,{a:number;b:number}>}
export function recapText(data:RecapSource,options:RecapOptions){
 if(!data.live||(!data.archive&&!data.live.finished)||!/^\d{4}-\d\d-\d\d$/.test(data.date))return ''
 const count=data.live.round
 const date=new Date(data.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 const lines=['Practice recap · '+date,count+(count===1?' round':' rounds')]
 if(options.attendance&&data.attendance.present+data.attendance.absent)lines.push(data.attendance.present+' present')
 if(options.scores){
  const entries=Object.entries(data.scores).map(([key,value])=>{
   const [round,court]=key.split('-').map(Number)
   return {round,court,...value}
  }).filter(x=>x.round<=count).sort((a,b)=>a.round-b.round||a.court-b.court)
  for(const x of entries)lines.push('R'+x.round+' · Court '+x.court+' · '+x.a+'–'+x.b)
 }
 return lines.join('\n')
}
export function parseRecapText(text:string){
 if(text.length>2400||!text.startsWith('Practice recap · '))return null
 const [title,rounds,...rest]=text.split('\n')
 if(!/^Practice recap · [A-Z][a-z]{2} \d{1,2}, \d{4}$/.test(title)||!/^([1-6]) rounds?$/.test(rounds))return null
 const attendance=/^\d{1,3} present$/.test(rest[0])?rest.shift():''
 if(rest.some(line=>!/^R[1-6] · Court \d{1,3} · \d{1,2}–\d{1,2}$/.test(line)))return null
 return {title,rounds,attendance,results:rest}
}
