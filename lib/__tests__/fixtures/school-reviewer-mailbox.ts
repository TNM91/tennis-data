import {expect,vi} from 'vitest'
import {GET} from '../../../app/api/cron/school-safety/route'
import type {Database} from './isolated-school-services'

// The real alert route runs against the private cluster. Only the email provider
// is simulated. All other requests go to the loopback-only Supabase transport.
export function localReviewerMailbox(db:Database,send:typeof fetch,primary:string,backup:string){
 const inbox:{key:string|null;recipient:string;subject:string;text:string}[]=[]
 const cronSecret='isolated-cron'
 const tls=process.env.TIQ_SCHOOL_SMTP_TLS
 const delivered:string[]=[]
 let mailError:unknown
 const tick=(secret=cronSecret)=>GET(new Request('https://tennis.invalid/api/cron/school-safety',{
  headers:{Authorization:'Bearer '+secret}
 }))
 async function check(accepted:number,failed=0){
  const response=await tick()
  if(mailError)throw mailError
  expect(response.status).toBe(failed?503:200)
  expect(await response.json()).toEqual({ok:!failed,accepted,uncovered:false,failed})
 }
 return {
  async checkOpenReport(){
   vi.stubEnv('CRON_SECRET',cronSecret)
   vi.stubEnv('RESEND_API_KEY','local-mailbox')
   vi.stubEnv('TENACEIQ_EMAIL_FROM','qa@example.test')
   const localFetch:typeof fetch=async(input,init)=>{
    if(input!=='https://api.resend.com/emails')return send(input,init)
    const headers=new Headers(init?.headers)
    if(init?.method!=='POST'||headers.get('authorization')!=='Bearer local-mailbox')throw Error('Unexpected delivery')
    const {from,to,subject,text}=JSON.parse(String(init.body))
    inbox.push({key:headers.get('idempotency-key'),recipient:to.join(','),subject,text})
    if(inbox.length===1)return new Response(null,{status:503})
    if(tls){
     try{
      const {deliverTestAlert}=await import('./school-test-smtp')
      delivered.push(await deliverTestAlert(tls,{from,to,subject,text}))
     }catch(error){mailError=error;throw error}
    }
    return Response.json({id:'accepted-locally'})
   }
   vi.stubGlobal('fetch',localFetch)
   expect((await tick('wrong')).status).toBe(401)
   expect(await (await tick()).json()).toEqual({ok:true,enabled:false})
   vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','true')
   await check(0,1)
   await check(0)
   expect(inbox).toHaveLength(1)
   expect(inbox[0].recipient).toBe(primary)
   expect(inbox[0].key).toMatch(/^school-safety-[0-9a-f-]{36}$/)
   await db.query("update private.school_safety_alerts set next_at=now()-interval '1 minute' where accepted_at is null")
   await check(1)
   expect(inbox[1]).toEqual(inbox[0])
   await check(0)
   expect(inbox).toHaveLength(2)
   await db.query("update private.school_guardian_concerns set created_at=now()-interval '25 hours'")
   await check(1)
   expect(inbox[2].recipient).toBe(backup)
   expect(inbox[2].key).not.toBe(inbox[0].key)
   expect(inbox[2].subject).toMatch(/Overdue/)
   for(const item of inbox){
    expect(item.text).toContain('/admin/school-safety')
    expect(item.subject+item.text).not.toMatch(/@|North Ridge|Topspin|conduct|Wall Rally|[0-9a-f]{8}-[0-9a-f-]{27}/i)
   }
  },
  async checkReviewed(){
   await check(0)
   expect(inbox).toHaveLength(3)
   if(tls){
    expect(delivered).toEqual([primary,backup])
    console.info('Two protected reviewer messages delivered over local TLS to separate test inboxes')
   }
  }
 }
}
