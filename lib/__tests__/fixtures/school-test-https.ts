import {readFile} from 'node:fs/promises'
import {createServer} from 'node:https'
import {join} from 'node:path'
import {once} from 'node:events'

export type Packet={url:string;method:string;headers:Record<string,string>;body?:string}
export type Transport=(request:Packet)=>Promise<{status:number;text:string}>
const port=38491
const host='127.0.0.1'
export const local='https://'+host+':'+port

// Only the isolated test devices trust the short-lived issuer. No general proxy, admin endpoint
// or cloud fallback. The same handlers serve the network and offline rehearsals.
export function testDestination(path:string,method:string){
 const url=new URL(path,local)
 if(url.origin!==local||url.hash||url.username||url.password)return null
 if(url.pathname==='/api/mobile/family'&&!url.search&&['GET','POST'].includes(method))
  return 'https://tennis.invalid/api/mobile/family'
 const auth=method==='POST'&&(
  url.pathname==='/auth/v1/token'&&['?grant_type=password','?grant_type=refresh_token'].includes(url.search)||
  url.pathname==='/auth/v1/logout'&&url.search==='?scope=local'
 )||method==='GET'&&url.pathname==='/auth/v1/user'&&!url.search
 return auth?'https://family.invalid'+url.pathname+url.search:null
}

export async function serveFamilyGateway(dir:string,origin:'https://localhost'|'capacitor://localhost'|'https://tennis.invalid',
 send:Transport,run:()=>Promise<void>){
 const key=await readFile(join(dir,'server.key'))
 const cert=await readFile(join(dir,'server.pem'))
 const server=createServer({key,cert,minVersion:'TLSv1.2',requestTimeout:10000},async(req,res)=>{
  const reject=(status:number)=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end()}
  try{
   if(req.headers.host!==host+':'+port||req.headers.origin&&req.headers.origin!==origin){
    reject(403);return
   }
   const preflight=req.method==='OPTIONS'
   const method=String(preflight?req.headers['access-control-request-method']:req.method)
   const url=testDestination(req.url??'',method)
   if(!url){reject(404);return}
   res.setHeader('Access-Control-Allow-Origin',origin)
   res.setHeader('Cache-Control','private, no-store')
   if(preflight){
    res.setHeader('Access-Control-Allow-Methods','GET, POST')
    res.setHeader('Access-Control-Allow-Headers','authorization, apikey, content-type, x-client-info, x-supabase-api-version')
    res.writeHead(204);res.end();return
   }
   const chunks:Buffer[]=[]
   let bytes=0
   for await(const chunk of req){
    bytes+=chunk.length
    if(bytes>16384){reject(413);return}
    chunks.push(chunk)
   }
   const headers:Record<string,string>={}
   for(const name of ['authorization','apikey','content-type','x-client-info','x-supabase-api-version']){
    const value=req.headers[name]
    if(typeof value==='string')headers[name]=value
   }
   const result=await send({url,method,headers,body:bytes?Buffer.concat(chunks).toString():undefined})
   res.writeHead(result.status,{'Content-Type':'application/json'})
   res.end(result.text)
  }catch{reject(500)}
 })
 server.listen(port,host)
 await once(server,'listening')
 try{
  await run()
 }finally{
  server.closeAllConnections()
  await new Promise<void>(resolve=>server.close(()=>resolve()))
 }
}

export async function serveLocalFamily(dir:string,adb:(...args:string[])=>string,send:Transport,
 run:(disconnect:()=>void,reconnect:()=>void)=>Promise<void>){
 const socket='tcp:'+port
 let active=false
 const connect=()=>{adb('reverse','--no-rebind',socket,socket);active=true}
 const disconnect=()=>{if(active){adb('reverse','--remove',socket);active=false}}
 await serveFamilyGateway(dir,'https://localhost',send,async()=>{
  try{connect();await run(disconnect,connect)}
  finally{disconnect()}
 })
}
