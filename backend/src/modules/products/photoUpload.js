// ============================================================================
// [PBI-03] Guard unggahan foto produk: ubah error Multer jadi pesan yang jelas.
// PIC: Fariz
// ============================================================================
import multer from 'multer';
import { MAX_FOTO_PRODUK, uploadProductPhotos } from '../../middleware/upload.js';
import { AppError } from '../../utils/AppError.js';

export function productPhotos(req, res, next) {
  uploadProductPhotos.array('fotos', MAX_FOTO_PRODUK)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(422, 'FILE_TOO_LARGE', 'Ukuran foto melebihi 5 MB. Pilih foto yang lebih kecil.'));
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(
          new AppError(
            422,
            'TOO_MANY_PHOTOS',
            `Maksimal ${MAX_FOTO_PRODUK} foto per produk, dikirim pada kolom "fotos".`,
          ),
        );
      }
      return next(new AppError(422, 'INVALID_UPLOAD', 'Foto gagal diunggah. Coba lagi.'));
    }
    return next(err);
  });
}
