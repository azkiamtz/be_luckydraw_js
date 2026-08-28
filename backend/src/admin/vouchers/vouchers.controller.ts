import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { CurrentUser, Permissions } from '../../auth/permissions.decorator';
import { AuthUser } from '../../auth/auth.types';
import { parseListQuery } from '../common/list-query';
import { VouchersService } from './vouchers.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/vouchers')
export class VouchersController {
  constructor(private readonly vouchers: VouchersService) {}

  @Get()
  @Permissions('voucher.view')
  list(@Query() query: Record<string, unknown>, @CurrentUser() user: AuthUser) {
    return this.vouchers.list(
      parseListQuery(query),
      {
        status: query.status as string,
        is_claimed: query.is_claimed as string,
        prize_id: query.prize_id as string,
      },
      user,
    );
  }

  @Get('meta')
  @Permissions('voucher.view')
  meta() {
    return this.vouchers.meta();
  }

  @Get('generate-code')
  @Permissions('voucher.create')
  generateCode() {
    return this.vouchers.generateCode();
  }

  @Post()
  @Permissions('voucher.create')
  create(@Body() body: any) {
    return this.vouchers.create(body);
  }

  @Put(':id')
  @Permissions('voucher.edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: any) {
    return this.vouchers.update(id, body);
  }

  @Delete(':id')
  @Permissions('voucher.delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.vouchers.remove(id);
  }

  @Post('bulk-delete')
  @Permissions('voucher.delete')
  bulkDelete(@Body() body: { ids: number[] }) {
    return this.vouchers.removeMany(body.ids ?? []);
  }
}
