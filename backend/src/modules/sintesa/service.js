// ============================================================================
// [PBI-14] Service Sintesa (backend/src/modules/sintesa/service.js)
// Rekayasa Proses Bisnis (BPR) Digital SOP Rumah Kemasan SINTESA Dinkop Lebak
// ============================================================================

import SintesaRequest from '../../models/SintesaRequest.js';
import SintesaQuota from '../../models/SintesaQuota.js';
import BusinessProfile from '../../models/BusinessProfile.js';
import Product from '../../models/Product.js';
import LegalDocument from '../../models/LegalDocument.js';
import { generateCode } from '../../utils/codeGenerator.js';
import { AppError } from '../../utils/AppError.js';
import { auditLog } from '../../utils/auditLog.js';
import { ROLES } from '../../constants/roles.js';

export const sintesaService = {
  /**
   * AC-14-04: Kuota Subsidi Cetak Kemasan Tahun Berjalan
   */
  async getQuota() {
    const tahun = new Date().getFullYear();
    let q = await SintesaQuota.findOne({ tahun });
    if (!q) {
      q = await SintesaQuota.create({ tahun, total: 100, terpakai: 0 });
    }
    return {
      tahun: q.tahun,
      total: q.total,
      terpakai: q.terpakai,
      sisa: Math.max(0, q.total - q.terpakai),
    };
  },

  /**
   * AC-14-01 & AC-14-03: Cek Kelayakan & Daftar Produk Memenuhi Syarat
   */
  async checkEligibility(userId) {
    const profile = await BusinessProfile.findOne({ userId });
    if (!profile) {
      return {
        eligible: false,
        reasons: ['Profil usaha belum dilengkapi.'],
        message: 'Profil usaha belum dilengkapi',
        products: [],
        eligibleProducts: [],
      };
    }

    const hasValidNib = await LegalDocument.exists({
      businessId: profile._id,
      jenis: 'nib',
      $or: [{ statusVerifikasi: 'valid' }, { status: 'valid' }],
    });

    const tahun = new Date().getFullYear();
    const alreadyAppliedThisYear = await SintesaRequest.exists({
      businessId: profile._id,
      tahun,
      status: { $nin: ['ditolak', 'dibatalkan'] },
    });

    const curatedProducts = await Product.find({
      businessId: profile._id,
      statusKurasi: 'terkurasi',
    }).select('nama kategori subKomoditas satuan gradeKurasi');

    const eligible = Boolean(hasValidNib && !alreadyAppliedThisYear && curatedProducts.length > 0);
    const reasons = [];
    if (!hasValidNib) reasons.push('Dokumen NIB belum berstatus Valid dari verifikator dinas.');
    if (alreadyAppliedThisYear) {
      reasons.push('Unit usaha Anda sudah memanfaatkan jatah 1x fasilitasi Sintesa pada tahun ini.');
    }
    if (curatedProducts.length === 0) {
      reasons.push('Belum memiliki produk yang lulus kurasi resmi dinas (Grade A/B).');
    }

    return {
      eligible,
      hasValidNib: Boolean(hasValidNib),
      alreadyAppliedThisYear: Boolean(alreadyAppliedThisYear),
      curatedProductsCount: curatedProducts.length,
      profil: {
        namaUsaha: profile.namaUsaha,
        kecamatan: profile.kecamatan,
        nib: profile.nib,
        waUsaha: profile.waUsaha,
      },
      products: curatedProducts,
      eligibleProducts: curatedProducts,
      reasons,
      message: !hasValidNib
        ? 'Dokumen NIB belum berstatus valid dari dinas'
        : alreadyAppliedThisYear
        ? 'Anda sudah memanfaatkan kuota fasilitasi Sintesa untuk tahun ini'
        : curatedProducts.length === 0
        ? 'Belum ada produk yang lulus kurasi resmi dinas'
        : 'Usaha Anda memenuhi syarat fasilitasi Rumah Kemasan Sintesa',
    };
  },

  /**
   * Tahap 1 Digital: Pengajuan & Brief Konsultasi Digital (memangkas antrean fisik Front Office)
   */
  async createRequest({
    businessId,
    productId,
    jenisFasilitasi,
    metodeKonsultasi = 'daring',
    spesifikasiKemasan,
    kondisiKemasan,
    targetPasar,
    fotoKemasan = [],
    usulanJadwal,
    userId,
  }) {
    const eligibility = await this.checkEligibility(userId);
    if (!eligibility.eligible) {
      throw new AppError(eligibility.message, 422);
    }

    const product = await Product.findOne({ _id: productId, businessId, statusKurasi: 'terkurasi' });
    if (!product) {
      throw new AppError('Produk yang dipilih belum lulus kurasi resmi', 422);
    }

    let tglUsulan = new Date();
    if (usulanJadwal) {
      tglUsulan = new Date(usulanJadwal);
      if (metodeKonsultasi === 'tatap_muka') {
        const minDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        if (tglUsulan < minDate) {
          throw new AppError('Usulan jadwal tatap muka minimal 2 hari ke depan', 422);
        }
      }
    }

    const tahun = new Date().getFullYear();
    const kode = await generateCode('SIN');

    const reqDoc = await SintesaRequest.create({
      kode,
      businessId,
      productId,
      tahun,
      jenisFasilitasi,
      metodeKonsultasi,
      spesifikasiKemasan: {
        jenisBahan:
          spesifikasiKemasan?.jenisBahan || 'Standing Pouch Aluminium Foil + Ziplock',
        ukuranKemasan: spesifikasiKemasan?.ukuranKemasan || '250g (14x22 cm)',
        jumlahCetak: Number(spesifikasiKemasan?.jumlahCetak) || 500,
      },
      kondisiKemasan,
      targetPasar,
      fotoKemasan,
      usulanJadwal: tglUsulan,
      status: 'diajukan',
      timeline: [
        {
          at: new Date(),
          oleh: userId,
          status: 'diajukan',
          catatan:
            metodeKonsultasi === 'daring'
              ? 'Brief pemesanan kemasan diterima digital (tanpa antre Front Office)'
              : 'Pengajuan diterima digital dengan permohonan sesi konsultasi tatap muka',
        },
      ],
    });

    await auditLog.write({
      actorId: userId,
      action: 'SINTESA_REQUEST_CREATED',
      entity: 'SintesaRequest',
      entityId: reqDoc._id,
      meta: { kode, jenisFasilitasi, metodeKonsultasi },
    });

    return reqDoc;
  },

  async getMyRequests(userId) {
    const profile = await BusinessProfile.findOne({ userId });
    if (!profile) return [];

    return SintesaRequest.find({ businessId: profile._id })
      .populate('productId', 'nama kategori subKomoditas satuan gradeKurasi')
      .sort({ createdAt: -1 });
  },

  async getById(id, user) {
    const doc = await SintesaRequest.findById(id)
      .populate('businessId', 'namaUsaha kecamatan nib waUsaha')
      .populate('productId', 'nama kategori satuan gradeKurasi');

    if (!doc) throw new AppError('Dokumen pengajuan Sintesa tidak ditemukan', 404);

    if (user.role === ROLES.UMKM) {
      const profile = await BusinessProfile.findOne({ userId: user.id });
      if (String(doc.businessId._id || doc.businessId) !== String(profile?._id)) {
        throw new AppError('Anda bukan pemilik pengajuan ini', 403);
      }
    }

    return doc;
  },

  async cancelRequest(id, userId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);

    if (!['diajukan', 'dijadwalkan'].includes(doc.status)) {
      throw new AppError(`Pengajuan dengan status '${doc.status}' tidak dapat dibatalkan`, 409);
    }

    doc.status = 'dibatalkan';
    doc.timeline.push({
      at: new Date(),
      oleh: userId,
      status: 'dibatalkan',
      catatan: 'Dibatalkan mandiri oleh Pelaku UMKM sebelum masuk desain/produksi',
    });
    await doc.save();

    return doc;
  },

  async listAll({ status }) {
    const filter = {};
    if (status) filter.status = status;

    return SintesaRequest.find(filter)
      .populate('businessId', 'namaUsaha kecamatan nib waUsaha')
      .populate('productId', 'nama kategori satuan gradeKurasi')
      .sort({ createdAt: -1 });
  },

  /**
   * Opsional bila UMKM memilih konsultasi tatap muka (SOP Tahap 02)
   */
  async setSchedule(id, { jadwalFinal }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['diajukan', 'dijadwalkan'].includes(doc.status)) {
      throw new AppError(
        `Penjadwalan tidak dapat dilakukan pada status '${doc.status}'`,
        409,
      );
    }

    doc.status = 'dijadwalkan';
    doc.jadwalFinal = new Date(jadwalFinal);
    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'dijadwalkan',
      catatan: `Sesi konsultasi ditetapkan pada ${new Date(jadwalFinal).toLocaleDateString('id-ID')}`,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_SCHEDULED',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode, jadwalFinal },
    });

    return doc;
  },

  /**
   * Tahap 2 Digital (SOP Tahap 03 - Estimasi 1-4 Jam):
   * Penetapan Desainer + Draf Proofing Digital & Pemotongan Kuota Subsidi Atomik.
   * Dapat langsung dipicu dari 'diajukan' (jalur cepat digital), 'dijadwalkan', atau pembaruan draf pada 'desain_dikerjakan'.
   */
  async setDesigner(id, { desainerNama, tautanDesain, catatanDesainer }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['diajukan', 'dijadwalkan', 'desain_dikerjakan'].includes(doc.status)) {
      throw new AppError(
        `Desainer tidak dapat diubah karena pesanan sudah berada pada status '${doc.status}'`,
        409,
      );
    }

    const tahun = doc.tahun || new Date().getFullYear();

    // Potong kuota hanya 1 kali saat pertama kali masuk tahap desain
    if (['diajukan', 'dijadwalkan'].includes(doc.status)) {
      const q = await SintesaQuota.findOneAndUpdate(
        { tahun, $expr: { $lt: ['$terpakai', '$total'] } },
        { $inc: { terpakai: 1 } },
        { new: true },
      );

      if (!q) {
        throw new AppError('Kuota subsidi cetak kemasan dinas tahun ini sudah habis', 409);
      }
    }

    doc.status = 'desain_dikerjakan';
    doc.desainerNama = desainerNama;
    if (tautanDesain !== undefined) doc.tautanDesain = tautanDesain;
    if (catatanDesainer !== undefined) doc.catatanDesainer = catatanDesainer;

    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'desain_dikerjakan',
      catatan: `Desain kemasan dikerjakan oleh ${desainerNama} (SLA SOP: 1–4 jam).${
        catatanDesainer ? ` Catatan draf: ${catatanDesainer}` : ''
      }`,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_DESIGN_ASSIGNED',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode, desainerNama },
    });

    return doc;
  },

  /**
   * ACC Desain secara Daring oleh UMKM (tanpa harus datang fisik ke kantor!)
   * Otomatis meneruskan antrean ke Ruang Cetak & Produksi Packaging (SOP Tahap 04-05).
   */
  async approveDesignByUmkm(id, { catatanAcc }, userId) {
    const profile = await BusinessProfile.findOne({ userId });
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);

    if (!profile || String(doc.businessId) !== String(profile._id)) {
      throw new AppError('Anda bukan pemilik pengajuan ini', 403);
    }
    if (doc.status !== 'desain_dikerjakan') {
      throw new AppError('ACC desain hanya dapat dilakukan saat status Desain Dikerjakan', 409);
    }

    const prevProduksi = doc.produksiInfo?.toObject
      ? doc.produksiInfo.toObject()
      : doc.produksiInfo || {};

    doc.accDesainAt = new Date();
    doc.status = 'produksi_qc';
    doc.produksiInfo = {
      ...prevProduksi,
      operatorCetak: prevProduksi.operatorCetak || 'Unit Mesin Cetak Rotogravure/Digital SINTESA',
      operatorPackaging: prevProduksi.operatorPackaging || 'Unit Finishing Packaging SINTESA',
      estimasiSelesai: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
    };
    doc.timeline.push({
      at: new Date(),
      oleh: userId,
      status: 'produksi_qc',
      catatan: `Desain di-ACC secara daring oleh UMKM${
        catatanAcc ? ` ("${catatanAcc}")` : ''
      }. Otomatis masuk antrean Mesin Cetak & Produksi Packaging.`,
    });
    await doc.save();

    await auditLog.write({
      actorId: userId,
      action: 'SINTESA_DESIGN_APPROVED_ONLINE',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode },
    });

    return doc;
  },

  /**
   * Tahap 3 Digital (SOP Tahap 04 Cetak 1-4 Jam & Tahap 05 Produksi Packaging 3-7 Jam):
   * Staf memasukkan ke antrean Cetak & Produksi Packaging
   */
  async startProduction(id, { operatorCetak, operatorPackaging, estimasiHari = 4 }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['desain_dikerjakan', 'produksi_qc'].includes(doc.status)) {
      throw new AppError(
        `Proses cetak & produksi hanya dapat dimulai dari tahap desain (status saat ini: '${doc.status}')`,
        409,
      );
    }

    const prevProduksi = doc.produksiInfo?.toObject
      ? doc.produksiInfo.toObject()
      : doc.produksiInfo || {};

    doc.status = 'produksi_qc';
    if (!doc.accDesainAt) doc.accDesainAt = new Date();
    doc.produksiInfo = {
      ...prevProduksi,
      operatorCetak: operatorCetak || 'Unit Mesin Cetak SINTESA',
      operatorPackaging: operatorPackaging || 'Unit Finishing Packaging SINTESA',
      estimasiSelesai: new Date(Date.now() + Number(estimasiHari || 4) * 24 * 60 * 60 * 1000),
    };
    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'produksi_qc',
      catatan: `Masuk antrean Cetak (${doc.produksiInfo.operatorCetak}, SLA 1–4 jam) & Produksi Packaging (${doc.produksiInfo.operatorPackaging}, SLA 3–7 jam).`,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_PRODUCTION_STARTED',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode, operatorCetak, operatorPackaging },
    });

    return doc;
  },

  /**
   * Tahap 4A Digital (SOP Tahap 06 Quality Control Manajer 1-3 Jam):
   * Menandai Lolos QC & mengirim notifikasi Siap Diambil di Front Office (UMKM cukup datang 1x!)
   */
  async markReadyForPickup(id, { qcManajerNama, catatanQc }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['produksi_qc', 'desain_dikerjakan'].includes(doc.status)) {
      throw new AppError(
        `Verifikasi Lolos QC tidak dapat dilakukan pada status '${doc.status}'`,
        409,
      );
    }

    const prevProduksi = doc.produksiInfo?.toObject
      ? doc.produksiInfo.toObject()
      : doc.produksiInfo || {};

    doc.status = 'siap_diambil';
    if (!doc.accDesainAt) doc.accDesainAt = new Date();
    doc.produksiInfo = {
      ...prevProduksi,
      qcManajerNama: qcManajerNama || 'Manajer QC Rumah Kemasan SINTESA',
      qcPassedAt: new Date(),
      catatanQc: catatanQc || 'Cetakan presisi, warna sesuai, segel kemasan rapat (Lolos QC).',
    };
    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'siap_diambil',
      catatan: `Lolos Quality Control oleh ${doc.produksiInfo.qcManajerNama}. Produk kemasan (${
        doc.spesifikasiKemasan?.jumlahCetak || 500
      } pcs) SIAP DIAMBIL di Front Office Rumah Kemasan.`,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_QC_PASSED_READY',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode, qcManajerNama: doc.produksiInfo.qcManajerNama },
    });

    return doc;
  },

  /**
   * Tahap 4B Digital (SOP Penyerahan Produk Kemasan oleh Front Office):
   * Serah terima fisik 1 kali kunjungan selesai.
   */
  async completeRequest(id, { catatanHasil, diserahkanOleh }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['siap_diambil', 'produksi_qc', 'desain_dikerjakan'].includes(doc.status)) {
      throw new AppError(
        `Penyerahan kemasan tidak dapat dicatat pada status '${doc.status}'`,
        409,
      );
    }

    const prevProduksi = doc.produksiInfo?.toObject
      ? doc.produksiInfo.toObject()
      : doc.produksiInfo || {};

    doc.status = 'selesai';
    doc.catatanHasil =
      catatanHasil || 'Produk kemasan telah lolos QC dan diserahkan kepada pelaku UMKM di Front Office.';
    doc.produksiInfo = {
      ...prevProduksi,
      diserahkanOleh: diserahkanOleh || 'Front Office Rumah Kemasan SINTESA',
      diserahkanAt: new Date(),
    };
    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'selesai',
      catatan: doc.catatanHasil,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_COMPLETED',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode },
    });

    return doc;
  },

  async rejectRequest(id, { alasan }, stafId) {
    const doc = await SintesaRequest.findById(id);
    if (!doc) throw new AppError('Dokumen tidak ditemukan', 404);
    if (!['diajukan', 'dijadwalkan'].includes(doc.status)) {
      throw new AppError(
        `Pengajuan pada status '${doc.status}' sudah diproses dan tidak dapat ditolak`,
        409,
      );
    }

    doc.status = 'ditolak';
    doc.alasanTolak = alasan || 'Tidak memenuhi kriteria fasilitasi';
    doc.timeline.push({
      at: new Date(),
      oleh: stafId,
      status: 'ditolak',
      catatan: doc.alasanTolak,
    });
    await doc.save();

    await auditLog.write({
      actorId: stafId,
      action: 'SINTESA_REJECTED',
      entity: 'SintesaRequest',
      entityId: doc._id,
      meta: { kode: doc.kode, alasan },
    });

    return doc;
  },
};

export default sintesaService;
