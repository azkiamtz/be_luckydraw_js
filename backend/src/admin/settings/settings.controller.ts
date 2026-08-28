import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { SettingsService } from './settings.service';

// Settings are gated behind authentication (a fix over the original widget
// which had no gate). Any authenticated panel user may view/save settings.
@UseGuards(JwtAuthGuard)
@Controller('admin-api/settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Post()
  update(@Body() body: { backend_domain?: string; terms?: string; zonk_text?: string }) {
    return this.settings.update(body);
  }
}
