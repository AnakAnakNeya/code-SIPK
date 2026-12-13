// ============================================================================
// [PBI-15] Service Dashboard (backend/src/modules/dashboard/service.js)
// PIC: Naila | Metrik Eksekutif Dinas Koperasi & UKM, Dasbor UMKM, & Dasbor Mitra
// ============================================================================

import ExcelJS from 'exceljs';
import User from '../../models/User.js';
import Product from '../../models/Product.js';
import RFQ from '../../models/RFQ.js';
import RFQAllocation from '../../models/RFQAllocation.js';
import PurchaseOrder from '../../models/PurchaseOrder.js';
import BusinessProfile from '../../models/BusinessProfile.js';
import LegalDocument from '../../models/LegalDocument.js';
import KurasiSubmission from '../../models/KurasiSubmission.js';
import SintesaRequest from '../../models/SintesaRequest.js';
import SintesaQuota from '../../models/SintesaQuota.js';
import Event from '../../models/Event.js';
import EventRegistration from '../../models/EventRegistration.js';
import ForumThread from '../../models/ForumThread.js';
import { KECAMATAN } from '../../constants/kecamatan.js';
import { DINKOP_UMKM_CENSUS } from '../../constants/dinkopCensusData.js';

const DOC_LABELS = {
  nib: 'NIB OSS-RBA',
  spp_irt: 'SPP-IRT',
  halal: 'Sertifikat Halal',
  uji_umur_simpan: 'Uji Umur Simpan',
  hak_merek: 'HKI Merek',
};

export const dashboardService = {
  /**
   * AC-15-01 s/d AC-15-05: Dasbor Analitik Eksekutif Dinas (Selalu sinkron dengan DB)
   */
  async getDinasKpi(periode = '30d') {
    const now = new Date();
    let startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (periode === '90d') {
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (periode === 'tahun') {
      startDate = new Date(now.getFullYear(), 0, 1);
    }

    // 4 Kartu KPI Utama + metrik kontekstual (AC-15-01)
    const [
      umkmTerdaftar,
      umkmBaruPeriode,
      produkLolosKurasi,
      totalProduk,
      rfqTerpenuhi,
      rfqTerbukaCount,
      antreanSintesa,
      kuotaSintesa,
    ] = await Promise.all([
      User.countDocuments({ role: 'umkm', status: 'aktif' }),
      User.countDocuments({ role: 'umkm', status: 'aktif', createdAt: { $gte: startDate } }),
      Product.countDocuments({ statusKurasi: 'terkurasi' }),
      Product.countDocuments({}),
      RFQ.countDocuments({ status: 'terpenuhi' }),
      RFQ.countDocuments({ status: 'terbuka' }),
      SintesaRequest.countDocuments({
        status: {
          $in: ['diajukan', 'dijadwalkan', 'desain_dikerjakan', 'produksi_qc', 'siap_diambil'],
        },
      }),
      SintesaQuota.findOne({ tahun: now.getFullYear() }).lean(),
    ]);

    // Ringkasan Antrean Lintas Modul (AC-15-03)
    const [
      akunMenunggu,
      kurasiMenungguVerifikasi,
      kurasiDalamPemeriksaan,
      kurasiMenungguApproval,
      rfqMenungguVerifikasi,
      rfqKuotaPenuh,
      totalKurasiSubmissions,
    ] = await Promise.all([
      User.countDocuments({ role: 'umkm', status: 'menunggu_persetujuan' }),
      KurasiSubmission.countDocuments({ status: 'menunggu_verifikasi' }),
      KurasiSubmission.countDocuments({ status: 'dalam_pemeriksaan' }),
      KurasiSubmission.countDocuments({ status: 'menunggu_approval' }),
      RFQ.countDocuments({ status: 'menunggu_verifikasi' }),
      RFQ.countDocuments({ status: 'proses_verifikasi' }),
      KurasiSubmission.countDocuments({}),
    ]);

    // Daftar Nyata Antrean Verifikasi Kurasi yang terhubung langsung ke /dinas/kurasi
    const rawAntrean = await KurasiSubmission.find({
      status: { $in: ['menunggu_verifikasi', 'dalam_pemeriksaan', 'menunggu_approval'] },
    })
      .populate('productId', 'nama kategori subKomoditas satuan hargaAcuan')
      .populate('businessId', 'namaUsaha kecamatan nib kategoriUtama')
      .populate('assignedTo', 'nama')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const bizIds = [...new Set(rawAntrean.map((s) => s.businessId?._id).filter(Boolean))];
    const docsForQueue = bizIds.length
      ? await LegalDocument.find({ businessId: { $in: bizIds } })
          .select('businessId jenis statusVerifikasi')
          .lean()
      : [];

    const docsByBiz = new Map();
    for (const d of docsForQueue) {
      const key = String(d.businessId);
      if (!docsByBiz.has(key)) docsByBiz.set(key, []);
      docsByBiz.get(key).push(DOC_LABELS[d.jenis] || d.jenis.toUpperCase());
    }

    const antreanVerifikasi = rawAntrean.map((s) => ({
      _id: String(s._id),
      kode: s.kode,
      status: s.status,
      putaran: s.putaran || 1,
      createdAt: s.createdAt,
      produk: s.productId?.nama || 'Produk UMKM',
      kategori: s.productId?.kategori || 'olahan_pangan',
      subKomoditas: s.productId?.subKomoditas || '',
      usaha: s.businessId?.namaUsaha || 'Unit Usaha UMKM',
      kecamatan: s.businessId?.kecamatan || 'Lebak',
      nib: s.businessId?.nib || '-',
      dokumen: (docsByBiz.get(String(s.businessId?._id)) || ['NIB OSS-RBA']).join(', '),
      assignedTo: s.assignedTo?.nama || null,
    }));

    // Sebaran UMKM Aktif & Kelengkapan Legalitas per 28 Kecamatan (AC-15-02)
    const activeProfiles = await BusinessProfile.find({})
      .populate('userId', 'status role')
      .select('kecamatan kategoriUtama userId')
      .lean();

    const onlyActiveProfiles = activeProfiles.filter(
      (p) => p.userId?.role === 'umkm' && p.userId?.status === 'aktif',
    );
    const allActiveBizIds = onlyActiveProfiles.map((p) => p._id);
    const validDocs = allActiveBizIds.length
      ? await LegalDocument.find({
          businessId: { $in: allActiveBizIds },
          statusVerifikasi: 'valid',
        })
          .select('businessId jenis')
          .lean()
      : [];

    const validTypesByBiz = new Map();
    for (const d of validDocs) {
      const key = String(d.businessId);
      if (!validTypesByBiz.has(key)) validTypesByBiz.set(key, new Set());
      validTypesByBiz.get(key).add(d.jenis);
    }

    const kecStats = Object.fromEntries(KECAMATAN.map((k) => [k, { aktif: 0, legal: 0 }]));
    for (const p of onlyActiveProfiles) {
      if (!kecStats[p.kecamatan]) continue;
      kecStats[p.kecamatan].aktif += 1;
      const required =
        p.kategoriUtama === 'kriya_tenun'
          ? ['nib']
          : ['nib', 'spp_irt', 'halal', 'uji_umur_simpan'];
      const owned = validTypesByBiz.get(String(p._id)) || new Set();
      if (required.every((r) => owned.has(r))) {
        kecStats[p.kecamatan].legal += 1;
      }
    }

    const maxAktif = Math.max(1, ...Object.values(kecStats).map((s) => s.aktif));
    const sebaranKecamatan = KECAMATAN.map((kec) => {
      const st = kecStats[kec] || { aktif: 0, legal: 0 };
      return {
        kecamatan: kec,
        aktif: st.aktif,
        legal: st.legal,
        pctAktif: st.aktif > 0 ? Math.max(12, Math.round((st.aktif / maxAktif) * 100)) : 0,
        pctLegal: st.legal > 0 ? Math.max(10, Math.round((st.legal / maxAktif) * 100)) : 0,
      };
    }).sort((a, b) => b.aktif - a.aktif || a.kecamatan.localeCompare(b.kecamatan));

    // Agenda Event Terdekat yang Dibuka (AC-15-04)
    const agendaEvent = await Event.find({ status: 'dibuka' })
      .sort({ tanggalMulai: 1 })
      .limit(4)
      .select(
        'nama jenis lokasi tanggalMulai tanggalSelesai kuota terisi syaratKurasi penyelenggara biayaStand',
      )
      .lean();

    // Forum Thread Terbaru + Pinned (AC-15-05)
    const forumTerbaru = await ForumThread.find({ status: 'aktif' })
      .sort({ pinned: -1, lastActivityAt: -1 })
      .limit(4)
      .select('judul kategori authorNama authorKecamatan pinned terjawabDinas replyCount lastActivityAt')
      .lean();

    const persenLolos =
      totalProduk > 0 ? Math.round((produkLolosKurasi / totalProduk) * 1000) / 10 : 0;

    return {
      kpi: {
        umkmTerdaftar,
        produkLolosKurasi,
        rfqTerpenuhi,
        antreanSintesa,
      },
      kpiMeta: {
        umkmBaruPeriode,
        akunMenunggu,
        totalProduk,
        totalKurasiSubmissions,
        persenLolos,
        rfqTerbukaCount,
        sisaKuotaSintesa: kuotaSintesa
          ? Math.max(0, kuotaSintesa.total - kuotaSintesa.terpakai)
          : 100,
      },
      antreanHariIni: {
        akunMenunggu,
        kurasiMenungguVerifikasi,
        kurasiDalamPemeriksaan,
        kurasiMenungguApproval,
        totalKurasiAktif:
          kurasiMenungguVerifikasi + kurasiDalamPemeriksaan + kurasiMenungguApproval,
        rfqMenungguVerifikasi,
        rfqKuotaPenuh,
      },
      antreanVerifikasi,
      sebaranKecamatan,
      agendaEvent,
      forumTerbaru,
      sensusDinkop: DINKOP_UMKM_CENSUS,
    };
  },

  /**
   * Ekspor Rekapitulasi Eksekutif Dasbor Dinas ke Excel (.xlsx)
   */
  async exportDinasExcel() {
    const data = await this.getDinasKpi('tahun');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'SIPK-Lebak - Dinas Koperasi & UKM Kab. Lebak';
    workbook.created = new Date();

    // Sheet 1: Ringkasan KPI & Sebaran 28 Kecamatan
    const ws1 = workbook.addWorksheet('Rekapitulasi 28 Kecamatan');
    ws1.mergeCells('A1:E1');
    ws1.getCell('A1').value =
      'REKAPITULASI EKSEKUTIF PEMBINAAN UMKM - DINAS KOPERASI & UKM KAB. LEBAK';
    ws1.getCell('A1').font = { bold: true, size: 12, color: { argb: 'FF0F2A4F' } };

    ws1.addRow([]);
    ws1.addRow(['Indikator Kinerja Utama (KPI)', 'Nilai Aktual']);
    ws1.getRow(3).font = { bold: true };
    ws1.addRow(['UMKM Aktif Terverifikasi', data.kpi.umkmTerdaftar]);
    ws1.addRow(['Akun UMKM Menunggu Persetujuan', data.antreanHariIni.akunMenunggu]);
    ws1.addRow(['Produk Lolos Kurasi Resmi (Grade A/B)', data.kpi.produkLolosKurasi]);
    ws1.addRow(['Antrean Verifikasi Kurasi Berjalan', data.antreanHariIni.totalKurasiAktif]);
    ws1.addRow(['Permintaan Pesanan (RFQ) Terpenuhi / PO Terbit', data.kpi.rfqTerpenuhi]);
    ws1.addRow(['Antrean Layanan Rumah Kemasan Sintesa', data.kpi.antreanSintesa]);

    ws1.addRow([]);
    const headerRow = ws1.addRow([
      'No',
      'Kecamatan',
      'UMKM Aktif',
      'Legalitas Lengkap',
      'Persentase Legalitas',
    ]);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2A4F' } };
    });

    data.sebaranKecamatan.forEach((k, idx) => {
      const pct = k.aktif > 0 ? `${Math.round((k.legal / k.aktif) * 100)}%` : '0%';
      ws1.addRow([idx + 1, k.kecamatan, k.aktif, k.legal, pct]);
    });
    ws1.columns = [{ width: 8 }, { width: 28 }, { width: 16 }, { width: 20 }, { width: 22 }];

    // Sheet 2: Antrean Verifikasi Kurasi
    const ws2 = workbook.addWorksheet('Antrean Kurasi Aktif');
    const h2 = ws2.addRow([
      'Kode Kurasi',
      'Nama Produk',
      'Pelaku Usaha',
      'Kecamatan',
      'Kelengkapan Dokumen',
      'Status',
      'Verifikator',
    ]);
    h2.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h2.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2A4F' } };
    });
    data.antreanVerifikasi.forEach((item) => {
      ws2.addRow([
        item.kode,
        item.produk,
        item.usaha,
        item.kecamatan,
        item.dokumen,
        item.status,
        item.assignedTo || 'Belum diambil',
      ]);
    });
    ws2.columns = [
      { width: 18 },
      { width: 30 },
      { width: 28 },
      { width: 18 },
      { width: 32 },
      { width: 22 },
      { width: 22 },
    ];

    // Sheet 3: Basis Data Makro Sensus Dinkop Lebak (141.436 UMKM & 17 KBLI)
    const sensus = DINKOP_UMKM_CENSUS;
    const ws3 = workbook.addWorksheet('Basis Data Makro Dinkop');
    ws3.mergeCells('A1:F1');
    ws3.getCell('A1').value =
      'BASIS DATA MAKRO UMKM KABUPATEN LEBAK (SUMBER RESMI DINKOP & UKM - 141.436 UNIT)';
    ws3.getCell('A1').font = { bold: true, size: 12, color: { argb: 'FF0F2A4F' } };

    ws3.addRow([]);
    const hk = ws3.addRow([
      'Kelas Usaha',
      'Total Unit',
      'Porsi (%)',
      'Ber-NIB',
      'Non-NIB',
      'Pemasaran Digital',
    ]);
    hk.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hk.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2A4F' } };
    });
    sensus.kelasUsaha.forEach((ku) => {
      ws3.addRow([ku.kelas, ku.jumlah, `${ku.persen}%`, ku.nib, ku.nonNib, ku.digital]);
    });
    ws3.addRow([
      'TOTAL KABUPATEN LEBAK',
      sensus.totalUmkm,
      '100%',
      sensus.izinNib.berNib,
      sensus.izinNib.nonNib,
      sensus.metodePemasaran.digital,
    ]).font = { bold: true };

    ws3.addRow([]);
    const hKbli = ws3.addRow([
      'Kode KBLI',
      'Sektor Lapangan Usaha (KBLI)',
      'Mikro',
      'Kecil',
      'Menengah',
      'Total Unit',
    ]);
    hKbli.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hKbli.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2A4F' } };
    });
    sensus.sektorKbli.forEach((s) => {
      ws3.addRow([`KBLI ${s.kode}`, s.nama, s.mikro, s.kecil, s.menengah, s.jumlah]);
    });

    ws3.addRow([]);
    const hRenstra = ws3.addRow([
      'Indikator Renstra Bidang UMKM (2025–2029)',
      'Realisasi 2024',
      'Target 2025',
      'Realisasi 2025',
      'Capaian 2025',
      'Target 2029',
    ]);
    hRenstra.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hRenstra.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F2A4F' } };
    });
    const r = sensus.renstra2025_2029;
    ws3.addRow([
      'Sasaran: Meningkatnya Nilai Tambah Usaha Mikro',
      '-',
      '100%',
      `${r.nilaiTambahUsahaMikro.capaian2025Persen}%`,
      r.nilaiTambahUsahaMikro.kategori,
      'Optimal',
    ]);
    ws3.addRow([
      'Rasio Kewirausahaan (Pemberdayaan UMKM)',
      `${r.rasioKewirausahaan.realisasi2024}%`,
      `${r.rasioKewirausahaan.target2025}%`,
      `${r.rasioKewirausahaan.realisasi2025}%`,
      `${r.rasioKewirausahaan.capaian2025Persen}%`,
      `${r.rasioKewirausahaan.targetRenstra2029}%`,
    ]);
    ws3.addRow([
      'Peningkatan Aset/Omset Usaha Mikro Terfasilitasi',
      `${r.peningkatanAsetOmset.realisasi2024}%`,
      `${r.peningkatanAsetOmset.target2025}%`,
      `${r.peningkatanAsetOmset.realisasi2025}%`,
      `${r.peningkatanAsetOmset.capaian2025Persen}%`,
      `${r.peningkatanAsetOmset.targetRenstra2029}%`,
    ]);
    ws3.columns = [
      { width: 16 },
      { width: 58 },
      { width: 14 },
      { width: 12 },
      { width: 14 },
      { width: 16 },
    ];

    return workbook.xlsx.writeBuffer();
  },

  /**
   * AC-15-08 & AC-15-09: Dasbor Personalisasi Pelaku UMKM
   */
  async getUmkmSummary(userId) {
    const profile = await BusinessProfile.findOne({ userId });
    if (!profile) return null;

    const businessId = profile._id;

    const [produkDraf, produkMenunggu, produkRevisi, produkTerkurasi] = await Promise.all([
      Product.countDocuments({ businessId, statusKurasi: 'draf' }),
      Product.countDocuments({ businessId, statusKurasi: 'menunggu_verifikasi' }),
      Product.countDocuments({ businessId, statusKurasi: 'perlu_revisi' }),
      Product.countDocuments({ businessId, statusKurasi: 'terkurasi' }),
    ]);

    const myCurated = await Product.find({ businessId, statusKurasi: 'terkurasi' }).select(
      'subKomoditasSlug',
    );
    const slugs = [...new Set(myCurated.map((p) => p.subKomoditasSlug).filter(Boolean))];

    const rfqCocokCount = slugs.length
      ? await RFQ.countDocuments({
          status: 'terbuka',
          komoditasSlug: { $in: slugs },
          tenggat: { $gt: new Date() },
        })
      : 0;

    const sintesaAktif = await SintesaRequest.findOne({
      businessId,
      status: {
        $in: ['diajukan', 'dijadwalkan', 'desain_dikerjakan', 'produksi_qc', 'siap_diambil'],
      },
    }).sort({ createdAt: -1 });

    const eventDiikutiCount = await EventRegistration.countDocuments({
      businessId,
      status: { $in: ['menunggu_verifikasi', 'disetujui'] },
    });

    const kurasiTerakhir = await KurasiSubmission.find({ businessId })
      .populate('productId', 'nama')
      .sort({ createdAt: -1 })
      .limit(5);

    return {
      profil: {
        namaUsaha: profile.namaUsaha,
        kecamatan: profile.kecamatan,
        nib: profile.nib,
        kategoriUtama: profile.kategoriUtama,
      },
      produk: {
        draf: produkDraf,
        menunggu: produkMenunggu,
        revisi: produkRevisi,
        terkurasi: produkTerkurasi,
        total: produkDraf + produkMenunggu + produkRevisi + produkTerkurasi,
      },
      rfqCocokCount,
      sintesaAktif,
      eventDiikutiCount,
      pengajuanTerakhir: kurasiTerakhir,
    };
  },

  /**
   * Dasbor Kemitraan B2B (Mitra Pembeli) - Terhubung langsung ke RFQ & PO nyata
   */
  async getMitraSummary(mitraUserId) {
    const rfqs = await RFQ.find({ mitraUserId }).sort({ createdAt: -1 }).lean();
    const rfqIds = rfqs.map((r) => r._id);

    const [allocations, pos] = await Promise.all([
      rfqIds.length
        ? RFQAllocation.find({
            rfqId: { $in: rfqIds },
            status: { $in: ['proses_verifikasi', 'terkonfirmasi'] },
          })
            .populate('businessId', 'namaUsaha kecamatan')
            .lean()
        : [],
      rfqIds.length ? PurchaseOrder.find({ rfqId: { $in: rfqIds } }).lean() : [],
    ]);

    const uniqueBizIds = new Set(
      allocations.map((a) => String(a.businessId?._id || a.businessId)).filter(Boolean),
    );
    const uniqueKecamatan = new Set(
      allocations.map((a) => a.businessId?.kecamatan).filter(Boolean),
    );
    const rfqAktif = rfqs.filter((r) =>
      ['menunggu_verifikasi', 'terbuka', 'proses_verifikasi'].includes(r.status),
    ).length;
    const totalNilaiPo = pos.reduce((sum, p) => sum + (p.snapshot?.totalNilai || 0), 0);

    return {
      kpi: {
        rfqAktif,
        totalRfq: rfqs.length,
        umkmTergabung: uniqueBizIds.size,
        kecamatanTergabung: uniqueKecamatan.size,
        poTerbit: pos.length,
        totalNilaiPo,
      },
      rfqTerbaru: rfqs.slice(0, 5),
    };
  },
};

export default dashboardService;
