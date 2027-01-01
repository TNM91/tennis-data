import Link from 'next/link'
import { APP_STORY } from '@/lib/product-story'
import styles from './app-showcase.module.css'

export function AppPlanNote() {
  return (
    <aside aria-label="Mobile app plans" className={styles.note}>
      <div>
        <strong>Coming to the app</strong>
        <p>{APP_STORY.player}</p>
        <p>{APP_STORY.pro} Organizers pay separately to publish each tournament or league season.</p>
      </div>
      <Link href="/app" className={styles.secondary}>Explore the app</Link>
    </aside>
  )
}
