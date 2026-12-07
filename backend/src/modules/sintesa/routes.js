// ============================================================================
// [PBI-14] Rute Sintesa (backend/src/modules/sintesa/routes.js)
// ============================================================================

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireActiveUmkm } from '../../middleware/requireActiveUmkm.js';
import { ROLES } from '../../constants/roles.js';
import sintesaController from './controller.js';

const router = Router();

// Kuota subsidi cetak kemasan dinas (Semua login)
router.get(
  '/kuota',
  authenticate,
  authorize(ROLES.UMKM, ROLES.STAF, ROLES.KABID),
  sintesaController.getQuota,
);

// Cek kelayakan & daftar produk terkurasi (UMKM)
router.get(
  '/syarat',
  authenticate,
  authorize(ROLES.UMKM),
  requireActiveUmkm,
  sintesaController.checkEligibility,
);

// Pengajuan Sintesa saya (UMKM)
router.get('/mine', authenticate, authorize(ROLES.UMKM), sintesaController.getMine);

// Buat pengajuan baru (UMKM)
router.post(
  '/',
  authenticate,
  authorize(ROLES.UMKM),
  requireActiveUmkm,
  sintesaController.create,
);

// Antrean semua pengajuan Sintesa (Staf, Kabid)
router.get('/', authenticate, authorize(ROLES.STAF, ROLES.KABID), sintesaController.listAll);

// Detail pengajuan
router.get(
  '/:id',
  authenticate,
  authorize(ROLES.UMKM, ROLES.STAF, ROLES.KABID),
  sintesaController.getById,
);

// Batalkan pengajuan (UMKM)
router.post('/:id/batalkan', authenticate, authorize(ROLES.UMKM), sintesaController.cancel);

// ACC desain secara daring oleh UMKM -> otomatis masuk produksi cetak!
router.post(
  '/:id/acc-desain',
  authenticate,
  authorize(ROLES.UMKM),
  requireActiveUmkm,
  sintesaController.approveDesign,
);

// Atur jadwal konsultasi tatap muka (Staf, Kabid - opsional bila tatap_muka)
router.post(
  '/:id/jadwal',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.setSchedule,
);

// Tetapkan desainer, kirim proofing & potong kuota cetak (Staf, Kabid)
router.post(
  '/:id/desainer',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.setDesigner,
);

// Masuk proses cetak & produksi packaging (Staf, Kabid)
router.post(
  '/:id/produksi',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.startProduction,
);

// Tandai Lolos Quality Control Manajer & Siap Diambil di Front Office (Staf, Kabid)
router.post(
  '/:id/siap-diambil',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.markReadyForPickup,
);

// Penyerahan produk kemasan selesai (Staf, Kabid)
router.post(
  '/:id/selesai',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.complete,
);

// Tolak dengan alasan (Staf, Kabid)
router.post(
  '/:id/tolak',
  authenticate,
  authorize(ROLES.STAF, ROLES.KABID),
  sintesaController.reject,
);

export default router;
