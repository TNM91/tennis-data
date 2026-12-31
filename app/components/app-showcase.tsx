import Link from 'next/link'
import { GOOGLE_PLAY_PACKAGE } from '@/lib/google-play-products'
import { APP_STORY, PRODUCT_MOTTO } from '@/lib/product-story'
import styles from './app-showcase.module.css'

const playUrl = `https://play.google.com/store/apps/details?id=${GOOGLE_PLAY_PACKAGE}`
// Enable only after the US storefront accepts public installs.
const appleUrl = process.env.TENACEIQ_IOS_LISTING_LIVE === 'true'
  ? 'https://apps.apple.com/app/id6826324431'
  : null

const stories = [
  {
    label: 'Player · Free',
    title: 'Give your next practice a goal.',
    copy: APP_STORY.tiq,
    art: 'daybreak-v1',
  },
  {
    label: 'Captain · Pro',
    title: 'Know who can play.',
    copy: 'Invite teammates, check availability and build a lineup court by court. Share it so everyone knows where to go.',
    art: 'captain-v4',
  },
  {
    label: 'Coach · Pro',
    title: 'Keep lessons going between sessions.',
    copy: 'Assign a drill, see how it went and use player check-ins to plan your next lesson.',
    art: 'training-v4',
  },
  {
    label: 'League & tournament organizers',
    title: 'Run the season or the draw.',
    copy: 'Review entries, schedule matches and keep results and standings together. ' + APP_STORY.organizer,
    art: 'honors-v2',
  },
] as const

export function AppShowcase({ compact = false }: { compact?: boolean }) {
  return (
    <section className={compact ? styles.compact : styles.showcase} aria-labelledby="get-tenaceiq">
      <div className={styles.hero}>
        <div className={styles.pitch}>
          <p className={styles.tag}>Your tennis, together</p>
          <h1 id="get-tenaceiq">{PRODUCT_MOTTO}</h1>
          <p className={styles.lead}>{APP_STORY.promise}</p>
          <p>{compact ? 'Start free as a player in the app.' : 'Who’s in for Saturday? Open a practice invite in team chat, check the court and let teammates know you’re in. Start free as a player.'}</p>
          <div className={styles.actions}>
            <a className={styles.primary} href={playUrl}>Get it on Google Play</a>
            {appleUrl && <a className={styles.primary} href={appleUrl}>Download on the App Store</a>}
            <Link className={styles.secondary} href={compact ? '/app' : '/explore'}>
              {compact ? 'See app features' : 'Explore on the web'}
            </Link>
          </div>
          {!appleUrl && <p className={styles.availability}>On iPhone or iPad? <Link href="/login">Sign in on the web</Link> while the app awaits release.</p>}
        </div>
      </div>
      {!compact && (
        <>
          <div className={styles.intro}>
            <h2>From the first invite to match point</h2>
            <p>Players can chat, log matches, find courts and follow leagues and tournaments for free. Book courts separately. Local listings vary.</p>
          </div>
          <div className={styles.features}>
            {stories.map(story => (
              <article className={styles.story} key={story.label}>
                <div
                  aria-hidden="true"
                  className={(story.art === 'training-v4' || story.art === 'honors-v2') ? `${styles.art} ${styles.blendedArt}` : styles.art}
                  style={{ backgroundImage: `url(/brand/tennis/${story.art}.webp)` }}
                />
                <div className={styles.details}>
                  <p className={styles.tag}>{story.label}</p>
                  <h3>{story.title}</h3>
                  <p>{story.copy}</p>
                </div>
              </article>
            ))}
          </div>
          <div className={styles.note}>
            <div>
              <strong>One Pro membership covers captains and coaches.</strong>
              <p>Pro is optional and billed monthly. Check the price in the app before you subscribe. Website plans are listed separately.</p>
            </div>
            <Link className={styles.secondary} href="/pricing">See website plans</Link>
          </div>
        </>
      )}
    </section>
  )
}
