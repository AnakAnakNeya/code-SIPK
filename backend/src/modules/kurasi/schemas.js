import { z } from 'zod';
import { KUNCI_BUTIR } from './rules.js';

const catatan = z.string().trim().max(1000);

export const listQuerySchema = z.object({
  status: z
    .enum([
      'all',
      'antrean',
      'menunggu_verifikasi',
      'dalam_pemeriksaan',
      'menunggu_approval',
      'perlu_revisi',
      'disetujui',
    ])
    .optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const tahapSchema = z.object({
  items: z
    .array(
      z
        .object({
          kunci: z.enum(KUNCI_BUTIR, { errorMap: () => ({ message: 'Butir pemeriksaan tidak dikenal' }) }),
          status: z.enum(['valid', 'perlu_revisi', 'tidak_valid'], {
            errorMap: () => ({ message: 'Status butir harus valid, perlu_revisi, atau tidak_valid' }),
          }),
          catatan: catatan.optional(),
        })
        .superRefine((v, ctx) => {
          if (v.status !== 'valid' && (!v.catatan || v.catatan.length < 3)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Catatan wajib diisi minimal 3 karakter bila butir tidak valid',
              path: ['catatan'],
            });
          }
        }),
    )
    .min(1, 'Minimal satu butir harus diisi')
    .max(7)
.superRefine((items, ctx) => {
  const keys = items.map((item) => item.kunci);
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);

  if (duplicates.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Setiap butir pemeriksaan hanya boleh dikirim satu kali',
    });
  }
}),
});

const keputusanDasar = {
  hasil: z.enum(['setuju', 'revisi'], { errorMap: () => ({ message: 'Hasil harus setuju atau revisi' }) }),
  catatan: catatan.optional(),
 butirRevisi: z
  .array(z.enum(KUNCI_BUTIR))
  .max(7)
  .optional()
  .superRefine((items, ctx) => {
    if (!items) return;

    if (new Set(items).size !== items.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Butir revisi tidak boleh dipilih lebih dari satu kali',
      });
    }
  }),
};

function wajibRevisi(v, ctx) {
  if (v.hasil === 'revisi') {
    if (!v.catatan || v.catatan.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Catatan revisi wajib diisi minimal 3 karakter',
        path: ['catatan'],
      });
    }
    if (!v.butirRevisi || v.butirRevisi.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Pilih minimal satu butir yang perlu diperbaiki',
        path: ['butirRevisi'],
      });
    }
  }
}

export const rekomendasiSchema = z.object(keputusanDasar).superRefine(wajibRevisi);

export const keputusanSchema = z
  .object({ ...keputusanDasar, grade: z.enum(['A', 'B']).optional() })
  .superRefine(wajibRevisi);
