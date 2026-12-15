// Default From when APHEX_EMAIL_FROM is unset. Client-safe modules import only this const;
// server and event consumers call `resolveOutboundFrom` from `$lib/outbound-from.ts`.
export const EMAIL_FROM = 'Ben @ Aphex CMS <ben@newsletter.getaphex.com>';
