import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { JENIS_DOKUMEN } from '../../constants/enums.js';
import { LegalDocument } from '../../models/LegalDocument.js';
import { BusinessProfile } from '../../models/BusinessProfile.js';
import { KurasiSubmission } from '../../models/KurasiSubmission.js';
import { AppError } from '../../utils/AppError.js';
import { auditLog } from '../../utils/auditLog.js';
import { documentDto } from '../../utils/dto.js';

function assertObjectId(id) {
  if (!mongoose.isValidObjectId(id)) {
    throw AppError.notFound('Dokumen tidak ditemukan');
  }
}

// AC-02-06: dokumen terkunci selama kurasi berstatus menunggu_approval
async function assertNotLocked(businessId) {
  const locked = await KurasiSubmission.exists({
    businessId,
    status: 'menunggu_approval',
  });

  if (locked) {
    throw new AppError(
      409,
      'DOC_LOCKED',
      'Dokumen tidak dapat diubah karena pengajuan kurasi sedang menunggu persetujuan Kabid.',
    );
  }
}

/**
 * Menentukan dokumen wajib berdasarkan kategori dan kepemilikan NIB.
 * NIB hanya wajib apabila nomor NIB sudah diisi pada profil usaha.
 */
export function getRequiredDocs(kategori, hasNib = false) {
  const required =
    kategori === 'kriya_tenun'
      ? []
      : ['spp_irt', 'halal', 'uji_umur_simpan'];

  if (hasNib) {
    required.unshift('nib');
  }

  return required;
}

export async function summaryForBusiness(businessId) {
  const profile = await BusinessProfile.findById(businessId).lean();

  if (!profile) {
    throw AppError.notFound('Profil usaha tidak ditemukan');
  }

  const docs = await LegalDocument.find({ businessId }).lean();

  const perJenis = Object.fromEntries(
    JENIS_DOKUMEN.map((j) => [j, 'belum_ada']),
  );

  for (const doc of docs) {
    perJenis[doc.jenis] = doc.statusVerifikasi;
  }

  const required = getRequiredDocs(
    profile.kategoriUtama,
    Boolean(profile.nib),
  );

  const lengkap = required.every(
    (jenis) => perJenis[jenis] === 'valid',
  );

  return {
    kategoriUtama: profile.kategoriUtama,
    lengkap,
    perJenis,
    required,
  };
}

export async function listDocumentsForBusiness(businessId) {
  const docs = await LegalDocument.find({ businessId }).sort({
    createdAt: -1,
  });

  return docs.map(documentDto);
}

export async function getDocumentById(docId) {
  assertObjectId(docId);

  const doc = await LegalDocument.findById(docId);

  if (!doc) {
    throw AppError.notFound('Dokumen tidak ditemukan');
  }

  return doc;
}

export async function saveDocument({
  businessId,
  userId,
  jenis,
  nomor,
  masaBerlaku,
  masaSimpanBulan,
  file,
  ip,
}) {
  await assertNotLocked(businessId);

  const normalizedNomor =
    jenis === 'nib' ? String(nomor ?? '').trim() : nomor;

  let nibProfileUpdated = false;

  // Sinkronisasi nomor NIB dengan profil usaha.
  if (jenis === 'nib') {
    if (!/^\d{13}$/.test(normalizedNomor)) {
      throw new AppError(
        400,
        'INVALID_NIB',
        'NIB harus tepat 13 digit angka.',
      );
    }

    const profile = await BusinessProfile.findById(businessId);

    if (!profile) {
      throw AppError.notFound('Profil usaha tidak ditemukan');
    }

    // NIB yang sudah tersimpan tidak boleh diganti melalui unggahan dokumen.
    if (profile.nib && profile.nib !== normalizedNomor) {
      throw new AppError(
        409,
        'NIB_MISMATCH',
        'Nomor NIB berbeda dengan NIB yang sudah terdaftar pada profil usaha.',
      );
    }

    // Pastikan NIB tidak digunakan oleh profil UMKM lain.
    const duplicate = await BusinessProfile.exists({
      nib: normalizedNomor,
      _id: { $ne: businessId },
    });

    if (duplicate) {
      throw new AppError(
        409,
        'NIB_ALREADY_EXISTS',
        'NIB sudah digunakan oleh profil usaha lain.',
      );
    }

    // Isi NIB profil hanya jika sebelumnya belum tersedia.
    if (!profile.nib) {
      const updateResult = await BusinessProfile.updateOne(
        {
          _id: businessId,
          $or: [
            { nib: { $exists: false } },
            { nib: null },
            { nib: '' },
          ],
        },
        {
          $set: { nib: normalizedNomor },
        },
      );

      if (updateResult.modifiedCount === 1) {
        nibProfileUpdated = true;
      } else {
        // Periksa kemungkinan perubahan oleh proses lain.
        const latestProfile = await BusinessProfile.findById(businessId);

        if (!latestProfile || latestProfile.nib !== normalizedNomor) {
          throw new AppError(
            409,
            'NIB_UPDATE_CONFLICT',
            'NIB profil berubah saat proses unggah. Silakan muat ulang profil.',
          );
        }
      }
    }
  }

  const existing = await LegalDocument.findOne({
    businessId,
    jenis,
  });

  let doc;

  try {
    // Upsert (AC-02-05: reset status ke belum_diperiksa)
    doc = await LegalDocument.findOneAndUpdate(
      { businessId, jenis },
      {
        nomor: normalizedNomor,
        masaBerlaku,
        masaSimpanBulan,
        file,
        statusVerifikasi: 'belum_diperiksa',
        catatan: null,
        verifiedBy: null,
        verifiedAt: null,
        uploadedBy: userId,
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      },
    );
  } catch (error) {
    // Batalkan penambahan NIB profil jika penyimpanan dokumen gagal.
    if (nibProfileUpdated) {
      await BusinessProfile.updateOne(
        {
          _id: businessId,
          nib: normalizedNomor,
        },
        {
          $unset: { nib: 1 },
        },
      );
    }

    throw error;
  }

  // Hapus file lama dari disk setelah database berhasil diperbarui.
  if (existing && existing.file?.path && existing.file.path !== file.path) {
    try {
      await fs.unlink(existing.file.path);
    } catch {
      // File mungkin sudah tidak ada.
    }
  }

  await auditLog.write({
    actorId: userId,
    action: 'dokumen.diunggah',
    entity: 'LegalDocument',
    entityId: doc._id,
    meta: {
      jenis,
      nomor: normalizedNomor,
      namaAsli: file.namaAsli,
    },
    ip,
  });

  return documentDto(doc);
}

export async function verifyDocument({
  docId,
  actorId,
  ip,
  status,
  catatan,
}) {
  assertObjectId(docId);

  const doc = await LegalDocument.findById(docId);

  if (!doc) {
    throw AppError.notFound('Dokumen tidak ditemukan');
  }

  doc.statusVerifikasi = status;
  doc.catatan = catatan ?? null;
  doc.verifiedBy = actorId;
  doc.verifiedAt = new Date();

  await doc.save();

  await auditLog.write({
    actorId,
    action: 'dokumen.diverifikasi',
    entity: 'LegalDocument',
    entityId: doc._id,
    meta: { status, catatan },
    ip,
  });

  return documentDto(doc);
}

export async function deleteDocument({
  docId,
  businessId,
  userId,
  ip,
}) {
  assertObjectId(docId);

  const doc = await LegalDocument.findOne({
    _id: docId,
    businessId,
  });

  if (!doc) {
    throw AppError.notFound('Dokumen tidak ditemukan');
  }

  if (doc.jenis === 'nib') {
    throw AppError.forbidden('Dokumen NIB tidak dapat dihapus');
  }

  await assertNotLocked(businessId);

  await LegalDocument.findByIdAndDelete(docId);

  if (doc.file?.path) {
    try {
      await fs.unlink(doc.file.path);
    } catch {
      // Abaikan jika file sudah tidak tersedia.
    }
  }

  await auditLog.write({
    actorId: userId,
    action: 'dokumen.dihapus',
    entity: 'LegalDocument',
    entityId: docId,
    meta: { jenis: doc.jenis },
    ip,
  });

  return { success: true };
}
