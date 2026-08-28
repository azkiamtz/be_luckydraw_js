import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/permissions.decorator';
import { AuthUser } from '../../auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { testerdevRequiredUsernameWhere } from '../common/testerdev';

@UseGuards(JwtAuthGuard)
@Controller('admin-api/dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  // Mirrors DataCountsWidget + ContactsCountWidget.
  // Non-dev roles exclude vouchers whose username contains "testerdev".
  @Get('stats')
  async stats(@CurrentUser() user: AuthUser) {
    const testerHide = testerdevRequiredUsernameWhere(user);

    const [prize, activeVoucher, completedVoucher, expiredVoucher, contacts] = await Promise.all([
      this.prisma.prize.count(),
      this.prisma.voucher.count({ where: { status: 'Active', ...testerHide } }),
      this.prisma.voucher.count({ where: { status: 'Completed', ...testerHide } }),
      this.prisma.voucher.count({ where: { status: 'Expired', ...testerHide } }),
      this.prisma.contact.count(),
    ]);

    return { prize, activeVoucher, completedVoucher, expiredVoucher, contacts };
  }
}
