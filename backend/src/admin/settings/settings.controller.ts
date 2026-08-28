import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { CurrentUser } from '../../auth/permissions.decorator';
import { AuthUser } from '../../auth/auth.types';
import { SettingsService } from './settings.service';

// Settings are gated behind authentication (a fix over the original widget
// which had no gate). Any authenticated panel user may view/save settings.
// Toggling zonk_enabled is restricted to role `dev` inside SettingsService.
@UseGuards(JwtAuthGuard)
@Controller('admin-api/settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Post()
  update(
    @Body() body: { backend_domain?: string; terms?: string; zonk_text?: string; zonk_enabled?: boolean },
    @CurrentUser() user: AuthUser,
  ) {
    return this.settings.update(body, user);
  }
}
