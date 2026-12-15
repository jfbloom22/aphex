import { createNodemailerAdapter } from '@aphexcms/nodemailer-adapter';
import { createResendAdapter } from '@aphexcms/resend-adapter';
import type { EmailAdapter } from '@aphexcms/cms-core/server';

/** Production mail env. Dev keeps using Mailpit and does not read these. */
export interface ProductionMailEnv {
	SMTP_HOST?: string;
	SMTP_PORT?: string;
	SMTP_USER?: string;
	SMTP_PASSWORD?: string;
	RESEND_API_KEY?: string;
}

export type ProductionEmailSelection =
	| { adapterName: 'nodemailer'; host: string; port: number }
	| { adapterName: 'resend' }
	| { adapterName: null; reason: 'unconfigured' | 'smtp-incomplete' };

function trimmed(value: string | undefined): string {
	return value?.trim() ?? '';
}

/**
 * Production adapter choice. A complete SMTP trio (Mailgun or any other SMTP
 * host) wins over Resend. A partial SMTP set fails closed so a missing
 * password cannot fall through to Resend or an unauthenticated transport.
 */
export function describeProductionEmail(env: ProductionMailEnv): ProductionEmailSelection {
	const host = trimmed(env.SMTP_HOST);
	const user = trimmed(env.SMTP_USER);
	const password = trimmed(env.SMTP_PASSWORD);
	const portRaw = trimmed(env.SMTP_PORT);
	const anySmtp = Boolean(host || user || password || portRaw);

	if (anySmtp) {
		const port = portRaw ? Number(portRaw) : 465;
		const portOk = Number.isInteger(port) && port >= 1 && port <= 65535;
		if (!host || !user || !password || !portOk) {
			return { adapterName: null, reason: 'smtp-incomplete' };
		}
		return { adapterName: 'nodemailer', host, port };
	}

	if (trimmed(env.RESEND_API_KEY)) {
		return { adapterName: 'resend' };
	}

	return { adapterName: null, reason: 'unconfigured' };
}

export function createProductionEmailAdapter(env: ProductionMailEnv): EmailAdapter | null {
	const choice = describeProductionEmail(env);
	if (choice.adapterName === 'nodemailer') {
		return createNodemailerAdapter({
			host: choice.host,
			port: choice.port,
			auth: {
				user: trimmed(env.SMTP_USER),
				pass: trimmed(env.SMTP_PASSWORD)
			}
		});
	}
	if (choice.adapterName === 'resend') {
		return createResendAdapter({ apiKey: trimmed(env.RESEND_API_KEY) });
	}
	return null;
}
