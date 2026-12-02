// ============================================================================
// [PBI-03] Utilitas file foto produk (AC-03-05)
// PIC: Fariz
// Setiap foto dikompresi ke WebP < 300 KB (lebar maks 1200 px) + thumbnail 400 px.
// ============================================================================
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { AppError } from './AppError.js';
import { PRODUCTS_DIR } from '../middleware/upload.js';

export const MAX_FOTO_BYTES = 300 * 1024;
const MAX_WIDTH = 1200;
const FALLBACK_WIDTHS = [MAX_WIDTH, 1000, 800, 640];
const THUMB_WIDTH = 400;
// URL publik foto; folder uploads/public di-serve statis pada prefix /uploads.
const PUBLIC_PREFIX = '/uploads/products';

// Batasi ukuran piksel input supaya file "bom dekompresi" tidak menghabiskan memori.
const SHARP_OPTS = { limitInputPixels: 40_000_000, failOn: 'error' };

/**
 * Kompres buffer gambar ke WebP di bawah 300 KB (AC-03-05).
 * Tahap 1: lebar maks 1200 px, kualitas diturunkan 80 -> 40.
 * Tahap 2 (fallback foto sangat detail/berisik): lebar diperkecil 1000 -> 800 -> 640 px.
 */
export async function compressPhoto(buffer) {
  let out;
  try {
    for (const width of FALLBACK_WIDTHS) {
      for (let quality = 80; quality >= 40; quality -= 10) {
        out = await sharp(buffer, SHARP_OPTS)
          .rotate() // ikuti orientasi EXIF dari kamera HP
          .resize({ width, withoutEnlargement: true })
          .webp({ quality })
          .toBuffer();
        if (out.length <= MAX_FOTO_BYTES) return out;
      }
    }
  } catch {
    // Isi file bukan gambar valid walau ekstensi/mimetype mengaku gambar.
    throw new AppError(422, 'INVALID_FILE_TYPE', 'File bukan gambar yang valid. Unggah foto JPG, PNG, atau WebP.');
  }
  throw new AppError(422, 'FILE_TOO_LARGE', 'Foto terlalu besar untuk dikompresi di bawah 300 KB. Gunakan foto lain.');
}

/** Thumbnail 400 px untuk kartu katalog (AC-05-03). */
export async function makeThumbnail(buffer) {
  return sharp(buffer, SHARP_OPTS)
    .rotate()
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: 70 })
    .toBuffer();
}

/**
 * Proses 1 foto upload -> tulis foto utama + thumbnail ke uploads/public/products/<productId>/.
 * Mengembalikan subdokumen { path, thumb, ukuran } untuk Product.fotos.
 */
export async function saveProductPhoto(productId, buffer) {
  const main = await compressPhoto(buffer);
  const thumb = await makeThumbnail(main);

  const dir = path.join(PRODUCTS_DIR, String(productId));
  await fs.mkdir(dir, { recursive: true });
  const name = crypto.randomUUID();
  await fs.writeFile(path.join(dir, `${name}.webp`), main);
  await fs.writeFile(path.join(dir, `${name}_thumb.webp`), thumb);

  return {
    path: `${PUBLIC_PREFIX}/${productId}/${name}.webp`,
    thumb: `${PUBLIC_PREFIX}/${productId}/${name}_thumb.webp`,
    ukuran: main.length,
  };
}

/** Hapus file foto berdasarkan URL publiknya. Aman bila file sudah tidak ada. */
export async function removeProductPhotoFiles(foto) {
  for (const url of [foto.path, foto.thumb]) {
    if (!url?.startsWith(`${PUBLIC_PREFIX}/`)) continue;
    const rel = url.slice(PUBLIC_PREFIX.length + 1);
    const full = path.resolve(PRODUCTS_DIR, rel);
    if (!full.startsWith(PRODUCTS_DIR + path.sep)) continue; // cegah path traversal
    await fs.rm(full, { force: true });
  }
}

/** Hapus seluruh folder foto sebuah produk (dipakai saat draf dihapus). */
export async function removeProductPhotoDir(productId) {
  await fs.rm(path.join(PRODUCTS_DIR, String(productId)), { recursive: true, force: true });
}
