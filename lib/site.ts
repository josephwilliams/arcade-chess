const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** The public address, without a trailing slash. Server only. */
export const SITE_URL = host ? `https://${host}` : "http://localhost:3000";
export const SITE_NAME = "Arcade Chess";
