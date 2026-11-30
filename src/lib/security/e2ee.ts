
/**
 * @fileOverview End-to-End Encryption (E2EE) Core.
 * Utilizes AES-GCM for client-side encryption.
 * Keys are derived from user session secrets and never stored on the server.
 */

export class E2EESecurity {
  private static readonly ALGO = 'AES-GCM';

  /**
   * Encrypts sensitive data nodes before transmission to the Intelligence Layer.
   */
  static async encrypt(data: string, secret: string): Promise<string> {
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: encoder.encode('3JN_OS_SALT'),
        iterations: 100000,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: this.ALGO, length: 256 },
      false,
      ['encrypt']
    );

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: this.ALGO, iv },
      key,
      encoder.encode(data)
    );

    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(ciphertext), iv.length);

    return btoa(String.fromCharCode(...combined));
  }

  /**
   * Decrypts cipher-text locally in the user's browser node.
   */
  static async decrypt(encryptedBase64: string, secret: string): Promise<string> {
    try {
        const encoder = new TextEncoder();
        const decoder = new TextDecoder();
        const combined = new Uint8Array(
        atob(encryptedBase64)
            .split('')
            .map((c) => c.charCodeAt(0))
        );

        const iv = combined.slice(0, 12);
        const ciphertext = combined.slice(12);

        const keyMaterial = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
        );

        const key = await crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: encoder.encode('3JN_OS_SALT'),
            iterations: 100000,
            hash: 'SHA-256',
        },
        keyMaterial,
        { name: this.ALGO, length: 256 },
        false,
        ['decrypt']
        );

        const decrypted = await crypto.subtle.decrypt(
        { name: this.ALGO, iv },
        key,
        ciphertext
        );

        return decoder.decode(decrypted);
    } catch (e) {
        console.error("E2EE_DECRYPTION_FAULT: Integrity check failed.");
        return "DECRYPTION_ERROR_SECURED";
    }
  }
}
