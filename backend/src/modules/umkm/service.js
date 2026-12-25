import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import BusinessProfile from '../../models/BusinessProfile.js';
import User from '../../models/User.js';
import LegalDocument from '../../models/LegalDocument.js';
import Product from '../../models/Product.js';
import { AppError } from '../../utils/AppError.js';
import auditLog from '../../utils/auditLog.js';
import { KECAMATAN } from '../../constants/kecamatan.js';
import { SEKTOR_KBLI } from '../../constants/kbli.js';

const STATUS_USAHA_VALID = ['aktif', 'tidak_aktif'];
const BATAS_PEMBARUAN_BULAN = 6;

const getSektorLabel = (kode) =>
  SEKTOR_KBLI.find((item) => item.kode === kode)?.nama || '-';

export async function getProfile(businessId) {
  const profile = await BusinessProfile.findById(businessId);

  if (!profile) {
    throw AppError.notFound('Profil usaha tidak ditemukan.');
  }

  return profile;
}

/**
 * Ubah profil usaha.
 * NIB dapat ditambahkan jika belum tersedia, tetapi tidak dapat diganti
 * jika sebelumnya sudah terdaftar.
 *
 * Tanggal perubahan status usaha ditentukan oleh server.
 */
export async function updateProfile(businessId, userId, changes, ip) {
  const profile = await getProfile(businessId);
  const updates = { ...changes };

  // Timestamp tidak boleh ditentukan langsung oleh pengguna.
  delete updates.statusUsahaUpdatedAt;

  if (Object.hasOwn(updates, 'nib')) {
    const newNib = String(updates.nib ?? '').trim();

    if (!newNib) {
      delete updates.nib;
    } else {
      if (!/^\d{13}$/.test(newNib)) {
        throw AppError.badRequest('NIB harus tepat 13 digit angka.');
      }

      if (profile.nib && profile.nib !== newNib) {
        throw AppError.forbidden(
          'NIB yang sudah terdaftar tidak dapat diubah.',
        );
      }

      const duplicate = await BusinessProfile.exists({
        _id: { $ne: profile._id },
        nib: newNib,
      });

      if (duplicate) {
        throw AppError.conflict(
          'NIB sudah terdaftar pada usaha lain.',
        );
      }

      updates.nib = newNib;
    }
  }

  if (
    Object.hasOwn(updates, 'statusUsaha') &&
    !STATUS_USAHA_VALID.includes(updates.statusUsaha)
  ) {
    throw AppError.badRequest('Status usaha tidak valid.');
  }

  // Timestamp berubah jika status kegiatan usaha benar-benar berubah.
  if (
    Object.hasOwn(updates, 'statusUsaha') &&
    updates.statusUsaha !== profile.statusUsaha
  ) {
    updates.statusUsahaUpdatedAt = new Date();
  }

  Object.assign(profile, updates);
  await profile.save();

  await auditLog.write({
    actorId: userId,
    action: 'profil.diubah',
    entity: 'BusinessProfile',
    entityId: profile._id,
    meta: { fields: Object.keys(updates) },
    ip,
  });

  return profile;
}

/**
 * Konfirmasi kondisi usaha secara berkala oleh pelaku UMKM.
 * Hanya memperbarui tanggal konfirmasi, bukan status kegiatan usaha.
 */
export async function confirmBusinessStatus(businessId, userId, ip) {
  const profile = await getProfile(businessId);

  if (!STATUS_USAHA_VALID.includes(profile.statusUsaha)) {
    throw AppError.badRequest('Status usaha belum valid.');
  }

  profile.statusUsahaUpdatedAt = new Date();
  await profile.save();

  await auditLog.write({
    actorId: userId,
    action: 'status_usaha.dikonfirmasi',
    entity: 'BusinessProfile',
    entityId: profile._id,
    meta: {
      statusUsaha: profile.statusUsaha,
      statusUsahaUpdatedAt: profile.statusUsahaUpdatedAt,
    },
    ip,
  });

  return profile;
}

/** Aman dari karakter spesial regex (cegah ReDoS / injeksi pola). */
const escapeRegex = (text) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Menghitung batas tanggal enam bulan sebelum sekarang.
 */
function getBatasPembaruan() {
  const batas = new Date();
  batas.setMonth(batas.getMonth() - BATAS_PEMBARUAN_BULAN);
  return batas;
}

/**
 * Susun filter direktori.
 * Seluruh filter diterapkan di level query agar total dan pagination akurat.
 */
async function buildDirectoryMatch({
  kecamatan,
  kategori,
  kbli,
  statusAkun,
  statusUsaha,
  belumDiperbarui,
  q,
}) {
  const match = {};

  if (kecamatan && kecamatan !== 'all') {
    match.kecamatan = kecamatan;
  }

  if (kategori && kategori !== 'all') {
    match.kategoriUtama = kategori;
  }

  if (kbli && kbli !== 'all') {
    match.kbli = kbli;
  }

  if (statusUsaha && statusUsaha !== 'all') {
    match.statusUsaha = statusUsaha;
  }

  // Filter status pembaruan usaha lebih dari enam bulan.
  if (belumDiperbarui === 'true') {
    const batasPembaruan = getBatasPembaruan();

    match.$and = [
      {
        $or: [
          { statusUsahaUpdatedAt: { $lt: batasPembaruan } },
          { statusUsahaUpdatedAt: null },
        ],
      },
    ];
  } else if (belumDiperbarui === 'false') {
    const batasPembaruan = getBatasPembaruan();
    match.statusUsahaUpdatedAt = { $gte: batasPembaruan };
  }

  if (q && q.trim()) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');

    match.$or = [
      { namaUsaha: rx },
      { nib: rx },
      { alamat: rx },
    ];
  }

  if (statusAkun && statusAkun !== 'all') {
    const userIds = await User.find({
      role: 'umkm',
      status: statusAkun,
    }).distinct('_id');

    match.userId = { $in: userIds };
  }

  return match;
}

/** Direktori UMKM untuk staf dan kabid (PBI-06). */
export async function listDirectory({
  kecamatan,
  kategori,
  kbli,
  statusAkun,
  statusUsaha,
  belumDiperbarui,
  q,
  page = 1,
  limit = 10,
}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));

  const match = await buildDirectoryMatch({
    kecamatan,
    kategori,
    kbli,
    statusAkun,
    statusUsaha,
    belumDiperbarui,
    q,
  });

  const [profiles, total] = await Promise.all([
    BusinessProfile.find(match)
      .populate('userId', 'nama email noHp status catatanStatus createdAt')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    BusinessProfile.countDocuments(match),
  ]);

  const ids = profiles.map((p) => p._id);

  const [docs, productCounts] = await Promise.all([
    LegalDocument.find({ businessId: { $in: ids } })
      .select('businessId jenis statusVerifikasi')
      .lean(),
    Product.aggregate([
      { $match: { businessId: { $in: ids } } },
      {
        $group: {
          _id: '$businessId',
          total: { $sum: 1 },
          terkurasi: {
            $sum: {
              $cond: [
                { $eq: ['$statusKurasi', 'terkurasi'] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const docsByBiz = new Map();

  for (const d of docs) {
    const key = String(d.businessId);

    if (!docsByBiz.has(key)) {
      docsByBiz.set(key, []);
    }

    docsByBiz.get(key).push({
      _id: d._id,
      jenis: d.jenis,
      statusVerifikasi: d.statusVerifikasi,
    });
  }

  const countByBiz = new Map(
    productCounts.map((c) => [String(c._id), c]),
  );

  const items = profiles.map((p) => {
    const counts = countByBiz.get(String(p._id));

    return {
      id: String(p._id),
      namaUsaha: p.namaUsaha,
      kecamatan: p.kecamatan,
      kategoriUtama: p.kategoriUtama,
      subKomoditas: p.subKomoditas,
      kbli: p.kbli || null,
      kbliNama: getSektorLabel(p.kbli),
      statusUsaha: p.statusUsaha || 'aktif',
      statusUsahaUpdatedAt: p.statusUsahaUpdatedAt || null,
      nib: p.nib || null,
      waUsaha: p.waUsaha,
      alamat: p.alamat,
      tahunMulai: p.tahunMulai,
      user: p.userId
        ? {
            id: String(p.userId._id),
            nama: p.userId.nama,
            email: p.userId.email,
            noHp: p.userId.noHp,
            status: p.userId.status,
            catatanStatus: p.userId.catatanStatus,
            createdAt: p.userId.createdAt,
          }
        : null,
      dokumen: docsByBiz.get(String(p._id)) ?? [],
      totalProduk: counts?.total ?? 0,
      terkurasiProduk: counts?.terkurasi ?? 0,
    };
  });

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

/** Cegah formula injection di Excel. */
const safeCell = (v) =>
  typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;

/** Ringkasan jumlah UMKM per kecamatan. */
export async function getSummaryPerKecamatan() {
  const counts = await BusinessProfile.aggregate([
    {
      $group: {
        _id: '$kecamatan',
        count: { $sum: 1 },
      },
    },
  ]);

  const map = Object.fromEntries(
    counts.map((c) => [c._id, c.count]),
  );

  return KECAMATAN.map((k) => ({
    kecamatan: k,
    total: map[k] || 0,
  }));
}

/**
 * Persetujuan akun dinas.
 * NIB tidak menjadi syarat untuk menyetujui atau mengaktifkan akun UMKM.
 */
export async function verifyAccount(
  businessId,
  stafId,
  { keputusan, catatan },
  ip,
) {
  const profile = await BusinessProfile.findById(businessId);

  if (!profile) {
    throw AppError.notFound('Profil usaha tidak ditemukan');
  }

  const user = await User.findById(profile.userId);

  if (!user) {
    throw AppError.notFound('Akun pengguna tidak ditemukan');
  }

  if (keputusan === 'setuju') {
    user.status = 'aktif';
    user.catatanStatus = null;
  } else {
    user.status = 'ditolak';
    user.catatanStatus =
      catatan || 'Data usaha tidak sesuai dengan persyaratan verifikasi.';
  }

  await user.save();

  await auditLog.write({
    actorId: stafId,
    action: `akun.${keputusan}`,
    entity: 'User',
    entityId: user._id,
    meta: { businessId, keputusan, catatan },
    ip,
  });

  return {
    status: user.status,
    catatanStatus: user.catatanStatus,
  };
}

/**
 * Daftarkan UMKM manual oleh staf dinas.
 * NIB bersifat opsional ketika pendaftaran.
 */
export async function registerManualByDinas(data, stafId, ip) {
  const {
    nama,
    email,
    noHp,
    namaUsaha,
    kecamatan,
    kategoriUtama,
    subKomoditas,
    kbli,
    nib,
    alamat,
    waUsaha,
  } = data;

  if (!kbli || !SEKTOR_KBLI.some((item) => item.kode === kbli)) {
    throw AppError.badRequest('Sektor usaha KBLI harus dipilih.');
  }

  const normalizedNib = String(nib ?? '').trim();

  if (normalizedNib && !/^\d{13}$/.test(normalizedNib)) {
    throw AppError.badRequest('NIB harus tepat 13 digit angka.');
  }

  const [emailTaken, nibTaken] = await Promise.all([
    User.exists({ email }),
    normalizedNib
      ? BusinessProfile.exists({ nib: normalizedNib })
      : Promise.resolve(false),
  ]);

  if (emailTaken || nibTaken) {
    const fields = {};

    if (emailTaken) {
      fields.email = 'Email sudah terdaftar';
    }

    if (nibTaken) {
      fields.nib = 'NIB sudah terdaftar';
    }

    throw AppError.conflict(
      'Data yang Anda isi sudah terdaftar.',
      fields,
    );
  }

  const tempPassword = `Lbk${crypto.randomBytes(4).toString('hex').slice(0, 6)}!7`;
  const hashedPassword = await bcrypt.hash(tempPassword, 10);

  const user = await User.create({
    nama,
    email,
    noHp: noHp || '',
    passwordHash: hashedPassword,
    role: 'umkm',
    status: 'aktif',
    createdVia: 'dinas',
    mustChangePassword: true,
  });

  let profile;

  try {
    profile = await BusinessProfile.create({
      userId: user._id,
      namaUsaha,
      kecamatan,
      kategoriUtama,
      subKomoditas,
      kbli,
      statusUsaha: 'aktif',
      statusUsahaUpdatedAt: new Date(),
      ...(normalizedNib ? { nib: normalizedNib } : {}),
      alamat,
      waUsaha: waUsaha || noHp || '-',
      tahunMulai: new Date().getFullYear(),
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }

  await auditLog.write({
    actorId: stafId,
    action: 'umkm.didaftarkan_manual_dinas',
    entity: 'User',
    entityId: user._id,
    meta: {
      businessId: profile._id,
      namaUsaha,
      kecamatan,
      kbli,
    },
    ip,
  });

  return {
    user: {
      id: String(user._id),
      nama: user.nama,
      email: user.email,
      role: user.role,
      status: user.status,
    },
    business: {
      id: String(profile._id),
      namaUsaha: profile.namaUsaha,
      kecamatan: profile.kecamatan,
      kategoriUtama: profile.kategoriUtama,
      kbli: profile.kbli,
      kbliNama: getSektorLabel(profile.kbli),
      statusUsaha: profile.statusUsaha,
      statusUsahaUpdatedAt: profile.statusUsahaUpdatedAt,
      nib: profile.nib || null,
    },
    temporaryPassword: tempPassword,
  };
}

/**
 * UMKM mengajukan ulang akun setelah ditolak dinas.
 */
export async function reapplyAccount(businessId, userId, ip) {
  const user = await User.findById(userId);

  if (!user) {
    throw AppError.notFound('Pengguna tidak ditemukan');
  }

  if (user.status !== 'ditolak') {
    throw AppError.badRequest(
      'Hanya akun yang berstatus ditolak yang dapat mengajukan ulang verifikasi.',
    );
  }

  user.status = 'menunggu_persetujuan';
  user.catatanStatus = null;
  await user.save();

  await auditLog.write({
    actorId: userId,
    action: 'akun.ajukan_ulang',
    entity: 'User',
    entityId: user._id,
    meta: { businessId },
    ip,
  });

  return {
    status: user.status,
    message: 'Pengajuan ulang verifikasi akun berhasil dikirim ke dinas.',
  };
}

/**
 * Detail lengkap UMKM untuk staf dan kabid.
 */
export async function getUmkmDetail(businessId) {
  const profile = await BusinessProfile.findById(businessId).lean();

  if (!profile) {
    throw AppError.notFound('Profil usaha tidak ditemukan');
  }

  const [user, documents, products] = await Promise.all([
    User.findById(profile.userId)
      .select('nama email noHp status catatanStatus createdVia createdAt')
      .lean(),
    LegalDocument.find({ businessId: profile._id }).lean(),
    Product.find({ businessId: profile._id }).lean(),
  ]);

  return {
    ...profile,
    id: String(profile._id),
    nib: profile.nib || null,
    kbli: profile.kbli || null,
    kbliNama: getSektorLabel(profile.kbli),
    statusUsaha: profile.statusUsaha || 'aktif',
    statusUsahaUpdatedAt: profile.statusUsahaUpdatedAt || null,
    user: user
      ? {
          id: String(user._id),
          nama: user.nama,
          email: user.email,
          noHp: user.noHp,
          status: user.status,
          catatanStatus: user.catatanStatus,
          createdVia: user.createdVia,
          createdAt: user.createdAt,
        }
      : null,
    documents: documents.map((d) => ({
      id: String(d._id),
      jenis: d.jenis,
      nomor: d.nomor || null,
      masaBerlaku: d.masaBerlaku || null,
      masaSimpanBulan: d.masaSimpanBulan || null,
      statusVerifikasi: d.statusVerifikasi,
      catatan: d.catatan || null,
      file: d.file
        ? {
            namaAsli: d.file.namaAsli,
            mime: d.file.mime,
            ukuran: d.file.ukuran,
          }
        : null,
      verifiedAt: d.verifiedAt || null,
    })),
    products: products.map((p) => ({
      id: String(p._id),
      nama: p.nama,
      kategori: p.kategori,
      subKomoditas: p.subKomoditas,
      satuan: p.satuan,
      hargaAcuan: p.hargaAcuan,
      kapasitasBulanan: p.kapasitasBulanan,
      statusKurasi: p.statusKurasi,
      gradeKurasi: p.gradeKurasi || null,
    })),
  };
}

/**
 * Ekspor direktori UMKM ke format Excel .xlsx.
 */
export async function exportDirectoryExcel({
  kecamatan,
  kategori,
  kbli,
  statusAkun,
  statusUsaha,
  belumDiperbarui,
  q,
}) {
  const match = await buildDirectoryMatch({
    kecamatan,
    kategori,
    kbli,
    statusAkun,
    statusUsaha,
    belumDiperbarui,
    q,
  });

  const filtered = await BusinessProfile.find(match)
    .populate('userId', 'nama email noHp status catatanStatus createdAt')
    .sort({ createdAt: -1 })
    .limit(5000)
    .lean();

  const workbook = new ExcelJS.Workbook();

  workbook.creator = 'SIPK-Lebak (Dinas Koperasi & UKM Kab. Lebak)';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Direktori UMKM Lebak', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  worksheet.mergeCells('A1:O1');

  const titleCell = worksheet.getCell('A1');
  titleCell.value =
    'PEMERINTAH KABUPATEN LEBAK - DINAS KOPERASI DAN USAHA KECIL MENENGAH';
  titleCell.font = {
    name: 'Arial',
    size: 12,
    bold: true,
    color: { argb: 'FF0F2A4F' },
  };
  titleCell.alignment = {
    horizontal: 'center',
    vertical: 'middle',
  };

  worksheet.mergeCells('A2:O2');

  const subTitleCell = worksheet.getCell('A2');
  subTitleCell.value = `REKAPITULASI DATA BINAAN UMKM DAERAH (Diekspor: ${new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })})`;
  subTitleCell.font = {
    name: 'Arial',
    size: 10,
    italic: true,
    color: { argb: 'FF475569' },
  };
  subTitleCell.alignment = {
    horizontal: 'center',
    vertical: 'middle',
  };

  worksheet.addRow([]);

  const headers = [
    'No',
    'Nama Unit Usaha',
    'NIB (Opsional, 13 Digit)',
    'Nama Pemilik',
    'Email',
    'No. WhatsApp Usaha',
    'Kecamatan Sentra',
    'Alamat Lengkap',
    'Kategori Komoditas',
    'Sub-Komoditas',
    'Sektor Usaha',
    'Kode Sektor',
    'Status Kegiatan Usaha',
    'Terakhir Diperbarui',
    'Status Akun Dinas',
  ];

  const headerRow = worksheet.addRow(headers);
  headerRow.height = 30;

  headerRow.eachCell((cell) => {
    cell.font = {
      name: 'Arial',
      size: 10,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F2A4F' },
    };
    cell.alignment = {
      horizontal: 'center',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F2A4F' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  filtered.forEach((p, index) => {
    const row = worksheet.addRow([
      index + 1,
      safeCell(p.namaUsaha),
      p.nib || 'Belum diisi',
      safeCell(p.userId?.nama) || '-',
      safeCell(p.userId?.email) || '-',
      safeCell(p.waUsaha || p.userId?.noHp) || '-',
      p.kecamatan,
      safeCell(p.alamat),
      p.kategoriUtama === 'olahan_pangan'
        ? 'Olahan Pangan'
        : p.kategoriUtama === 'kriya_tenun'
          ? 'Kriya & Tenun'
          : p.kategoriUtama || '-',
      Array.isArray(p.subKomoditas)
        ? safeCell(p.subKomoditas.join(', '))
        : '-',
      safeCell(getSektorLabel(p.kbli)),
      p.kbli || '-',
      p.statusUsaha === 'tidak_aktif' ? 'TIDAK AKTIF' : 'AKTIF',
      p.statusUsahaUpdatedAt
        ? new Date(p.statusUsahaUpdatedAt)
        : null,
      p.userId?.status?.toUpperCase() || 'MENUNGGU_PERSETUJUAN',
    ]);

    row.height = 20;

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 9 };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          [1, 3, 12, 13, 14, 15].includes(colNumber)
            ? 'center'
            : 'left',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    row.getCell(14).numFmt = 'dd mmmm yyyy';
  });

  worksheet.columns = [
    { width: 6 },
    { width: 28 },
    { width: 22 },
    { width: 22 },
    { width: 24 },
    { width: 20 },
    { width: 18 },
    { width: 35 },
    { width: 20 },
    { width: 25 },
    { width: 45 },
    { width: 14 },
    { width: 22 },
    { width: 22 },
    { width: 24 },
  ];

  return workbook.xlsx.writeBuffer();
}
