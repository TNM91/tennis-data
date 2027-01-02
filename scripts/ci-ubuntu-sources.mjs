import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'

export const ubuntuArchives=Object.freeze(['https://azure.archive.ubuntu.com/ubuntu','https://archive.ubuntu.com/ubuntu'])
const sourceFiles=['/etc/apt/apt-mirrors.txt','/etc/apt/sources.list','/etc/apt/sources.list.d/ubuntu.sources']

export function ubuntuSourceText(text,archive){
 if(!ubuntuArchives.includes(archive))throw new Error('Use an allowlisted official Ubuntu archive')
 return text.replace(/https?:\/\/(?:(?:azure|(?:[a-z0-9-]+\.)?ec2)\.archive|archive|security)\.ubuntu\.com\/ubuntu(?=[\s/]|$)/g,archive)
}

export function browserOptionalSourceText(text){
 // Playwright's Ubuntu dependencies do not use this preinstalled runner feed.
 // A transient 403 from it must not prevent APT from using signed Ubuntu packages.
 return text.replace(/^([ \t]*)(deb(?:-src)?[ \t]+(?:\[[^\]\r\n]*\][ \t]+)?https:\/\/packages\.microsoft\.com\/ubuntu\/24\.04\/prod\/?[ \t]+[^\r\n]*)/gm,'$1# Browser CI: $2')
}

// Build 501 fetched the small InRelease quickly but spent over 36 minutes on
// package downloads. Time a bounded transfer before accepting a fast response.
export async function sampleUbuntuIndex(archive,stop,request=fetch){
 if(!ubuntuArchives.includes(archive))throw new Error('Use an allowlisted official Ubuntu archive')
 const size=512*1024
 const response=await request(archive+'/dists/noble/main/binary-amd64/Packages.xz',{
  headers:{Range:'bytes=0-'+(size-1)},redirect:'error',
  signal:AbortSignal.any([stop,AbortSignal.timeout(6000)]),
 })
 if(!response.ok||!response.body){await response.body?.cancel();return false}
 const xz=[0xfd,0x37,0x7a,0x58,0x5a,0]
 let received=0
 // Returning early cancels the stream even when a mirror ignores Range.
 for await(const chunk of response.body){
  for(let i=0;i<chunk.length&&received+i<xz.length;i++)if(chunk[i]!==xz[received+i])return false
  received+=chunk.length
  if(received>=size)return true
 }
 return false
}

export async function reachableUbuntuArchive(probe,headStartMs=1500,sample){
 const stop=new AbortController()
 const [primary,backup]=ubuntuArchives
 let reachable
 const check=async archive=>{
  if(!await probe(archive+'/dists/noble/InRelease',stop.signal))throw Error('Invalid Ubuntu index')
  reachable??=archive
  if(sample&&!await sample(archive,stop.signal))throw Error('Incomplete Ubuntu transfer sample')
  return archive
 }
 let timer
 try{
  const first=check(primary)
  const delay=new Promise(resolve=>{timer=setTimeout(resolve,headStartMs)})
  const fallback=Promise.race([first,delay]).catch(()=>null).then(winner=>winner||check(backup))
  return await Promise.any([first,fallback])
 }catch{
  // The optional speed check must not block a reachable signed repository.
  if(reachable)return reachable
  throw new Error('Official Ubuntu archives are unreachable; browser checks cannot start')
 }finally{
  clearTimeout(timer)
  stop.abort()
 }
}

async function main(){
 const archive=await reachableUbuntuArchive(async (url,stop)=>{
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.any([stop,AbortSignal.timeout(12000)])})
  if(!response.ok){await response.body?.cancel();return false}
  return (await response.text()).startsWith('-----BEGIN PGP SIGNED MESSAGE-----')
 },1500,sampleUbuntuIndex)
 let found=false
 for(const file of sourceFiles){
  if(!fs.existsSync(file))continue
  const before=fs.readFileSync(file,'utf8'),after=ubuntuSourceText(before,archive)
  if(before!==after){execFileSync('sudo',['tee',file],{input:after,stdio:['pipe','ignore','inherit']});found=true}
  else if(after.includes(archive))found=true
 }
 if(!found)throw new Error('No supported Ubuntu package source was found')
 const optionalFile='/etc/apt/sources.list.d/microsoft-prod.list'
 if(fs.existsSync(optionalFile)){
  const before=fs.readFileSync(optionalFile,'utf8'),after=browserOptionalSourceText(before)
  if(before!==after)execFileSync('sudo',['tee',optionalFile],{input:after,stdio:['pipe','ignore','inherit']})
 }
 // This checks connectivity only. APT still verifies the signed release and package hashes.
 console.log('Browser dependencies use official Ubuntu archive: '+archive)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.message);process.exitCode=1})
