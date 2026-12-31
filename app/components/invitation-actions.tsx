import Image from 'next/image'
import { invitationImage } from '@/lib/invitation-preview'
import styles from './invitation-actions.module.css'

export function InvitationActions({kind,title,detail,actions}: {
  kind: 'play'|'app'|'availability'
  title: string
  detail: string
  actions: Array<{label:string, href:string}>
}) {
  return (
    <main className={styles.frame}>
      <section className={styles.panel}>
        <Image src={invitationImage(kind)} alt="TenAceIQ" width={1200} height={630} unoptimized priority />
        <div>
          <h1>{title}</h1>
          <p>{detail}</p>
          {actions.map(({label,href}) => <a key={label} href={href} rel="noreferrer">{label}<span aria-hidden="true">↗</span></a>)}
        </div>
      </section>
    </main>
  )
}
