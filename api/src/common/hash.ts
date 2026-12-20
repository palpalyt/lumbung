// SHA-256 for refresh tokens and invite tokens. These tokens are long random strings, so a fast
// hash is safe here; bcrypt would be wrong because it only reads the first 72 bytes, and a JWT is
// longer than that, so two different tokens could produce the same bcrypt hash.
import { createHash, randomBytes } from 'node:crypto';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}
