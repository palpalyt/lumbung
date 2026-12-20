// What files we accept. Both the mimetype (what the browser claims) and the extension must be
// on the list, and they must match each other, so "invoice.pdf.exe" or a .txt renamed to image/png
// is refused. Wrong type -> 400; too large -> 413 (Nest turns Multer's LIMIT_FILE_SIZE into 413).
import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { memoryStorage } from 'multer';
import { extname } from 'node:path';

export type UploadKind = 'image' | 'document';

const ALLOWED: Record<UploadKind, Record<string, string[]>> = {
  image: {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/webp': ['.webp'],
  },
  document: {
    'application/pdf': ['.pdf'],
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
  },
};

export const MAX_PRODUCT_IMAGES = 5;
const MAX_SIZE: Record<UploadKind, number> = { image: 2 * 1024 * 1024, document: 5 * 1024 * 1024 };

/** The extension we store a file under. It comes from the checked mimetype, never the client's name. */
export const STORED_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function uploadOptions(kind: UploadKind): MulterOptions {
  return {
    // Files are kept in memory until the service has checked everything else (the product
    // exists, the 5-image limit), so a rejected request never leaves a file on disk.
    storage: memoryStorage(),
    limits: { fileSize: MAX_SIZE[kind], files: kind === 'image' ? MAX_PRODUCT_IMAGES : 1 },
    fileFilter: (_req, file, callback) => {
      const extensions = ALLOWED[kind][file.mimetype];
      if (!extensions || !extensions.includes(extname(file.originalname).toLowerCase())) {
        const allowed = kind === 'image' ? 'JPEG, PNG or WebP images' : 'PDF, JPEG or PNG files';
        callback(new BadRequestException(`Only ${allowed} are allowed`), false);
        return;
      }
      callback(null, true);
    },
  };
}
