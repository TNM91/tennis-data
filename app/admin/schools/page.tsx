'use client'
import Link from 'next/link'
import {useAuth} from '@/app/components/auth-provider'
import AdminGate from '@/app/components/admin-gate'
import SiteShell from '@/app/components/site-shell'
import {SchoolSetup} from './SchoolSetup'
import styles from '../school-safety/safety.module.css'

function SetupAccount(){
 const {session}=useAuth()
 return <div className={styles.frame}>
  <Link href="/admin">← Admin</Link>
  <Link style={{float:'right'}} href="/admin/school-safety">Safety reports →</Link>
  <SchoolSetup key={session?.user.id||'signed-out'} token={session?.access_token||''}/>
 </div>
}

export default function SchoolSetupPage(){
 return <SiteShell active="/admin"><AdminGate><SetupAccount/></AdminGate></SiteShell>
}
