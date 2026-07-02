import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { Permissions } from '../../auth/permissions.decorator';
import { parseListQuery } from '../common/list-query';
import { VoucherLogsService } from './voucher-logs.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/voucher-logs')
export class VoucherLogsController {
  constructor(private readonly voucherLogs: VoucherLogsService) {}

  @Get()
  @Permissions('voucherlog.view')
  list(@Query() query: Record<string, unknown>) {
    return this.voucherLogs.list(parseListQuery(query), {
      from: query.from as string,
      to: query.to as string,
    });
  }

  @Get('export')
  @Permissions('voucherlog.export')
  async export(@Query() query: Record<string, unknown>, @Res() res: FastifyReply) {
    const { buffer, filename } = await this.voucherLogs.exportExcel({
      from: query.from as string,
      to: query.to as string,
    });
    res
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(buffer);
  }
}
