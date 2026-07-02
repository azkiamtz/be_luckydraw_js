import { Injectable } from '@nestjs/common';
import { ExternalService } from '../../external/external.service';
import { BaseDomainPayload } from '../queue.constants';

/** Mirrors App\Jobs\BaseDomain: sync the backend domain to the external service. */
@Injectable()
export class BaseDomainProcessor {
  constructor(private readonly external: ExternalService) {}

  async handle(payload: BaseDomainPayload): Promise<void> {
    await this.external.saveBaseDomain(payload.domain);
  }
}
