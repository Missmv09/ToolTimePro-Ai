import { Resend } from 'resend';
import type { ToolResultEmail } from './growth-tool-results';
import { digestHeadline, type WeeklyDigest } from './jenny-digest';
import type { CrewDigest } from './crew-insights';

let resend: Resend | null = null;

function getResend() {
  if (!resend) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY is not configured');
    }
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

// Default to the verified root domain. Once send.taskiguana.com is added
// and verified in Resend, set EMAIL_FROM=Task Iguana <no-reply@send.taskiguana.com>
const DEFAULT_FROM_EMAIL = 'Task Iguana <no-reply@taskiguana.com>';

// Every transactional email (invoices, quotes, password resets, confirmations,
// team invites) shares this single `from`. A malformed EMAIL_FROM env value —
// e.g. wrapping quotes pasted into the env var, a smart quote/em-dash, or a
// bare display name with no address — makes Resend reject EVERY send with
// "Invalid `from` field". Validate it and fall back to the known-good default
// so one bad env value can't take down all email.
function resolveFromEmail(): string {
  const raw = process.env.EMAIL_FROM?.trim();
  if (!raw) return DEFAULT_FROM_EMAIL;

  // Strip a single pair of wrapping quotes accidentally included in the value.
  const value = raw.replace(/^(['"])([\s\S]*)\1$/, '$2').trim();

  // Accept either `email@example.com` or `Display Name <email@example.com>`.
  const bareEmail = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
  const namedEmail = /^.+\s+<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/;
  if (bareEmail.test(value) || namedEmail.test(value)) return value;

  console.error(
    `[email] EMAIL_FROM is not a valid address ("${raw}"); ` +
      `falling back to ${DEFAULT_FROM_EMAIL}. Expected "email@example.com" ` +
      'or "Name <email@example.com>" with no wrapping quotes.'
  );
  return DEFAULT_FROM_EMAIL;
}

const FROM_EMAIL = resolveFromEmail();
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://taskiguana.com';

function formatPlanName(plan: string): string {
  return plan
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Shared branded email wrapper
function emailLayout(content: string): string {
  return `
    <div style="background-color: #f3f4f6; padding: 40px 0;">
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); padding: 32px 40px; text-align: center;">
          <table cellpadding="0" cellspacing="0" border="0" align="center"><tr>
            <td style="vertical-align: middle;"><img src="${BASE_URL}/logo-horizontal-white-08182026.png" alt="Task Iguana" width="200" style="display: block; height: auto;" /></td>
          </tr></table>
        </div>
        <!-- Body -->
        <div style="padding: 40px;">
          ${content}
        </div>
        <!-- Footer -->
        <div style="background: #f9fafb; padding: 24px 40px; border-top: 1px solid #e5e7eb; text-align: center;">
          <p style="margin: 0 0 8px 0; color: #9ca3af; font-size: 13px;">
            Questions? Email us at
            <a href="mailto:support@taskiguana.com" style="color: #2E9BFF; text-decoration: none;">support@taskiguana.com</a>
          </p>
          <p style="margin: 0; color: #d1d5db; font-size: 12px;">
            Task Iguana &middot; Job management for field service teams
          </p>
        </div>
      </div>
    </div>
  `;
}

function ctaButton(text: string, href: string, color: string = '#2E9BFF'): string {
  return `
    <div style="text-align: center; margin: 32px 0;">
      <a href="${href}"
         style="background: ${color}; color: #ffffff; padding: 14px 36px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 16px; display: inline-block;">
        ${text}
      </a>
    </div>
  `;
}

// ============================================
// Signup Confirmation Email (branded replacement for Supabase default)
// ============================================

export async function sendSignupConfirmationEmail({
  to,
  name,
  companyName,
  confirmationUrl,
}: {
  to: string;
  name: string;
  companyName: string;
  confirmationUrl: string;
}) {
  const firstName = name.split(' ')[0] || 'there';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `${firstName}, confirm your email to start your free Task Iguana trial`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Welcome to Task Iguana, ${firstName}!</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        Your account for <strong>${companyName}</strong> has been created. You're one click away from simplifying how you run your business.
      </p>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Click the button below to verify your email and set your password. Your <strong>14-day free Pro trial</strong> starts immediately &mdash; no credit card required, cancel anytime.
      </p>

      ${ctaButton('Verify Email & Get Started', confirmationUrl, '#3b82f6')}

      <div style="background: #eff6ff; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0 0 8px 0; color: #1e40af; font-weight: 600; font-size: 15px;">Your Pro trial includes everything:</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top; width: 50%;">&#10003; Job scheduling &amp; dispatch</td>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top; width: 50%;">&#10003; Professional quotes &amp; invoices</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; Worker app with GPS clock-in</td>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; Time tracking &amp; timesheets</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; CA labor compliance tools</td>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; SMS &amp; review automation</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; Customer management (CRM)</td>
            <td style="padding: 6px 0; color: #374151; font-size: 14px; vertical-align: top;">&#10003; Up to 15 team members</td>
          </tr>
        </table>
      </div>

      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0 0 12px 0; color: #111827; font-weight: 600; font-size: 15px;">What happens next?</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 8px 0;">
              <table cellpadding="0" cellspacing="0" border="0"><tr>
                <td style="width: 28px; height: 28px; background: #dbeafe; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 13px;">1</td>
                <td style="padding-left: 12px; color: #374151; font-size: 14px;"><strong>Verify your email</strong> &mdash; click the button above</td>
              </tr></table>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0;">
              <table cellpadding="0" cellspacing="0" border="0"><tr>
                <td style="width: 28px; height: 28px; background: #dbeafe; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 13px;">2</td>
                <td style="padding-left: 12px; color: #374151; font-size: 14px;"><strong>Set your password</strong> &mdash; choose a secure password for your account</td>
              </tr></table>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0;">
              <table cellpadding="0" cellspacing="0" border="0"><tr>
                <td style="width: 28px; height: 28px; background: #dbeafe; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 13px;">3</td>
                <td style="padding-left: 12px; color: #374151; font-size: 14px;"><strong>Set up your company</strong> &mdash; add your services, rates &amp; team in ~10 minutes</td>
              </tr></table>
            </td>
          </tr>
        </table>
      </div>

      <div style="background: #fefce8; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #eab308;">
        <p style="margin: 0; color: #854d0e; font-size: 14px;">
          <strong>Questions?</strong> Reply to this email or reach us at <a href="mailto:support@taskiguana.com" style="color: #854d0e;">support@taskiguana.com</a> &mdash; we're here to help you get set up.
        </p>
      </div>

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${confirmationUrl}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${confirmationUrl}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Password Reset Email (branded replacement for Supabase default)
// ============================================

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: {
  to: string;
  name: string;
  resetUrl: string;
}) {
  const firstName = name.split(' ')[0] || 'there';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Reset your Task Iguana password',
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Hi ${firstName},</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        We received a request to reset your password. Click the button below to choose a new one.
      </p>

      ${ctaButton('Reset Password', resetUrl, '#3b82f6')}

      <div style="background: #fefce8; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #eab308;">
        <p style="margin: 0; color: #854d0e; font-size: 14px;">
          If you didn't request this, you can safely ignore this email. Your password won't change.
        </p>
      </div>

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${resetUrl}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${resetUrl}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Immediate Welcome Email (sent right after email verification + password set)
// ============================================

export async function sendImmediateWelcomeEmail({
  to,
  name,
  companyName,
}: {
  to: string;
  name: string;
  companyName: string;
}) {
  const firstName = name.split(' ')[0] || 'there';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `You're in! Here's how to set up ${companyName} on Task Iguana`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">You're all set, ${firstName}!</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        Your email is verified and your <strong>14-day Pro trial</strong> for <strong>${companyName}</strong> is now active.
      </p>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Most teams are up and running within 10 minutes. Here's how:
      </p>

      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 24px 0;">
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f3f4f6;">
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="width: 32px; height: 32px; background: #eff6ff; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 14px;">1</td>
              <td style="padding-left: 12px; color: #374151; font-size: 15px;"><strong>Complete onboarding</strong> &mdash; add your company info &amp; logo</td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f3f4f6;">
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="width: 32px; height: 32px; background: #eff6ff; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 14px;">2</td>
              <td style="padding-left: 12px; color: #374151; font-size: 15px;"><strong>Add your services</strong> &mdash; define what you offer &amp; your rates</td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #f3f4f6;">
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="width: 32px; height: 32px; background: #eff6ff; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 14px;">3</td>
              <td style="padding-left: 12px; color: #374151; font-size: 15px;"><strong>Invite your crew</strong> &mdash; they'll get the worker app with GPS clock-in</td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="padding: 12px 16px;">
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="width: 32px; height: 32px; background: #eff6ff; border-radius: 50%; text-align: center; vertical-align: middle; color: #3b82f6; font-weight: 700; font-size: 14px;">4</td>
              <td style="padding-left: 12px; color: #374151; font-size: 15px;"><strong>Create your first job</strong> &mdash; schedule, assign &amp; track in one place</td>
            </tr></table>
          </td>
        </tr>
      </table>

      ${ctaButton('Go to Your Dashboard', `${BASE_URL}/dashboard`)}

      <div style="background: #fefce8; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #eab308;">
        <p style="margin: 0; color: #854d0e; font-size: 14px;">
          <strong>Pro tip:</strong> Create a quote for a recent customer &mdash; most owners say it's the feature that sold them on Task Iguana.
        </p>
      </div>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Subscription Welcome Email (after Stripe payment)
// ============================================

// ============================================
// Subscription Welcome Email (after Stripe payment)
// ============================================

export async function sendCheckoutWelcomeWithLoginLink({
  to,
  name,
  plan,
  loginUrl,
}: {
  to: string;
  name: string;
  plan: string;
  loginUrl: string;
}) {
  const planName = formatPlanName(plan);
  const firstName = name?.split(' ')[0] || 'there';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Your Task Iguana account is ready — log in',
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Welcome, ${firstName}!</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Thanks for subscribing to <strong>${planName}</strong>. We've created your account &mdash;
        click the button below to log in. No password needed for this first login.
      </p>

      ${ctaButton('Log in to Task Iguana', loginUrl)}

      <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin-top: 24px;">
        Once you're in, you'll set up your password, finish your company profile, and
        invite your team. The whole onboarding takes about 5 minutes.
      </p>

      <p style="color: #9ca3af; font-size: 13px; margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
        For your security, this login link expires in 1 hour. If it's expired by the time
        you click it, just go to ${BASE_URL}/auth/login and request a new one.
      </p>
    `),
  });

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`);
  }

  return data;
}

export async function sendWelcomeEmail({
  to,
  plan,
  billing,
}: {
  to: string;
  plan: string;
  billing: string;
}) {
  const planName = formatPlanName(plan);
  const billingLabel = billing === 'annual' ? 'Annual' : 'Monthly';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Welcome to Task Iguana! Your subscription is active',
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Welcome aboard!</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Your subscription is now active. Here's your order summary:
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="margin: 4px 0; color: #374151;"><strong>Plan:</strong> ${planName}</p>
        <p style="margin: 4px 0; color: #374151;"><strong>Billing:</strong> ${billingLabel}</p>
      </div>

      <h3 style="color: #111827;">Get started in 4 easy steps:</h3>
      <ol style="color: #4b5563; font-size: 15px; line-height: 1.8;">
        <li>Log in to your dashboard</li>
        <li>Complete your company profile</li>
        <li>Add your services and pricing</li>
        <li>Invite your team to the worker app</li>
      </ol>

      ${ctaButton('Go to Dashboard', `${BASE_URL}/dashboard`)}
    `),
  });

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`);
  }

  return data;
}

// ============================================
// Trial Lifecycle Emails
// ============================================

export async function sendTrialWelcomeEmail({ to, name }: { to: string; name: string }) {
  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Welcome to Task Iguana - Your 14-day Pro trial has started!',
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Welcome, ${name}!</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Your <strong>14-day free trial</strong> of the <strong>Pro plan</strong> is now active.
        You have full access to all features &mdash; no credit card required.
      </p>

      <div style="background: #eff6ff; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0; color: #1e40af; font-weight: 600;">What's included in Pro:</p>
        <ul style="color: #374151; font-size: 14px; line-height: 1.8; margin: 8px 0 0 0; padding-left: 20px;">
          <li>Scheduling, quoting &amp; invoicing</li>
          <li>Worker app with GPS clock-in</li>
          <li>Time tracking &amp; CA compliance</li>
          <li>SMS &amp; review automation</li>
          <li>Up to 15 team members</li>
        </ul>
      </div>

      <h3 style="color: #111827;">Get started now:</h3>
      <ol style="color: #4b5563; font-size: 15px; line-height: 1.8;">
        <li>Complete your company profile</li>
        <li>Add your services and pricing</li>
        <li>Invite your team</li>
      </ol>

      ${ctaButton('Go to Dashboard', `${BASE_URL}/dashboard`, '#3b82f6')}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

export async function sendTrialReminderEmail({
  to,
  name,
  daysLeft,
}: {
  to: string;
  name: string;
  daysLeft: number;
}) {
  const isUrgent = daysLeft <= 3;
  const subject = isUrgent
    ? `Your Task Iguana trial ends in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}!`
    : `${daysLeft} days left in your Task Iguana trial`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Hi ${name},</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        You have <strong>${daysLeft} day${daysLeft !== 1 ? 's' : ''}</strong> left in your free Pro trial.
        ${isUrgent ? 'Subscribe now to keep all your data and avoid any interruption.' : 'Make sure you\'re getting the most out of Task Iguana!'}
      </p>

      ${isUrgent ? `
      <div style="background: #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #f59e0b;">
        <p style="margin: 0; color: #92400e; font-weight: 600;">Don't lose your data</p>
        <p style="margin: 8px 0 0 0; color: #92400e; font-size: 14px;">
          Your customers, jobs, quotes, and team data are safe. Subscribe to any plan to keep full access.
        </p>
      </div>
      ` : `
      <div style="background: #f0fdf4; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #22c55e;">
        <p style="margin: 0; color: #166534; font-weight: 600;">Quick tip</p>
        <p style="margin: 8px 0 0 0; color: #166534; font-size: 14px;">
          Have you tried creating a quote or scheduling a job? These features save hours every week.
        </p>
      </div>
      `}

      ${ctaButton(isUrgent ? 'Subscribe Now' : 'View Plans', `${BASE_URL}/pricing`, isUrgent ? '#f59e0b' : '#3b82f6')}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

export async function sendTeamMemberWelcomeEmail({
  to,
  name,
  tempPassword,
  companyName,
  resetUrl,
}: {
  to: string;
  name: string;
  tempPassword: string;
  companyName?: string;
  resetUrl?: string;
}) {
  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `${companyName || 'Your team'} - Task Iguana Worker App Access`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Welcome to ${companyName ? `the ${companyName} team` : 'the team'}, ${name}!</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        ${companyName ? `<strong>${companyName}</strong> uses` : 'Your company uses'} <strong>Task Iguana</strong> to manage jobs, scheduling, and time tracking.
        You've been set up with access to the <strong>Worker App</strong> so you can view your assigned jobs, clock in/out, and stay connected with your team.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="margin: 0 0 4px 0; color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Your Login Credentials</p>
        <p style="margin: 4px 0; color: #374151;"><strong>Email:</strong> ${to}</p>
        <p style="margin: 4px 0; color: #374151;"><strong>Temporary Password:</strong> <code style="background: #e5e7eb; padding: 2px 8px; border-radius: 4px; font-size: 15px;">${tempPassword}</code></p>
      </div>

      ${ctaButton('Log In to the Worker App', `${BASE_URL}/auth/login`)}

      ${resetUrl ? `
      <div style="background: #eff6ff; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0 0 8px 0; color: #1e40af; font-weight: 600; font-size: 15px;">Prefer to set your own password?</p>
        <p style="margin: 0 0 12px 0; color: #374151; font-size: 14px;">
          Click the link below to choose your own password instead of using the temporary one above.
        </p>
        <a href="${resetUrl}" style="color: #3b82f6; font-weight: 600; font-size: 14px; text-decoration: none;">Set Your Own Password &rarr;</a>
      </div>
      ` : `
      <div style="background: #fef3c7; border-radius: 8px; padding: 16px; margin: 20px 0; border-left: 4px solid #f59e0b;">
        <p style="margin: 0; color: #92400e; font-weight: 600;">Important</p>
        <p style="margin: 8px 0 0 0; color: #92400e; font-size: 14px;">
          Please change your password after your first login. You can do this by visiting
          <a href="${BASE_URL}/auth/forgot-password" style="color: #92400e; font-weight: 600;">Forgot Password</a>
          on the login page.
        </p>
      </div>
      `}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Invoice Email (sent to customer with full context)
// ============================================

export async function sendInvoiceEmail({
  to,
  customerName,
  invoiceNumber,
  items,
  subtotal,
  taxRate,
  taxAmount,
  discountAmount,
  total,
  dueDate,
  notes,
  invoiceLink,
  companyName,
}: {
  to: string;
  customerName: string;
  invoiceNumber: string;
  // Line items come straight from invoice_items, which stores the row amount
  // as `total_price` (not `total`). Accept both, and never assume presence.
  items?: { description: string; quantity: number; unit_price: number; total?: number; total_price?: number }[];
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  discountAmount?: number;
  total: number;
  dueDate?: string;
  notes?: string;
  invoiceLink: string;
  companyName?: string;
}) {
  // Defensive: coerce to a number so a missing/undefined amount formats as
  // $0.00 instead of throwing (a formatting glitch must never abort the send).
  const formatCurrency = (amount?: number | null) =>
    `$${(Number(amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const formattedTotal = formatCurrency(total);
  const formattedDueDate = dueDate
    ? new Date(dueDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  // Build line items table if items are available
  let lineItemsHtml = '';
  if (items && items.length > 0) {
    const rows = items.map(item => {
      const lineTotal = item.total ?? item.total_price ?? (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
      return `
      <tr>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px;">${item.description}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: center;">${item.quantity}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(item.unit_price)}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(lineTotal)}</td>
      </tr>
    `;
    }).join('');

    lineItemsHtml = `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 24px 0; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #f9fafb;">
            <th style="padding: 10px 12px; text-align: left; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Description</th>
            <th style="padding: 10px 12px; text-align: center; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Qty</th>
            <th style="padding: 10px 12px; text-align: right; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Rate</th>
            <th style="padding: 10px 12px; text-align: right; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    `;
  }

  // Build totals breakdown
  let totalsHtml = '';
  if (subtotal !== undefined && subtotal !== total) {
    totalsHtml = `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 0 0 24px 0;">
        <tr>
          <td style="padding: 6px 0; color: #6b7280; font-size: 14px;">Subtotal</td>
          <td style="padding: 6px 0; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(subtotal)}</td>
        </tr>
        ${discountAmount && discountAmount > 0 ? `
        <tr>
          <td style="padding: 6px 0; color: #16a34a; font-size: 14px;">Discount</td>
          <td style="padding: 6px 0; color: #16a34a; font-size: 14px; text-align: right;">-${formatCurrency(discountAmount)}</td>
        </tr>` : ''}
        ${taxAmount && taxAmount > 0 ? `
        <tr>
          <td style="padding: 6px 0; color: #6b7280; font-size: 14px;">Tax${taxRate ? ` (${taxRate}%)` : ''}</td>
          <td style="padding: 6px 0; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(taxAmount)}</td>
        </tr>` : ''}
        <tr>
          <td style="padding: 10px 0 6px 0; color: #111827; font-size: 16px; font-weight: 700; border-top: 2px solid #e5e7eb;">Total Due</td>
          <td style="padding: 10px 0 6px 0; color: #111827; font-size: 16px; font-weight: 700; text-align: right; border-top: 2px solid #e5e7eb;">${formattedTotal}</td>
        </tr>
      </table>
    `;
  }

  const senderLabel = companyName || 'Task Iguana';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Invoice ${invoiceNumber} from ${senderLabel} - ${formattedTotal}${formattedDueDate ? ` due by ${formattedDueDate}` : ''}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Hi ${customerName},</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        ${senderLabel} has sent you an invoice.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; padding-bottom: 8px;" colspan="2">Invoice Summary</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Invoice:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${invoiceNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Amount:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right; font-weight: 700;">${formattedTotal}</td>
          </tr>
          ${formattedDueDate ? `
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Due Date:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${formattedDueDate}</td>
          </tr>` : ''}
          ${companyName ? `
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>From:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${companyName}</td>
          </tr>` : ''}
        </table>
      </div>

      ${lineItemsHtml}

      ${totalsHtml}

      ${notes ? `
      <div style="background: #eff6ff; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0 0 4px 0; color: #1e40af; font-weight: 600; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Notes</p>
        <p style="margin: 0; color: #374151; font-size: 14px; line-height: 1.6; white-space: pre-line;">${notes}</p>
      </div>` : ''}

      ${ctaButton('View & Pay Invoice', invoiceLink, '#3b82f6')}

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${invoiceLink}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${invoiceLink}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Quote Email (sent to customer with full context)
// ============================================

export async function sendQuoteEmail({
  to,
  customerName,
  quoteNumber,
  items,
  subtotal,
  taxRate,
  taxAmount,
  discountAmount,
  total,
  validUntil,
  notes,
  quoteLink,
  companyName,
}: {
  to: string;
  customerName: string;
  quoteNumber: string;
  items?: { description: string; quantity: number; unit_price: number; total: number }[];
  subtotal?: number;
  taxRate?: number;
  taxAmount?: number;
  discountAmount?: number;
  total: number;
  validUntil?: string;
  notes?: string;
  quoteLink: string;
  companyName?: string;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formattedValidUntil = validUntil
    ? new Date(validUntil).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  const formatCurrency = (amount: number) =>
    `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Build line items table if items are available
  let lineItemsHtml = '';
  if (items && items.length > 0) {
    const rows = items.map(item => `
      <tr>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px;">${item.description}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: center;">${item.quantity}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(item.unit_price)}</td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(item.total)}</td>
      </tr>
    `).join('');

    lineItemsHtml = `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 24px 0; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #f9fafb;">
            <th style="padding: 10px 12px; text-align: left; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Description</th>
            <th style="padding: 10px 12px; text-align: center; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Qty</th>
            <th style="padding: 10px 12px; text-align: right; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Rate</th>
            <th style="padding: 10px 12px; text-align: right; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    `;
  }

  // Build totals breakdown
  let totalsHtml = '';
  if (subtotal !== undefined && subtotal !== total) {
    totalsHtml = `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 0 0 24px 0;">
        <tr>
          <td style="padding: 6px 0; color: #6b7280; font-size: 14px;">Subtotal</td>
          <td style="padding: 6px 0; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(subtotal)}</td>
        </tr>
        ${discountAmount && discountAmount > 0 ? `
        <tr>
          <td style="padding: 6px 0; color: #16a34a; font-size: 14px;">Discount</td>
          <td style="padding: 6px 0; color: #16a34a; font-size: 14px; text-align: right;">-${formatCurrency(discountAmount)}</td>
        </tr>` : ''}
        ${taxAmount && taxAmount > 0 ? `
        <tr>
          <td style="padding: 6px 0; color: #6b7280; font-size: 14px;">Tax${taxRate ? ` (${taxRate}%)` : ''}</td>
          <td style="padding: 6px 0; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(taxAmount)}</td>
        </tr>` : ''}
        <tr>
          <td style="padding: 10px 0 6px 0; color: #111827; font-size: 16px; font-weight: 700; border-top: 2px solid #e5e7eb;">Total</td>
          <td style="padding: 10px 0 6px 0; color: #111827; font-size: 16px; font-weight: 700; text-align: right; border-top: 2px solid #e5e7eb;">${formattedTotal}</td>
        </tr>
      </table>
    `;
  }

  const senderLabel = companyName || 'Task Iguana';

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Quote ${quoteNumber} from ${senderLabel} - ${formattedTotal}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Hi ${customerName},</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        ${senderLabel} has sent you a quote for your review.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="color: #6b7280; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; padding-bottom: 8px;" colspan="2">Quote Summary</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Quote:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Amount:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right; font-weight: 700;">${formattedTotal}</td>
          </tr>
          ${formattedValidUntil ? `
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Valid Until:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${formattedValidUntil}</td>
          </tr>` : ''}
          ${companyName ? `
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>From:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${companyName}</td>
          </tr>` : ''}
        </table>
      </div>

      ${lineItemsHtml}

      ${totalsHtml}

      ${notes ? `
      <div style="background: #eff6ff; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0 0 4px 0; color: #1e40af; font-weight: 600; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Notes</p>
        <p style="margin: 0; color: #374151; font-size: 14px; line-height: 1.6; white-space: pre-line;">${notes}</p>
      </div>` : ''}

      ${ctaButton('View & Approve Quote', quoteLink, '#22c55e')}

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${quoteLink}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${quoteLink}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

export async function sendTrialExpiredEmail({ to, name }: { to: string; name: string }) {
  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: 'Your Task Iguana trial has ended',
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Hi ${name},</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Your 14-day free trial has ended. But don't worry &mdash; <strong>all your data is safe</strong>.
        Subscribe to any plan to pick up right where you left off.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="margin: 0 0 8px 0; color: #374151; font-weight: 600;">Plans start at just $49/month:</p>
        <ul style="color: #4b5563; font-size: 14px; line-height: 1.8; margin: 0; padding-left: 20px;">
          <li><strong>Starter</strong> - $49/mo (owner + 2 workers)</li>
          <li><strong>Pro</strong> - $79/mo (up to 15 workers)</li>
          <li><strong>Elite</strong> - $129/mo (unlimited workers)</li>
        </ul>
      </div>

      ${ctaButton('Choose a Plan', `${BASE_URL}/pricing`, '#3b82f6')}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Quote Scheduling Request Email (sent to owner/admin when customer wants to schedule)
// ============================================

export async function sendSchedulingRequestEmail({
  to,
  ownerName,
  quoteNumber,
  customerName,
  customerPhone,
  customerEmail,
  total,
  preferredContact,
  dashboardLink,
}: {
  to: string;
  ownerName: string;
  quoteNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  total: number;
  preferredContact: string;
  dashboardLink: string;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Action needed: ${customerName} approved Quote ${quoteNumber} and wants to schedule`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Time to Schedule!</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Hi ${ownerName}, great news &mdash; <strong>${customerName}</strong> has approved their quote and is ready to get the work scheduled.
      </p>

      <div style="background: #f0fdf4; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #22c55e;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Quote #</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Customer</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${customerName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0 4px 0; color: #6b7280; font-size: 14px; border-top: 1px solid #bbf7d0;">Total</td>
            <td style="padding: 8px 0 4px 0; color: #111827; font-size: 20px; font-weight: 700; text-align: right; border-top: 1px solid #bbf7d0;">${formattedTotal}</td>
          </tr>
        </table>
      </div>

      <div style="background: #eff6ff; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #3b82f6;">
        <p style="margin: 0 0 8px 0; color: #1e40af; font-weight: 600; font-size: 15px;">Customer Contact Info</p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          ${customerPhone ? `
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Phone</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; text-align: right;">
              <a href="tel:${customerPhone}" style="color: #3b82f6; text-decoration: none; font-weight: 600;">${customerPhone}</a>
            </td>
          </tr>` : ''}
          ${customerEmail ? `
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Email</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; text-align: right;">
              <a href="mailto:${customerEmail}" style="color: #3b82f6; text-decoration: none;">${customerEmail}</a>
            </td>
          </tr>` : ''}
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Preferred callback</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${preferredContact}</td>
          </tr>
        </table>
      </div>

      <div style="background: #fefce8; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #eab308;">
        <p style="margin: 0; color: #854d0e; font-size: 14px;">
          <strong>Next steps:</strong> Call the customer to discuss timing, then create a job from this quote in your dashboard.
        </p>
      </div>

      ${ctaButton('Go to Approved Quotes', dashboardLink, '#22c55e')}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Quote Reminder Email (follow-up on an unanswered quote)
// ============================================

export async function sendQuoteReminderEmail({
  to,
  customerName,
  quoteNumber,
  total,
  validUntil,
  quoteLink,
  companyName,
  companyPhone,
  reminderNumber = 1,
}: {
  to: string;
  customerName: string;
  quoteNumber: string;
  total: number;
  validUntil?: string;
  quoteLink: string;
  companyName?: string;
  companyPhone?: string;
  reminderNumber?: number;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const formattedValidUntil = validUntil
    ? new Date(`${validUntil}T00:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
  const from = companyName || 'Our team';
  const opener = reminderNumber > 1
    ? `We wanted to check in one more time about your quote from ${from}.`
    : `Just a friendly check-in on the quote ${from} sent you.`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Checking in on your ${formattedTotal} quote from ${from}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Hi ${customerName},</h2>
      <p style="color: #4b5563; font-size: 16px; line-height: 1.6; margin: 0 0 24px 0;">
        ${opener} It is ready whenever you are, and you can approve it right from your phone.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Quote #:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Total:</strong></td>
            <td style="padding: 4px 0; color: #111827; font-size: 16px; font-weight: 700; text-align: right;">${formattedTotal}</td>
          </tr>
          ${formattedValidUntil ? `
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;"><strong>Valid Until:</strong></td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${formattedValidUntil}</td>
          </tr>` : ''}
        </table>
      </div>

      ${ctaButton('View & Approve Quote', quoteLink, '#22c55e')}

      <p style="color: #4b5563; font-size: 15px; line-height: 1.6; margin: 24px 0 0 0;">
        Have questions or want to change something? Just reply to this email${companyPhone ? ` or call ${from} at ${companyPhone}` : ''}.
      </p>

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${quoteLink}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${quoteLink}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Quote Approval Request Email (sent to owner/admin)
// ============================================

export async function sendQuoteApprovalEmail({
  to,
  ownerName,
  quoteNumber,
  customerName,
  total,
  itemCount,
  submittedBy,
  dashboardLink,
}: {
  to: string;
  ownerName: string;
  quoteNumber: string;
  customerName: string;
  total: number;
  itemCount: number;
  submittedBy?: string;
  dashboardLink: string;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Quote ${quoteNumber} needs your approval - ${formattedTotal}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Quote Approval Needed</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Hi ${ownerName}, a quote is waiting for your review and approval before it gets sent to the customer.
      </p>

      <div style="background: #fff7ed; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #2E9BFF;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Quote #</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Customer</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${customerName}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Items</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; text-align: right;">${itemCount} line item${itemCount !== 1 ? 's' : ''}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0 4px 0; color: #6b7280; font-size: 14px; border-top: 1px solid #C6E2FF;">Total</td>
            <td style="padding: 8px 0 4px 0; color: #111827; font-size: 20px; font-weight: 700; text-align: right; border-top: 1px solid #C6E2FF;">${formattedTotal}</td>
          </tr>
          ${submittedBy ? `
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Submitted by</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; text-align: right;">${submittedBy}</td>
          </tr>
          ` : ''}
        </table>
      </div>

      ${ctaButton('Review & Approve', dashboardLink)}

      <p style="color: #9ca3af; font-size: 13px; text-align: center; margin-top: 24px;">
        You can approve, edit, or return this quote to draft from your dashboard.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// Quote Accepted Confirmation Email (sent to customer after they approve)
export async function sendQuoteAcceptedEmail({
  to,
  customerName,
  quoteNumber,
  total,
  companyName,
  companyPhone,
}: {
  to: string;
  customerName: string;
  quoteNumber: string;
  total: number;
  companyName: string;
  companyPhone?: string;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Quote ${quoteNumber} Confirmed - Thank you!`,
    html: emailLayout(`
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="font-size: 48px; margin-bottom: 8px;">&#10003;</div>
        <h2 style="color: #16a34a; margin: 0 0 8px 0; font-size: 24px;">Quote Accepted!</h2>
      </div>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Hi ${customerName}, thank you for accepting the quote! This email confirms your approval.
      </p>

      <div style="background: #f0fdf4; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #22c55e;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Quote #</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">From</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${companyName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0 4px 0; color: #6b7280; font-size: 14px; border-top: 1px solid #bbf7d0;">Total</td>
            <td style="padding: 8px 0 4px 0; color: #111827; font-size: 20px; font-weight: 700; text-align: right; border-top: 1px solid #bbf7d0;">${formattedTotal}</td>
          </tr>
        </table>
      </div>

      <p style="color: #4b5563; font-size: 15px; line-height: 1.6;">
        We'll be in touch shortly to schedule your service.${companyPhone ? ` If you have any questions, call us at <a href="tel:${companyPhone}" style="color: #3b82f6; font-weight: 600;">${companyPhone}</a>.` : ''}
      </p>

      <p style="color: #9ca3af; font-size: 13px; text-align: center; margin-top: 24px;">
        Please keep this email for your records.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Quote Cancellation / Decline Alert (sent to owner/admin)
// ============================================

export async function sendQuoteCancellationEmail({
  to,
  ownerName,
  quoteNumber,
  customerName,
  total,
  reason,
  dashboardLink,
}: {
  to: string;
  ownerName: string;
  quoteNumber: string;
  customerName: string;
  total: number;
  reason?: string;
  dashboardLink: string;
}) {
  const formattedTotal = `$${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Quote ${quoteNumber} was declined by ${customerName}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Quote Declined</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        Hi ${ownerName}, your customer has declined a quote. You may want to follow up with them.
      </p>

      <div style="background: #fef2f2; border-radius: 8px; padding: 20px; margin: 24px 0; border-left: 4px solid #ef4444;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Quote #</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${quoteNumber}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Customer</td>
            <td style="padding: 4px 0; color: #111827; font-size: 14px; font-weight: 600; text-align: right;">${customerName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0 4px 0; color: #6b7280; font-size: 14px; border-top: 1px solid #fecaca;">Total</td>
            <td style="padding: 8px 0 4px 0; color: #111827; font-size: 20px; font-weight: 700; text-align: right; border-top: 1px solid #fecaca;">${formattedTotal}</td>
          </tr>
          ${reason ? `
          <tr>
            <td style="padding: 4px 0; color: #6b7280; font-size: 14px;">Reason</td>
            <td style="padding: 4px 0; color: #dc2626; font-size: 14px; font-weight: 500; text-align: right;">${reason}</td>
          </tr>
          ` : ''}
        </table>
      </div>

      ${ctaButton('View Quote', dashboardLink, '#ef4444')}

      <p style="color: #9ca3af; font-size: 13px; text-align: center; margin-top: 24px;">
        Consider reaching out to the customer to discuss alternative options.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Customer Portal Magic Link Email
// ============================================

export async function sendPortalMagicLinkEmail({
  to,
  portalUrl,
  companyName,
}: {
  to: string;
  portalUrl: string;
  companyName: string;
}) {
  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `Your ${companyName} customer portal login link`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Your Portal Login Link</h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0;">
        You requested access to the <strong>${companyName}</strong> customer portal. Click the button below to log in.
      </p>

      ${ctaButton('Open Customer Portal', portalUrl)}

      <div style="background: #fefce8; border-radius: 8px; padding: 16px; margin: 24px 0; border-left: 4px solid #eab308;">
        <p style="margin: 0; color: #854d0e; font-size: 14px;">
          This link expires in 24 hours. If you didn't request this, you can safely ignore this email.
        </p>
      </div>

      <p style="color: #9ca3af; font-size: 13px; margin: 24px 0 0 0;">
        If the button doesn't work, paste this link into your browser:<br />
        <a href="${portalUrl}" style="color: #3b82f6; word-break: break-all; font-size: 12px;">${portalUrl}</a>
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send portal magic link email: ${error.message}`);
  return data;
}

// ============================================
// Free Tool Result Email
//
// Backs the "we'll email you this result" promise on the free tools. The
// content is assembled by buildToolResultEmail in growth-tool-results.ts; this
// only renders it into the shared branded layout.
//
// Transactional, not marketing: it is the thing the visitor explicitly asked
// for, so it carries no unsubscribe link. Anything sent because they ticked the
// consent box is a separate send with its own opt-out.
// ============================================

/** Escape values before interpolating — result data originates in the browser. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendToolResultEmail({
  to,
  content,
}: {
  to: string;
  content: ToolResultEmail;
}) {
  const rows = content.rows
    .map(
      (row, index) => `
        <tr>
          <td style="padding: 12px 16px; color: #4b5563; font-size: 15px; ${
            index > 0 ? 'border-top: 1px solid #e5e7eb;' : ''
          }">${escapeHtml(row.label)}</td>
          <td style="padding: 12px 16px; color: #111827; font-size: 15px; font-weight: 600; text-align: right; ${
            index > 0 ? 'border-top: 1px solid #e5e7eb;' : ''
          }">${escapeHtml(row.value)}</td>
        </tr>`
    )
    .join('');

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: content.subject,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">${escapeHtml(content.heading)}</h2>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6;">
        ${escapeHtml(content.intro)}
      </p>

      <table style="width: 100%; border-collapse: collapse; background: #f9fafb; border-radius: 8px; margin: 24px 0;">
        ${rows}
      </table>

      ${
        content.note
          ? `<p style="color: #9ca3af; font-size: 13px; line-height: 1.6; margin: 16px 0 0 0;">
               ${escapeHtml(content.note)}
             </p>`
          : ''
      }

      ${ctaButton(content.ctaText, `${BASE_URL}${content.ctaPath}`, '#3b82f6')}

      <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0 0;">
        Task Iguana handles final pay, worker classification, and break compliance
        automatically &mdash; so these numbers get calculated for you instead of
        looked up. <a href="${BASE_URL}/pricing" style="color: #2E9BFF;">See plans</a>.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Jenny Weekly Digest
// ============================================

/**
 * The receipt for Jenny's autonomous work.
 *
 * Jenny's background actions are real but invisible — nobody sees the overdue
 * invoice that got flagged or the cold lead that got a follow-up. This email
 * is the only place that work becomes legible, so it is deliberately concrete:
 * real action titles with real dates, not a summary the reader has to trust.
 *
 * Titles come from jenny_action_log and can contain customer names, so every
 * interpolated value is escaped.
 */
export async function sendJennyWeeklyDigestEmail({
  to,
  name,
  digest,
  crew,
}: {
  to: string;
  name: string;
  digest: WeeklyDigest;
  crew?: CrewDigest | null;
}) {
  const headline = digest.isEmpty && crew && !crew.isEmpty ? 'Your crew this week' : digestHeadline(digest);
  const crewSection = crew && !crew.isEmpty ? renderCrewDigest(crew) : '';

  const periodLabel = `${formatDigestDate(digest.periodStart)} – ${formatDigestDate(digest.periodEnd)}`;

  const sections = digest.categories
    .map((category) => {
      const itemRows = category.items
        .map(
          (item) => `
            <tr>
              <td style="padding: 8px 0; color: #4b5563; font-size: 14px; line-height: 1.5; border-bottom: 1px solid #f3f4f6;">
                ${escapeHtml(item.title)}
              </td>
              <td style="padding: 8px 0 8px 12px; color: #9ca3af; font-size: 13px; white-space: nowrap; text-align: right; border-bottom: 1px solid #f3f4f6;">
                ${formatDigestDate(item.date)}
              </td>
            </tr>`
        )
        .join('');

      // The count is the headline for the category; the titles below are a
      // sample. Say so when there are more, or the list reads as the total.
      const moreCount = category.count - category.items.length;
      const moreLine =
        moreCount > 0
          ? `<p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 13px;">
               + ${moreCount} more
             </p>`
          : '';

      const awaitingLine =
        category.awaiting > 0
          ? `<p style="margin: 10px 0 0 0; color: #92400e; font-size: 13px; font-weight: 600;">
               ${category.awaiting} waiting on you
             </p>`
          : '';

      return `
        <div style="margin: 0 0 28px 0;">
          <table cellpadding="0" cellspacing="0" border="0" style="width: 100%;">
            <tr>
              <td style="color: #111827; font-size: 16px; font-weight: 700;">${escapeHtml(category.label)}</td>
              <td style="text-align: right; color: #2E9BFF; font-size: 16px; font-weight: 700;">${category.count}</td>
            </tr>
          </table>
          <p style="margin: 4px 0 12px 0; color: #6b7280; font-size: 13px;">${escapeHtml(category.blurb)}</p>
          <table cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse;">
            ${itemRows}
          </table>
          ${moreLine}
          ${awaitingLine}
        </div>`;
    })
    .join('');

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `${headline} — week of ${formatDigestDate(digest.periodStart)}`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 4px 0; font-size: 22px;">${escapeHtml(headline)}</h2>
      <p style="color: #9ca3af; font-size: 14px; margin: 0 0 28px 0;">${periodLabel}</p>

      <p style="color: #4b5563; font-size: 16px; line-height: 1.6; margin: 0 0 28px 0;">
        Hi ${escapeHtml(name)} — here's everything Jenny did in the background this week,
        while you were running jobs.
      </p>

      ${sections}

      ${crewSection}

      ${ctaButton('Open your dashboard', `${BASE_URL}/dashboard`, '#2E9BFF')}

      <p style="color: #9ca3af; font-size: 13px; line-height: 1.6; margin: 24px 0 0 0;">
        Jenny checks your jobs, invoices, leads, and compliance deadlines every 15 minutes.
        You can turn individual actions on or off in
        <a href="${BASE_URL}/dashboard/settings" style="color: #2E9BFF; text-decoration: none;">Settings</a>.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

/** Crew section of the weekly digest. Recognition first; never a ranking. */
function renderCrewDigest(crew: CrewDigest): string {
  const line = (text: string) =>
    `<p style="margin: 0 0 8px 0; color: #4b5563; font-size: 14px; line-height: 1.5;">${text}</p>`;

  const recognition = crew.recognitions.length
    ? `<p style="margin: 0 0 6px 0; color: #92400e; font-size: 14px; font-weight: 700;">Worth a thank-you</p>
       ${crew.recognitions
         .map((r) => line(`<strong>${escapeHtml(r.name)}</strong> — ${escapeHtml(r.title)}`))
         .join('')}
       <p style="margin: 0 0 14px 0; color: #9ca3af; font-size: 12px;">
         Normal pace, checklist followed as the work happened, required steps and photos done. Last 30 days.
       </p>`
    : '';

  const notes: string[] = [];
  if (crew.jobsWithChecklist) notes.push(`${crew.jobsWithChecklist} completed ${crew.jobsWithChecklist === 1 ? 'job' : 'jobs'} with a checklist this week.`);
  if (crew.runningLongAlerts) notes.push(`${crew.runningLongAlerts} ${crew.runningLongAlerts === 1 ? 'step' : 'steps'} ran well past typical time.`);
  for (const t of crew.tappedThrough) {
    notes.push(`${escapeHtml(t.name)} checked off the whole checklist at once on ${t.count} ${t.count === 1 ? 'job' : 'jobs'}.`);
  }
  if (crew.awayChecks) notes.push(`${crew.awayChecks} checklist ${crew.awayChecks === 1 ? 'item was' : 'items were'} checked away from the job site.`);
  if (crew.conversations) notes.push(`${crew.conversations} ${crew.conversations === 1 ? 'person' : 'people'} may need a quick conversation — details in Crew Insights.`);

  return `
    <div style="margin: 0 0 28px 0; padding-top: 4px;">
      <p style="margin: 0 0 12px 0; color: #111827; font-size: 16px; font-weight: 700;">Your crew</p>
      ${recognition}
      ${notes.map(line).join('')}
      <a href="${BASE_URL}/dashboard/reports/crew" style="color: #2E9BFF; font-size: 14px; text-decoration: none;">Open Crew Insights →</a>
    </div>`;
}

// ============================================
// Jenny Pro usage alert (internal — sent to platform admins, never customers)
// ============================================
export interface JennyUsageAlertRow {
  companyName: string;
  plan: string | null;
  conversations: number;
  calls: number;
  textConversations: number;
  estimatedCost: number;
}

export async function sendJennyUsageAlertEmail({
  to,
  period,
  threshold,
  rows,
}: {
  to: string[];
  period: string;
  threshold: number;
  rows: JennyUsageAlertRow[];
}) {
  const tableRows = rows
    .map(
      (r) => `
        <tr>
          <td style="padding: 8px 0; color: #111827; font-size: 14px; border-bottom: 1px solid #f3f4f6;">
            ${escapeHtml(r.companyName)}${r.plan ? ` <span style="color: #9ca3af;">(${escapeHtml(formatPlanName(r.plan))})</span>` : ''}
          </td>
          <td style="padding: 8px 0 8px 12px; color: #4b5563; font-size: 14px; text-align: right; border-bottom: 1px solid #f3f4f6; white-space: nowrap;">
            ${r.conversations} (${r.calls} calls, ${r.textConversations} text)
          </td>
          <td style="padding: 8px 0 8px 12px; color: #4b5563; font-size: 14px; text-align: right; border-bottom: 1px solid #f3f4f6; white-space: nowrap;">
            about $${r.estimatedCost.toFixed(2)}
          </td>
        </tr>`
    )
    .join('');

  const one = rows.length === 1;
  const html = emailLayout(`
    <h2 style="color: #111827; margin: 0 0 16px 0; font-size: 22px;">Jenny Pro usage alert</h2>
    <p style="color: #4b5563; font-size: 16px; line-height: 1.6; margin: 0 0 20px 0;">
      ${one ? 'One company has' : `${rows.length} companies have`} passed
      <strong>${threshold} Jenny conversations</strong> so far in ${escapeHtml(period)}.
      Jenny Pro is a flat $49 a month, so heavy use comes out of your margin.
    </p>
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 0 0 20px 0;">
      <tr>
        <th style="text-align: left; padding: 0 0 8px 0; color: #9ca3af; font-size: 12px; font-weight: 600; text-transform: uppercase;">Company</th>
        <th style="text-align: right; padding: 0 0 8px 12px; color: #9ca3af; font-size: 12px; font-weight: 600; text-transform: uppercase;">Conversations</th>
        <th style="text-align: right; padding: 0 0 8px 12px; color: #9ca3af; font-size: 12px; font-weight: 600; text-transform: uppercase;">Est. cost</th>
      </tr>
      ${tableRows}
    </table>
    <p style="color: #6b7280; font-size: 13px; line-height: 1.6; margin: 0;">
      Cost is an estimate from list prices and does not include call minutes or
      reminder texts. Your Twilio and AI provider invoices are the real figures.
    </p>
    ${ctaButton('Open Jenny usage', `${BASE_URL}/admin/jenny-usage/`)}
  `);

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: one
      ? `Jenny Pro usage alert: ${rows[0].companyName} passed ${threshold} conversations`
      : `Jenny Pro usage alert: ${rows.length} companies passed ${threshold} conversations`,
    html,
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

/** "Mar 3" from an ISO date, in UTC so it matches the period the query used. */
function formatDigestDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// ============================================
// Payment Receipt (sent the moment a payment lands)
// ============================================

export async function sendPaymentReceiptEmail({
  to,
  customerName,
  companyName,
  companyPhone,
  companyEmail,
  invoiceNumber,
  amountPaid,
  paidAt,
  paymentLabel,
  total,
  amountPaidToDate,
  balanceDue,
  kind = 'payment',
  items,
  invoiceLink,
  bookingLink,
  cardSaved = false,
  cardLast4,
}: {
  to: string;
  customerName: string;
  companyName: string;
  companyPhone?: string | null;
  companyEmail?: string | null;
  invoiceNumber: string;
  amountPaid: number;
  paidAt: string;
  paymentLabel: string;
  total: number;
  amountPaidToDate: number;
  balanceDue: number;
  kind?: 'payment' | 'deposit';
  items?: { description: string; quantity: number; unit_price: number; total_price?: number; total?: number }[];
  invoiceLink: string;
  bookingLink?: string | null;
  cardSaved?: boolean;
  cardLast4?: string | null;
}) {
  const formatCurrency = (amount?: number | null) =>
    `$${(Number(amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const escape = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const firstName = (customerName || 'there').split(' ')[0];
  const paidDate = new Date(paidAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const isDeposit = kind === 'deposit' || balanceDue > 0;
  const subject = isDeposit
    ? `${kind === 'deposit' ? 'Deposit' : 'Payment'} received - ${formatCurrency(amountPaid)} to ${companyName} (${formatCurrency(balanceDue)} remaining)`
    : `Receipt from ${companyName} - ${formatCurrency(amountPaid)} paid`;

  const lineItemsHtml =
    items && items.length > 0
      ? `
      <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 20px 0; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #f9fafb;">
            <th style="padding: 10px 12px; text-align: left; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Item</th>
            <th style="padding: 10px 12px; text-align: center; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Qty</th>
            <th style="padding: 10px 12px; text-align: right; color: #6b7280; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e7eb;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map((item) => {
              const lineTotal = item.total ?? item.total_price ?? (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
              return `
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px;">${escape(item.description)}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: center;">${item.quantity}</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(lineTotal)}</td>
          </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
      : '';

  const nextStepsHtml = `
      <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin: 28px 0 8px 0;">
        <p style="margin: 0 0 12px 0; color: #111827; font-weight: 700; font-size: 15px;">What's next</p>
        ${bookingLink ? `
        <p style="margin: 0 0 10px 0; color: #374151; font-size: 14px; line-height: 1.6;">
          <strong>Need us again?</strong> Book your next visit online in under a minute:<br />
          <a href="${bookingLink}" style="color: #2E9BFF; text-decoration: none; font-weight: 600;">Book your next service &rarr;</a>
        </p>` : ''}
        ${companyPhone ? `
        <p style="margin: 0 0 10px 0; color: #374151; font-size: 14px; line-height: 1.6;">
          <strong>Questions about this receipt?</strong> Call or text ${escape(companyName)} at
          <a href="tel:${escape(companyPhone)}" style="color: #2E9BFF; text-decoration: none;">${escape(companyPhone)}</a>${companyEmail ? ` or email <a href="mailto:${escape(companyEmail)}" style="color: #2E9BFF; text-decoration: none;">${escape(companyEmail)}</a>` : ''}.
        </p>` : companyEmail ? `
        <p style="margin: 0 0 10px 0; color: #374151; font-size: 14px; line-height: 1.6;">
          <strong>Questions about this receipt?</strong> Email <a href="mailto:${escape(companyEmail)}" style="color: #2E9BFF; text-decoration: none;">${escape(companyEmail)}</a>.
        </p>` : ''}
        ${cardSaved ? `
        <p style="margin: 0; color: #6b7280; font-size: 13px; line-height: 1.6;">
          Your card${cardLast4 ? ` ending in ${escape(cardLast4)}` : ''} is saved for future services with ${escape(companyName)}. Contact them any time to remove it.
        </p>` : ''}
      </div>`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject,
    html: emailLayout(`
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="display: inline-block; width: 56px; height: 56px; line-height: 56px; border-radius: 50%; background: #dcfce7; color: #16a34a; font-size: 28px; font-weight: 700;">&#10003;</div>
      </div>
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px; text-align: center;">
        ${kind === 'deposit' ? 'Deposit received' : 'Payment received'} &mdash; thank you, ${escape(firstName)}!
      </h2>
      <p style="color: #6b7280; font-size: 15px; margin: 0 0 24px 0; text-align: center;">
        This is your receipt from <strong>${escape(companyName)}</strong>.
      </p>

      <div style="background: #f9fafb; border-radius: 8px; padding: 16px 20px; margin: 20px 0;">
        <table cellpadding="0" cellspacing="0" border="0" width="100%">
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;">Amount paid</td>
            <td style="padding: 4px 0; color: #111827; font-size: 18px; text-align: right; font-weight: 700;">${formatCurrency(amountPaid)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;">Date</td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${paidDate}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;">Paid with</td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${escape(paymentLabel)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;">Invoice</td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${escape(invoiceNumber)}</td>
          </tr>
          ${isDeposit ? `
          <tr>
            <td style="padding: 10px 0 4px 0; color: #374151; font-size: 14px; border-top: 1px solid #e5e7eb;">Invoice total</td>
            <td style="padding: 10px 0 4px 0; color: #374151; font-size: 14px; text-align: right; border-top: 1px solid #e5e7eb;">${formatCurrency(total)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #374151; font-size: 14px;">Paid to date</td>
            <td style="padding: 4px 0; color: #374151; font-size: 14px; text-align: right;">${formatCurrency(amountPaidToDate)}</td>
          </tr>
          <tr>
            <td style="padding: 4px 0; color: #b45309; font-size: 14px; font-weight: 600;">Balance due${kind === 'deposit' ? ' on completion' : ''}</td>
            <td style="padding: 4px 0; color: #b45309; font-size: 14px; text-align: right; font-weight: 700;">${formatCurrency(balanceDue)}</td>
          </tr>` : `
          <tr>
            <td style="padding: 10px 0 4px 0; color: #16a34a; font-size: 14px; font-weight: 600; border-top: 1px solid #e5e7eb;">Balance</td>
            <td style="padding: 10px 0 4px 0; color: #16a34a; font-size: 14px; text-align: right; font-weight: 700; border-top: 1px solid #e5e7eb;">Paid in full</td>
          </tr>`}
        </table>
      </div>

      ${lineItemsHtml}

      ${ctaButton(isDeposit ? 'View invoice' : 'View receipt', invoiceLink, '#16a34a')}

      ${nextStepsHtml}

      <p style="color: #9ca3af; font-size: 12px; margin: 24px 0 0 0;">
        Keep this email for your records. Sent on behalf of ${escape(companyName)} via Task Iguana.
      </p>
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}

// ============================================
// Review Request (delayed after payment / job completion)
// ============================================

export async function sendReviewRequestEmail({
  to,
  customerName,
  companyName,
  reviewLink,
  platformLabel,
  bookingLink,
}: {
  to: string;
  customerName: string;
  companyName: string;
  /** Tracking link (/r/<token>); omit when the company has no review link yet. */
  reviewLink?: string | null;
  platformLabel?: string | null;
  bookingLink?: string | null;
}) {
  const escape = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const firstName = (customerName || 'there').split(' ')[0];

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    subject: `How did we do, ${firstName}?`,
    html: emailLayout(`
      <h2 style="color: #111827; margin: 0 0 8px 0; font-size: 22px;">Thanks for choosing ${escape(companyName)}, ${escape(firstName)}!</h2>
      <p style="color: #4b5563; font-size: 16px; line-height: 1.6; margin: 0 0 8px 0;">
        We hope everything went smoothly. ${reviewLink
          ? `If you have a minute, a quick ${platformLabel ? `${escape(platformLabel)} ` : ''}review helps other homeowners find us and means a lot to our small team.`
          : 'If you have a minute, reply to this email and let us know how we did. Your feedback goes straight to the team.'}
      </p>

      ${reviewLink ? ctaButton(`Leave a ${platformLabel ? `${escape(platformLabel)} ` : ''}review`, reviewLink, '#f59e0b') : ''}

      ${reviewLink ? `
      <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 0 0 16px 0; text-align: center;">
        Not happy with something? Please tell us first &mdash; reply to this email and we'll make it right.
      </p>` : ''}

      ${bookingLink ? `
      <p style="color: #6b7280; font-size: 14px; line-height: 1.6; margin: 24px 0 0 0; text-align: center;">
        Need us again? <a href="${bookingLink}" style="color: #2E9BFF; text-decoration: none; font-weight: 600;">Book your next service</a>
      </p>` : ''}
    `),
  });

  if (error) throw new Error(`Failed to send email: ${error.message}`);
  return data;
}
