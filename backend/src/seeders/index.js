import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import LegalDocument from '../models/LegalDocument.js';
import Product from '../models/Product.js';
import KurasiSubmission from '../models/KurasiSubmission.js';
import ReferencePrice from '../models/ReferencePrice.js';
import RFQ from '../models/RFQ.js';
import RFQAllocation from '../models/RFQAllocation.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import Event from '../models/Event.js';
import EventRegistration from '../models/EventRegistration.js';
import SintesaQuota from '../models/SintesaQuota.js';
import SintesaRequest from '../models/SintesaRequest.js';
import ForumThread from '../models/ForumThread.js';
import ForumPost from '../models/ForumPost.js';
import AuditLog from '../models/AuditLog.js';
import poService from '../modules/po/service.js';
import { checksAwal, butirTidakBerlaku } from '../modules/kurasi/rules.js';
import { UPLOADS_ROOT } from '../middleware/upload.js';
import { saveProductPhoto, removeProductPhotoDir } from '../utils/files.js';
import { seedUsers } from './userSeeder.js';
import { seedBusinesses } from './businessSeeder.js';

function checksSemuaValid(kategori) {
  const base = checksAwal(kategori);
  const na = new Set(butirTidakBerlaku(kategori));
  for (const k of Object.keys(base)) {
    if (!na.has(k)) base[k] = { status: 'valid' };
  }
  return base;
}

async function generateSeedProductPhoto(productId, palette) {
  await removeProductPhotoDir(productId);
  const [bg1, bg2, accent] = palette;
  const svg = `<svg width="800" height="600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="600" fill="url(#g)"/>
    <circle cx="650" cy="120" r="180" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="140" cy="490" r="210" fill="${accent}" fill-opacity="0.12"/>
    <rect x="240" y="130" width="320" height="340" rx="28" fill="#ffffff" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.45" stroke-width="3"/>
    <rect x="285" y="185" width="230" height="150" rx="16" fill="${accent}" fill-opacity="0.85"/>
    <rect x="285" y="365" width="230" height="22" rx="8" fill="#ffffff" fill-opacity="0.75"/>
    <rect x="320" y="402" width="160" height="14" rx="6" fill="#ffffff" fill-opacity="0.45"/>
  </svg>`;
  const pngBuf = await sharp(Buffer.from(svg)).png().toBuffer();
  const saved = await saveProductPhoto(productId, pngBuf);
  return [{ ...saved, urutan: 0 }];
}

/**
 * Buat berkas PDF contoh asli untuk dokumen legalitas seed agar fitur "Lihat Berkas" berfungsi penuh.
 */
async function ensureSeedSamplePdf(filePath, title, subtitle) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    doc.fontSize(12).font('Helvetica-Bold').text('SALINAN DOKUMEN PERIZINAN USAHA UMKM', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(14).text(title, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').text(subtitle, { align: 'center' });
    doc.moveDown(1.5);
    doc
      .fontSize(9.5)
      .text(
        'Dokumen ini diunggah sebagai bagian dari verifikasi perizinan berusaha pada Sistem Informasi Pemasaran Kolaboratif (SIPK) Dinas Koperasi & UKM Kabupaten Lebak.',
      );
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

export async function runSeeders() {
  console.log('Menjalankan seeder terpadu SIPK-Lebak (Sprint 1, 2, 3)...');
  const now = new Date();
  const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  // 1. Users & BusinessProfiles
  const usersByEmail = await seedUsers();
  const businesses = await seedBusinesses(usersByEmail);

  const busAmbu = businesses.find((b) => b.namaUsaha.includes('Ambu'));
  const busAren = businesses.find((b) => b.namaUsaha.includes('Aren Jaya'));
  const busKopi = businesses.find((b) => b.namaUsaha.includes('Kopi'));
  const busSale = businesses.find((b) => b.namaUsaha.includes('Salepisan'));
  const busBerkah = businesses.find((b) => b.namaUsaha.includes('Berkah Pangan'));

  const kabid = usersByEmail['juli@diskop-lebak.go.id'];
  const staf1 = usersByEmail['staf1@diskop-lebak.go.id'];
  const staf2 = usersByEmail['staf2@diskop-lebak.go.id'];
  const mitra = usersByEmail['procurement@hotelbanten.example'];

  // 2. Dokumen Legalitas (PBI-02) - lengkap dengan berkas PDF asli
  await LegalDocument.deleteMany({});
  const seedPdfDir = path.join(UPLOADS_ROOT, 'private/seed');
  const samplePdfPath = path.join(seedPdfDir, 'salinan-izin-resmi-lebak.pdf');
  await ensureSeedSamplePdf(
    samplePdfPath,
    'BERKAS LEGALITAS USAHA BINAAN KABUPATEN LEBAK',
    'Terdaftar pada Sistem OSS-RBA / BPJPH / Dinas Kesehatan Kabupaten Lebak',
  );
  const sampleSize = fs.statSync(samplePdfPath).size;
  const makeFile = (namaAsli) => ({
    path: samplePdfPath,
    namaAsli,
    mime: 'application/pdf',
    ukuran: sampleSize,
  });

  const legalDocs = await LegalDocument.insertMany([
    // Ambu Kanekes (Kriya Tenun - Lengkap)
    {
      businessId: busAmbu._id,
      jenis: 'nib',
      nomor: busAmbu.nib,
      file: makeFile('NIB_Sanggar_Tenun_Ambu_Kanekes.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAmbu.userId,
    },
    {
      businessId: busAmbu._id,
      jenis: 'hak_merek',
      nomor: 'IDM000984512',
      file: makeFile('HKI_Merek_Tenun_Ambu_Kanekes.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAmbu.userId,
    },
    // KUB Aren Jaya Sobang (Olahan Pangan - Lengkap Grade A)
    {
      businessId: busAren._id,
      jenis: 'nib',
      nomor: busAren.nib,
      file: makeFile('NIB_KUB_Aren_Jaya_Sobang.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAren.userId,
    },
    {
      businessId: busAren._id,
      jenis: 'spp_irt',
      nomor: 'P-IRT 2093602010045-28',
      masaBerlaku: nextYear,
      file: makeFile('SPP_IRT_Aren_Jaya.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAren.userId,
    },
    {
      businessId: busAren._id,
      jenis: 'halal',
      nomor: 'ID36110001294850126',
      masaBerlaku: nextYear,
      file: makeFile('Sertifikat_Halal_Aren_Jaya.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAren.userId,
    },
    {
      businessId: busAren._id,
      jenis: 'uji_umur_simpan',
      nomor: 'CKPP-LBK/2026/018',
      masaSimpanBulan: 18,
      file: makeFile('Uji_Mutu_PT_Cipta_Karya_Pangan_Pasundan_Aren_Jaya.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busAren.userId,
    },
    // Poktan Barokah Kopi Lebak (Olahan Pangan - Lengkap Grade A)
    {
      businessId: busKopi._id,
      jenis: 'nib',
      nomor: busKopi.nib,
      file: makeFile('NIB_Poktan_Barokah_Kopi.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf2._id,
      verifiedAt: now,
      uploadedBy: busKopi.userId,
    },
    {
      businessId: busKopi._id,
      jenis: 'spp_irt',
      nomor: 'P-IRT 5103602020112-29',
      masaBerlaku: nextYear,
      file: makeFile('SPP_IRT_Kopi_Hariang.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf2._id,
      verifiedAt: now,
      uploadedBy: busKopi.userId,
    },
    {
      businessId: busKopi._id,
      jenis: 'halal',
      nomor: 'ID36110001988220226',
      masaBerlaku: nextYear,
      file: makeFile('Sertifikat_Halal_Kopi_Hariang.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf2._id,
      verifiedAt: now,
      uploadedBy: busKopi.userId,
    },
    {
      businessId: busKopi._id,
      jenis: 'uji_umur_simpan',
      nomor: 'LAB-LBK/2026/024',
      masaSimpanBulan: 12,
      file: makeFile('Uji_Umur_Simpan_Kopi_Hariang.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf2._id,
      verifiedAt: now,
      uploadedBy: busKopi.userId,
    },
    // UMKM Barokah Salepisan (Olahan Pangan - Lengkap Grade B, umur simpan 9 bln)
    {
      businessId: busSale._id,
      jenis: 'nib',
      nomor: busSale.nib,
      file: makeFile('NIB_Barokah_Salepisan.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busSale.userId,
    },
    {
      businessId: busSale._id,
      jenis: 'spp_irt',
      nomor: 'P-IRT 2143602040089-28',
      masaBerlaku: nextYear,
      file: makeFile('SPP_IRT_Salepisan.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busSale.userId,
    },
    {
      businessId: busSale._id,
      jenis: 'halal',
      nomor: 'ID36110002211440326',
      masaBerlaku: nextYear,
      file: makeFile('Halal_Salepisan.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busSale.userId,
    },
    {
      businessId: busSale._id,
      jenis: 'uji_umur_simpan',
      nomor: 'LAB-LBK/2026/031',
      masaSimpanBulan: 9,
      file: makeFile('Uji_Mutu_Salepisan.pdf'),
      statusVerifikasi: 'valid',
      verifiedBy: staf1._id,
      verifiedAt: now,
      uploadedBy: busSale.userId,
    },
    // UMKM Berkah Pangan (Menunggu Persetujuan Akun - NIB sudah diunggah siap disetujui dinas!)
    {
      businessId: busBerkah._id,
      jenis: 'nib',
      nomor: busBerkah.nib,
      file: makeFile('NIB_UMKM_Berkah_Pangan.pdf'),
      statusVerifikasi: 'belum_diperiksa',
      uploadedBy: busBerkah.userId,
    },
  ]);
  console.log(`  dokumen legalitas: ${legalDocs.length} berkas dibuat`);

  // 3. Produk Komoditas (PBI-03 & PBI-05): 4 Terkurasi + 3 Antrean Kurasi + 1 Draf
  await Product.deleteMany({});
  const products = await Product.create([
    // --- 4 Produk Terkurasi (Tampil di Katalog Publik) ---
    {
      businessId: busAmbu._id,
      nama: 'Kain Tenun Baduy Suat Samata',
      varian: ['Biru Indigo', 'Hitam Klasik'],
      kategori: 'kriya_tenun',
      subKomoditas: 'Tenun Suat Songket',
      subKomoditasSlug: 'tenun-suat-songket',
      satuan: 'lembar',
      hargaAcuan: 350000,
      kapasitasBulanan: 50,
      deskripsi:
        'Kain tenun tradisional khas suku Baduy Luar ditenun secara manual dengan alat tenun bukan mesin (ATBM) dan pewarna alami.',
      statusKurasi: 'terkurasi',
      gradeKurasi: 'A',
      terkurasiAt: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000),
      nomorSK: 'SK-KUR/2026/XI/001',
    },
    {
      businessId: busAren._id,
      nama: 'Gula Aren Semut Organik Sobang 500g',
      varian: ['250 gram', '500 gram'],
      kategori: 'olahan_pangan',
      subKomoditas: 'Gula Aren Semut',
      subKomoditasSlug: 'gula-aren-semut',
      satuan: 'kg',
      hargaAcuan: 35000,
      kapasitasBulanan: 200,
      deskripsi:
        'Gula aren kristal organik dari nira pohon aren pegunungan Sobang Lebak Selatan dengan kadar air di bawah 2 persen.',
      statusKurasi: 'terkurasi',
      gradeKurasi: 'A',
      terkurasiAt: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
      nomorSK: 'SK-KUR/2026/XI/002',
    },
    {
      businessId: busKopi._id,
      nama: 'Kopi Robusta Hariang Roast 200g',
      varian: ['Medium Roast', 'Bubuk Halus'],
      kategori: 'olahan_pangan',
      subKomoditas: 'Kopi Robusta',
      subKomoditasSlug: 'kopi-robusta',
      satuan: 'kg',
      hargaAcuan: 85000,
      kapasitasBulanan: 120,
      deskripsi:
        'Kopi robusta petik merah lereng pegunungan Hariang Sobang dengan profil rasa cokelat rempah khas dataran tinggi Lebak.',
      statusKurasi: 'terkurasi',
      gradeKurasi: 'A',
      terkurasiAt: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
      nomorSK: 'SK-KUR/2026/XI/003',
    },
    {
      businessId: busSale._id,
      nama: 'Sale Pisang Siuh Renyah 250g',
      varian: ['Original Asap', 'Manis Madu'],
      kategori: 'olahan_pangan',
      subKomoditas: 'Sale Pisang',
      subKomoditasSlug: 'sale-pisang',
      satuan: 'pak',
      hargaAcuan: 18500,
      kapasitasBulanan: 400,
      deskripsi:
        'Olahan sale pisang raja pilihan dari sentra Cibadak dengan pengasapan higienis dan kemasan standing pouch bersegel.',
      statusKurasi: 'terkurasi',
      gradeKurasi: 'B',
      terkurasiAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000),
      nomorSK: 'SK-KUR/2026/XI/004',
    },

    // --- 3 Produk Sedang dalam Antrean Verifikasi Kurasi (Tampil di Dasbor Dinas & /dinas/kurasi) ---
    {
      businessId: busAren._id,
      nama: 'Sirup Nira Aren Murni 250ml',
      varian: ['Botol Kaca 250ml'],
      kategori: 'olahan_pangan',
      subKomoditas: 'Sirup Nira Aren',
      subKomoditasSlug: 'sirup-nira-aren',
      satuan: 'botol',
      hargaAcuan: 32000,
      kapasitasBulanan: 150,
      deskripsi:
        'Sirup manis alami dari sadapan nira aren segar pegunungan Sobang yang dipasteurisasi higienis tanpa bahan pengawet.',
      statusKurasi: 'menunggu_verifikasi',
    },
    {
      businessId: busAmbu._id,
      nama: 'Tas Koja Serat Teureup Alami',
      varian: ['Ukuran Sedang', 'Ukuran Besar'],
      kategori: 'kriya_tenun',
      subKomoditas: 'Tas Koja Baduy',
      subKomoditasSlug: 'tas-koja-baduy',
      satuan: 'buah',
      hargaAcuan: 95000,
      kapasitasBulanan: 80,
      deskripsi:
        'Tas selempang tradisional rajutan tangan masyarakat Baduy dari serat kulit pohon teureup alami yang ulet dan ramah lingkungan.',
      statusKurasi: 'menunggu_verifikasi',
    },
    {
      businessId: busKopi._id,
      nama: 'Gula Aren Cetak Koin Tradisional 500g',
      varian: ['Kemasan Vakum 500g'],
      kategori: 'olahan_pangan',
      subKomoditas: 'Gula Aren Cetak',
      subKomoditasSlug: 'gula-aren-cetak',
      satuan: 'pak',
      hargaAcuan: 24000,
      kapasitasBulanan: 300,
      deskripsi:
        'Gula aren cetak koin ukuran takar saji kopi dan kuliner khas Sobang dengan pengemasan vakum kedap udara.',
      statusKurasi: 'menunggu_verifikasi',
    },

    // --- 1 Produk Draf (Siap diuji coba tombol "Ajukan Kurasi" oleh UMKM) ---
    {
      businessId: busAmbu._id,
      nama: 'Selendang Tenun Motif Poleng Baduy',
      varian: ['Motif Poleng Hitam Putih'],
      kategori: 'kriya_tenun',
      subKomoditas: 'Tenun Suat Songket',
      subKomoditasSlug: 'tenun-suat-songket',
      satuan: 'lembar',
      hargaAcuan: 175000,
      kapasitasBulanan: 60,
      deskripsi:
        'Selendang tenun ikat khas Kanekes dengan benang katun lembut untuk cendera mata resmi tamu daerah.',
      statusKurasi: 'draf',
    },
  ]);

  // Hasilkan foto WebP + thumbnail 400px nyata (<300 KB) untuk setiap produk seed (PBI-03 AC-03-05 & AC-03-08)
  const palettes = [
    ['#0F2A4F', '#1E3A8A', '#F59E0B'], // Kain Tenun Baduy
    ['#78350F', '#B45309', '#FCD34D'], // Gula Aren Semut
    ['#1C1917', '#44403C', '#D97706'], // Kopi Robusta Hariang
    ['#713F12', '#CA8A04', '#FEF08A'], // Sale Pisang Siuh
    ['#451A03', '#92400E', '#FBBF24'], // Sirup Nira Aren
    ['#365314', '#4D7C0F', '#BEF264'], // Tas Koja Baduy
    ['#7C2D12', '#C2410C', '#FDBA74'], // Gula Aren Cetak Koin
    ['#1E1B4B', '#312E81', '#C7D2FE'], // Selendang Tenun Poleng (Draf siap Ajukan Kurasi!)
  ];
  for (let i = 0; i < products.length; i += 1) {
    const fotos = await generateSeedProductPhoto(products[i]._id, palettes[i % palettes.length]);
    products[i].fotos = fotos;
    await Product.updateOne({ _id: products[i]._id }, { $set: { fotos } });
  }
  console.log(`  produk: ${products.length} dibuat lengkap dengan foto WebP & thumbnail (4 terkurasi, 3 antrean kurasi, 1 draf)`);

  // 4. Pengajuan Kurasi (PBI-04): Sinkron 100% dengan rules.js, Produk & Dasbor Dinas!
  await KurasiSubmission.deleteMany({});
  const [prodTenun, prodGula, prodKopi, prodSale, prodSirup, prodKoja, prodGulaKoin] = products;

  const kurasiSubmissions = await KurasiSubmission.insertMany([
    // 4 Riwayat Kurasi yang Sudah Disetujui Kabid
    {
      kode: 'KUR-2026-0001',
      productId: prodTenun._id,
      businessId: busAmbu._id,
      status: 'disetujui',
      aktif: false,
      assignedTo: staf1._id,
      tahapAktif: 4,
      putaran: 1,
      checks: checksSemuaValid('kriya_tenun'),
      keputusan: {
        hasil: 'setuju',
        grade: 'A',
        nomorSK: prodTenun.nomorSK,
        catatan: 'Kualitas tenun ATBM dan HKI merek dagang sangat baik.',
        oleh: kabid._id,
        at: prodTenun.terkurasiAt,
      },
    },
    {
      kode: 'KUR-2026-0002',
      productId: prodGula._id,
      businessId: busAren._id,
      status: 'disetujui',
      aktif: false,
      assignedTo: staf1._id,
      tahapAktif: 4,
      putaran: 1,
      checks: checksSemuaValid('olahan_pangan'),
      keputusan: {
        hasil: 'setuju',
        grade: 'A',
        nomorSK: prodGula.nomorSK,
        catatan: 'Seluruh izin edar pangan, halal, dan uji lab 18 bulan terpenuhi.',
        oleh: kabid._id,
        at: prodGula.terkurasiAt,
      },
    },
    {
      kode: 'KUR-2026-0003',
      productId: prodKopi._id,
      businessId: busKopi._id,
      status: 'disetujui',
      aktif: false,
      assignedTo: staf2._id,
      tahapAktif: 4,
      putaran: 1,
      checks: checksSemuaValid('olahan_pangan'),
      keputusan: {
        hasil: 'setuju',
        grade: 'A',
        nomorSK: prodKopi.nomorSK,
        catatan: 'Mutu sangrai dan kemasan aluminium foil memenuhi standar ritel modern.',
        oleh: kabid._id,
        at: prodKopi.terkurasiAt,
      },
    },
    {
      kode: 'KUR-2026-0004',
      productId: prodSale._id,
      businessId: busSale._id,
      status: 'disetujui',
      aktif: false,
      assignedTo: staf1._id,
      tahapAktif: 4,
      putaran: 1,
      checks: checksSemuaValid('olahan_pangan'),
      keputusan: {
        hasil: 'setuju',
        grade: 'B',
        nomorSK: prodSale.nomorSK,
        catatan: 'Lolos kurasi Grade B (umur simpan 9 bulan, layak katalog & pameran).',
        oleh: kabid._id,
        at: prodSale.terkurasiAt,
      },
    },

    // 3 Antrean Aktif yang Tampil di Dasbor Dinas -> "Antrean Verifikasi Hari Ini" & /dinas/kurasi!
    {
      kode: 'KUR-2026-0005',
      productId: prodSirup._id,
      businessId: busAren._id,
      status: 'menunggu_verifikasi',
      aktif: true,
      assignedTo: null,
      tahapAktif: 1,
      putaran: 1,
      checks: checksAwal('olahan_pangan'),
      riwayat: [
        {
          at: new Date(now.getTime() - 3 * 60 * 60 * 1000),
          oleh: busAren.userId,
          aksi: 'pengajuan_baru',
          keStatus: 'menunggu_verifikasi',
          catatan: 'Pengajuan kurasi produk Sirup Nira Aren Murni 250ml',
          putaran: 1,
        },
      ],
    },
    {
      kode: 'KUR-2026-0006',
      productId: prodKoja._id,
      businessId: busAmbu._id,
      status: 'dalam_pemeriksaan',
      aktif: true,
      assignedTo: staf1._id,
      tahapAktif: 2,
      putaran: 1,
      checks: {
        ...checksAwal('kriya_tenun'),
        profil: { status: 'valid' },
      },
      riwayat: [
        {
          at: new Date(now.getTime() - 5 * 60 * 60 * 1000),
          oleh: busAmbu.userId,
          aksi: 'pengajuan_baru',
          keStatus: 'menunggu_verifikasi',
          catatan: 'Pengajuan kurasi produk Tas Koja Serat Teureup Alami',
          putaran: 1,
        },
        {
          at: new Date(now.getTime() - 2 * 60 * 60 * 1000),
          oleh: staf1._id,
          aksi: 'ambil_pemeriksaan',
          dariStatus: 'menunggu_verifikasi',
          keStatus: 'dalam_pemeriksaan',
          catatan: 'Sedang diperiksa oleh Staf Rina Marlina',
          putaran: 1,
        },
      ],
    },
    {
      kode: 'KUR-2026-0007',
      productId: prodGulaKoin._id,
      businessId: busKopi._id,
      status: 'menunggu_approval',
      aktif: true,
      assignedTo: staf2._id,
      tahapAktif: 4,
      putaran: 1,
      checks: checksSemuaValid('olahan_pangan'),
      rekomendasi: {
        hasil: 'setuju',
        catatan: 'Dokumen NIB, P-IRT, Halal, dan Uji Umur Simpan 12 bulan lengkap dan valid.',
        oleh: staf2._id,
        at: new Date(now.getTime() - 1 * 60 * 60 * 1000),
      },
      riwayat: [
        {
          at: new Date(now.getTime() - 6 * 60 * 60 * 1000),
          oleh: busKopi.userId,
          aksi: 'pengajuan_baru',
          keStatus: 'menunggu_verifikasi',
          catatan: 'Pengajuan kurasi Gula Aren Cetak Koin Tradisional',
          putaran: 1,
        },
        {
          at: new Date(now.getTime() - 1 * 60 * 60 * 1000),
          oleh: staf2._id,
          aksi: 'rekomendasi_staf',
          dariStatus: 'dalam_pemeriksaan',
          keStatus: 'menunggu_approval',
          catatan: 'Direkomendasikan lolos Grade A kepada Kepala Bidang',
          putaran: 1,
        },
      ],
    },
  ]);
  console.log(`  pengajuan kurasi: ${kurasiSubmissions.length} dibuat (4 disetujui, 3 antrean aktif)`);

  // 5. Harga Acuan Dinas (PBI-07 & PBI-08)
  await ReferencePrice.deleteMany({});
  await ReferencePrice.insertMany([
    {
      komoditasSlug: 'gula-aren-semut',
      komoditasNama: 'Gula Aren Semut',
      satuan: 'kg',
      harga: 35000,
      updatedBy: kabid._id,
      riwayat: [{ harga: 35000, at: now, oleh: kabid._id, alasan: 'SK Harga Acuan Komoditas 2026' }],
    },
    {
      komoditasSlug: 'tenun-suat-songket',
      komoditasNama: 'Tenun Suat Songket',
      satuan: 'lembar',
      harga: 350000,
      updatedBy: kabid._id,
      riwayat: [{ harga: 350000, at: now, oleh: kabid._id, alasan: 'SK Harga Acuan Kriya Baduy 2026' }],
    },
    {
      komoditasSlug: 'kopi-robusta',
      komoditasNama: 'Kopi Robusta',
      satuan: 'kg',
      harga: 85000,
      updatedBy: kabid._id,
      riwayat: [{ harga: 85000, at: now, oleh: kabid._id, alasan: 'SK Harga Acuan Kopi Lebak 2026' }],
    },
  ]);
  console.log('  harga acuan: 3 komoditas dibuat');

  // 6. RFQ, Alokasi Kuota, & Purchase Order (PBI-07 s/d PBI-11)
  await RFQAllocation.deleteMany({});
  await PurchaseOrder.deleteMany({});
  await RFQ.deleteMany({});

  const tenggat14 = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const tenggat21 = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);

  const [rfqOpen, rfqPending, rfqFulfilled] = await RFQ.insertMany([
    // RFQ 1: Terbuka (Agregasi berjalan 40/100 kg)
    {
      kode: 'RFQ-2026-0001',
      mitraUserId: mitra._id,
      komoditasSlug: 'gula-aren-semut',
      komoditasNama: 'Gula Aren Semut',
      kategori: 'olahan_pangan',
      satuan: 'kg',
      kuotaTotal: 100,
      kuotaTerkumpul: 40,
      hargaAcuan: 35000,
      hargaAcuanSumber: 'referensi_dinas',
      tenggat: tenggat14,
      lokasiKirim: 'Gudang F&B Hotel & Konferensi Banten, Jl. Raya Rangkasbitung KM 5',
      catatanMutu: 'Kadar air maksimal 2%, kemasan higienis berlabel P-IRT & Halal.',
      status: 'terbuka',
    },
    // RFQ 2: Menunggu Verifikasi Dinas (Tampil di /dinas/rfq Tab 1)
    {
      kode: 'RFQ-2026-0002',
      mitraUserId: mitra._id,
      komoditasSlug: 'tenun-suat-songket',
      komoditasNama: 'Tenun Suat Songket',
      kategori: 'kriya_tenun',
      satuan: 'lembar',
      kuotaTotal: 30,
      kuotaTerkumpul: 0,
      hargaAcuan: 350000,
      hargaAcuanSumber: 'referensi_dinas',
      tenggat: tenggat21,
      lokasiKirim: 'Lobby Utama Hotel & Konferensi Banten (Suvenir Konferensi Nasional)',
      catatanMutu: 'Tenun asli ATBM Baduy motif Suat Samata dengan kemasan kotak suvenir.',
      status: 'menunggu_verifikasi',
    },
    // RFQ 3: Terpenuhi 100% & PO Resmi telah terbit
    {
      kode: 'RFQ-2026-0003',
      mitraUserId: mitra._id,
      komoditasSlug: 'kopi-robusta',
      komoditasNama: 'Kopi Robusta',
      kategori: 'olahan_pangan',
      satuan: 'kg',
      kuotaTotal: 50,
      kuotaTerkumpul: 50,
      hargaAcuan: 85000,
      hargaAcuanSumber: 'referensi_dinas',
      tenggat: tenggat14,
      lokasiKirim: 'Restoran & Lounge Hotel Banten, Rangkasbitung',
      catatanMutu: 'Biji sangrai medium roast segar maksimal 7 hari sebelum pengiriman.',
      status: 'terpenuhi',
      terpenuhiAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
    },
  ]);

  await RFQAllocation.insertMany([
    {
      rfqId: rfqOpen._id,
      businessId: busAren._id,
      userId: busAren.userId,
      productId: prodGula._id,
      jumlah: 40,
      nilai: 40 * 35000,
      tanggalPerkiraanSelesai: new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000),
      status: 'proses_verifikasi',
    },
    {
      rfqId: rfqFulfilled._id,
      businessId: busKopi._id,
      userId: busKopi.userId,
      productId: prodKopi._id,
      jumlah: 50,
      nilai: 50 * 85000,
      tanggalPerkiraanSelesai: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      status: 'terkonfirmasi',
    },
  ]);

  // Generate dokumen PO PDF asli untuk RFQ-2026-0003
  await poService.generate(rfqFulfilled._id, staf1._id);
  console.log('  rfq & po: 3 RFQ (1 terbuka, 1 menunggu verifikasi, 1 terpenuhi + PO PDF) dibuat');

  // 7. Event Daerah & Pendaftaran Peserta yang Konsisten (PBI-12)
  await EventRegistration.deleteMany({});
  await Event.deleteMany({});

  const [evHarkop, evUmkmNas, evPelatihan] = await Event.insertMany([
    {
      nama: 'Pameran Hari Koperasi (Harkop) Kab. Lebak 2026',
      jenis: 'pameran',
      deskripsi: 'Expo promosi tahunan produk unggulan UMKM binaan di Alun-Alun Rangkasbitung.',
      lokasi: 'Alun-Alun Rangkasbitung',
      tanggalMulai: new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000),
      tanggalSelesai: new Date(now.getTime() + 22 * 24 * 60 * 60 * 1000),
      kuota: 30,
      terisi: 2, // Tepat 2 pendaftar nyata di EventRegistration!
      tenggatDaftar: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
      syaratKurasi: true,
      penyelenggara: 'dinas',
      biayaStand: 'gratis',
      infoBiaya: 'Gratis — seluruh fasilitasi stand ditanggung Dinas Koperasi dan UKM Kab. Lebak.',
      status: 'dibuka',
      createdBy: staf1._id,
    },
    {
      nama: 'Gelar Produk Hari UMKM Nasional & Bazar Kerja Sama EO',
      jenis: 'pameran',
      deskripsi: 'Pameran hari besar kerja sama Pemkab Lebak bersama Event Organizer (EO) di Plaza Lebak.',
      lokasi: 'Plaza Lebak Rangkasbitung',
      tanggalMulai: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      tanggalSelesai: new Date(now.getTime() + 32 * 24 * 60 * 60 * 1000),
      kuota: 20,
      terisi: 1, // Tepat 1 pendaftar nyata di EventRegistration!
      tenggatDaftar: new Date(now.getTime() + 25 * 24 * 60 * 60 * 1000),
      syaratKurasi: true,
      penyelenggara: 'eo',
      biayaStand: 'berbayar',
      namaEo: 'EO Mitra Pameran Kabupaten Lebak',
      infoBiaya: 'Berbayar — seleksi tenant, persyaratan, & sewa stand dikelola penuh oleh Event Organizer (EO).',
      status: 'dibuka',
      createdBy: staf1._id,
    },
    {
      nama: 'Pelatihan Kurasi Kemasan, Uji Mutu & Sertifikasi Halal',
      jenis: 'pelatihan',
      deskripsi: 'Bimtek 2 hari fasilitasi Halal BPJPH, SPP-IRT Dinkes, & Uji Mutu PT Cipta Karya Pangan Pasundan.',
      lokasi: 'Aula Diskop UKM Kab. Lebak (Jl. R.Tg. Hardiwinangun No. 02)',
      tanggalMulai: new Date(now.getTime() + 40 * 24 * 60 * 60 * 1000),
      tanggalSelesai: new Date(now.getTime() + 41 * 24 * 60 * 60 * 1000),
      kuota: 35,
      terisi: 1, // Tepat 1 pendaftar nyata di EventRegistration!
      tenggatDaftar: new Date(now.getTime() + 35 * 24 * 60 * 60 * 1000),
      syaratKurasi: false,
      penyelenggara: 'dinas',
      biayaStand: 'gratis',
      infoBiaya: 'Gratis — fasilitasi resmi Dinas Koperasi dan UKM Kab. Lebak.',
      status: 'dibuka',
      createdBy: staf2._id,
    },
  ]);

  await EventRegistration.insertMany([
    {
      eventId: evHarkop._id,
      businessId: busAmbu._id,
      userId: busAmbu.userId,
      productId: prodTenun._id,
      status: 'disetujui',
      catatan: 'Stan Zona Kriya A-01 telah dikonfirmasi dinas.',
      verifiedBy: staf1._id,
      verifiedAt: now,
    },
    {
      eventId: evHarkop._id,
      businessId: busAren._id,
      userId: busAren.userId,
      productId: prodGula._id,
      status: 'menunggu_verifikasi',
    },
    {
      eventId: evUmkmNas._id,
      businessId: busKopi._id,
      userId: busKopi.userId,
      productId: prodKopi._id,
      status: 'disetujui',
      catatan: 'Stan Zona Kuliner B-04 disetujui.',
      verifiedBy: staf1._id,
      verifiedAt: now,
    },
    {
      eventId: evPelatihan._id,
      businessId: busSale._id,
      userId: busSale.userId,
      productId: prodSale._id,
      status: 'menunggu_verifikasi',
    },
  ]);
  console.log('  event & peserta: 3 event dengan 4 data pendaftar stan sinkron dibuat');

  // 8. Sintesa Kuota & Permohonan Digital (PBI-14 — BPR SOP SINTESA)
  await SintesaQuota.deleteMany({});
  await SintesaQuota.create({ tahun: now.getFullYear(), total: 100, terpakai: 2 });

  await SintesaRequest.deleteMany({});
  await SintesaRequest.insertMany([
    {
      kode: 'SIN-2026-001',
      businessId: busAren._id,
      productId: prodGula._id,
      tahun: now.getFullYear(),
      jenisFasilitasi: 'desain_kemasan',
      metodeKonsultasi: 'daring',
      spesifikasiKemasan: {
        jenisBahan: 'Standing Pouch Aluminium Foil + Ziplock',
        ukuranKemasan: '500g (16x24 cm)',
        jumlahCetak: 500,
      },
      kondisiKemasan: 'Saat ini menggunakan plastik bening biasa tanpa ziplock, rentan menggumpal.',
      targetPasar: 'Ritel Modern Alfamart dan Pusat Oleh-oleh Banten.',
      usulanJadwal: now,
      desainerNama: 'Rian Pratama (Desainer Grafis SINTESA)',
      tautanDesain: 'https://sintesa.lebakkab.go.id/proofing/SIN-2026-001-gula-aren-v2.pdf',
      catatanDesainer:
        'Draf tata letak kemasan depan-belakang lengkap informasi nilai gizi, logo Halal, dan P-IRT siap di-ACC secara daring.',
      status: 'desain_dikerjakan',
      timeline: [
        {
          at: new Date(now.getTime() - 6 * 60 * 60 * 1000),
          status: 'diajukan',
          catatan: 'Brief pemesanan kemasan diterima digital (tanpa antre Front Office)',
        },
        {
          at: new Date(now.getTime() - 3 * 60 * 60 * 1000),
          status: 'desain_dikerjakan',
          catatan:
            'Desainer ditugaskan (SLA 1–4 jam), 1 kuota subsidi dipotong & draf proofing dikirim ke UMKM',
        },
      ],
    },
    {
      kode: 'SIN-2026-002',
      businessId: busSale._id,
      productId: prodSale._id,
      tahun: now.getFullYear(),
      jenisFasilitasi: 'keduanya',
      metodeKonsultasi: 'daring',
      spesifikasiKemasan: {
        jenisBahan: 'Standing Pouch Metalized Window + Stiker Vinyl',
        ukuranKemasan: '250g (14x22 cm)',
        jumlahCetak: 500,
      },
      kondisiKemasan:
        'Label masih kertas fotokopi hitam putih, membutuhkan desain full color berstandar ritel.',
      targetPasar: 'Toko Oleh-oleh Rangkasbitung dan Rest Area Tol Serang-Panimbang.',
      usulanJadwal: now,
      status: 'diajukan',
      timeline: [
        {
          at: new Date(now.getTime() - 2 * 60 * 60 * 1000),
          status: 'diajukan',
          catatan: 'Brief konsultasi digital diterima — siap langsung ditugaskan ke desainer',
        },
      ],
    },
    {
      kode: 'SIN-2026-003',
      businessId: busKopi._id,
      productId: prodKopi._id,
      tahun: now.getFullYear(),
      jenisFasilitasi: 'desain_kemasan',
      metodeKonsultasi: 'daring',
      spesifikasiKemasan: {
        jenisBahan: 'Flat Bottom Pouch One-Way Valve Hitam Doff',
        ukuranKemasan: '200g (12x20 cm)',
        jumlahCetak: 500,
      },
      kondisiKemasan: 'Membutuhkan kemasan flat bottom ber-valve agar aroma kopi terjaga untuk hotel.',
      targetPasar: 'Hotel & Konferensi Banten serta Kafe Spesialti Jabodetabek.',
      usulanJadwal: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
      desainerNama: 'Dina Lestari (Desainer Grafis SINTESA)',
      catatanDesainer: 'Desain bergaya minimalis emas-hitam khas Kopi Robusta Hariang.',
      accDesainAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
      produksiInfo: {
        operatorCetak: 'Unit Mesin Cetak Rotogravure/Digital SINTESA',
        operatorPackaging: 'Unit Finishing Pouch & Valve SINTESA',
        qcManajerNama: 'H. Deden Suryana (Manajer Rumah Kemasan SINTESA)',
        qcPassedAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
        catatanQc: '500 pcs lolos uji presisi warna, ketebalan bahan, dan kerapatan ziplock.',
      },
      status: 'siap_diambil',
      timeline: [
        {
          at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          status: 'diajukan',
          catatan: 'Brief pemesanan kemasan diterima digital (tanpa antre Front Office)',
        },
        {
          at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000 - 3 * 60 * 60 * 1000),
          status: 'desain_dikerjakan',
          catatan: 'Desain dikerjakan oleh Dina Lestari (SLA 1–4 jam)',
        },
        {
          at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
          status: 'produksi_qc',
          catatan: 'Desain di-ACC daring oleh UMKM. Masuk Cetak (1–4 jam) & Produksi Packaging (3–7 jam).',
        },
        {
          at: new Date(now.getTime() - 4 * 60 * 60 * 1000),
          status: 'siap_diambil',
          catatan: 'Lolos QC Manajer (1–3 jam) — 500 pcs kemasan SIAP DIAMBIL di Front Office.',
        },
      ],
    },
  ]);
  console.log('  sintesa: kuota (2/100 terpakai) & 3 permohonan digital (diajukan, desain_dikerjakan, siap_diambil) dibuat');

  // 9. Forum Komunitas (PBI-13)
  await ForumThread.deleteMany({});
  await ForumPost.deleteMany({});

  await ForumThread.create({
    judul: 'Panduan Lengkap Syarat Kurasi Masuk Ritel Alfamart, Plaza Lebak & Subsidi Sintesa',
    isi: 'Berikut panduan resmi persyaratan kurasi komoditas pangan dan kriya binaan Pemkab Lebak untuk tahun 2026. Pelaku usaha wajib memastikan 13 digit NIB telah valid dan memiliki izin edar SPP-IRT.',
    kategori: 'pengumuman_dinas',
    authorId: kabid._id,
    authorRole: 'kabid',
    authorNama: kabid.nama,
    authorKecamatan: 'Rangkasbitung',
    pinned: true,
    pinnedBy: kabid._id,
    pinnedAt: now,
    replyCount: 0,
    lastActivityAt: now,
  });

  const thread2 = await ForumThread.create({
    judul: 'Cara Mengurus Perpanjangan Sertifikat Halal & Uji Umur Simpan di Lebak?',
    isi: 'Halo bapak/ibu dinas dan rekan UMKM, untuk produk keripik pisang dan gula semut, apakah uji lab umur simpan bisa difasilitasi di PLUT Lebak?',
    kategori: 'legalitas_perizinan',
    authorId: busAren.userId,
    authorRole: 'umkm',
    authorNama: 'Hj. Entin (KUB Aren Jaya)',
    authorKecamatan: 'Sobang',
    replyCount: 1,
    terjawabDinas: true,
    lastActivityAt: now,
  });

  const postOfficial = await ForumPost.create({
    threadId: thread2._id,
    authorId: staf1._id,
    authorRole: 'staf',
    authorNama: staf1.nama,
    authorKecamatan: 'Rangkasbitung',
    isi: 'Bisa difasilitasi Ibu Entin. Dinas memfasilitasi uji proksimat dan umur simpan gratis melalui kuota laboratorium binaan setiap triwulan. Silakan bawa sampel ke kantor dinas pada hari kerja.',
    jawabanResmi: true,
  });

  thread2.jawabanResmiPostId = postOfficial._id;
  await thread2.save();

  // 10. Log Audit Awal (PBI-16)
  await AuditLog.create([
    {
      actorId: kabid._id,
      action: 'kurasi.keputusan',
      entity: 'KurasiSubmission',
      entityId: String(kurasiSubmissions[0]._id),
      meta: { hasil: 'setuju', grade: 'A', nomorSK: prodTenun.nomorSK },
      ip: '127.0.0.1',
    },
    {
      actorId: staf1._id,
      action: 'kurasi.diambil',
      entity: 'KurasiSubmission',
      entityId: String(kurasiSubmissions[5]._id),
      meta: { kode: 'KUR-2026-0006', produk: prodKoja.nama },
      ip: '127.0.0.1',
    },
    {
      actorId: busBerkah.userId,
      action: 'akun.registrasi',
      entity: 'User',
      entityId: String(busBerkah.userId),
      meta: { namaUsaha: busBerkah.namaUsaha, kecamatan: busBerkah.kecamatan },
      ip: '127.0.0.1',
    },
  ]);

  console.log('  forum & audit: thread tersemat, jawaban resmi dinas & log audit dibuat');
  console.log('--- SEEDING SELESAI ---');
  console.log('Semua akun seed menggunakan kata sandi: Password123!');
}

async function run() {
  if (env.isProduction) throw new Error('Seeder tidak boleh dijalankan di production.');
  await connectDB();
  await runSeeders();
  await disconnectDB();
}

if (process.argv[1]?.includes('seeders') || process.argv[1]?.includes('index.js')) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
