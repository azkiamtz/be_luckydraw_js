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
import { UsersService, UserInput } from './users.service';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('admin-api/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Permissions('user.view')
  list(@Query() query: Record<string, unknown>) {
    return this.users.list(parseListQuery(query));
  }

  @Get('meta')
  @Permissions('user.view')
  meta() {
    return this.users.meta();
  }

  @Get(':id')
  @Permissions('user.view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.users.findOne(id);
  }

  @Post()
  @Permissions('user.create')
  create(@Body() body: UserInput) {
    return this.users.create(body);
  }

  @Put(':id')
  @Permissions('user.edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() body: UserInput) {
    return this.users.update(id, body);
  }

  @Delete(':id')
  @Permissions('user.delete')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.users.remove(id, user.id);
  }

  @Post('bulk-delete')
  @Permissions('user.delete')
  bulkDelete(@Body() body: { ids: number[] }, @CurrentUser() user: AuthUser) {
    return this.users.removeMany(body.ids ?? [], user.id);
  }
}
