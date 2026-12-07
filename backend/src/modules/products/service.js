import { Product } from '../../models/Product.js';
import { BusinessProfile } from '../../models/BusinessProfile.js';
import { AppError } from '../../utils/AppError.js';
import { auditLog } from '../../utils/auditLog.js';
import * as kurasiService from '../kurasi/service.js';
import { MAX_FOTO_PRODUK } from '../../middleware/upload.js';
import { removeProductPhotoDir, removeProductPhotoFiles, saveProductPhoto } from '../../utils/files.js';

// Status yang masih boleh disunting penuh oleh UMKM (state machine PRD 8.3).
const EDITABLE = ['draf', 'perlu_revisi'];

/** AC-03-09 & AC-03-11: tolak perubahan foto bila produk tidak dalam status yang bisa disunting. */
function assertFotoEditable(product) {
  if (product.statusKurasi === 'menunggu_verifikasi') {
    throw AppError.conflict('Produk sedang dalam proses verifikasi dinas dan tidak dapat diubah.');
  }
  if (!EDITABLE.includes(product.statusKurasi)) {
    throw AppError.conflict('Foto produk terkurasi tidak dapat diubah.');
  }
}

export async function listMine(businessId) {
  return Product.find({ businessId }).sort({ createdAt: -1 }).lean();
}

export async function getById(id, businessId) {
  const product = await Product.findOne({ _id: id, businessId }).lean();
  if (!product) throw AppError.notFound('Produk tidak ditemukan');
  return product;
}

export async function createProduct(businessId, userId, data, ip) {
  const profile = await BusinessProfile.findById(businessId);
  if (!profile) throw AppError.notFound('Profil usaha tidak ditemukan');

  // `data` sudah lolos createProductSchema (whitelist), jadi status/grade tidak bisa disisipkan.
  const product = await Product.create({
    ...data,
    businessId,
    kategori: profile.kategoriUtama, // Kategori terkunci ke kategori utama usaha (AC-03-03)
    statusKurasi: 'draf',
  });

  await auditLog.write({
    actorId: userId,
    action: 'produk.dibuat',
    entity: 'Product',
    entityId: product._id,
    meta: { nama: product.nama },
    ip,
  });

  return product;
}

export async function updateProduct(id, businessId, userId, changes, ip) {
  const product = await Product.findOne({ _id: id, businessId });
  if (!product) throw AppError.notFound('Produk tidak ditemukan');

  // AC-03-09: setelah diajukan/menunggu, produk terkunci
  if (product.statusKurasi === 'menunggu_verifikasi') {
    throw AppError.conflict('Produk sedang dalam proses verifikasi dinas dan tidak dapat diubah.');
  }

  // AC-03-11: jika sudah terkurasi, hanya boleh ubah harga acuan, kapasitas, deskripsi
  if (product.statusKurasi === 'terkurasi') {
    const allowed = ['hargaAcuan', 'kapasitasBulanan', 'deskripsi'];
    const invalid = Object.keys(changes).filter((k) => !allowed.includes(k));
    if (invalid.length > 0) {
      throw AppError.conflict(
        `Produk terkurasi hanya dapat mengubah harga acuan, kapasitas, dan deskripsi (field: ${invalid.join(', ')})`,
      );
    }
  }

  Object.assign(product, changes);
  await product.save();

  await auditLog.write({
    actorId: userId,
    action: 'produk.diubah',
    entity: 'Product',
    entityId: product._id,
    meta: { fields: Object.keys(changes) },
    ip,
  });

  return product;
}

export async function deleteProduct(id, businessId, userId, ip) {
  const product = await Product.findOne({ _id: id, businessId });
  if (!product) throw AppError.notFound('Produk tidak ditemukan');

  // AC-03-12: Hanya draf yang boleh dihapus
  if (product.statusKurasi !== 'draf') {
    throw AppError.conflict('Hanya produk berstatus draf yang dapat dihapus.');
  }

  await Product.findByIdAndDelete(id);
  await removeProductPhotoDir(id);

  await auditLog.write({
    actorId: userId,
    action: 'produk.dihapus',
    entity: 'Product',
    entityId: id,
    meta: { nama: product.nama },
    ip,
  });

  return { success: true };
}

// [AC-03-04 & AC-03-05] Tambah foto (maks 5 per produk), dikompresi ke WebP < 300 KB.
export async function addPhotos(id, businessId, userId, files, ip) {
  if (!files?.length) {
    throw new AppError(422, 'FILE_REQUIRED', 'Pilih minimal satu foto untuk diunggah.');
  }
  const product = await Product.findOne({ _id: id, businessId });
  if (!product) throw AppError.notFound('Produk tidak ditemukan');
  assertFotoEditable(product);

  if (product.fotos.length + files.length > MAX_FOTO_PRODUK) {
    throw new AppError(
      422,
      'TOO_MANY_PHOTOS',
      `Maksimal ${MAX_FOTO_PRODUK} foto per produk. Sisa slot: ${MAX_FOTO_PRODUK - product.fotos.length}.`,
    );
  }

  const saved = [];
  try {
    for (const file of files) {
      saved.push(await saveProductPhoto(product._id, file.buffer));
    }
  } catch (err) {
    // Satu foto gagal -> batalkan semua foto dari unggahan ini supaya tidak ada file yatim.
    await Promise.all(saved.map(removeProductPhotoFiles));
    throw err;
  }

  const start = product.fotos.length;
  saved.forEach((f, i) => product.fotos.push({ ...f, urutan: start + i }));
  await product.save();

  await auditLog.write({
    actorId: userId,
    action: 'produk.foto_ditambah',
    entity: 'Product',
    entityId: product._id,
    meta: { jumlah: saved.length, ukuran: saved.map((f) => f.ukuran) },
    ip,
  });

  return product;
}

// Hapus satu foto berdasarkan urutan, lalu urutkan ulang 0..n-1.
export async function removePhoto(id, businessId, userId, urutan, ip) {
  const product = await Product.findOne({ _id: id, businessId });
  if (!product) throw AppError.notFound('Produk tidak ditemukan');
  assertFotoEditable(product);

  const idx = product.fotos.findIndex((f) => f.urutan === urutan);
  if (idx === -1) throw AppError.notFound('Foto tidak ditemukan');

  const [removed] = product.fotos.splice(idx, 1);
  product.fotos.sort((a, b) => a.urutan - b.urutan).forEach((f, i) => {
    f.urutan = i;
  });
  await product.save();
  await removeProductPhotoFiles(removed);

  await auditLog.write({
    actorId: userId,
    action: 'produk.foto_dihapus',
    entity: 'Product',
    entityId: product._id,
    meta: { urutan },
    ip,
  });

  return product;
}

export async function applyKurasi(id, userId, businessId, ip) {
  // AC-03-08: minimal 1 foto sebelum diajukan. Cek dokumen wajib ada di kurasiService (PBI-04).
  const product = await Product.findOne({ _id: id, businessId }).select('fotos statusKurasi');
  if (!product) throw AppError.notFound('Produk tidak ditemukan');
  if (!product.fotos?.length) {
    throw new AppError(422, 'FOTO_REQUIRED', 'Unggah minimal 1 foto produk sebelum mengajukan kurasi.');
  }
  return kurasiService.createSubmission(id, userId, businessId, ip);
}
