import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Public branding config used by the panel login page and layout theme. */
@Controller('admin-api/config')
export class BrandConfigController {
  constructor(private readonly config: ConfigService) {}

  @Get()
  get() {
    return {
      app_name: this.config.get<string>('APP_NAME') || 'LUCKYPANEL',
      group_name: this.config.get<string>('GROUP_NAME') || 'LUCKYSPIN',
      group_code: this.config.get<string>('GROUP_CODE') || '',
      primary_color: this.config.get<string>('GROUP_PRIMARY_COLOR') || '#0563c3',
      secondary_color: this.config.get<string>('GROUP_SECONDARY_COLOR') || '#000068',
      logo_url: this.config.get<string>('GROUP_URL_LOGO') || '',
      favicon_url: this.config.get<string>('GROUP_URL_FAVICON') || '',
    };
  }
}
