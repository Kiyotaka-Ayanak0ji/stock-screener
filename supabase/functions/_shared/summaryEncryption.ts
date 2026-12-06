async function keyFor(secret: string, userId: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:${userId}`));
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encryptSummary(value: unknown, secret: string, userId: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(userId) },
    await keyFor(secret, userId), new TextEncoder().encode(JSON.stringify(value)),
  ));
  return JSON.stringify({ v: 1, iv: Array.from(iv), ciphertext: Array.from(ciphertext) });
}
export async function decryptSummary(value: string, secret: string, userId: string): Promise<unknown> {
  const envelope = JSON.parse(value);
  if (envelope.v !== 1 || !Array.isArray(envelope.iv) || !Array.isArray(envelope.ciphertext)) throw new Error('Invalid encrypted record');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(envelope.iv), additionalData: new TextEncoder().encode(userId) },
    await keyFor(secret, userId), new Uint8Array(envelope.ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}
