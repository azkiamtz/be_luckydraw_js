/**
 * Generate a Telegram verification key and sync it to the external service.
 * Mirrors the Laravel `telegram:generate-key` artisan command.
 *
 * Usage: npm run telegram:generate-key [-- --regenerate]
 */
import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

function randomKey(length = 12): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out.toUpperCase();
}

async function main(): Promise<void> {
  const regenerate = process.argv.includes('--regenerate');

  const existing = await prisma.setting.findUnique({ where: { key: 'telegram_verification_key' } });
  if (existing && !regenerate) {
    // eslint-disable-next-line no-console
    console.log(`Verification key already exists: ${existing.value}`);
    console.log('Pass --regenerate to create a new key.');
    return;
  }

  const key = randomKey(12);
  await prisma.setting.upsert({
    where: { key: 'telegram_verification_key' },
    create: { key: 'telegram_verification_key', value: key },
    update: { value: key },
  });

  // Sync to external Node service
  const base = process.env.TELEGRAM_API_URL || 'http://localhost:3000';
  const apiKey = process.env.TELEGRAM_API_KEY || 'secret';
  const appUrl = process.env.APP_URL || 'http://localhost';

  try {
    const response = await axios.post(
      `${base}/api/telegram/sync-key`,
      { key, domain: appUrl },
      { headers: { 'X-API-Key': apiKey }, timeout: 10_000, validateStatus: () => true },
    );
    if (response.status >= 200 && response.status < 300) {
      // eslint-disable-next-line no-console
      console.log('Key synced to external API successfully.');
    } else {
      console.warn(`Failed to sync to API: ${JSON.stringify(response.data)}`);
    }
  } catch (error) {
    console.warn(`Failed to connect to API: ${(error as Error).message}`);
  }

  // eslint-disable-next-line no-console
  console.log(`\nTelegram Verification Key: ${key}\n`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
