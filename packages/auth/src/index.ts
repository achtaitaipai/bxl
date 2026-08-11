import { auth } from '#auth';

export { auth };
export { CLIENT_IP_HEADER } from '#auth';
export { sendEmail } from '#email';

// Inferred from the running config, so plugins that extend the session or the
// user show up here automatically.
export type Session = typeof auth.$Infer.Session;
export type User = Session['user'];
