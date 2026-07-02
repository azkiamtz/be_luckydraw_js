import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LaravelCrypt } from './crypt';

/** Injectable wrapper around LaravelCrypt bound to the configured APP_KEY. */
@Injectable()
export class CryptService {
  private readonly crypt: LaravelCrypt;

  constructor(config: ConfigService) {
    const appKey = config.get<string>('APP_KEY');
    if (!appKey) {
      throw new Error('APP_KEY is not configured');
    }
    this.crypt = new LaravelCrypt(appKey);
  }

  encryptString(value: string): string {
    return this.crypt.encryptString(value);
  }

  decryptString(payload: string): string {
    return this.crypt.decryptString(payload);
  }
}
