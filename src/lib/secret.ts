// The password never leaves the browser.
//
// The worker accepts one shape and no other: a 32-byte PBKDF2-SHA256 digest,
// base64, 600,000 rounds, salted with the normalised email. That is 44
// characters ending in '=', which is what its isClientSecret() checks. It then
// stores HMAC(AUTH_PEPPER, that digest) and never the digest itself.
//
// The iteration count is recorded per user in the `kdf` column, so this
// constant and the worker's have to move together: raising it here without a
// server-side migration would lock every existing account out.

export const KDF_ITERATIONS = 600_000

export function normalizeEmail(value: string): string {
  return String(value ?? '').trim().toLowerCase()
}

export function hasWebCrypto(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined'
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}

// Same bytes on both sides: TextEncoder gives the UTF-8 of the typed string,
// which is what the server-side check uses for the same password.
export async function deriveSecret(password: string, email: string): Promise<string> {
  if (!hasWebCrypto()) throw new Error('webcrypto_unavailable')
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(normalizeEmail(email)), iterations: KDF_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  )
  return toBase64(new Uint8Array(bits))
}
