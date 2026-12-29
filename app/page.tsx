import type { Metadata } from 'next'
import TennisGuideLinks from '@/app/components/tennis-guide-links'
import {
  GuestTierPreview,
  PublicPageShell,
  pageWrapStyle,
} from '@/app/components/public-command-center'
import ActiveTeamChallengeCard from '@/app/components/active-team-challenge-card'
import ClubCommunicationAttentionCard from '@/app/components/club-communication-attention-card'
import { ProductTourHomeSpotlight } from '@/app/components/product-tour-video'
import { APP_STORY, PRODUCT_MOTTO } from '@/lib/product-story'
import { AppShowcase } from '@/app/components/app-showcase'
import UniversalSearch from '@/app/components/universal-search'
import TrackedProductLink from '@/app/components/tracked-product-link'
import styles from '@/app/components/app-showcase.module.css'

const homeDescription =
  `${APP_STORY.promise} Start free in the TenAceIQ app or explore tennis on the web.`
const socialBrandImage = '/brand/social/invites/app-v1.jpg'

export const metadata: Metadata = {
  title: PRODUCT_MOTTO,
  description: homeDescription,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: `TenAceIQ | ${PRODUCT_MOTTO}`,
    description: homeDescription,
    url: '/',
    images: [
      {
        url: socialBrandImage,
        width: 1200,
        height: 630,
        alt: 'TenAceIQ · Let’s play tennis',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `TenAceIQ | ${PRODUCT_MOTTO}`,
    description: homeDescription,
    images: [socialBrandImage],
  },
}

export default function HomePage() {
  return (
    <PublicPageShell active="home">
      <main style={pageWrapStyle}>
        <ClubCommunicationAttentionCard />
        <ActiveTeamChallengeCard />
        <AppShowcase compact />
        <section className={styles.search} aria-labelledby="web-search-title">
          <div>
            <h2 id="web-search-title">Explore on the web</h2>
            <TrackedProductLink
              href="/explore"
              event={{ eventName: 'search_category_selected', surface: 'public_site', metadata: { label: 'Start Exploring', href: '/explore', context: 'home-search' } }}
            >
              Start Exploring
            </TrackedProductLink>
          </div>
          <UniversalSearch
            compact
            stackOnMobile
            showResults={false}
            placeholder="Search players, teams or leagues"
          />
        </section>
        <ProductTourHomeSpotlight />
        <TennisGuideLinks />
        <GuestTierPreview />
      </main>
    </PublicPageShell>
  )
}
