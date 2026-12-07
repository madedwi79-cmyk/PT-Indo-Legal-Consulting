// Server-only OAuth primitives. No tokens are persisted by this module.
// Do not import into browser bundles.
const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const encoder = new TextEncoder();
function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function randomToken(bytes = 32) {
  if (!Number.isSafeInteger(bytes) || bytes < 32 || bytes > 128) throw new Error('Invalid token length');
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return base64url(value);
}
export async function createGoogleAuthorization({ clientId, redirectUri, scopes }) {
  if (!clientId || !redirectUri || !Array.isArray(scopes) || scopes.length === 0) throw new Error('Missing OAuth configuration');
  const redirect = new URL(redirectUri);
  if (redirect.protocol !== 'https:' || redirect.hash || redirect.username || redirect.password) throw new Error('Invalid redirect URI');
  const state = randomToken();
  const verifier = randomToken(64);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier)));
  const url = new URL(GOOGLE_AUTH);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirect.toString());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scopes.join(' '));
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', base64url(digest));
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  return { url: url.toString(), state, verifier };
}
export function validateGoogleCallback(callbackUrl, expectedState) {
  const url = new URL(callbackUrl);
  if (url.searchParams.has('error')) throw new Error('Google authorization declined');
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  if (!expectedState || !state || state !== expectedState || !code) throw new Error('Invalid OAuth callback');
  return code;
}
export async function exchangeGoogleCode({ clientId, clientSecret, redirectUri, code, verifier }) {
  if (![clientId, clientSecret, redirectUri, code, verifier].every(x => typeof x === 'string' && x.length)) throw new Error('Missing OAuth exchange parameters');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code, code_verifier: verifier })
  });
  if (!response.ok) throw new Error('Google token exchange failed');
  return response.json(); // Sensitive: caller must encrypt and never log.
}
