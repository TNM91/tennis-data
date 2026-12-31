import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === 'development'

const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ''} https://va.vercel-scripts.com https://pagead2.googlesyndication.com https://www.googletagservices.com https://www.googletagmanager.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.google.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.google.com https://*.googleusercontent.com https://*.googlesyndication.com https://*.doubleclick.net",
  "media-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.vercel-insights.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://api.stripe.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com",
  "frame-src 'self' https://checkout.stripe.com https://js.stripe.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.adtrafficquality.google",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  'report-uri /api/security/csp-report',
  'report-to csp-endpoint',
].join('; ')

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ''} https://va.vercel-scripts.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.google.com https://*.gstatic.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://*.googleusercontent.com https://*.googlesyndication.com https://*.doubleclick.net https://*.google.com https://*.gstatic.com",
  "media-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://*.vercel-insights.com https://va.vercel-scripts.com https://vitals.vercel-insights.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.google.com https://*.gstatic.com",
  "frame-src 'self' https://checkout.stripe.com https://js.stripe.com https://hooks.stripe.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  ...(isDevelopment ? [] : ['upgrade-insecure-requests']),
].join('; ')

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: process.cwd(),
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    localPatterns: [
      { pathname: '/**', search: '' },
      { pathname: '/brand/icons/app-icon-1024.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/header-iq-compact.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/header-iq-light-bg.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/home-watermark.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/stacked-white.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/header-logo-transparent.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/header-logo-light-bg.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/footer-logo-dark-bg.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/web/footer-logo-light-bg.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/logos/tenaceiq-full-white.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/logos/tenaceiq-iq-for-light-bg.png', search: '?v=20261222-b2-v3' },
      { pathname: '/brand/social/og-approved-20261024.png', search: '?v=20261222-b2-v3' },
      { pathname: '/media/product-tours/**', search: '?v=20261222-b2-v3' },
    ],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pwxppfazbyourjrsutgx.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: 'pwxppfazbyourjrsutgx.supabase.co',
        pathname: '/storage/v1/object/sign/**',
      },
    ],
  },

  async headers() {
    return [
      {
        // Bearer calendar routes supply their own isolated CSP. Applying the
        // app-wide policy here overrides their nonce and no-referrer headers.
        source: '/((?!calendar/share/|api/calendar/shared/).*)',
        headers: [
          {
            key: 'Content-Security-Policy-Report-Only',
            value: contentSecurityPolicyReportOnly,
          },
          {
            key: 'Reporting-Endpoints',
            value: 'csp-endpoint="/api/security/csp-report"',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=()',
          },
        ],
      },
      ...['/calendar/share/:path*', '/api/calendar/shared/:path*'].map(source => ({
        source,
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      })),
      // Private coaching, practice/calendar responses and short links must not inherit the site's referrer
      // policy. Keep this after the shared headers so it wins in production.
      ...['/a/:path*', '/pr/:path*', '/s', '/chats/:path*', '/schedule/confirm', '/api/mobile/first-party/calendar',
        '/coach/invite/:path*', '/api/coach/invites/:path*', '/api/mobile/coach/:path*',
        '/api/mobile/first-party/team-season/calendar.ics', '/api/mobile/first-party/team-rooms',
        '/api/mobile/first-party/practice-completion', '/api/mobile/practices/calendar.ics', '/api/mobile/first-party/tournaments/operations', '/api/mobile/first-party/competitions/delay', '/api/mobile/first-party/competitions/acknowledgement', '/api/mobile/first-party/competitions/schedule-requests',
        '/api/mobile/first-party/competitions/subs', '/explore/leagues/tiq/sub-invite'].map(source => ({
        source,
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      })),
    ]
  },
};

export default nextConfig;
