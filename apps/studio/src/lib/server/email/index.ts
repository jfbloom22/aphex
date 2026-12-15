import { connect } from 'node:net';
import { createMailpitAdapter } from '@aphexcms/nodemailer-adapter';
import { env } from '$env/dynamic/private';
import { dev, building } from '$app/environment';
import { cmsLogger } from '@aphexcms/cms-core';
import { resolveOutboundFrom } from '$lib/outbound-from';
import { passwordReset } from './templates/password-reset';
import { emailVerification } from './templates/email-verification';
import { invitation } from './templates/invitation';
import { twoFactorOtp } from './templates/two-factor-otp';
import { createProductionEmailAdapter, describeProductionEmail } from './production-email';

// During SvelteKit's build/analyze pass we don't need a real adapter — use
// the Mailpit one as a no-op stub (it lazy-connects on send). At runtime,
// dev → Mailpit. Production prefers a complete SMTP config (Mailgun), then
// Resend, then no adapter. A missing key must not construct a live client.
const productionEmail = describeProductionEmail(env);
export const email = dev || building ? createMailpitAdapter() : createProductionEmailAdapter(env);

/**
 * Is anything listening on Mailpit's SMTP port? The adapter connects lazily, so
 * it's created either way — but the startup line should say whether mail will
 * actually land somewhere, not just which adapter was picked. A TCP connect to
 * loopback answers in a few ms; the timeout only matters if the port is
 * firewalled to a black hole, which loopback never is.
 */
function probeMailpit(): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = connect({ host: '127.0.0.1', port: 1025 });
		const done = (up: boolean) => {
			socket.destroy();
			resolve(up);
		};
		socket.setTimeout(500, () => done(false));
		socket.once('connect', () => done(true));
		socket.once('error', () => done(false));
	});
}

/** Production cmsLogger level is warn; use stderr for operator-visible mail readiness. */
function logProductionEmailStartup(): void {
	if (building || dev) return;
	if (!email) {
		const detail =
			productionEmail.adapterName === null && productionEmail.reason === 'smtp-incomplete'
				? 'SMTP is only partly set — email is disabled. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD together (SMTP_PORT defaults to 465).'
				: 'Email is disabled. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD for Mailgun, or RESEND_API_KEY. Password resets and invitations will not send.';
		console.warn(`[Email] ${detail}`);
		return;
	}
	if (email.name === 'nodemailer' && productionEmail.adapterName === 'nodemailer') {
		console.warn(`[Email] Production SMTP ready (${productionEmail.host}:${productionEmail.port})`);
		return;
	}
	console.warn('[Email] Production Resend adapter active');
}

if (!building) {
	if (dev) {
		void probeMailpit().then((up) => {
			if (up) {
				cmsLogger.info('[Email]', 'Mailpit is running — view emails at http://localhost:8025');
			} else {
				cmsLogger.warn(
					'[Email]',
					'Nothing is listening on :1025 — password resets, invitations and verification emails will fail. ' +
						'Start Mailpit with `pnpm mail`, then read them at http://localhost:8025'
				);
			}
		});
	} else {
		logProductionEmailStartup();
	}
}

export const emailConfig = {
	// Server-only, so it can read the environment directly (SvelteKit does NOT put `.env` into
	// `process.env` — use `$env/dynamic/private`). Falls back to the shared `EMAIL_FROM` default.
	from: resolveOutboundFrom(env.APHEX_EMAIL_FROM),
	passwordReset,
	emailVerification,
	invitation,
	// Presence of this template is what turns on "email me a code instead" at the
	// 2FA challenge — the auth package only registers the OTP path when it can
	// actually render the mail.
	twoFactorOtp
};

export type AuthEmailConfig = typeof emailConfig;
