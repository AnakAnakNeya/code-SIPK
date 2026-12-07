// ============================================================================
// [PBI-04] Pengajuan & Verifikasi Kurasi (FR-04)
// PIC: Abdullah
// ============================================================================
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './controller.js';
import { keputusanSchema, listQuerySchema, rekomendasiSchema, tahapSchema } from './schemas.js';

const router = Router();

// Catatan: urutan rute penting. '/mine' harus di atas '/:id'.

// [AC-04-03] Antrean staf (default menunggu_verifikasi + dalam_pemeriksaan).
// Kabid memakai ?status=menunggu_approval untuk daftar "Menunggu Persetujuan" (AC-04-12).
router.get('/', authenticate, authorize('staf'), validate(listQuerySchema, 'query'), controller.list);

// [AC-04-19] Status pengajuan milik UMKM yang login.
router.get('/mine', authenticate, authorize('umkm'), controller.mine);

// Detail: staf/kabid semua, UMKM hanya miliknya (dicek di service).
router.get('/:id', authenticate, authorize('staf', 'umkm'), controller.detail);

// [AC-04-04] Ambil pengajuan (klaim atomik).
router.post('/:id/ambil', authenticate, authorize('staf'), controller.ambil);

// [AC-04-06 s/d AC-04-09] Isi hasil pemeriksaan tahap 1..3.
router.patch(
  '/:id/tahap/:n',
  authenticate,
  authorize('staf'),
  (req, res, next) => {
    const n = Number(req.params.n);
    if (!Number.isInteger(n) || n < 1 || n > 3) {
      return res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Tahap harus berupa angka 1 sampai 3.' },
      });
    }
    return next();
  },
  validate(tahapSchema),
  controller.tahap,
);

// [AC-04-10 s/d AC-04-12] Rekomendasi staf.
router.post('/:id/rekomendasi', authenticate, authorize('staf'), validate(rekomendasiSchema), controller.rekomendasi);

// [AC-04-13 s/d AC-04-16] Keputusan akhir: hanya kabid (staf mendapat 403).
router.post('/:id/keputusan', authenticate, authorize('kabid'), validate(keputusanSchema), controller.keputusan);

// [AC-04-17] UMKM mengajukan ulang setelah memperbaiki.
router.post('/:id/ajukan-ulang', authenticate, authorize('umkm'), controller.ajukanUlang);

export default router;
