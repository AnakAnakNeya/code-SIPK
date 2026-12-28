import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { Product } from '../../models/Product.js';
import { LegalDocument } from '../../models/LegalDocument.js';
import { UPLOADS_ROOT } from '../../middleware/upload.js';
import { renderProductPlaceholderPng } from '../../utils/seedAssets.js';
import { AppError } from '../../utils/AppError.js';

const DOC_LABELS = {
  nib: 'NIB OSS-RBA',
  spp_irt: 'SPP-IRT',
  halal: 'Sertifikat Halal',
  uji_umur_simpan: 'Uji Umur Simpan',
  hak_merek: 'HKI Merek Dagang',
};

export async function listProducts({
  q,
  kategori,
  kecamatan,
  grade,
  sort = 'terbaru',
  page = 1,
  limit = 24,
}) {
  const match = { statusKurasi: 'terkurasi' };
  if (kategori && kategori !== 'all') match.kategori = kategori;
  if (grade && grade !== 'all') match.gradeKurasi = grade;

  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'businessprofiles',
        localField: 'businessId',
        foreignField: '_id',
        as: 'usaha',
      },
    },
    { $unwind: '$usaha' },
  ];

  if (kecamatan && kecamatan !== 'all') {
    pipeline.push({ $match: { 'usaha.kecamatan': kecamatan } });
  }

  if (q && q.trim()) {
    const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    pipeline.push({
      $match: {
        $or: [{ nama: rx }, { deskripsi: rx }, { 'usaha.namaUsaha': rx }, { subKomoditas: rx }],
      },
    });
  }

  // Mendukung parameter sort dari frontend maupun API eksternal
  const sortMap = {
    terbaru: { terkurasiAt: -1, createdAt: -1 },
    harga_asc: { hargaAcuan: 1 },
    harga_terendah: { hargaAcuan: 1 },
    harga_desc: { hargaAcuan: -1 },
    harga_tertinggi: { hargaAcuan: -1 },
  };
  pipeline.push({ $sort: sortMap[sort] || sortMap.terbaru });

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 24));
  const skip = (pageNum - 1) * limitNum;

  pipeline.push({
    $facet: {
      items: [{ $skip: skip }, { $limit: limitNum }],
      total: [{ $count: 'count' }],
    },
  });

  const [res] = await Product.aggregate(pipeline);
  const total = res?.total?.[0]?.count || 0;
  const rawItems = res?.items || [];

  // Ambil ringkasan izin terverifikasi per unit usaha (tanpa mengekspos path berkas privat - AC-05-08)
  const bizIds = [...new Set(rawItems.map((p) => p.usaha?._id).filter(Boolean))];
  const validDocs = bizIds.length
    ? await LegalDocument.find({
        businessId: { $in: bizIds },
        statusVerifikasi: 'valid',
      })
        .select('businessId jenis')
        .lean()
    : [];

  const izinByBiz = new Map();
  for (const d of validDocs) {
    const key = String(d.businessId);
    if (!izinByBiz.has(key)) izinByBiz.set(key, []);
    izinByBiz.get(key).push(DOC_LABELS[d.jenis] || d.jenis.toUpperCase());
  }

  const items = rawItems.map((p) => ({
    id: String(p._id),
    _id: String(p._id),
    nama: p.nama,
    varian: p.varian || [],
    kategori: p.kategori,
    kategoriLabel:
      p.kategori === 'kriya_tenun' ? 'Kriya Tradisional & Tenun' : 'Olahan Pangan & Minuman',
    subKomoditas: p.subKomoditas,
    subKomoditasSlug: p.subKomoditasSlug,
    satuan: p.satuan,
    hargaAcuan: p.hargaAcuan,
    kapasitasBulanan: p.kapasitasBulanan,
    deskripsi: p.deskripsi,
    fotos: p.fotos || [],
    gradeKurasi: p.gradeKurasi || 'A',
    terkurasiAt: p.terkurasiAt,
    nomorSK: p.nomorSK || '-',
    izinTerverifikasi: izinByBiz.get(String(p.usaha._id)) || ['NIB OSS-RBA'],
    namaUsaha: p.usaha.namaUsaha,
    kecamatan: p.usaha.kecamatan,
    usaha: {
      namaUsaha: p.usaha.namaUsaha,
      kecamatan: p.usaha.kecamatan,
      kategoriUtama: p.usaha.kategoriUtama,
      tahunMulai: p.usaha.tahunMulai,
    },
  }));

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  };
}


function assertValidProductId(id) {
  if (!/^[a-f\d]{24}$/i.test(String(id))) {
    throw AppError.notFound('Produk tidak ditemukan');
  }
}

export async function getProductById(id) {
  assertValidProductId(id);

  const product = await Product.findOne({
    _id: id,
    statusKurasi: 'terkurasi',
  })
    .populate('businessId', 'namaUsaha kecamatan tahunMulai kategoriUtama')
    .lean();

  if (!product) {
    throw AppError.notFound('Produk tidak ditemukan dalam katalog terkurasi');
  }

  return product;
}

export async function getContact(id) {
  assertValidProductId(id);

  const product = await Product.findOne({
    _id: id,
    statusKurasi: 'terkurasi',
  }).populate('businessId', 'namaUsaha waUsaha kecamatan');

  if (!product || !product.businessId) {
    throw AppError.notFound('Kontak usaha tidak ditemukan');
  }

  return {
    namaUsaha: product.businessId.namaUsaha,
    kecamatan: product.businessId.kecamatan,
    waUsaha: product.businessId.waUsaha,
  };
}


/**
 * Konversi foto produk (.webp/.jpg/.png) ke PNG buffer untuk disematkan ke PDFKit
 */
async function loadProductThumbPng(item) {
  const fotos = item?.fotos || [];
  const first = fotos[0];
  const rel = first?.thumbUrl || first?.url || first?.thumb || first?.path;
  if (rel && rel.startsWith('/uploads/')) {
    const subPath = rel.replace(/^\/uploads\//, '');
    const absPath = path.join(UPLOADS_ROOT, 'public', subPath);
    if (fs.existsSync(absPath)) {
      try {
        return await sharp(absPath).resize(220, 220, { fit: 'cover' }).png().toBuffer();
      } catch {
        // lanjut fallback placeholder
      }
    }
  }

  try {
    return await renderProductPlaceholderPng(item);
  } catch {
    return null;
  }
}

/**
 * Ekspor E-Katalog Resmi Produk Terkurasi Kabupaten Lebak ke Dokumen PDF (A4)
 */
export async function exportCatalogPdf(query = {}) {
  const { items } = await listProducts({ ...query, page: 1, limit: 100 });
  const thumbs = await Promise.all(items.map((it) => loadProductThumbPng(it)));

  const gradeACount = items.filter((i) => (i.gradeKurasi || 'A') === 'A').length;
  const gradeBCount = items.length - gradeACount;
  const tanggalCetak = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PAGE_W = doc.page.width; // 595.28
    const MARGIN = 36;
    const CONTENT_W = PAGE_W - MARGIN * 2; // 523.28

    // ------------------------------------------------------------------------
    // 1. HEADER BANNER RESMI PEMKAB LEBAK (Navy + Aksen Emas)
    // ------------------------------------------------------------------------
    doc.rect(0, 0, PAGE_W, 108).fill('#0F172A');
    doc.rect(0, 108, PAGE_W, 4).fill('#D97706');

    // Badge kecil di kiri atas
    doc.roundedRect(MARGIN, 18, 152, 16, 8).fill('#1E293B');
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#FBBF24')
      .text('SIPK-LEBAK  •  E-KATALOG RESMI', MARGIN + 10, 22.5, { width: 136 });

    // Judul Instansi
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#CBD5E1')
      .text('PEMERINTAH KABUPATEN LEBAK', MARGIN, 41);
    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .fillColor('#FFFFFF')
      .text('DINAS KOPERASI, USAHA KECIL DAN MENENGAH', MARGIN, 53, { width: 370 });
    doc
      .font('Helvetica')
      .fontSize(7.8)
      .fillColor('#94A3B8')
      .text('Jalan R.Tg. Hardiwinangun No. 02, Rangkasbitung  •  Telp./Fax. (0252) 209760', MARGIN, 74);
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#CBD5E1')
      .text('Katalog Komoditas Unggulan UMKM Terkurasi Daerah (Perbup Lebak No. 12 Tahun 2023)', MARGIN, 87);

    // Kotak Ringkasan Kanan Banner
    const statBoxX = PAGE_W - MARGIN - 126;
    doc.roundedRect(statBoxX, 20, 126, 70, 6).fill('#1E293B').strokeColor('#334155').lineWidth(0.8).stroke();
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#94A3B8')
      .text('TOTAL KOMODITAS', statBoxX + 10, 29, { width: 106, align: 'center' });
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#FBBF24')
      .text(String(items.length), statBoxX + 10, 40, { width: 106, align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#E2E8F0')
      .text(`Grade A: ${gradeACount}  |  Grade B: ${gradeBCount}`, statBoxX + 10, 65, {
        width: 106,
        align: 'center',
      });
    doc
      .font('Helvetica')
      .fontSize(6.5)
      .fillColor('#94A3B8')
      .text(tanggalCetak, statBoxX + 10, 77, { width: 106, align: 'center' });

    // ------------------------------------------------------------------------
    // 2. STRIP KETERANGAN SINGKAT
    // ------------------------------------------------------------------------
    let cursorY = 124;
    doc
      .roundedRect(MARGIN, cursorY, CONTENT_W, 28, 6)
      .fill('#F8FAFC')
      .strokeColor('#E2E8F0')
      .lineWidth(0.75)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(7.8)
      .fillColor('#0F172A')
      .text('Standar Kurasi Resmi:', MARGIN + 10, cursorY + 9, { continued: true })
      .font('Helvetica')
      .fillColor('#475569')
      .text(
        ' Seluruh produk di bawah ini telah lulus pemeriksaan 4 tahap & memiliki SK Kepala Bidang UMKM Kab. Lebak.',
      );

    cursorY += 40;

    // ------------------------------------------------------------------------
    // 3. DAFTAR KARTU PRODUK TERKURASI
    // ------------------------------------------------------------------------
    const CARD_H = 128;
    const CARD_GAP = 12;

    if (items.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#64748B')
        .text('Belum ada produk terkurasi yang sesuai dengan filter katalog.', MARGIN, cursorY + 20, {
          width: CONTENT_W,
          align: 'center',
        });
    }

    items.forEach((item, idx) => {
      if (cursorY + CARD_H > 785) {
        doc.addPage();
        cursorY = MARGIN;
      }

      const isGradeA = (item.gradeKurasi || 'A') === 'A';
      const accentColor = isGradeA ? '#059669' : '#D97706';
      const gradeBg = isGradeA ? '#ECFDF5' : '#FFFBEB';
      const gradeBorder = isGradeA ? '#A7F3D0' : '#FDE68A';
      const gradeText = isGradeA ? '#047857' : '#B45309';

      // Kartu dasar
      doc
        .roundedRect(MARGIN, cursorY, CONTENT_W, CARD_H, 8)
        .fill('#FFFFFF')
        .strokeColor('#E2E8F0')
        .lineWidth(1)
        .stroke();

      // Garis aksen kiri kartu
      doc.save();
      doc.roundedRect(MARGIN, cursorY, 4, CARD_H, 2).fill(accentColor);
      doc.restore();

      // Foto produk (kiri)
      const imgX = MARGIN + 14;
      const imgY = cursorY + 13;
      const imgSize = 102;
      const thumbBuf = thumbs[idx];

      if (thumbBuf) {
        doc.save();
        doc.roundedRect(imgX, imgY, imgSize, imgSize, 6).clip();
        doc.image(thumbBuf, imgX, imgY, { width: imgSize, height: imgSize });
        doc.restore();
        doc
          .roundedRect(imgX, imgY, imgSize, imgSize, 6)
          .strokeColor('#E2E8F0')
          .lineWidth(0.75)
          .stroke();
      } else {
        doc
          .roundedRect(imgX, imgY, imgSize, imgSize, 6)
          .fill('#F1F5F9')
          .strokeColor('#E2E8F0')
          .lineWidth(0.75)
          .stroke();
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor('#94A3B8')
          .text('FOTO PRODUK', imgX, imgY + 46, { width: imgSize, align: 'center' });
      }

      // Kolom konten kanan
      const bodyX = imgX + imgSize + 14;
      const bodyW = CONTENT_W - (bodyX - MARGIN) - 14;

      // Baris atas: Kategori & Pill Grade
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#B45309')
        .text(`${idx + 1}.  ${item.kategoriLabel.toUpperCase()}`, bodyX, cursorY + 13, {
          width: bodyW - 115,
        });

      const badgeW = 106;
      const badgeX = bodyX + bodyW - badgeW;
      doc
        .roundedRect(badgeX, cursorY + 10, badgeW, 17, 8)
        .fill(gradeBg)
        .strokeColor(gradeBorder)
        .lineWidth(0.75)
        .stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .fillColor(gradeText)
        .text(`GRADE ${item.gradeKurasi}  •  TERKURASI`, badgeX, cursorY + 15, {
          width: badgeW,
          align: 'center',
        });

      // Judul Produk
      doc
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .fillColor('#0F172A')
        .text(item.nama, bodyX, cursorY + 28, { width: bodyW, ellipsis: true, lineBreak: false });

      // Nama Usaha, Kecamatan, & Nomor SK
      doc
        .font('Helvetica')
        .fontSize(8.2)
        .fillColor('#475569')
        .text(`${item.namaUsaha}  •  Kec. ${item.kecamatan}`, bodyX, cursorY + 44, {
          width: bodyW - 130,
          ellipsis: true,
          lineBreak: false,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#1E3A8A')
        .text(`SK: ${item.nomorSK}`, bodyX + bodyW - 125, cursorY + 44.5, {
          width: 125,
          align: 'right',
        });

      // Kotak Metrik Harga & Kapasitas
      const metricY = cursorY + 60;
      doc
        .roundedRect(bodyX, metricY, bodyW, 30, 5)
        .fill('#F8FAFC')
        .strokeColor('#E2E8F0')
        .lineWidth(0.6)
        .stroke();

      const halfW = bodyW / 2;
      doc
        .moveTo(bodyX + halfW, metricY + 5)
        .lineTo(bodyX + halfW, metricY + 25)
        .strokeColor('#CBD5E1')
        .lineWidth(0.6)
        .stroke();

      doc
        .font('Helvetica')
        .fontSize(6.8)
        .fillColor('#64748B')
        .text('HARGA ACUAN DINAS', bodyX + 10, metricY + 5);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(
          `Rp${Number(item.hargaAcuan || 0).toLocaleString('id-ID')} / ${item.satuan}`,
          bodyX + 10,
          metricY + 15,
        );

      doc
        .font('Helvetica')
        .fontSize(6.8)
        .fillColor('#64748B')
        .text('KAPASITAS PRODUKSI', bodyX + halfW + 10, metricY + 5);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#0F172A')
        .text(`${item.kapasitasBulanan} ${item.satuan} / bulan`, bodyX + halfW + 10, metricY + 15);

      // Pill Legalitas Terverifikasi
      const pillY = cursorY + 98;
      let pillX = bodyX;
      doc.font('Helvetica-Bold').fontSize(6.8).fillColor('#64748B').text('IZIN:', pillX, pillY + 4);
      pillX += 22;

      (item.izinTerverifikasi || []).forEach((izin) => {
        doc.font('Helvetica-Bold').fontSize(6.8);
        const pw = doc.widthOfString(izin) + 12;
        if (pillX + pw > bodyX + bodyW) return;
        doc
          .roundedRect(pillX, pillY, pw, 15, 7)
          .fill('#EFF6FF')
          .strokeColor('#BFDBFE')
          .lineWidth(0.6)
          .stroke();
        doc.fillColor('#1D4ED8').text(izin, pillX + 6, pillY + 4.2, { lineBreak: false });
        pillX += pw + 5;
      });

      cursorY += CARD_H + CARD_GAP;
    });

    // ------------------------------------------------------------------------
    // 4. FOOTER DI SETIAP HALAMAN
    // ------------------------------------------------------------------------
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 34;
      doc
        .moveTo(MARGIN, footerY - 6)
        .lineTo(PAGE_W - MARGIN, footerY - 6)
        .strokeColor('#E2E8F0')
        .lineWidth(0.75)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(7.2)
        .fillColor('#64748B')
        .text(
          'SIPK-Lebak  •  Dinas Koperasi, Usaha Kecil dan Menengah Kabupaten Lebak',
          MARGIN,
          footerY,
          { width: 380, lineBreak: false },
        );
      doc.text(`Halaman ${i + 1} dari ${range.count}`, PAGE_W - MARGIN - 100, footerY, {
        width: 100,
        align: 'right',
        lineBreak: false,
      });
    }

    doc.end();
  });
}
