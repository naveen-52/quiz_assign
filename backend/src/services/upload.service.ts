import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { AppError } from '../utils/errors';

const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

export async function processAndSaveImage(buffer: Buffer): Promise<string> {
  try {
    const meta = await sharp(buffer).metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
      throw new AppError(400, 'File content is not a valid JPG, PNG, or WebP image');
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${crypto.randomUUID()}.webp`;
    const outPath = path.join(UPLOAD_DIR, filename);

    await sharp(buffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(outPath);

    return `/uploads/${filename}`;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, 'Invalid or corrupted image file');
  }
}
