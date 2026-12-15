import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { EMAIL_FROM } from '$lib/email-sender';
import { resolveOutboundFrom } from '$lib/outbound-from';

describe('resolveOutboundFrom', () => {
	const previous = process.env.APHEX_EMAIL_FROM;

	beforeEach(() => {
		delete process.env.APHEX_EMAIL_FROM;
	});

	afterEach(() => {
		if (previous === undefined) {
			delete process.env.APHEX_EMAIL_FROM;
		} else {
			process.env.APHEX_EMAIL_FROM = previous;
		}
	});

	it('prefers the explicit argument over process.env', () => {
		process.env.APHEX_EMAIL_FROM = 'Env <env@example.com>';
		expect(resolveOutboundFrom('Kit <kit@example.com>')).toBe('Kit <kit@example.com>');
	});

	it('reads APHEX_EMAIL_FROM from the process environment', () => {
		process.env.APHEX_EMAIL_FROM = '  Mailgun <noreply@mg.example.com>  ';
		expect(resolveOutboundFrom()).toBe('Mailgun <noreply@mg.example.com>');
	});

	it('falls back to EMAIL_FROM when unset', () => {
		expect(resolveOutboundFrom()).toBe(EMAIL_FROM);
	});
});
