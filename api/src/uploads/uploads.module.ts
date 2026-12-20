// File storage shared by product images and purchase order attachments, plus the public image route.
import { Global, Module } from '@nestjs/common';
import { FilesController } from './files.controller';
import { FileStorageService } from './file-storage.service';

@Global()
@Module({
  controllers: [FilesController],
  providers: [FileStorageService],
  exports: [FileStorageService],
})
export class UploadsModule {}
