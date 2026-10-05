export function requireJwtSecret(secret: string | undefined): string {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }
  return secret;
}
