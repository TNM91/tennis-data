import test from 'node:test'
import assert from 'node:assert/strict'
import {ubuntuArchives,ubuntuSourceText,reachableUbuntuArchive} from './ci-ubuntu-sources.mjs'

test('normalizes Ubuntu mirrors while retaining signatures and unrelated sources',()=>{
 const source='URIs: http://azure.archive.ubuntu.com/ubuntu https://security.ubuntu.com/ubuntu\nSuites: noble noble-updates noble-backports noble-security\nSigned-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg\nhttps://packages.microsoft.com/ubuntu/24.04/prod\n'
 const result=ubuntuSourceText(source,ubuntuArchives[0])
 assert.equal(result,source.replace('http://azure.archive.ubuntu.com/ubuntu',ubuntuArchives[0]).replace('https://security.ubuntu.com/ubuntu',ubuntuArchives[0]))
 assert.equal(ubuntuSourceText(result,ubuntuArchives[0]),result)
})
test('handles regional mirror lists without changing unrelated lookalike hosts',()=>{
 const source='http://us-east-1.ec2.archive.ubuntu.com/ubuntu/\nhttps://archive.ubuntu.com/ubuntu\nhttps://archive.ubuntu.com.example/ubuntu\n'
 assert.equal(ubuntuSourceText(source,ubuntuArchives[0]),ubuntuArchives[0]+'/\n'+ubuntuArchives[0]+'\nhttps://archive.ubuntu.com.example/ubuntu\n')
 assert.throws(()=>ubuntuSourceText(source,'http://untrusted.example/ubuntu'),/allowlisted/)
})
test('uses the first reachable official archive without extra requests',async()=>{
 const calls=[]
 assert.equal(await reachableUbuntuArchive(async url=>{calls.push(url);return true}),ubuntuArchives[0])
 assert.deepEqual(calls,[ubuntuArchives[0]+'/dists/noble/InRelease'])
})
test('tries the second archive once after a failed response or connection',async()=>{
 for(const throws of [false,true]){
  const calls=[]
  const archive=await reachableUbuntuArchive(async url=>{calls.push(url);if(calls.length===1){if(throws)throw Error('Network unavailable');return false}return true})
  assert.equal(archive,ubuntuArchives[1]);assert.equal(calls.length,2)
 }
})
test('fails closed when both official archives are unavailable',async()=>{
 let calls=0
 await assert.rejects(reachableUbuntuArchive(async()=>{calls++;return false}),/unreachable/)
 assert.equal(calls,2)
})
