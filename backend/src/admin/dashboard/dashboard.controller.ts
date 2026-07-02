import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';

@UseGuards(JwtAuthGuard)
@Controller('admin-api/dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  // Mirrors DataCountsWidget + ContactsCountWidget.
  @Get('stats')
  async stats() {
    const [prize, activeVoucher, completedVoucher, expiredVoucher, contacts] = await Promise.all([
      this.prisma.prize.count(),
      this.prisma.voucher.count({ where: { status: 'Active' } }),
      this.prisma.voucher.count({ where: { status: 'Completed' } }),
      this.prisma.voucher.count({ where: { status: 'Expired' } }),
      this.prisma.contact.count(),
    ]);

    return { prize, activeVoucher, completedVoucher, expiredVoucher, contacts };
  }
}
