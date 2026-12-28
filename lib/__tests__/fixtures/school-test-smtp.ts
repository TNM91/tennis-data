import {createRequire} from 'node:module'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import type {AddressInfo} from 'node:net'
import type {Readable} from 'node:stream'
import {expect} from 'vitest'

type Alert={from:string;to:string[];subject:string;text:string}
type Receipt={to:{value:{address:string}[]};subject:string;text:string;html?:string;attachments:unknown[]}
type Receiver={
 listen(port:number,host:string,cb:()=>void):void
 server:{address():AddressInfo}
 once(name:'error',fn:(err:Error)=>void):void
 close(cb:()=>void):void
}

// Private mail sink for the optional device rehearsal. No relay, external addresses,
// links followed, persisted mail, or provider credentials. Bind a fresh port per delivery.
export async function deliverTestAlert(tls:string,message:Alert){
 const host='127.0.0.1'
 expect(message.from).toBe('qa@example.test')
 expect(message.to).toHaveLength(1)
 expect(['reviewer@example.test','backup@example.test']).toContain(message.to[0])
 const load=createRequire(join(process.env.TIQ_SCHOOL_SERVICE_DIR!,'mail-driver','test.cjs'))
 const {SMTPServer}=load('smtp-server') as {SMTPServer:new(options:object)=>Receiver}
 const {createTransport}=load('nodemailer') as {createTransport:(options:object)=>{sendMail:(message:Alert)=>Promise<{accepted:string[]}>}}
 const {simpleParser}=load('mailparser') as {simpleParser:(stream:Readable)=>Promise<Receipt>}
 const receipts:Receipt[]=[]
 const listener=new SMTPServer({
  name:'school.example.test',secure:true,disabledCommands:['AUTH'],authOptional:true,disableReverseLookup:true,
  key:await readFile(join(tls,'server.key')),cert:await readFile(join(tls,'server.pem')),
  onData(stream:Readable,_session:unknown,done:(err?:Error)=>void){
   void simpleParser(stream).then(parsed=>{receipts.push(parsed);done()},done)
  }
 })
 await new Promise<void>((resolve,reject)=>{
  listener.once('error',reject)
  listener.listen(0,host,resolve)
 })
 try{
  const client=createTransport({
   host,port:listener.server.address().port,secure:true,connectionTimeout:3000,socketTimeout:5000,
   tls:{ca:await readFile(join(tls,'issuer.pem'))},disableFileAccess:true,disableUrlAccess:true
  })
  const result=await client.sendMail({from:message.from,to:message.to,subject:message.subject,text:message.text})
  expect(result.accepted).toEqual(message.to)
  expect(receipts).toHaveLength(1)
  const [received]=receipts
  expect(received.to.value.map(v=>v.address)).toEqual(message.to)
  expect(received.subject).toBe(message.subject)
  expect(received.text.trim()).toBe(message.text.trim())
  expect(received.text.match(/https?:\/\/\S+/g)).toEqual(['https://www.tenaceiq.com/admin/school-safety'])
  expect(received.html).toBeFalsy()
  expect(received.attachments).toHaveLength(0)
  return received.to.value[0].address
 }finally{
  await new Promise<void>(resolve=>listener.close(resolve))
 }
}
