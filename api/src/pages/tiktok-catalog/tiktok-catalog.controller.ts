import { Controller, Get, Param, Res, Version, VERSION_NEUTRAL } from '@nestjs/common';
import { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { TiktokCatalogService } from './tiktok-catalog.service';
import { IMAGE_NAME } from './tiktok-catalog-images';

@Controller()
export class TiktokCatalogController {
  constructor(private readonly catalog: TiktokCatalogService) {}

  @Version(VERSION_NEUTRAL)
  @Get('tiktok-feed.xml')
  getFeed(@Res() res: Response) {
    if (!this.catalog.enabled) return res.set('Cache-Control', 'no-store').sendStatus(404);
    const xml = this.catalog.feed;
    if (!xml) return res.set('Cache-Control', 'no-store').set('Retry-After', '60').sendStatus(503);
    return res.set('Cache-Control', 'public, max-age=60').type('application/xml; charset=utf-8').send(xml);
  }

  @Version(VERSION_NEUTRAL)
  @Throttle(600, 60) // separate route budget; never triggers conversion
  @Get('tiktok-images/:filename')
  async getImage(@Param('filename') filename: string, @Res() res: Response) {
    if (!this.catalog.enabled || !IMAGE_NAME.test(filename)) return res.set('Cache-Control', 'no-store').sendStatus(404);
    try {
      if (!await this.catalog.images.exists(filename)) return res.set('Cache-Control', 'no-store').sendStatus(404);
      return res.type('image/jpeg').sendFile(this.catalog.images.path(filename), {
        maxAge: '7d', immutable: true, dotfiles: 'deny',
      }, (error) => {
        if (error && !res.headersSent) res.set('Cache-Control', 'no-store').sendStatus(404);
      });
    } catch { return res.set('Cache-Control', 'no-store').sendStatus(503); }
  }
}
