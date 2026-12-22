import { Request, Response } from 'express';
import * as uploadService from '../services/upload.service';
import { AppError } from '../utils/errors';

export async function uploadImage(req: Request, res: Response) {
  if (!req.file) {
    throw new AppError(400, 'No image file provided');
  }
  const imageUrl = await uploadService.processAndSaveImage(req.file.buffer);
  res.status(201).json({ image_url: imageUrl });
}
