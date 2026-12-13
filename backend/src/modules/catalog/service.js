import PDFDocument from 'pdfkit';
import { Product } from '../../models/Product.js';
import { LegalDocument } from '../../models/LegalDocument.js';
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

export async function getProductById(id) {
  const product = await Product.findOne({ _id: id, statusKurasi: 'terkurasi' })
    .populate('businessId', 'namaUsaha kecamatan alamat tahunMulai kategoriUtama')
    .lean();
  if (!product) throw AppError.notFound('Produk tidak ditemukan dalam katalog terkurasi');
  return product;
}

export async function getContact(id) {
  const product = await Product.findOne({ _id: id, statusKurasi: 'terkurasi' }).populate(
    'businessId',
    'namaUsaha waUsaha kecamatan',
  );
  if (!product || !product.businessId) throw AppError.notFound('Kontak usaha tidak ditemukan');
  return {
    namaUsaha: product.businessId.namaUsaha,
    kecamatan: product.businessId.kecamatan,
    waUsaha: product.businessId.waUsaha,
  };
}

/**
 * Ekspor E-Katalog Resmi Produk Terkurasi Kabupaten Lebak ke Dokumen PDF (A4)
 */
export async function exportCatalogPdf(query = {}) {
  const { items } = await listProducts({ ...query, page: 1, limit: 100 });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Kop Dinas Resmi (Perbup Lebak No. 12 Tahun 2023)
    doc.fontSize(11).font('Helvetica-Bold').text('PEMERINTAH KABUPATEN LEBAK', { align: 'center' });
    doc
      .fontSize(13)
      .text('DINAS KOPERASI, USAHA KECIL DAN MENENGAH', { align: 'center' });
    doc
      .fontSize(8.5)
      .font('Helvetica')
      .text('Jalan R.Tg. Hardiwinangun No. 02, Rangkasbitung | Telp./Fax. (0252) 209760', {
        align: 'center',
      });
    doc
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .text('E-KATALOG RESMI KOMODITAS UNGGULAN UMKM TERKURASI DAERAH', { align: 'center' });
    doc.moveDown(0.5);

    const lineY = doc.y;
    doc.lineWidth(1.5).moveTo(40, lineY).lineTo(555, lineY).stroke();
    doc.moveDown(1);

    doc
      .fontSize(9)
      .font('Helvetica')
      .text(
        `Tanggal Cetak: ${new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}   |   Total Komoditas Terkurasi: ${items.length} Produk`,
      );
    doc.moveDown(0.8);

    items.forEach((item, idx) => {
      if (doc.y > 720) doc.addPage();
      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor('#0f172a')
        .text(`${idx + 1}. ${item.nama}  [Grade ${item.gradeKurasi}]`);
      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#334155')
        .text(
          `Unit Usaha: ${item.namaUsaha} (Kec. ${item.kecamatan})  |  SK: ${item.nomorSK}`,
        );
      doc.text(
        `Kategori: ${item.kategoriLabel}  |  Harga Acuan: Rp${item.hargaAcuan.toLocaleString('id-ID')}/${item.satuan}  |  Kapasitas: ${item.kapasitasBulanan} ${item.satuan}/bln`,
      );
      doc.text(`Izin Terverifikasi: ${item.izinTerverifikasi.join(', ')}`);
      doc.moveDown(0.6);
    });

    doc.end();
  });
}
