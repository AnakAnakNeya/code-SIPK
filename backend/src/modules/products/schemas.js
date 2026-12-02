// ============================================================================
// [PBI-03] Skema validasi Zod produk (PRD Sprint 1, Seksi 8.6)
// PIC: Fariz
// Hanya field yang boleh diisi UMKM yang diterima (.strict()). Field statusKurasi,
// gradeKurasi, terkurasiAt, nomorSK, kategori, fotos, businessId TIDAK bisa dikirim
// lewat body supaya UMKM tidak bisa meloloskan produknya sendiri ke katalog.
// ============================================================================
import mongoose from 'mongoose';
import { z } from 'zod';

export const SATUAN = ['lembar', 'pak', 'kemasan', 'botol', 'pcs', 'kg'];

const fields = {
  nama: z.string().trim().min(5, 'Nama produk minimal 5 karakter').max(120, 'Nama produk maksimal 120 karakter'),
  varian: z
    .array(z.string().trim().min(1).max(40, 'Varian maksimal 40 karakter'))
    .max(10, 'Maksimal 10 varian')
    .default([]),
  subKomoditas: z
    .string()
    .trim()
    .min(3, 'Sub-komoditas minimal 3 karakter')
    .max(40, 'Sub-komoditas maksimal 40 karakter'),
  satuan: z.enum(SATUAN, { errorMap: () => ({ message: `Satuan harus salah satu: ${SATUAN.join(', ')}` }) }),
  hargaAcuan: z.coerce
    .number({ invalid_type_error: 'Harga acuan harus angka' })
    .int('Harga acuan harus bilangan bulat')
    .min(1000, 'Harga acuan minimal Rp1.000')
    .max(100_000_000, 'Harga acuan terlalu besar'),
  kapasitasBulanan: z.coerce
    .number({ invalid_type_error: 'Kapasitas harus angka' })
    .int('Kapasitas harus bilangan bulat')
    .min(1, 'Kapasitas produksi minimal 1')
    .max(1_000_000, 'Kapasitas terlalu besar'),
  deskripsi: z.string().trim().min(30, 'Deskripsi minimal 30 karakter').max(2000, 'Deskripsi maksimal 2000 karakter'),
};

const STRICT_MSG = 'Ada field yang tidak boleh diisi dari form produk (mis. status kurasi, grade, kategori)';

export const createProductSchema = z.object(fields).strict(STRICT_MSG);

// Update parsial: semua field opsional, tetapi tetap whitelist.
export const updateProductSchema = z
  .object(
    {
      ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])),
      varian: fields.varian.removeDefault().optional(),
    },
  )
  .strict(STRICT_MSG)
  .refine((v) => Object.keys(v).length > 0, { message: 'Tidak ada perubahan yang dikirim' });

export const idParamSchema = z.object({
  id: z.string().refine((v) => mongoose.isValidObjectId(v), 'ID produk tidak valid'),
});

export const fotoParamSchema = idParamSchema.extend({
  urutan: z.coerce.number().int().min(0).max(4),
});
