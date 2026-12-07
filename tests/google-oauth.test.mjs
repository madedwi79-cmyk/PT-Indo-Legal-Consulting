import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoogleAuthorization, validateGoogleCallback } from '../lib/google-oauth.mjs';

test('Google authorization uses PKCE, state and read-only scope', async () => {
  const result = await createGoogleAuthorization({
    clientId: 'test-client-id',
    redirectUri: 'https://example.com/api/integrations/google/callback',
    scopes: ['https://www.googleapis.com/auth/drive.metadata.readonly']
  });
  const url = new URL(result.url);
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('state'), result.state);
  assert.ok(result.verifier.length > 50);
  assert.ok(url.searchParams.get('code_challenge'));
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.metadata.readonly');
});
test('callback validates state and code', () => {
  const url = 'https://example.com/callback?state=expected&code=sample';
  assert.equal(validateGoogleCallback(url, 'expected'), 'sample');
  assert.throws(() => validateGoogleCallback(url, 'wrong'));
  assert.throws(() => validateGoogleCallback('https://example.com/callback?state=expected', 'expected'));
  assert.throws(() => validateGoogleCallback('https://example.com/callback?error=access_denied', 'expected'));
});
test('rejects insecure redirect URI', async () => {
  await assert.rejects(createGoogleAuthorization({
    clientId: 'client', redirectUri: 'http://example.com/callback', scopes: ['scope']
  }));
});
