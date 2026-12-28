import {expect,it} from 'vitest'
import {testDestination} from './fixtures/school-test-https'

it('routes only the rehearsal login, session, and family operations to test services',()=>{
 for(const [path,method] of [
  ['/auth/v1/token?grant_type=password','POST'],
  ['/auth/v1/token?grant_type=refresh_token','POST'],
  ['/auth/v1/logout?scope=local','POST'],
  ['/auth/v1/user','GET'],
 ]){
  expect(testDestination(path,method)).toBe('https://family.invalid'+path)
 }
 for(const method of ['GET','POST']){
  expect(testDestination('/api/mobile/family',method)).toBe('https://tennis.invalid/api/mobile/family')
 }
})

it('keeps email, other projects, staff tools and service RPCs outside the device gateway',()=>{
 for(const path of [
  '/auth/v1/otp','/auth/v1/signup','/auth/v1/admin/users','/auth/v1/logout?scope=global',
  '/api/admin/schools','/api/cron/school-safety','/rest/v1/rpc/native_family_access',
  '/api/mobile/family?source=other','https://other.invalid/api/mobile/family',
 ]){
  expect(testDestination(path,'POST')).toBeNull()
  expect(testDestination(path,'GET')).toBeNull()
 }
 expect(testDestination('/api/mobile/family','PUT')).toBeNull()
})
