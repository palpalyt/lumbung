// Serves product images publicly (an <img> tag can't send a login token). The file name must
// be one of ours, so "../" tricks are refused before the disk is touched.
import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { extname } from 'node:path';
import { Public } from '../common/decorators/auth.decorators';
import { FileStorageService } from './file-storage.service';

const CONTENT_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(private readonly storage: FileStorageService) {}

  @Public()
  @Get('products/:filename')
  productImage(@Param('filename') filename: string, @Res({ passthrough: true }) res: Response) {
    const stream = this.storage.open('products', filename);
    res.set({
      'Content-Type': CONTENT_TYPES[extname(filename)],
      // Names are random and never reused, so browsers may cache them for a long time.
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    return new StreamableFile(stream);
  }
}
