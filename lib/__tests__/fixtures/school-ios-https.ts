import {execFileSync} from 'node:child_process'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {request} from 'node:https'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {expect} from 'vitest'
import * as family from '../../../app/api/mobile/family/route'
import {local,serveFamilyGateway,type Transport} from './school-test-https'

// A new, test-only issuer for every run. Trust it only for this single loopback
// client, never in the host certificate store or in the normal iOS project.
export async function withTestIssuer(run:(dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'tiq-family-tls-'))
 const openssl=process.platform==='win32'?'C:/Program Files/Git/mingw64/bin/openssl.exe':'openssl'
 const issue=(...args:string[])=>execFileSync(openssl,args,{cwd:dir,windowsHide:true,stdio:'pipe',timeout:20000})
 try{
  await writeFile(join(dir,'test.cnf'),[
   '[req]','distinguished_name=dn','[dn]','[ca_ext]','basicConstraints=critical,CA:TRUE,pathlen:0',
   'keyUsage=critical,keyCertSign,cRLSign','[server_ext]','basicConstraints=critical,CA:FALSE',
   'keyUsage=critical,digitalSignature,keyEncipherment','extendedKeyUsage=serverAuth','subjectAltName=IP:127.0.0.1',
  ].join('\n')+'\n')
  const fresh=['-new','-newkey','rsa:2048','-nodes','-sha256','-config','test.cnf']
  issue('req',...fresh,'-x509','-days','1','-extensions','ca_ext','-subj','/CN=TiQ temporary simulator issuer',
   '-keyout','issuer.key','-out','issuer.pem')
  issue('req',...fresh,'-subj','/CN=127.0.0.1','-keyout','server.key','-out','server.csr')
  issue('x509','-req','-in','server.csr','-days','1','-sha256','-CA','issuer.pem','-CAkey','issuer.key','-set_serial','1',
   '-extfile','test.cnf','-extensions','server_ext','-out','server.pem')
  await rm(join(dir,'issuer.key'))
  await run(dir)
 }finally{await rm(dir,{recursive:true,force:true})}
}

export function serviceRoutes(send:typeof fetch):Transport{
 return async({url,method,headers,body})=>{
  const init={method,headers,body}
  const result=url==='https://tennis.invalid/api/mobile/family'?
   await (method==='GET'?family.GET:family.POST)(new Request(url,init)):
   await send(url,init)
  return {status:result.status,text:await result.text()}
 }
}

export type Loopback=(path:string,method:string,headers:Record<string,string>,body?:string)=>Promise<Response>
export async function checkSimulatorGateway(send:typeof fetch,run:(call:Loopback)=>Promise<void>){
 await withTestIssuer(async dir=>{
  const ca=await readFile(join(dir,'issuer.pem'))
  const call:Loopback=(path,method,headers,body)=>new Promise((ok,fail)=>{
   // Explicit destination. Neither the browser nor a redirect chooses a host.
   const req=request(local,{path,method,ca,agent:false,timeout:12000,headers},res=>{
    const chunks:Buffer[]=[]
    res.on('data',chunk=>chunks.push(chunk))
    res.on('error',fail)
    res.on('end',()=>ok(new Response(chunks.length?Buffer.concat(chunks):null,{
     status:res.statusCode,headers:res.headers as Record<string,string>,
    })))
   })
   req.on('timeout',()=>req.destroy(Error('Local HTTPS timeout')))
   req.on('error',fail)
   req.end(body)
  })
  const service=serviceRoutes(send)
  await serveFamilyGateway(dir,'capacitor://localhost',service,async()=>{
   const path='/auth/v1/token?grant_type=password'
   const preflight=await call(path,'OPTIONS',{origin:'capacitor://localhost','access-control-request-method':'POST'})
   expect(preflight.status).toBe(204)
   expect(preflight.headers.get('access-control-allow-origin')).toBe('capacitor://localhost')
   expect((await call(path,'POST',{origin:'https://other.invalid'})).status).toBe(403)
   expect((await call('/api/admin/schools','POST',{})).status).toBe(404)
   expect((await call('/api/mobile/family','GET',{})).status).toBe(401)
  })
  console.info('Local HTTPS accepted the iOS preflight and denied another origin, admin access and an unsigned family read.')
  await serveFamilyGateway(dir,'https://tennis.invalid',service,()=>run(call))
 })
}
