import type { Metadata } from 'next'
import { AuthProvider } from '@/app/components/auth-provider'
import shared from '@/app/chats/player-chats.module.css'
import AccountCheck from './AccountCheck'
import styles from './check.module.css'

export const metadata: Metadata = {
  title: 'Account age check',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function AgeCheck() {
  return <AuthProvider>
    <main className={shared.page}>
      <section className={shared.card + ' ' + styles.panel}>
        <span className={shared.label}>TenAceIQ · Account</span>
        <h1>Age check</h1>
        <AccountCheck />
        <a className={shared.download} href="mailto:support@tenaceiq.com">Contact support</a>
      </section>
    </main>
  </AuthProvider>
}
