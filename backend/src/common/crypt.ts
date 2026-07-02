import * as crypto from 'crypto';

/**
 * Laravel-compatible encrypter (Illuminate\Encryption\Encrypter).
 *
 * Produces / consumes the exact payload format Laravel's `Crypt::encryptString`
 * uses: a base64-encoded JSON object `{ iv, value, mac, tag }` with an
 * HMAC-SHA256 MAC over `iv.value`. This keeps `contacts.phone` interoperable
 * with the original Laravel app (same APP_KEY).
 */
export class LaravelCrypt {
  private readonly key: Buffer;
  private readonly cipher = 'aes-256-cbc';

  constructor(appKey: string) {
    this.key = LaravelCrypt.parseKey(appKey);
    if (this.key.length !== 32) {
      throw new Error('APP_KEY must decode to 32 bytes for AES-256-CBC');
    }
  }

  static parseKey(appKey: string): Buffer {
    const raw = appKey.startsWith('base64:') ? appKey.slice('base64:'.length) : appKey;
    return Buffer.from(raw, 'base64');
  }

  encryptString(value: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.cipher, this.key, iv);
    let encrypted = cipher.update(value, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const ivB64 = iv.toString('base64');
    const mac = this.hash(ivB64, encrypted);

    const json = JSON.stringify({ iv: ivB64, value: encrypted, mac, tag: '' });
    return Buffer.from(json, 'utf8').toString('base64');
  }

  decryptString(payload: string): string {
    const json = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
    const ivB64: string = json.iv;
    const valueB64: string = json.value;
    const mac: string = json.mac;

    const calculated = this.hash(ivB64, valueB64);
    const a = Buffer.from(calculated);
    const b = Buffer.from(mac ?? '');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('The MAC is invalid.');
    }

    const iv = Buffer.from(ivB64, 'base64');
    const decipher = crypto.createDecipheriv(this.cipher, this.key, iv);
    let decrypted = decipher.update(valueB64, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  private hash(ivB64: string, valueB64: string): string {
    return crypto.createHmac('sha256', this.key).update(ivB64 + valueB64).digest('hex');
  }
}

/** Plain SHA-256 hex, matching Laravel `hash('sha256', $phone)`. */
export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}
