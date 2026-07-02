import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CryptService } from '../../common/crypt.service';
import { sha256 } from '../../common/crypt';
import { resolveRealIp } from '../../common/ip';
import { ContactUpsertPayload } from '../queue.constants';

/** Mirrors App\Jobs\ContactJob: upsert contacts keyed by phone_hash. */
@Injectable()
export class ContactProcessor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypt: CryptService,
  ) {}

  async handle(payload: ContactUpsertPayload): Promise<void> {
    const realIp = resolveRealIp(payload.ipHeaders);

    for (const contact of payload.contacts) {
      const phoneHash = sha256(contact.phone);
      await this.prisma.contact.upsert({
        where: { phoneHash },
        create: {
          phoneHash,
          phone: this.crypt.encryptString(contact.phone),
          name: contact.name ?? 'NO NAME',
          ipAddress: realIp,
        },
        update: {
          phone: this.crypt.encryptString(contact.phone),
          name: contact.name ?? 'NO NAME',
          ipAddress: realIp,
        },
      });
    }
  }
}
