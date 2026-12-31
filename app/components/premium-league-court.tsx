import Image from 'next/image'
import styles from './premium-league-court.module.css'

export default function PremiumLeagueCourt({ className = '' }: { className?: string }) {
  return (
    <div className={`${styles.scene} ${className}`} aria-hidden="true">
      <div className={styles.artworkPlane}>
        <Image
          src="/brand/marketing/premium-league-night-court.png"
          alt=""
          fill
          loading="eager"
          sizes="(max-width: 760px) 100vw, 760px"
          className={styles.courtArtwork}
        />
        <div className={styles.netWatermark}>
          <Image
            src="/brand/web/home-watermark.png?v=20261222-b2-v3"
            alt=""
            width={240}
            height={171}
            sizes="(max-width: 760px) 36px, 56px"
          />
        </div>
      </div>
    </div>
  )
}
