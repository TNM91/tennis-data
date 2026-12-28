// Opt-in local integration fixture. No project URL, production key or persistent database.
import {spawn,spawnSync,type ChildProcess} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {SignJWT} from 'jose'

const host='127.0.0.1'
async function freePort(){
 const socket=createServer()
 await new Promise<void>((ok,fail)=>socket.once('error',fail).listen(0,host,ok))
 const endpoint=socket.address()
 await new Promise<void>(ok=>socket.close(()=>ok()))
 if(!endpoint||typeof endpoint==='string')throw Error('Missing local port')
 return endpoint.port
}

export type Database={
 connect():Promise<void>
 query(sql:string,params?:unknown[]):Promise<{rows:Record<string,unknown>[]}>
 end():Promise<void>
}

export async function withSchoolServices(run:(db:Database,serviceKey:string,send:typeof fetch)=>Promise<void>){
 if(process.platform!=='win32'&&process.platform!=='darwin')throw Error('Use the Windows or Mac local tool folder')
 const suffix=process.platform==='win32'?'.exe':''
 const root=resolve(process.env.TIQ_SCHOOL_SERVICE_DIR!)
 const bin=join(root,'package/native/bin')
 const {Client}=createRequire(join(root,'driver/test.cjs'))('pg') as {Client:new (config:object)=>Database}
 const work=await mkdtemp(join(tmpdir(),'tiq-family-'))
 const pg=join(work,'cluster')
 const env={NODE_ENV:'test' as const,SystemRoot:process.env.SystemRoot,COMSPEC:process.env.ComSpec,
  PATH:process.platform==='win32'?bin+';'+process.env.SystemRoot+'\\System32':bin+':/usr/bin:/bin',
  TEMP:work,TMP:work,TMPDIR:work,PGTZ:'UTC',TZ:'UTC'}
 const password=randomBytes(32).toString('hex')
 const secret=randomBytes(48).toString('hex')
 const token=await new SignJWT({role:'service_role'}).setProtectedHeader({alg:'HS256'})
   .setIssuedAt().setExpirationTime('10m').sign(new TextEncoder().encode(secret))
 const ports=new Set<number>()
 while(ports.size<3)ports.add(await freePort())
 const [port,authPort,restPort]=ports
 const url='postgresql://postgres:'+password+'@'+host+':'+port+'/postgres?sslmode=disable'
 const db=new Client({host,port,user:'postgres',password,database:'postgres',ssl:false,connectionTimeoutMillis:5000})
 function control(file:string,args:string[]){
  const result=spawnSync(join(bin,file+suffix),args,{encoding:'utf8',env,cwd:work,windowsHide:true,timeout:30000})
  if(result.status!==0)throw Error(file+' failed ('+result.status+'). '+(result.error?.message??(result.stdout+result.stderr).slice(-400)))
 }
 const children:ChildProcess[]=[]
 function start(name:string,config:Record<string,string>){
  const child=spawn(join(root,name+suffix),[],{env:{...env,...config},cwd:work,windowsHide:true,stdio:['ignore','ignore','pipe']})
  children.push(child)
  let error=''
  child.on('error',err=>{error=err.message})
  child.stderr.on('data',data=>{error=(error+String(data)).slice(-500)})
  return ()=>{
   if(child.exitCode!==null||child.pid===undefined)throw Error(name+' failed to start. '+error.replaceAll(password,'[private]').replaceAll(secret,'[private]'))
  }
 }
 const sendLocal=globalThis.fetch
 async function ready(port:number,path:string,check:()=>void){
  for(let i=0;i<100;i++){
   check()
   const res=await sendLocal('http://'+host+':'+port+path,{redirect:'error',signal:AbortSignal.timeout(1000)}).catch(()=>null)
   if(res){await res.body?.cancel();if(res.ok)return}
   await pause(150)
  }
  throw Error('Test service readiness failed at '+path)
 }
 let started=false
 try{
  await writeFile(join(work,'secret'),password+'\n',{mode:0o600})
  control('initdb',['-D',pg,'-U','postgres','--pwfile=secret','--auth=scram-sha-256','--encoding=UTF8','--locale=C','--no-sync'])
  await rm(join(work,'secret'))
  control('pg_ctl',['-D',pg,'-l',join(work,'local.log'),'-o','-h '+host+' -p '+port,'-w','start'])
  started=true
  await db.connect()
  await db.query(`create schema auth; create schema private;
   create role anon; create role authenticated; create role service_role bypassrls;
   create role api_login login noinherit password '${password}';
   grant anon,authenticated,service_role to api_login;
   create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
   grant usage on schema auth to authenticated,service_role;`)
  const authUrl='http://'+host+':'+authPort
  const check=start('auth',{DATABASE_URL:url+'&search_path=auth',GOTRUE_DB_DRIVER:'postgres',
   GOTRUE_DB_MIGRATIONS_PATH:join(root,'auth-2.195.0/migrations'),DB_NAMESPACE:'auth',
   GOTRUE_API_HOST:host,PORT:String(authPort),GOTRUE_API_PORT:String(authPort),
   API_EXTERNAL_URL:authUrl,GOTRUE_SITE_URL:authUrl,GOTRUE_DISABLE_SIGNUP:'true',
   GOTRUE_JWT_SECRET:secret,GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',
   GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',
   GOTRUE_SMTP_HOST:host,GOTRUE_SMTP_PORT:'1',GOTRUE_SMTP_ADMIN_EMAIL:'qa@example.test'})
  await ready(authPort,'/health',check)
  let rest:Promise<void>|undefined
  const send:typeof fetch=async(input,init)=>{
   const req=new Request(input,init)
   const u=new URL(req.url)
   if(u.origin!=='https://family.invalid')throw Error('Non-local request rejected')
   const auth=u.pathname.startsWith('/auth/v1/')
   if(!auth){
    if(!u.pathname.startsWith('/rest/v1/'))throw Error('Unexpected service')
    if(!rest){
     const checkRest=start('postgrest',{PGRST_DB_URI:url.replace('postgres:', 'api_login:'),
      PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:host,PGRST_SERVER_PORT:String(restPort)})
     rest=ready(restPort,'/',checkRest)
    }
    await rest
   }
   const target='http://'+host+':'+(auth?authPort:restPort)+u.pathname.slice(8)+u.search
   return sendLocal(target,{method:req.method,headers:req.headers,redirect:'error',signal:req.signal,
     body:req.body?await req.arrayBuffer():undefined})
  }
  await run(db,token,send)
 }finally{
  for(const child of children)if(child.pid&&child.exitCode===null)child.kill()
  await db.end().catch(()=>{})
  if(started)control('pg_ctl',['-D',pg,'-m','fast','-w','stop'])
  await rm(work,{recursive:true,force:true,maxRetries:5,retryDelay:150})
 }
}
