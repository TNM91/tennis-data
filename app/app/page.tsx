import type { Metadata } from 'next'
import SiteShell from '@/app/components/site-shell'
import { AppShowcase } from '@/app/components/app-showcase'
import { APP_STORY, PRODUCT_MOTTO } from '@/lib/product-story'
import { buildRouteMetadata } from '@/lib/route-metadata'

export const metadata: Metadata = buildRouteMetadata({
  title: 'Get the TenAceIQ app',
  description: `${PRODUCT_MOTTO} ${APP_STORY.promise} Start free as a player.`,
  path: '/app',
})

export default function AppPage() {
  return (
    <SiteShell showPortalToolBar={false}>
      <main>
        <AppShowcase />
      </main>
    </SiteShell>
  )
}
