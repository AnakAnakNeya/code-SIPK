
// ============================================================================
// [PBI-04] Layanan Pengajuan & Verifikasi Kurasi (FR-04)
// PIC: Abdullah
// State machine (PRD 9.3):
//   menunggu_verifikasi -[ambil]-> dalam_pemeriksaan
//   dalam_pemeriksaan  -[rekomendasi revisi]-> perlu_revisi
//   dalam_pemeriksaan  -[rekomendasi setuju]-> menunggu_approval
//   menunggu_approval  -[kabid setuju]-> disetujui | -[kabid revisi]-> perlu_revisi
//   perlu_revisi       -[umkm ajukan ulang]-> menunggu_verifikasi (putaran + 1)
// ============================================================================
import mongoose from 'mongoose';
import '../../models/User.js';
import { BusinessProfile } from '../../models/BusinessProfile.js';
import { LegalDocument } from '../../models/LegalDocument.js';
import { KurasiSubmission } from '../../models/KurasiSubmission.js';
import * as ProductModule from '../../models/Product.js';
import { AppError } from '../../utils/AppError.js';
import { auditLog } from '../../utils/auditLog.js';
import { documentDto } from '../../utils/dto.js';
import { verifyDocument } from '../documents/service.js';
import { hitungGrade } from './grade.js';
import {
  BUTIR_DOKUMEN,
  LABEL_BUTIR,
  TAHAP_BUTIR,
  bolehSetuju,
  butirBelumValid,
  butirBermasalah,
  butirTidakBerlaku,
  butirWajib,
  checksAwal,
  gradeBolehDipilih,
  ratakanChecks,
} from './rules.js';

const Product = ProductModule.Product ?? ProductModule.default;
const STATUS_ANTREAN = ['menunggu_verifikasi', 'dalam_pemeriksaan'];

// ---------------------------------------------------------------- util umum

function assertObjectId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw AppError.notFound('Pengajuan kurasi tidak ditemukan');
  }
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function entriRiwayat({ oleh, aksi, dariStatus, keStatus, catatan, putaran }) {
  return { at: new Date(), oleh, aksi, dariStatus, keStatus, catatan, putaran };
}

async function muatPengajuan(id) {
  assertObjectId(id);
  const sub = await KurasiSubmission.findById(id);
  if (!sub) throw AppError.notFound('Pengajuan kurasi tidak ditemukan');
  return sub;
}

async function muatProduk(productId) {
  const product = await Product.findById(productId);
  if (!product) throw AppError.notFound('Produk untuk pengajuan ini tidak ditemukan');
  return product;
}

async function bisnisMilik(userId) {
  return BusinessProfile.findOne({ userId });
}

function isKabid(user) {
  return user?.role === 'kabid';
}

// ---------------------------------------------------------- penomoran dokumen

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function waktuWib() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

async function seqBerikut(key) {
  const col = mongoose.connection.collection('counters');
  const res = await col.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  const doc = res?.value ?? res;
  return doc.seq;
}

const pad3 = (n) => String(n).padStart(3, '0');

async function buatKodePengajuan() {
  const { year } = waktuWib();
  for (let i = 0; i < 20; i += 1) {
    const kode = `KUR-${year}-${pad3(await seqBerikut(`kurasi:kode:${year}`))}`;
    if (!(await KurasiSubmission.exists({ kode }))) return kode;
  }
  throw new AppError(500, 'INTERNAL', 'Gagal membuat kode pengajuan kurasi');
}

async function buatNomorSK() {
  const { year, month } = waktuWib();
  for (let i = 0; i < 20; i += 1) {
    const nomor = `SK-KUR/${pad3(await seqBerikut(`kurasi:sk:${year}`))}/${ROMAWI[month]}/${year}`;
    if (!(await KurasiSubmission.exists({ 'keputusan.nomorSK': nomor }))) return nomor;
  }
  throw new AppError(500, 'INTERNAL', 'Gagal membuat nomor SK kurasi');
}

// ------------------------------------------------------------------- DTO

function butirBermasalahDto(checks) {
  return butirBermasalah(checks).map((kunci) => ({
    kunci,
    label: LABEL_BUTIR[kunci],
    status: checks[kunci].status,
    catatan: checks[kunci].catatan ?? null,
  }));
}

function checksDto(checks) {
  return Object.fromEntries(
    Object.keys(LABEL_BUTIR).map((k) => [
      k,
      { status: checks?.[k]?.status ?? 'belum', catatan: checks?.[k]?.catatan ?? null },
    ]),
  );
}

function userRingkas(u) {
  if (!u) return null;
  if (u._id && u.nama !== undefined) return { id: String(u._id), nama: u.nama };
  return { id: String(u), nama: null };
}

function produkRingkas(p) {
  if (!p || !p._id) return null;
  return {
    id: String(p._id),
    nama: p.nama,
    kategori: p.kategori,
    subKomoditas: p.subKomoditas,
    satuan: p.satuan,
    hargaAcuan: p.hargaAcuan,
    kapasitasBulanan: p.kapasitasBulanan,
    statusKurasi: p.statusKurasi,
    gradeKurasi: p.gradeKurasi ?? null,
    nomorSK: p.nomorSK ?? null,
    fotos: (p.fotos ?? []).map((f) => ({ path: f.path, thumb: f.thumb, urutan: f.urutan })),
  };
}

function umkmRingkas(b) {
  if (!b || !b._id) return null;
  return {
    id: String(b._id),
    namaUsaha: b.namaUsaha,
    kecamatan: b.kecamatan,
    alamat: b.alamat,
    nib: b.nib,
    kategoriUtama: b.kategoriUtama,
    waUsaha: b.waUsaha,
  };
}

function catatanRevisiTerakhir(sub) {
  if (sub.status !== 'perlu_revisi') return null;
  return sub.keputusan?.hasil === 'revisi'
    ? sub.keputusan.catatan ?? null
    : sub.rekomendasi?.catatan ?? null;
}

function kurasiDto(sub) {
  const checks = checksDto(sub.checks);
  const diambilOleh = userRingkas(sub.assignedTo);
  const produk = produkRingkas(sub.productId);
  const umkm = umkmRingkas(sub.businessId);
  const keputusanRingkas = sub.keputusan?.hasil
    ? {
        hasil: sub.keputusan.hasil,
        grade: sub.keputusan.grade ?? null,
        catatan: sub.keputusan.catatan ?? null,
        nomorSK: sub.keputusan.nomorSK ?? null,
      }
    : null;
  const rekomendasiRingkas = sub.rekomendasi?.hasil
    ? {
        hasil: sub.rekomendasi.hasil,
        catatan: sub.rekomendasi.catatan ?? null,
      }
    : null;

  return {
    id: String(sub._id),
    _id: String(sub._id),
    kode: sub.kode,
    status: sub.status,
    tahapAktif: sub.tahapAktif,
    putaran: sub.putaran,
    tanggalMasuk: sub.createdAt,
    createdAt: sub.createdAt,
    diambilOleh,
    assignedTo: diambilOleh,
    produk,
    productId: produk ? { ...produk, _id: produk.id } : null,
    umkm,
    businessId: umkm ? { ...umkm, _id: umkm.id } : null,
    rekomendasi: rekomendasiRingkas,
    keputusan: keputusanRingkas,
    catatanRevisi: catatanRevisiTerakhir(sub),
    butirBermasalah: sub.status === 'perlu_revisi' ? butirBermasalahDto(checks) : [],
  };
}

// ------------------------------------------------------------- pembantu logika

async function hitungGradeSistem(sub, product) {
  const uji = await LegalDocument.findOne({
    businessId: sub.businessId,
    jenis: 'uji_umur_simpan',
  }).lean();

  return hitungGrade({
    kategori: product.kategori,
    checks: ratakanChecks(sub.checks),
    masaSimpanBulan: uji?.masaSimpanBulan,
  });
}

async function pastikanDokumenMasihValid(sub, product) {
  const jenisWajib = butirWajib(product.kategori).filter((k) => BUTIR_DOKUMEN.includes(k));
  if (jenisWajib.length === 0) return;

  const docs = await LegalDocument.find({
    businessId: sub.businessId,
    jenis: { $in: jenisWajib },
  }).lean();

  const bermasalah = jenisWajib.filter(
    (j) => docs.find((d) => d.jenis === j)?.statusVerifikasi !== 'valid',
  );

  if (bermasalah.length) {
    throw new AppError(
      409,
      'DOKUMEN_BERUBAH',
      `Status dokumen berubah sejak diperiksa: ${bermasalah.map((j) => LABEL_BUTIR[j]).join(', ')}. Periksa ulang dokumen tersebut.`,
    );
  }
}

function pastikanBolehMemeriksa(sub, user) {
  if (sub.status === 'menunggu_approval' && isKabid(user)) {
    return;
  }

  if (sub.status !== 'dalam_pemeriksaan') {
    throw new AppError(409, 'CONFLICT', 'Pengajuan tidak sedang dalam pemeriksaan.');
  }

  if (!isKabid(user) && String(sub.assignedTo) !== String(user.id)) {
    throw AppError.forbidden('Pengajuan ini sedang diperiksa staf lain. Anda hanya dapat melihatnya.');
  }
}

// Memastikan butir revisi berlaku untuk kategori dan memang bermasalah.
function pastikanButirRevisiValid(product, sub, butirRevisi) {
  const tidakBerlaku = butirTidakBerlaku(product.kategori);
  const berlaku = Object.keys(LABEL_BUTIR).filter(
    (kunci) => !tidakBerlaku.includes(kunci),
  );

  if (!Array.isArray(butirRevisi) || butirRevisi.length === 0) {
    throw AppError.validation('Pilih minimal satu butir yang perlu diperbaiki');
  }

  for (const kunci of butirRevisi) {
    if (!berlaku.includes(kunci)) {
      throw AppError.validation(
        `Butir "${LABEL_BUTIR[kunci] ?? kunci}" tidak berlaku untuk kategori produk ini.`,
      );
    }

    const status = sub.checks[kunci]?.status;

    if (status !== 'perlu_revisi' && status !== 'tidak_valid') {
      throw AppError.validation(
        `Butir "${LABEL_BUTIR[kunci]}" belum ditandai perlu revisi atau tidak valid.`,
      );
    }
  }
}

// Menjaga status dan catatan butir yang sudah ditandai bermasalah.
function tandaiButirRevisi(sub, butirRevisi, catatan) {
  for (const kunci of butirRevisi) {
    const lama = sub.checks[kunci];

    sub.checks[kunci] = {
      status: lama.status,
      catatan: lama.catatan || catatan,
    };
  }

  sub.markModified('checks');
}

// ----------------------------------------------------------------- 1. ajukan

export async function createSubmission(productId, userId, businessId, ip) {
  if (!mongoose.isValidObjectId(productId)) throw AppError.notFound('Produk tidak ditemukan');

  const product = await Product.findById(productId);
  if (!product) throw AppError.notFound('Produk tidak ditemukan');

  const bisnis = await bisnisMilik(userId);
  if (!bisnis || String(bisnis._id) !== String(product.businessId)) {
    throw AppError.forbidden('Produk ini bukan milik usaha Anda.');
  }

  if (businessId && String(businessId) !== String(bisnis._id)) {
    throw AppError.forbidden('Produk ini bukan milik usaha Anda.');
  }

  if (await KurasiSubmission.exists({ productId, aktif: true })) {
    throw new AppError(409, 'CONFLICT', 'Produk ini sudah memiliki pengajuan kurasi yang masih berjalan.');
  }

  if (!['draf', 'menunggu_verifikasi'].includes(product.statusKurasi)) {
    throw new AppError(409, 'CONFLICT', 'Produk ini tidak dapat diajukan kurasi pada statusnya sekarang.');
  }

  const kode = await buatKodePengajuan();
  const sub = await KurasiSubmission.create({
    kode,
    productId: product._id,
    businessId: product.businessId,
    status: 'menunggu_verifikasi',
    tahapAktif: 1,
    putaran: 1,
    checks: checksAwal(product.kategori),
    riwayat: [
      entriRiwayat({
        oleh: userId,
        aksi: 'diajukan',
        keStatus: 'menunggu_verifikasi',
        putaran: 1,
      }),
    ],
  });

  await Product.updateOne(
    { _id: product._id },
    { $set: { statusKurasi: 'menunggu_verifikasi' } },
  );

  await auditLog.write({
    actorId: userId,
    action: 'kurasi.diajukan',
    entity: 'KurasiSubmission',
    entityId: sub._id,
    meta: { kode, productId: String(product._id) },
    ip,
  });

  return { id: String(sub._id), kode: sub.kode, status: sub.status };
}

// ------------------------------------------------------------------ 2. daftar

const POPULATE = [
  {
    path: 'productId',
    select: 'nama kategori subKomoditas satuan hargaAcuan kapasitasBulanan statusKurasi gradeKurasi nomorSK fotos',
  },
  {
    path: 'businessId',
    select: 'namaUsaha kecamatan alamat nib kategoriUtama waUsaha',
  },
  { path: 'assignedTo', select: 'nama' },
];

export async function listQueue({ status, q, page, limit, skip }) {
  const filter = {};

  if (!status || status === 'antrean') filter.status = { $in: STATUS_ANTREAN };
  else if (status !== 'all') filter.status = status;

  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const [bisnis, produk] = await Promise.all([
      BusinessProfile.find({ $or: [{ namaUsaha: rx }, { nib: rx }] }).select('_id').lean(),
      Product.find({ nama: rx }).select('_id').lean(),
    ]);

    filter.$or = [
      { kode: rx },
      { businessId: { $in: bisnis.map((b) => b._id) } },
      { productId: { $in: produk.map((p) => p._id) } },
    ];
  }

  const [items, total] = await Promise.all([
    KurasiSubmission.find(filter)
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .populate(POPULATE),
    KurasiSubmission.countDocuments(filter),
  ]);

  return {
    items: items.map(kurasiDto),
    pagination: { page, limit, total },
  };
}

export async function listMine(userId) {
  const bisnis = await bisnisMilik(userId);
  if (!bisnis) throw AppError.notFound('Profil usaha belum tersedia untuk akun ini.');

  const items = await KurasiSubmission.find({ businessId: bisnis._id })
    .sort({ createdAt: -1 })
    .populate(POPULATE);

  return items.map(kurasiDto);
}

// ------------------------------------------------------------------ 3. detail

export async function getDetail(id, user) {
  assertObjectId(id);

  const sub = await KurasiSubmission.findById(id).populate(POPULATE);
  if (!sub) throw AppError.notFound('Pengajuan kurasi tidak ditemukan');

  if (user.role === 'umkm') {
    const bisnis = await bisnisMilik(user.id);
    if (!bisnis || String(bisnis._id) !== String(sub.businessId._id)) {
      throw AppError.forbidden('Anda tidak memiliki akses ke pengajuan ini.');
    }
  }

  const dto = kurasiDto(sub);
  const product = sub.productId;
  const docs = await LegalDocument.find({ businessId: sub.businessId._id });
  const uji = docs.find((d) => d.jenis === 'uji_umur_simpan');

  return {
    ...dto,
    checks: checksDto(sub.checks),
    butirWajib: butirWajib(product.kategori),
    butirTidakBerlaku: butirTidakBerlaku(product.kategori),
    dokumen: docs.map(documentDto),
    gradeUsulanSistem: hitungGrade({
      kategori: product.kategori,
      checks: ratakanChecks(sub.checks),
      masaSimpanBulan: uji?.masaSimpanBulan,
    }),
    rekomendasi: sub.rekomendasi?.hasil
      ? {
          hasil: sub.rekomendasi.hasil,
          catatan: sub.rekomendasi.catatan ?? null,
          oleh: userRingkas(sub.rekomendasi.oleh),
          at: sub.rekomendasi.at,
        }
      : null,
    keputusan: sub.keputusan?.hasil
      ? {
          hasil: sub.keputusan.hasil,
          grade: sub.keputusan.grade ?? null,
          catatan: sub.keputusan.catatan ?? null,
          nomorSK: sub.keputusan.nomorSK ?? null,
          oleh: userRingkas(sub.keputusan.oleh),
          at: sub.keputusan.at,
        }
      : null,
    riwayat: sub.riwayat.map((r) => ({
      at: r.at,
      oleh: userRingkas(r.oleh),
      aksi: r.aksi,
      dariStatus: r.dariStatus ?? null,
      keStatus: r.keStatus ?? null,
      catatan: r.catatan ?? null,
      putaran: r.putaran,
    })),
  };
}

// ------------------------------------------------------------------ 4. ambil

export async function ambil(id, user, ip) {
  assertObjectId(id);

  const syarat = isKabid(user)
    ? { _id: id, status: { $in: STATUS_ANTREAN } }
    : { _id: id, status: 'menunggu_verifikasi', assignedTo: null };

  const sebelum = await KurasiSubmission.findOne({ _id: id })
    .select('status putaran assignedTo');

  if (!sebelum) throw AppError.notFound('Pengajuan kurasi tidak ditemukan');

  const updated = await KurasiSubmission.findOneAndUpdate(
    syarat,
    {
      $set: { assignedTo: user.id, status: 'dalam_pemeriksaan' },
      $push: {
        riwayat: entriRiwayat({
          oleh: user.id,
          aksi: 'diambil',
          dariStatus: sebelum.status,
          keStatus: 'dalam_pemeriksaan',
          putaran: sebelum.putaran,
        }),
      },
    },
    { new: true },
  );

  if (!updated) {
    const sekarang = await KurasiSubmission.findById(id).select('status assignedTo');

    if (
      sekarang?.status === 'dalam_pemeriksaan'
      && String(sekarang.assignedTo) === String(user.id)
    ) {
      return { id: String(id), status: sekarang.status };
    }

    throw new AppError(
      409,
      'CONFLICT',
      sekarang?.status === 'menunggu_verifikasi' || sekarang?.status === 'dalam_pemeriksaan'
        ? 'Pengajuan sudah diambil staf lain.'
        : 'Pengajuan tidak dapat diambil pada status ini.',
    );
  }

  await Product.updateOne(
    { _id: updated.productId, statusKurasi: { $ne: 'terkurasi' } },
    { $set: { statusKurasi: 'menunggu_verifikasi' } },
  );

  await auditLog.write({
    actorId: user.id,
    action: 'kurasi.diambil',
    entity: 'KurasiSubmission',
    entityId: updated._id,
    meta: { kode: updated.kode },
    ip,
  });

  return { id: String(updated._id), status: updated.status };
}

// ------------------------------------------------------------- 5. isi tahap 1-3

export async function updateTahap({ id, n, items, user, ip }) {
  const sub = await muatPengajuan(id);
  pastikanBolehMemeriksa(sub, user);

  const product = await muatProduk(sub.productId);
  const diTahap = TAHAP_BUTIR[n];

  if (!diTahap) throw AppError.validation('Tahap harus 1 sampai 3');

  const na = butirTidakBerlaku(product.kategori);

  for (const item of items) {
    if (!diTahap.includes(item.kunci)) {
      throw AppError.validation(`Butir "${LABEL_BUTIR[item.kunci]}" bukan bagian dari tahap ${n}`);
    }

    if (na.includes(item.kunci)) {
      throw AppError.validation(
        `Butir "${LABEL_BUTIR[item.kunci]}" tidak berlaku untuk kategori produk ini`,
      );
    }
  }

  for (const item of items.filter((i) => BUTIR_DOKUMEN.includes(i.kunci))) {
    const doc = await LegalDocument.findOne({
      businessId: sub.businessId,
      jenis: item.kunci,
    });

    if (!doc) {
      throw new AppError(
        409,
        'DOKUMEN_BELUM_ADA',
        `Dokumen ${LABEL_BUTIR[item.kunci]} belum diunggah oleh UMKM.`,
      );
    }

    await verifyDocument({
      docId: doc._id,
      actorId: user.id,
      ip,
      status: item.status,
      catatan: item.catatan,
    });
  }

  for (const item of items) {
    sub.checks[item.kunci] = {
      status: item.status,
      catatan: item.catatan,
    };
  }

  sub.markModified('checks');

  const tahapSelesai = butirWajib(product.kategori)
    .filter((k) => diTahap.includes(k))
    .every((k) => (sub.checks[k]?.status ?? 'belum') !== 'belum');

  if (tahapSelesai) {
    sub.tahapAktif = Math.max(sub.tahapAktif, Math.min(n + 1, 4));
  }

  await sub.save();
  return getDetail(id, user);
}

// ------------------------------------------------------------ 6. rekomendasi staf

export async function rekomendasi({ id, user, ip, hasil, catatan, butirRevisi = [] }) {
  const sub = await muatPengajuan(id);
  pastikanBolehMemeriksa(sub, user);

  const product = await muatProduk(sub.productId);
  const dariStatus = sub.status;

  if (hasil === 'setuju') {
    if (!bolehSetuju(product.kategori, sub.checks)) {
      const kurang = butirBelumValid(product.kategori, sub.checks)
        .map((k) => LABEL_BUTIR[k]);

      throw new AppError(
        422,
        'BUTIR_BELUM_VALID',
        `Rekomendasi setuju belum bisa diberikan. Butir belum valid: ${kurang.join(', ')}.`,
      );
    }

    await pastikanDokumenMasihValid(sub, product);

    sub.status = 'menunggu_approval';
    sub.tahapAktif = 4;
    sub.rekomendasi = {
      hasil: 'setuju',
      catatan,
      oleh: user.id,
      at: new Date(),
    };

    sub.riwayat.push(
      entriRiwayat({
        oleh: user.id,
        aksi: 'rekomendasi_setuju',
        dariStatus,
        keStatus: sub.status,
        catatan,
        putaran: sub.putaran,
      }),
    );
  } else {
    pastikanButirRevisiValid(product, sub, butirRevisi);
    tandaiButirRevisi(sub, butirRevisi, catatan);

    sub.status = 'perlu_revisi';
    sub.rekomendasi = {
      hasil: 'revisi',
      catatan,
      oleh: user.id,
      at: new Date(),
    };

    sub.riwayat.push(
      entriRiwayat({
        oleh: user.id,
        aksi: 'rekomendasi_revisi',
        dariStatus,
        keStatus: sub.status,
        catatan,
        putaran: sub.putaran,
      }),
    );

    await Product.updateOne(
      { _id: product._id },
      { $set: { statusKurasi: 'perlu_revisi' } },
    );
  }

  await sub.save();

  await auditLog.write({
    actorId: user.id,
    action: hasil === 'setuju'
      ? 'kurasi.direkomendasikan_setuju'
      : 'kurasi.dikembalikan',
    entity: 'KurasiSubmission',
    entityId: sub._id,
    meta: {
      kode: sub.kode,
      dariStatus,
      keStatus: sub.status,
    },
    ip,
  });

  return getDetail(id, user);
}

// -------------------------------------------------------------- 7. keputusan kabid

export async function keputusan({ id, user, ip, hasil, grade, catatan, butirRevisi = [] }) {
  const sub = await muatPengajuan(id);

  if (sub.status !== 'menunggu_approval') {
    throw new AppError(409, 'CONFLICT', 'Pengajuan belum berstatus menunggu persetujuan.');
  }

  const product = await muatProduk(sub.productId);
  const dariStatus = sub.status;

  if (hasil === 'setuju') {
    await pastikanDokumenMasihValid(sub, product);

    const gradeSistem = await hitungGradeSistem(sub, product);

    if (!gradeSistem) {
      throw new AppError(
        422,
        'BELUM_LAYAK',
        'Syarat dasar kurasi belum terpenuhi, pengajuan tidak dapat disetujui.',
      );
    }

    if (!gradeBolehDipilih(gradeSistem, grade)) {
      throw AppError.validation(
        `Grade tidak boleh lebih tinggi dari usulan sistem (${gradeSistem})`,
      );
    }

    const gradeAkhir = grade ?? gradeSistem;
    const nomorSK = await buatNomorSK();
    const sekarang = new Date();

    const updated = await KurasiSubmission.findOneAndUpdate(
      { _id: sub._id, status: 'menunggu_approval' },
      {
        $set: {
          status: 'disetujui',
          aktif: false,
          tahapAktif: 4,
          keputusan: {
            hasil: 'setuju',
            grade: gradeAkhir,
            catatan,
            nomorSK,
            oleh: user.id,
            at: sekarang,
          },
        },
        $push: {
          riwayat: entriRiwayat({
            oleh: user.id,
            aksi: 'disetujui',
            dariStatus,
            keStatus: 'disetujui',
            catatan,
            putaran: sub.putaran,
          }),
        },
      },
      { new: true },
    );

    if (!updated) {
      throw new AppError(409, 'CONFLICT', 'Pengajuan sudah diputuskan oleh pihak lain.');
    }

    await Product.updateOne(
      { _id: product._id },
      {
        $set: {
          statusKurasi: 'terkurasi',
          gradeKurasi: gradeAkhir,
          terkurasiAt: sekarang,
          nomorSK,
        },
      },
    );

    await auditLog.write({
      actorId: user.id,
      action: 'kurasi.disetujui',
      entity: 'KurasiSubmission',
      entityId: sub._id,
      meta: {
        kode: sub.kode,
        grade: gradeAkhir,
        nomorSK,
        gradeSistem,
      },
      ip,
    });
  } else {
    pastikanButirRevisiValid(product, sub, butirRevisi);
    tandaiButirRevisi(sub, butirRevisi, catatan);

    sub.status = 'perlu_revisi';
    sub.keputusan = {
      hasil: 'revisi',
      catatan,
      oleh: user.id,
      at: new Date(),
    };

    sub.riwayat.push(
      entriRiwayat({
        oleh: user.id,
        aksi: 'dikembalikan_kabid',
        dariStatus,
        keStatus: 'perlu_revisi',
        catatan,
        putaran: sub.putaran,
      }),
    );

    await sub.save();

    await Product.updateOne(
      { _id: product._id },
      { $set: { statusKurasi: 'perlu_revisi' } },
    );

    await auditLog.write({
      actorId: user.id,
      action: 'kurasi.dikembalikan',
      entity: 'KurasiSubmission',
      entityId: sub._id,
      meta: { kode: sub.kode },
      ip,
    });
  }

  return getDetail(id, user);
}

// ----------------------------------------------------------- 8. ajukan ulang UMKM

export async function ajukanUlang({ id, user, ip }) {
  const sub = await muatPengajuan(id);
  const bisnis = await bisnisMilik(user.id);

  if (!bisnis || String(bisnis._id) !== String(sub.businessId)) {
    throw AppError.forbidden('Pengajuan ini bukan milik usaha Anda.');
  }

  if (sub.status !== 'perlu_revisi') {
    throw new AppError(
      409,
      'CONFLICT',
      'Hanya pengajuan berstatus perlu revisi yang dapat diajukan ulang.',
    );
  }

  const product = await muatProduk(sub.productId);
  const putaranBaru = sub.putaran + 1;

  const updated = await KurasiSubmission.findOneAndUpdate(
    { _id: sub._id, status: 'perlu_revisi' },
    {
      $set: {
        status: 'menunggu_verifikasi',
        tahapAktif: 1,
        assignedTo: null,
        checks: checksAwal(product.kategori),
      },
      $unset: {
        rekomendasi: '',
        keputusan: '',
      },
      $inc: { putaran: 1 },
      $push: {
        riwayat: entriRiwayat({
          oleh: user.id,
          aksi: 'diajukan_ulang',
          dariStatus: 'perlu_revisi',
          keStatus: 'menunggu_verifikasi',
          putaran: putaranBaru,
        }),
      },
    },
    { new: true },
  );

  if (!updated) {
    throw new AppError(409, 'CONFLICT', 'Pengajuan sudah diajukan ulang.');
  }

  await Product.updateOne(
    { _id: product._id },
    { $set: { statusKurasi: 'menunggu_verifikasi' } },
  );

  await auditLog.write({
    actorId: user.id,
    action: 'kurasi.diajukan_ulang',
    entity: 'KurasiSubmission',
    entityId: sub._id,
    meta: {
      kode: sub.kode,
      putaran: putaranBaru,
    },
    ip,
  });

  return {
    id: String(sub._id),
    kode: sub.kode,
    status: updated.status,
    putaran: updated.putaran,
  };
}
