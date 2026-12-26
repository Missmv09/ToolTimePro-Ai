'use client';

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import LanguageSwitcher from '@/components/LanguageSwitcher'

export default function PrivacyPolicyPage() {
  const t = useTranslations('legal.privacy');

  return (
    <div className="min-h-screen bg-[#fafafa]">
      {/* Header */}
      <div className="bg-[#0A0C11] text-white py-8">
        <div className="max-w-[900px] mx-auto px-6">
          <div className="flex items-center justify-between">
            <Link href="/" className="text-[#1FE3C4] font-bold text-lg hover:underline">
              &larr; {t('backLink')}
            </Link>
            <LanguageSwitcher />
          </div>
          <h1 className="text-3xl font-extrabold mt-4 drop-shadow-lg text-white">{t('title')}</h1>
          <p className="text-white/90 mt-2">{t('lastUpdated')}</p>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-[900px] mx-auto px-6 py-12">
        <div className="bg-white rounded-xl p-8 shadow-sm space-y-8 text-[#0A0C11] leading-relaxed">

          <section>
            <h2 className="text-xl font-bold mb-3">1. Introduction</h2>
            <p>
              Task Iguana is a customer-facing brand operated by Minty Pink LLC. Task Iguana
              (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) operates the taskiguana.com website and the Task Iguana
              platform. This Privacy Policy explains how we collect, use, disclose, and
              safeguard your information when you use our services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">2. Information We Collect</h2>
            <p className="mb-2">We collect information that you provide directly to us, including:</p>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Account Information:</strong> Name, email address, phone number, company name, and password when you create an account.</li>
              <li><strong>Customer Data:</strong> Names, email addresses, phone numbers, and service addresses of your customers that you enter into the platform.</li>
              <li><strong>Business Data:</strong> Quotes, invoices, job details, scheduling information, and other business records you create.</li>
              <li><strong>Payment Information:</strong> Billing details processed through our third-party payment providers.</li>
              <li><strong>Communications:</strong> Messages sent through our platform, including SMS and email notifications.</li>
              <li>
                <strong>Website Forms:</strong> If you contact us, ask for a demo, or ask for the results of a free tool on
                taskiguana.com, we collect what you enter, such as your name, email address, phone number (if you give one),
                company name, and trade. We also record the page you used, your language, and how you reached our site,
                such as the site or ad that linked to us.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">3. How We Use Your Information</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li>To provide, maintain, and improve our services.</li>
              <li>To send transactional notifications such as quote confirmations, invoice reminders, appointment reminders, and job updates via email and SMS.</li>
              <li>To process payments and maintain billing records.</li>
              <li>To provide customer support and respond to inquiries.</li>
              <li>To reply to you when you leave your details in a form on our website, and to see which pages and ads bring people to us.</li>
              <li>To email you occasional tips on running a field service business, only if you tick the box that asks for them. You can unsubscribe at any time.</li>
              <li>To detect and prevent fraud or security issues.</li>
              <li>To comply with legal obligations.</li>
            </ul>
          </section>

          <section id="sms">
            <h2 className="text-xl font-bold mb-3">4. SMS/Text Messaging</h2>
            <p className="mb-2">
              We use SMS messaging to send service-related notifications to customers on behalf of businesses
              using our platform, and to send security-related messages (such as two-factor authentication
              verification codes) to Task Iguana account holders. These messages may include:
            </p>
            <ul className="list-disc pl-6 space-y-1">
              <li>Two-factor authentication (2FA) one-time verification codes sent to account holders when logging in from an unrecognized device.</li>
              <li>Quote and invoice notifications with links to view documents.</li>
              <li>Appointment confirmations and reminders.</li>
              <li>Job completion notifications and review requests.</li>
              <li>Schedule updates such as running late notifications.</li>
            </ul>
            <p className="mt-3">
              <strong>Consent:</strong> SMS messages are only sent to recipients who have explicitly opted in.
              Customers opt in to service notifications through the booking form&apos;s SMS consent checkbox
              presented by the business. Account holders opt in to 2FA verification SMS by enabling two-factor
              authentication in their account settings and checking the SMS consent box on the 2FA setup form.
              No SMS messages are sent without prior, affirmative consent.
            </p>
            <p className="mt-2">
              <strong>Opt-out:</strong> Recipients can opt out at any time by replying STOP to any message.
              Reply HELP for assistance. Message and data rates may apply. Message frequency varies based on
              service activity (typically 1&ndash;5 messages per appointment) or, for 2FA, based on login activity
              from new devices.
            </p>
            <p className="mt-2">
              <strong>No mobile information will be shared with third parties or affiliates for marketing or
              promotional purposes.</strong> All categories of personal information described in this policy
              exclude text messaging originator opt-in data and consent; this information will not be shared
              with any third parties. Phone numbers and SMS content are used solely to deliver the messages
              you have consented to receive.
            </p>
            <p className="mt-2">
              For complete details about our SMS program, supported carriers, and the opt-in CTA, see our{' '}
              <Link href="/sms" className="text-[#1FE3C4] hover:underline">SMS Terms &amp; Conditions</Link>.
            </p>
          </section>

          <section id="2fa-sms">
            <h2 className="text-xl font-bold mb-3">4a. Two-Factor Authentication (2FA) SMS Program</h2>
            <p className="mb-2">
              Task Iguana offers an optional two-factor authentication (2FA) feature that sends one-time
              verification codes via SMS to confirm your identity when logging in from an unrecognized device.
            </p>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Program name:</strong> Task Iguana Two-Factor Authentication.</li>
              <li><strong>Who receives messages:</strong> Only Task Iguana account holders who have actively enabled 2FA in their account settings and provided a phone number.</li>
              <li><strong>How users opt in:</strong> Account holders go to <em>Dashboard &rarr; Settings &rarr; Two-Factor Authentication</em>, enter their phone number, check the SMS consent box (&ldquo;I agree to receive SMS text messages containing verification codes for two-factor authentication...&rdquo;), and click <em>Enable 2FA</em>.</li>
              <li><strong>Message content:</strong> A 6-digit verification code that expires in 10 minutes, plus standard compliance language (&ldquo;Reply STOP to opt out, HELP for help. Msg&amp;Data rates may apply.&rdquo;).</li>
              <li><strong>Message frequency:</strong> Only sent on login attempts from unrecognized devices (typically 0&ndash;3 per month per user).</li>
              <li><strong>Opt out:</strong> Reply <strong>STOP</strong> to any 2FA SMS, or disable 2FA at any time from your account settings to stop receiving these messages.</li>
            </ul>
            <p className="mt-2">
              2FA SMS data (phone numbers, verification codes, opt-in consent records) is used exclusively to
              deliver the verification code to the account holder. <strong>This data is never sold, shared, or
              disclosed to third parties or affiliates for marketing, promotional, or advertising purposes.</strong>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">5. Google Calendar Integration</h2>
            <p className="mb-2">
              Task Iguana offers an optional integration with Google Calendar. When you choose to connect
              your Google Calendar, the following applies:
            </p>

            <h3 className="font-bold mt-4 mb-2">Data We Access</h3>
            <p className="mb-2">
              We request access to the <code className="bg-gray-100 px-1 rounded text-sm">calendar.events</code> scope,
              which allows us to create, read, update, and delete events on your Google Calendar. We use this access
              solely to sync your Task Iguana jobs and appointments to your Google Calendar.
            </p>

            <h3 className="font-bold mt-4 mb-2">How We Use Google Calendar Data</h3>
            <ul className="list-disc pl-6 space-y-1">
              <li>To create calendar events for your scheduled jobs and appointments.</li>
              <li>To update existing calendar events when job details change (e.g., time, location, description).</li>
              <li>To remove calendar events when jobs are cancelled or deleted.</li>
            </ul>
            <p className="mt-2">
              We <strong>do not</strong> read, store, or process any pre-existing events on your Google Calendar.
              We only interact with events that Task Iguana has created.
            </p>

            <h3 className="font-bold mt-4 mb-2">Data Storage &amp; Security</h3>
            <p>
              Your Google OAuth tokens (access token and refresh token) are stored securely in our database
              with encryption at rest. Tokens are used only to maintain your calendar sync connection and are
              never shared with third parties.
            </p>

            <h3 className="font-bold mt-4 mb-2">No Selling or Sharing of Google Data</h3>
            <p>
              We <strong>do not sell, lease, or share</strong> your Google Calendar data or Google user data
              with any third party for advertising, analytics, or any other purpose. Google Calendar data is
              used exclusively to provide the calendar sync feature within Task Iguana.
            </p>

            <h3 className="font-bold mt-4 mb-2">Limited Use Disclosure</h3>
            <p>
              Task Iguana&apos;s use and transfer of information received from Google APIs adheres to the{' '}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" className="text-[#1FE3C4] hover:underline" target="_blank" rel="noopener noreferrer">
                Google API Services User Data Policy
              </a>, including the Limited Use requirements. We do not use Google user data for serving
              advertisements, do not transfer it to others except as necessary to provide or improve the
              calendar sync feature (or as required by law), do not allow humans to read the data unless we
              have your affirmative consent, it is necessary for security purposes (such as investigating
              abuse), or it is required by law, and we do not use the data for any purpose other than
              providing the Google Calendar integration you have requested.
            </p>

            <h3 className="font-bold mt-4 mb-2">Revoking Access</h3>
            <p>
              You can disconnect Google Calendar at any time from your Task Iguana Settings page. When you
              disconnect, we revoke your OAuth tokens with Google and delete all stored tokens from our database.
              You can also revoke access directly from your{' '}
              <a href="https://myaccount.google.com/permissions" className="text-[#1FE3C4] hover:underline" target="_blank" rel="noopener noreferrer">
                Google Account permissions page
              </a>.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">6. Data Sharing</h2>
            <p className="mb-2">We do not sell your personal information. We may share information with:</p>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Service Providers:</strong> Third-party services that help us operate our platform (e.g., Twilio for SMS, Resend for email, Supabase for data storage, Stripe for payments).</li>
              <li><strong>Business Partners:</strong> When you use integrations like QuickBooks or Google Calendar, data is shared as needed for the integration to function.</li>
              <li><strong>Legal Requirements:</strong> When required by law, subpoena, or to protect our rights.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">7. Data Security</h2>
            <p>
              We implement industry-standard security measures to protect your data, including encryption in
              transit (TLS/SSL), secure data storage, access controls, and regular security reviews.
              However, no method of transmission over the Internet is 100% secure.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">8. Data Retention</h2>
            <p>
              We retain your data for as long as your account is active or as needed to provide services.
              You may request deletion of your account and associated data by contacting us.
              Some data may be retained as required by law.
            </p>
            <p className="mt-2">
              If you leave your details in a form on our website and don&apos;t open an account, we keep them for as long
              as we need them to answer you and stay in touch about Task Iguana. Email support@taskiguana.com and we will
              delete them.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">9. Your Rights</h2>
            <p className="mb-2">Depending on your location, you may have the right to:</p>
            <ul className="list-disc pl-6 space-y-1">
              <li>Access the personal data we hold about you.</li>
              <li>Request correction of inaccurate data.</li>
              <li>Request deletion of your data.</li>
              <li>Opt out of certain data processing activities.</li>
              <li>Receive a copy of your data in a portable format.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">10. California Privacy Rights (CCPA/CPRA)</h2>
            <p className="mb-3">
              If you are a California resident, you have the following rights under the California Consumer
              Privacy Act (CCPA) and the California Privacy Rights Act (CPRA):
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Know</h3>
            <p>
              You have the right to request that we disclose the categories and specific pieces of personal
              information we have collected about you, the categories of sources from which it was collected,
              the business purpose for collecting it, and the categories of third parties with whom we share it.
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Delete</h3>
            <p>
              You have the right to request deletion of personal information we have collected from you,
              subject to certain exceptions (e.g., legal compliance, completing transactions).
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Correct</h3>
            <p>
              You have the right to request that we correct inaccurate personal information we maintain about you.
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Opt Out of Sale/Sharing</h3>
            <p>
              <strong>We do not sell or share your personal information</strong> as defined by the CCPA/CPRA.
              We do not use your data for cross-context behavioral advertising.
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Limit Use of Sensitive Personal Information</h3>
            <p>
              We only use sensitive personal information (such as phone numbers and email addresses) for the
              purposes of providing our services. We do not use sensitive personal information for purposes
              beyond what is necessary to perform the services you request.
            </p>

            <h3 className="font-bold mt-4 mb-2">Right to Non-Discrimination</h3>
            <p>
              We will not discriminate against you for exercising any of your CCPA/CPRA rights. We will not
              deny you services, charge you different prices, or provide a different quality of service.
            </p>

            <h3 className="font-bold mt-4 mb-2">Categories of Personal Information Collected</h3>
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-sm border border-gray-200 rounded">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left p-3 border-b font-bold">Category</th>
                    <th className="text-left p-3 border-b font-bold">Examples</th>
                    <th className="text-left p-3 border-b font-bold">Business Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b">
                    <td className="p-3">Identifiers</td>
                    <td className="p-3">Name, email, phone number, account ID</td>
                    <td className="p-3">Account creation, service delivery, communications</td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-3">Commercial Information</td>
                    <td className="p-3">Quotes, invoices, transaction history, service records</td>
                    <td className="p-3">Providing business management services</td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-3">Internet/Electronic Activity</td>
                    <td className="p-3">Login history, feature usage, device information, pages visited, and the site or ad that led to us</td>
                    <td className="p-3">Security, service improvement, troubleshooting, measuring our marketing</td>
                  </tr>
                  <tr className="border-b">
                    <td className="p-3">Geolocation Data</td>
                    <td className="p-3">Worker GPS clock-in location (with consent)</td>
                    <td className="p-3">Job verification, dispatch, route optimization</td>
                  </tr>
                  <tr>
                    <td className="p-3">Professional Information</td>
                    <td className="p-3">Business name, trade, license numbers, service types</td>
                    <td className="p-3">Account setup, compliance features, replying to website inquiries</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 className="font-bold mt-4 mb-2">How to Exercise Your Rights</h3>
            <p>
              To submit a request, email us at <strong>support@taskiguana.com</strong> with the subject line
              &quot;California Privacy Request.&quot; We will verify your identity before processing your request
              and respond within 45 days as required by law. You may also designate an authorized agent to
              make a request on your behalf.
            </p>

            <h3 className="font-bold mt-4 mb-2">Retention</h3>
            <p>
              We retain personal information for as long as reasonably necessary to fulfill the purposes
              for which it was collected, comply with legal obligations, resolve disputes, and enforce
              our agreements.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">11. Do Not Track Signals</h2>
            <p>
              Our platform does not currently respond to &quot;Do Not Track&quot; browser signals. However,
              we do not engage in cross-site tracking of our users.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">12. Children&apos;s Privacy</h2>
            <p>
              Our services are not directed to individuals under 18. We do not knowingly collect personal
              information from children.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">13. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify you of any material changes
              by posting the new policy on this page and updating the &quot;Last updated&quot; date.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold mb-3">14. Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy or wish to exercise your data rights,
              please contact us at:
            </p>
            <p className="mt-2">
              <strong>Email:</strong> support@taskiguana.com<br />
              <strong>Website:</strong> <a href="https://taskiguana.com" className="text-[#1FE3C4] hover:underline">taskiguana.com</a>
            </p>
          </section>

        </div>
      </div>
    </div>
  )
}
