import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const UPLOADS_ROOT = process.env.VERCEL ? '/tmp/sipk-uploads' : path.resolve('uploads');
const DOCS_DIR = path.join(UPLOADS_ROOT, 'private/docs');
export const PRODUCTS_DIR = path.join(UPLOADS_ROOT, 'public/products');

// Pastikan direktori dasar ada
fs.mkdirSync(DOCS_DIR, { recursive: true });
fs.mkdirSync(PRODUCTS_DIR, { recursive: true });

// Storage untuk dokumen izin legalitas UMKM (private)
const docStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const businessId = String(req.businessId || 'temp');
    const targetDir = path.join(DOCS_DIR, businessId);
    fs.mkdirSync(targetDir, { recursive: true });
    cb(null, targetDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const unique = crypto.randomUUID();
    cb(null, `${unique}${ext}`);
  },
});

export const uploadDoc = multer({
  storage: docStorage,
  limits: {
    fileSize: 2 * 1024 * 1024, // Maksimal 2 MB (AC-02-03)
  },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(
        AppError.validation(
          'Format berkas tidak didukung. Unggah berkas dalam format PDF atau JPG/PNG.',
          'INVALID_FILE_TYPE',
        ),
      );
    }
  },
});

// [PBI-03] Foto produk disimpan di memori dulu, lalu dikompresi Sharp ke WebP
// sebelum ditulis ke uploads/public/products (lihat utils/files.js).
export const MAX_FOTO_PRODUK = 5; // AC-03-04

export const uploadProductPhotos = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // Maksimal 5 MB per foto (AC-03-04)
    files: MAX_FOTO_PRODUK,
  },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          422,
          'INVALID_FILE_TYPE',
          'Format foto tidak didukung. Unggah foto dalam format JPG, PNG, atau WebP.',
        ),
      );
    }
  },
});
