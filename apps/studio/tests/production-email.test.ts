import { describe, expect, it } from 'vitest';
import {
	createProductionEmailAdapter,
	describeProductionEmail,
	type ProductionMailEnv
} from '$lib/server/email/production-email';

const smtp: ProductionMailEnv = {
	SMTP_HOST: 'smtp.mailgun.org',
	SMTP_PORT: '465',
	SMTP_USER: 'lab-notes@mg.workplacelabs.io',
	SMTP_PASSWORD: 'secret'
};

describe('describeProductionEmail', () => {
	it('selects SMTP when host, user, and password are set', () => {
		expect(describeProductionEmail(smtp)).toEqual({
			adapterName: 'nodemailer',
			host: 'smtp.mailgun.org',
			port: 465
		});
	});

	it('defaults the SMTP port to 465', () => {
		const choice = describeProductionEmail({ ...smtp, SMTP_PORT: '  ' });
		expect(choice).toMatchObject({ adapterName: 'nodemailer', port: 465 });
	});

	it('prefers a complete SMTP config over Resend', () => {
		expect(describeProductionEmail({ ...smtp, RESEND_API_KEY: 're_live' }).adapterName).toBe(
			'nodemailer'
		);
	});

	it('fails closed when SMTP is only partly set', () => {
		expect(
			describeProductionEmail({ SMTP_HOST: 'smtp.mailgun.org', RESEND_API_KEY: 're_live' })
		).toEqual({
			adapterName: null,
			reason: 'smtp-incomplete'
		});
	});

	it('uses Resend only when SMTP is entirely unset', () => {
		expect(describeProductionEmail({ RESEND_API_KEY: 're_live' })).toEqual({
			adapterName: 'resend'
		});
	});

	it('stays unconfigured when neither transport is set', () => {
		expect(describeProductionEmail({})).toEqual({ adapterName: null, reason: 'unconfigured' });
	});
});

describe('createProductionEmailAdapter', () => {
	it('builds a nodemailer adapter for Mailgun SMTP', () => {
		expect(createProductionEmailAdapter(smtp)?.name).toBe('nodemailer');
	});

	it('does not build an adapter for a partial SMTP config', () => {
		expect(
			createProductionEmailAdapter({ SMTP_USER: 'only-user', SMTP_PASSWORD: 'secret' })
		).toBeNull();
	});
});
