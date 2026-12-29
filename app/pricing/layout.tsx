import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { buildRouteMetadata } from '@/lib/route-metadata'

export const metadata: Metadata = buildRouteMetadata({
  title: 'Website plans and app pricing',
  description:
    'Start free as a player in the TenAceIQ app. Compare mobile Pro and competition publishing with the tools and plans available on the website.',
  path: '/pricing',
})

export default function PricingLayout({ children }: { children: ReactNode }) {
  return children
}
