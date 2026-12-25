
import mongoose from 'mongoose';
import { KATEGORI } from '../constants/enums.js';
import { KECAMATAN } from '../constants/kecamatan.js';
import { KODE_SEKTOR_KBLI, STATUS_USAHA } from '../constants/kbli.js';

const businessProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    namaUsaha: { type: String, required: true, trim: true },
    kecamatan: { type: String, enum: KECAMATAN, required: true, index: true },
    alamat: { type: String, required: true, trim: true },
    tahunMulai: {
      type: Number,
      min: [1950, 'Tahun mulai minimal 1950'],
      max: [
        new Date().getFullYear(),
        'Tahun mulai tidak boleh melebihi tahun sekarang',
      ],
    },
    waUsaha: { type: String, required: true, trim: true },

    // NIB opsional. Jika diisi, harus tepat 13 digit.
    nib: {
      type: String,
      trim: true,
      default: undefined,
      validate: {
        validator(value) {
          return value === undefined || /^\d{13}$/.test(value);
        },
        message: 'NIB harus tepat 13 digit angka',
      },
    },

    // Sektor KBLI berdasarkan data Dinkop UKM Kabupaten Lebak.
    kbli: {
      type: String,
      enum: {
        values: KODE_SEKTOR_KBLI,
        message: 'Sektor KBLI tidak valid',
      },
      required: [true, 'Sektor KBLI wajib dipilih'],
      index: true,
    },

    // Status aktivitas usaha terpisah dari status akun pengguna.
    statusUsaha: {
      type: String,
      enum: Object.values(STATUS_USAHA),
      default: STATUS_USAHA.AKTIF,
      required: true,
      index: true,
    },
    statusUsahaUpdatedAt: {
      type: Date,
      default: Date.now,
    },

    kategoriUtama: {
      type: String,
      enum: Object.values(KATEGORI),
      required: true,
      index: true,
    },
    subKomoditas: [String],
    pernyataanBenarAt: Date,
    catatanVerifikasi: String,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
  },
  { timestamps: true },
);

businessProfileSchema.index(
  { nib: 1 },
  {
    unique: true,
    partialFilterExpression: {
      nib: { $type: 'string' },
    },
  },
);

export const BusinessProfile =
  mongoose.models.BusinessProfile ||
  mongoose.model('BusinessProfile', businessProfileSchema);

export default BusinessProfile;
