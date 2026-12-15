import { EMAIL_FROM } from '$lib/email-sender';

/**
 * Outbound From header for auth mail, form notifications, and any other send path.
 * `aphexEmailFrom` is the SvelteKit private env value when available; production
 * containers also set `APHEX_EMAIL_FROM` in the process environment.
 */
export function resolveOutboundFrom(aphexEmailFrom?: string): string {
	const fromKit = aphexEmailFrom?.trim();
	const fromProcess =
		typeof process !== 'undefined' ? process.env.APHEX_EMAIL_FROM?.trim() : undefined;
	return fromKit || fromProcess || EMAIL_FROM;
}
