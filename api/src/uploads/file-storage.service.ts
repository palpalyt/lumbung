// Reads and writes uploaded files inside UPLOAD_DIR. File names are always generated here
// (a random UUID + an extension from the checked mimetype), so a client can never pick a path.
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, ReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { EnvironmentVariables } from '../config/env.validation';
import { STORED_EXTENSION } from './upload-rules';

export type UploadFolder = 'products' | 'documents';

export interface StoredFile {
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
}

// A UUID plus one of our extensions. Anything else (like "../../.env") is refused.
const SAFE_FILENAME = /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

@Injectable()
export class FileStorageService {
  private readonly root: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.root = resolve(config.get('UPLOAD_DIR', { infer: true }));
  }

  /** Writes the files to disk. If one write fails, the ones already written are removed. */
  async save(folder: UploadFolder, files: Express.Multer.File[]): Promise<StoredFile[]> {
    await mkdir(join(this.root, folder), { recursive: true });
    const stored: StoredFile[] = [];
    try {
      for (const file of files) {
        const filename = `${randomUUID()}.${STORED_EXTENSION[file.mimetype]}`;
        await writeFile(join(this.root, folder, filename), file.buffer);
        stored.push({ filename, originalName: file.originalname, mimeType: file.mimetype, size: file.size });
      }
      return stored;
    } catch (error) {
      await this.remove(folder, stored.map((f) => f.filename));
      throw error;
    }
  }

  /** Best-effort delete: a file that is already gone is not an error. */
  async remove(folder: UploadFolder, filenames: string[]): Promise<void> {
    await Promise.all(filenames.map((name) => unlink(this.pathFor(folder, name)).catch(() => undefined)));
  }

  open(folder: UploadFolder, filename: string): ReadStream {
    const path = this.pathFor(folder, filename);
    if (!existsSync(path)) throw new NotFoundException('File not found');
    return createReadStream(path);
  }

  private pathFor(folder: UploadFolder, filename: string): string {
    if (!SAFE_FILENAME.test(filename)) throw new BadRequestException('Invalid file name');
    return join(this.root, folder, filename);
  }
}
