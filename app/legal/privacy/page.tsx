import type { Metadata } from 'next'
import Link from 'next/link'
import JsonLd from '@/app/components/json-ld'
import SiteShell from '@/app/components/site-shell'
import LegalPage from '@/app/components/legal-page'
import { buildSupportMessageHref } from '@/lib/message-links'
import { buildRouteMetadata } from '@/lib/route-metadata'
import { buildPublicSectionBreadcrumbJsonLd } from '@/lib/structured-data'
import { APPLE_PURCHASE_PRIVACY_SUMMARY, GOOGLE_PURCHASE_PRIVACY_SUMMARY, ACCOUNT_BACKUP_RETENTION, ACCOUNT_DELETION_DETAILS, ACCOUNT_DELETION_SUMMARY, ACCOUNT_PRIVACY_SECTIONS } from '@/lib/account-privacy'
import { CONTACT_EMAILS, PUBLIC_EMAIL_CONTACTS } from '@/lib/contact-details'

const privacySupportEmailHref = PUBLIC_EMAIL_CONTACTS.find(contact => contact.key === 'support')?.href

export const metadata: Metadata = buildRouteMetadata({
  title: 'Privacy Policy',
  description: 'TenAceIQ privacy policy.',
  path: '/legal/privacy',
})

const privacySupportHref = buildSupportMessageHref({
  category: 'account',
  subject: 'Privacy or data handling question',
  body: [
    'I have a privacy or data handling question.',
    'Account email:',
    'Question:',
  ].join('\n'),
  entityType: 'privacy',
})

export default function PrivacyPage() {
  return (
    <SiteShell active="/legal/privacy">
      <JsonLd id="privacy-breadcrumb-jsonld" data={buildPublicSectionBreadcrumbJsonLd('Privacy Policy', '/legal/privacy')} />
      <LegalPage title="Privacy Policy" effectiveDate="December 2, 2026">
        <p>
          TenAceIQ (&quot;TenAceIQ,&quot; &quot;we,&quot; &quot;our,&quot; or &quot;us&quot;) respects your privacy and is
          committed to protecting your information. This Privacy Policy explains what
          information we collect, how we use it, and what choices you have on our website
          and in the TenAceIQ iPhone and Android apps.
        </p>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>1. Information we collect</h2>
          <p>
            We may collect account information such as your name, email address, login
            credentials, and other information you provide when creating an account.
          </p>
          <p>
            We may also collect usage information such as pages visited, features used,
            browser/device information, approximate location derived from IP address,
            and platform interaction data.
          </p>
          <p>
            Tennis-related information may include player names, match records, team
            information, lineup details, availability inputs, team messages, league
            context, and similar platform data.
          </p>
          <h3 className="section-title" style={{ fontSize: '1.05rem' }}>Using the iPhone app</h3>
          {ACCOUNT_PRIVACY_SECTIONS.slice(0, 3).map(section => (
            <p key={section.title}>{section.body}</p>
          ))}
          <h3 className="section-title" style={{ fontSize: '1.05rem' }}>Using the Android app</h3>
          <p>
            The Android app uses secure device storage for your sign-in session.
            Your assessments, match results, scheduled practice, and shared check-ins
            help you and your coach follow your tennis progress. Private practice notes
            stay private unless you choose to share them.
          </p>
          <p>
            Optional Android coaching and practice alerts use a device token and
            installation identifier linked to your account. Firebase Cloud Messaging
            delivers these alerts with generic text and an account-bound destination.
            You can control alerts in the app and change notification permissions in
            Android Settings.
          </p>
          <p>
            If you choose Use my location to find courts, your device uses your location
            to sort the listed courts nearby. The court finder does not send your coordinates
            to TenAceIQ or share your live location with other players. Directions open in
            the map app you choose, under that provider&apos;s privacy practices.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>2. How we use information</h2>
          <p>We use information to operate, maintain, and improve TenAceIQ, including to:</p>
          <p>Provide ratings, matchup analysis, lineup tools, messages, and member features.</p>
          <p>Personalize user experience and improve platform performance.</p>
          <p>Maintain platform security, prevent abuse, and investigate suspicious activity.</p>
          <p>Communicate with you about your account, updates, support, and service-related notices.</p>
          <p>
            Support monetization and advertising operations where enabled, including ad delivery,
            frequency management, fraud prevention, performance measurement, and related reporting.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>3. Data sources</h2>
          <p>
            Information on TenAceIQ may come from user-submitted data, reviewed Data Assist
            uploads, publicly available data, administrator-reviewed corrections, and third-party
            data sources where permitted.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>4. Sharing of information</h2>
          <p>We do not sell your personal information.</p>
          <p>
            We may share information with infrastructure and service providers that help us
            operate TenAceIQ, such as hosting, authentication, analytics, database, and
            communications providers.
          </p>
          <p>
            These services include Supabase for accounts, database and file services;
            Vercel for hosting; Resend for account emails; Apple for iPhone notification
            delivery and iPhone purchases; Google Play for Android purchases; Firebase
            Cloud Messaging for Android notification delivery; and Stripe for existing web billing. They process
            information needed to provide those services.
          </p>
          <p>{APPLE_PURCHASE_PRIVACY_SUMMARY}</p>
          <p>{GOOGLE_PURCHASE_PRIVACY_SUMMARY}</p>
          <p>
            We may also disclose information if required by law, to protect our rights, or to
            respond to valid legal requests.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>5. Cookies and tracking</h2>
          <p>
            We may use cookies and similar technologies to maintain sessions, remember
            preferences, analyze usage, and improve reliability and performance.
          </p>
          <p>
            If advertising is enabled on parts of the site, third-party advertising providers may
            also use cookies, similar technologies, or request metadata to support ad serving and
            measurement.
          </p>
          <p>
            Third-party vendors, including Google, may use cookies to serve ads based on your
            previous visits to TenAceIQ or other websites. Google and its partners may use
            advertising cookies to personalize ads using those visits.
          </p>
          <p>
            You can manage personalized advertising in <a href="https://myadcenter.google.com/">Google My Ad Center</a>.
            You can also visit <a href="https://www.aboutads.info/choices/">AdChoices</a> to
            opt out of personalized advertising from participating third-party vendors.
            Learn <a href="https://policies.google.com/technologies/partner-sites">how Google uses information from sites that use its services</a>.
            See our <Link href="/legal/cookies">Cookie Policy</Link> for more about cookies and your choices.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>6. Data retention</h2>
          <p>
            We retain data for as long as reasonably necessary to provide the service,
            support legitimate business purposes, comply with legal obligations, resolve
            disputes, and enforce agreements.
          </p>
          <p>{ACCOUNT_BACKUP_RETENTION}</p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>7. Your rights</h2>
          <p>
            Depending on where you live, you may have rights to access, correct, delete,
            or restrict certain personal information. To make a request, contact us through
            the contact information provided on the site.
          </p>
          <h3 id="account-deletion" className="section-title" style={{ fontSize: '1.05rem' }}>Delete your TenAceIQ account</h3>
          <p>{ACCOUNT_DELETION_SUMMARY}</p>
          {ACCOUNT_DELETION_DETAILS.map(text => <p key={text}>{text}</p>)}
          <p>
            Cancel any Google Play subscription separately in your Google Play
            subscription settings. Deleting your TenAceIQ account does not cancel
            that store subscription or request a refund.
          </p>
          <p>
            You can also <a href={privacySupportEmailHref}>request account deletion without the app</a>.
            Contact us from your sign-in email address, or tell us which account you
            want deleted. We verify account ownership before processing a deletion
            request. Do not send your password or payment details.
          </p>
          <p>
            Club owners must transfer ownership before deletion, and the last platform
            administrator must add another administrator first. If you cannot access
            your account or need help with a privacy request, contact{' '}
            <a href={privacySupportEmailHref}>{CONTACT_EMAILS.support}</a>.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>8. Security</h2>
          <p>
            We use reasonable administrative, technical, and organizational safeguards to
            protect information. No method of transmission or storage is completely secure,
            and we cannot guarantee absolute security.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>9. Children&apos;s privacy</h2>
          <p>
            TenAceIQ is not directed to children under 13, and we do not knowingly collect
            personal information from children under 13 without appropriate authorization.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>10. Changes to this policy</h2>
          <p>
            We may update this Privacy Policy from time to time. Updated versions become
            effective when posted on this page.
          </p>
        </div>

        <div>
          <h2 className="section-title" style={{ fontSize: '1.2rem' }}>11. Contact</h2>
          <p>
            For privacy or data handling questions, open a <Link href={privacySupportHref}>TenAceIQ support thread</Link>.
            {' '}You can also email <a href={privacySupportEmailHref}>{CONTACT_EMAILS.support}</a> without signing in.
          </p>
        </div>
      </LegalPage>
    </SiteShell>
  )
}
