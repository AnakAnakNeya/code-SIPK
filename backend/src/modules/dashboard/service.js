// ============================================================================
// [PBI-15] Service Dashboard
// Dashboard Dinas, Dashboard UMKM, dan Dashboard Mitra (legacy)
// Revisi: Fokus pendataan UMKM produk, status usaha, KBLI, dan pembaruan data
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
import { KECAMATAN } from '../../constants/kecamatan.js';
import { DINKOP_UMKM_CENSUS } from '../../constants/dinkopCensusData.js';

const DOC_LABELS = {
  nib: 'NIB OSS-RBA',
  spp_irt: 'SPP-IRT',
  halal: 'Sertifikat Halal',
  uji_umur_simpan: 'Uji Umur Simpan',
  hak_merek: 'HKI Merek',
};

const BATAS_PEMBARUAN_BULAN = 6;

function getBatasPembaruan() {
  const batas = new Date();
  batas.setMonth(batas.getMonth() - BATAS_PEMBARUAN_BULAN);
  return batas;
}

function isPerluPembaruan(tanggal) {
  return !tanggal || new Date(tanggal) < getBatasPembaruan();
}

function getPersentase(nilai, total) {
  return total > 0 ? Math.round((nilai / total) * 100) : 0;
}

function getSensusDinkop() {
  return {
    sumber: 'Data acuan PL-KUMKM',
    keterangan:
      'Data eksternal sebagai referensi pendataan, bukan jumlah UMKM yang telah mendaftar di SIPK-Lebak.',
    totalUmkm: DINKOP_UMKM_CENSUS.totalUmkm,
    sektorKbli: DINKOP_UMKM_CENSUS.sektorKbli,
  };
}

export const dashboardService = {
  /**
   * PBI-15:
   * Dashboard analitik Dinas.
   *
   * Data status usaha dihitung dari BusinessProfile.
   * Status akun tetap dihitung terpisah dari status usaha.
   */
  async getDinasKpi(periode = '30d') {
    const now = new Date();
    let startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    if (periode === '90d') {
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (periode === 'tahun') {
      startDate = new Date(now.getFullYear(), 0, 1);
    }

    const batasPembaruan = getBatasPembaruan();

    const [
      profiles,
      umkmBaruPeriode,
      akunMenunggu,
      produkLolosKurasi,
      totalProduk,
      kurasiMenungguVerifikasi,
      kurasiDalamPemeriksaan,
      kurasiMenungguApproval,
      totalKurasiSubmissions,
    ] = await Promise.all([
      BusinessProfile.find({})
        .populate('userId', 'status role')
        .select(
          'namaUsaha kecamatan kategoriUtama kbli statusUsaha statusUsahaUpdatedAt userId',
        )
        .lean(),

      User.countDocuments({
        role: 'umkm',
        createdAt: { $gte: startDate },
      }),

      User.countDocuments({
        role: 'umkm',
        status: 'menunggu_persetujuan',
      }),

      Product.countDocuments({
        statusKurasi: 'terkurasi',
      }),

      Product.countDocuments({}),

      KurasiSubmission.countDocuments({
        status: 'menunggu_verifikasi',
      }),

      KurasiSubmission.countDocuments({
        status: 'dalam_pemeriksaan',
      }),

      KurasiSubmission.countDocuments({
        status: 'menunggu_approval',
      }),

      KurasiSubmission.countDocuments({}),
    ]);

    // Hanya profil yang terhubung dengan akun UMKM yang dihitung.
    const umkmProfiles = profiles.filter(
      (profile) => profile.userId?.role === 'umkm',
    );

    const usahaAktif = umkmProfiles.filter(
      (profile) => profile.statusUsaha === 'aktif',
    ).length;

    const usahaTidakAktif = umkmProfiles.filter(
      (profile) => profile.statusUsaha === 'tidak_aktif',
    ).length;

    const perluPembaruan = umkmProfiles.filter((profile) =>
      isPerluPembaruan(profile.statusUsahaUpdatedAt),
    ).length;

    const umkmTerdaftar = umkmProfiles.length;

    const persenLolos =
      totalProduk > 0
        ? Math.round((produkLolosKurasi / totalProduk) * 1000) / 10
        : 0;

    // Antrean verifikasi kurasi yang masih berjalan.
    const rawAntrean = await KurasiSubmission.find({
      status: {
        $in: [
          'menunggu_verifikasi',
          'dalam_pemeriksaan',
          'menunggu_approval',
        ],
      },
    })
      .populate('productId', 'nama kategori subKomoditas satuan hargaAcuan')
      .populate('businessId', 'namaUsaha kecamatan nib kategoriUtama')
      .populate('assignedTo', 'nama')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const businessIds = [
      ...new Set(
        rawAntrean
          .map((submission) => submission.businessId?._id)
          .filter(Boolean)
          .map(String),
      ),
    ];

    const documents = businessIds.length
      ? await LegalDocument.find({
          businessId: { $in: businessIds },
          statusVerifikasi: 'valid',
        })
          .select('businessId jenis')
          .lean()
      : [];

    const documentsByBusiness = new Map();

    for (const document of documents) {
      const key = String(document.businessId);

      if (!documentsByBusiness.has(key)) {
        documentsByBusiness.set(key, []);
      }

      documentsByBusiness
        .get(key)
        .push(DOC_LABELS[document.jenis] || document.jenis);
    }

    const antreanVerifikasi = rawAntrean.map((submission) => {
      const documentList =
        documentsByBusiness.get(String(submission.businessId?._id)) || [];

      return {
        _id: String(submission._id),
        kode: submission.kode,
        status: submission.status,
        putaran: submission.putaran || 1,
        createdAt: submission.createdAt,
        produk: submission.productId?.nama || 'Produk UMKM',
        kategori: submission.productId?.kategori || 'olahan_pangan',
        subKomoditas: submission.productId?.subKomoditas || '',
        usaha: submission.businessId?.namaUsaha || 'Unit Usaha UMKM',
        kecamatan: submission.businessId?.kecamatan || 'Lebak',
        nib: submission.businessId?.nib || '-',
        dokumen:
          documentList.length > 0
            ? documentList.join(', ')
            : 'Belum ada dokumen terverifikasi',
        assignedTo: submission.assignedTo?.nama || null,
      };
    });

    // Sebaran status usaha berdasarkan kecamatan.
    const kecamatanStats = Object.fromEntries(
      KECAMATAN.map((kecamatan) => [
        kecamatan,
        {
          total: 0,
          aktif: 0,
          tidakAktif: 0,
          perluPembaruan: 0,
        },
      ]),
    );

    for (const profile of umkmProfiles) {
      const stats = kecamatanStats[profile.kecamatan];

      if (!stats) continue;

      stats.total += 1;

      if (profile.statusUsaha === 'aktif') {
        stats.aktif += 1;
      } else if (profile.statusUsaha === 'tidak_aktif') {
        stats.tidakAktif += 1;
      }

      if (isPerluPembaruan(profile.statusUsahaUpdatedAt)) {
        stats.perluPembaruan += 1;
      }
    }

    const maxTotal = Math.max(
      1,
      ...Object.values(kecamatanStats).map((stats) => stats.total),
    );

    const sebaranKecamatan = KECAMATAN.map((kecamatan) => {
      const stats = kecamatanStats[kecamatan];

      return {
        kecamatan,
        total: stats.total,
        aktif: stats.aktif,
        tidakAktif: stats.tidakAktif,
        perluPembaruan: stats.perluPembaruan,
        pctTotal:
          stats.total > 0
            ? Math.max(12, Math.round((stats.total / maxTotal) * 100))
            : 0,
        pctAktif: getPersentase(stats.aktif, stats.total),
        pctTidakAktif: getPersentase(stats.tidakAktif, stats.total),
        pctPerluPembaruan: getPersentase(
          stats.perluPembaruan,
          stats.total,
        ),
      };
    }).sort(
      (a, b) =>
        b.total - a.total ||
        a.kecamatan.localeCompare(b.kecamatan),
    );

    const totalKurasiAktif =
      kurasiMenungguVerifikasi +
      kurasiDalamPemeriksaan +
      kurasiMenungguApproval;

    return {
      kpi: {
        umkmTerdaftar,
        usahaAktif,
        usahaTidakAktif,
        perluPembaruan,
        produkLolosKurasi,
      },

      kpiMeta: {
        umkmBaruPeriode,
        akunMenunggu,
        totalProduk,
        totalKurasiSubmissions,
        persenLolos,
        batasPembaruanBulan: BATAS_PEMBARUAN_BULAN,
        tanggalBatasPembaruan: batasPembaruan,
      },

      antreanHariIni: {
        akunMenunggu,
        kurasiMenungguVerifikasi,
        kurasiDalamPemeriksaan,
        kurasiMenungguApproval,
        totalKurasiAktif,
      },

      antreanVerifikasi,
      sebaranKecamatan,

      // Data eksternal dipisahkan dari data pendaftaran aplikasi.
      sensusDinkop: getSensusDinkop(),
    };
  },

  /**
   * Ekspor rekapitulasi dashboard Dinas ke Excel.
   *
   * Isi ekspor mengikuti ruang lingkup revisi SIPK-Lebak.
   */
  async exportDinasExcel() {
    const data = await this.getDinasKpi('tahun');

    const workbook = new ExcelJS.Workbook();

    workbook.creator = 'SIPK-Lebak - Dinas Koperasi & UKM Kab. Lebak';
    workbook.created = new Date();

    // ----------------------------------------------------------------------
    // Sheet 1: Ringkasan dashboard
    // ----------------------------------------------------------------------

    const ws1 = workbook.addWorksheet('Ringkasan Dashboard');

    ws1.mergeCells('A1:B1');
    ws1.getCell('A1').value =
      'REKAPITULASI PENDATAAN UMKM - SIPK LEBAK';

    ws1.getCell('A1').font = {
      bold: true,
      size: 12,
      color: { argb: 'FF0F2A4F' },
    };

    ws1.addRow([]);
    ws1.addRow(['Indikator', 'Jumlah']);

    ws1.getRow(3).font = { bold: true };

    ws1.addRow(['Total UMKM Terdaftar di SIPK-Lebak', data.kpi.umkmTerdaftar]);
    ws1.addRow(['Usaha Aktif', data.kpi.usahaAktif]);
    ws1.addRow(['Usaha Tidak Aktif', data.kpi.usahaTidakAktif]);
    ws1.addRow(['Perlu Pembaruan Status Usaha', data.kpi.perluPembaruan]);
    ws1.addRow(['Akun Menunggu Persetujuan', data.kpiMeta.akunMenunggu]);
    ws1.addRow(['Produk Lolos Kurasi', data.kpi.produkLolosKurasi]);
    ws1.addRow(['Total Produk', data.kpiMeta.totalProduk]);
    ws1.addRow(['Total Pengajuan Kurasi', data.kpiMeta.totalKurasiSubmissions]);

    ws1.addRow([]);
    ws1.addRow([
      'Catatan',
      'Data ini berasal dari profil UMKM yang terdaftar di aplikasi SIPK-Lebak.',
    ]);

    ws1.columns = [
      { width: 42 },
      { width: 80 },
    ];

    // ----------------------------------------------------------------------
    // Sheet 2: Sebaran status usaha per kecamatan
    // ----------------------------------------------------------------------

    const ws2 = workbook.addWorksheet('Status Usaha Kecamatan');

    ws2.addRow([
      'No',
      'Kecamatan',
      'Total UMKM',
      'Usaha Aktif',
      'Usaha Tidak Aktif',
      'Perlu Pembaruan',
    ]);

    ws2.getRow(1).font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };

    ws2.getRow(1).eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F2A4F' },
      };
    });

    data.sebaranKecamatan.forEach((item, index) => {
      ws2.addRow([
        index + 1,
        item.kecamatan,
        item.total,
        item.aktif,
        item.tidakAktif,
        item.perluPembaruan,
      ]);
    });

    ws2.columns = [
      { width: 8 },
      { width: 28 },
      { width: 16 },
      { width: 16 },
      { width: 20 },
      { width: 20 },
    ];

    // ----------------------------------------------------------------------
    // Sheet 3: Antrean verifikasi kurasi
    // ----------------------------------------------------------------------

    const ws3 = workbook.addWorksheet('Antrean Kurasi');

    ws3.addRow([
      'Kode Kurasi',
      'Nama Produk',
      'Pelaku Usaha',
      'Kecamatan',
      'Dokumen Terverifikasi',
      'Status',
      'Verifikator',
    ]);

    ws3.getRow(1).font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };

    ws3.getRow(1).eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F2A4F' },
      };
    });

    data.antreanVerifikasi.forEach((item) => {
      ws3.addRow([
        item.kode,
        item.produk,
        item.usaha,
        item.kecamatan,
        item.dokumen,
        item.status,
        item.assignedTo || 'Belum diambil',
      ]);
    });

    ws3.columns = [
      { width: 18 },
      { width: 30 },
      { width: 28 },
      { width: 18 },
      { width: 38 },
      { width: 24 },
      { width: 22 },
    ];

    // ----------------------------------------------------------------------
    // Sheet 4: Data acuan eksternal PL-KUMKM
    // ----------------------------------------------------------------------

    const sensus = getSensusDinkop();
    const ws4 = workbook.addWorksheet('Data Acuan PL-KUMKM');

    ws4.mergeCells('A1:C1');
    ws4.getCell('A1').value = 'DATA ACUAN PL-KUMKM KABUPATEN LEBAK';

    ws4.getCell('A1').font = {
      bold: true,
      size: 12,
      color: { argb: 'FF0F2A4F' },
    };

    ws4.addRow([]);
    ws4.addRow(['Keterangan', sensus.keterangan]);
    ws4.addRow(['Total Data Acuan', sensus.totalUmkm]);
    ws4.addRow([]);

    const headerKbli = ws4.addRow([
      'Kode Sektor',
      'Sektor Lapangan Usaha',
      'Total Unit',
    ]);

    headerKbli.font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };

    headerKbli.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F2A4F' },
      };
    });

    sensus.sektorKbli.forEach((sektor) => {
      ws4.addRow([
        sektor.kode,
        sektor.nama,
        sektor.jumlah,
      ]);
    });

    ws4.columns = [
      { width: 18 },
      { width: 55 },
      { width: 18 },
    ];

    return workbook.xlsx.writeBuffer();
  },

  /**
   * Dashboard personal pelaku UMKM.
   * Menampilkan profil, status usaha, KBLI, dan ringkasan produk.
   */
  async getUmkmSummary(userId) {
    const profile = await BusinessProfile.findOne({ userId }).lean();

    if (!profile) return null;

    const businessId = profile._id;

    const [
      produkDraf,
      produkMenunggu,
      produkRevisi,
      produkTerkurasi,
      kurasiTerakhir,
    ] = await Promise.all([
      Product.countDocuments({
        businessId,
        statusKurasi: 'draf',
      }),

      Product.countDocuments({
        businessId,
        statusKurasi: 'menunggu_verifikasi',
      }),

      Product.countDocuments({
        businessId,
        statusKurasi: 'perlu_revisi',
      }),

      Product.countDocuments({
        businessId,
        statusKurasi: 'terkurasi',
      }),

      KurasiSubmission.find({ businessId })
        .populate('productId', 'nama')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const totalProduk =
      produkDraf +
      produkMenunggu +
      produkRevisi +
      produkTerkurasi;

    return {
      profil: {
        namaUsaha: profile.namaUsaha,
        kecamatan: profile.kecamatan,
        nib: profile.nib || null,
        kategoriUtama: profile.kategoriUtama,
        kbli: profile.kbli || null,
        statusUsaha: profile.statusUsaha || 'aktif',
        statusUsahaUpdatedAt: profile.statusUsahaUpdatedAt || null,
        perluPembaruan: isPerluPembaruan(profile.statusUsahaUpdatedAt),
        batasPembaruanBulan: BATAS_PEMBARUAN_BULAN,
      },

      produk: {
        draf: produkDraf,
        menunggu: produkMenunggu,
        revisi: produkRevisi,
        terkurasi: produkTerkurasi,
        total: totalProduk,
      },

      pengajuanTerakhir: kurasiTerakhir,
    };
  },

  /**
   * Dashboard Mitra Pembeli (legacy).
   * Dipertahankan agar endpoint backend lama tidak langsung rusak.
   * Fitur ini bukan bagian dari ruang lingkup utama revisi.
   */
  async getMitraSummary(mitraUserId) {
    const rfqs = await RFQ.find({ mitraUserId })
      .sort({ createdAt: -1 })
      .lean();

    const rfqIds = rfqs.map((rfq) => rfq._id);

    const [allocations, purchaseOrders] = await Promise.all([
      rfqIds.length
        ? RFQAllocation.find({
            rfqId: { $in: rfqIds },
            status: {
              $in: ['proses_verifikasi', 'terkonfirmasi'],
            },
          })
            .populate('businessId', 'namaUsaha kecamatan')
            .lean()
        : [],

      rfqIds.length
        ? PurchaseOrder.find({
            rfqId: { $in: rfqIds },
          }).lean()
        : [],
    ]);

    const uniqueBusinessIds = new Set(
      allocations
        .map((allocation) =>
          String(allocation.businessId?._id || allocation.businessId),
        )
        .filter(Boolean),
    );

    const uniqueKecamatan = new Set(
      allocations
        .map((allocation) => allocation.businessId?.kecamatan)
        .filter(Boolean),
    );

    const rfqAktif = rfqs.filter((rfq) =>
      [
        'menunggu_verifikasi',
        'terbuka',
        'proses_verifikasi',
      ].includes(rfq.status),
    ).length;

    const totalNilaiPo = purchaseOrders.reduce(
      (sum, purchaseOrder) =>
        sum + (purchaseOrder.snapshot?.totalNilai || 0),
      0,
    );

    return {
      kpi: {
        rfqAktif,
        totalRfq: rfqs.length,
        umkmTergabung: uniqueBusinessIds.size,
        kecamatanTergabung: uniqueKecamatan.size,
        poTerbit: purchaseOrders.length,
        totalNilaiPo,
      },

      rfqTerbaru: rfqs.slice(0, 5),
    };
  },
};

export default dashboardService;
