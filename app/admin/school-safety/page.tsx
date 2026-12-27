'use client'
import Link from 'next/link'
import AdminGate from '@/app/components/admin-gate'
import SiteShell from '@/app/components/site-shell'
import {useAuth} from '@/app/components/auth-provider'
import {SchoolSafety} from './SchoolSafety'
import styles from './safety.module.css'

function SafetyAccount(){
 const {session}=useAuth()
 return <div className={styles.frame}>
  <Link href="/admin">← Admin</Link>
  <Link style={{float:'right'}} href="/admin/schools">School setup →</Link>
  <SchoolSafety key={session?.user.id||'signed-out'} token={session?.access_token||''}/>
 </div>
}

export default function SchoolSafetyPage(){
 return <SiteShell active="/admin"><AdminGate><SafetyAccount/></AdminGate></SiteShell>
}
