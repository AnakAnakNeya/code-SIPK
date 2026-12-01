
import assert from 'node:assert/strict';
import {
  after,
  before,
  beforeEach,
  describe,
  it,
} from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { User } from '../src/models/User.js';
import { BusinessProfile } from '../src/models/BusinessProfile.js';
import { Product } from '../src/models/Product.js';
import { KurasiSubmission } from '../src/models/KurasiSubmission.js';
import { checksAwal } from '../src/modules/kurasi/rules.js';
import {
  rekomendasi,
  keputusan,
} from '../src/modules/kurasi/service.js';

let mongo;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    BusinessProfile.deleteMany({}),
    Product.deleteMany({}),
    KurasiSubmission.deleteMany({}),
  ]);
});

async function buatFixture({
  status = 'dalam_pemeriksaan',
  statusHakMerek = 'perlu_revisi',
  statusSppIrt = 'na',
} = {}) {
  const umkm = await User.create({
    nama: 'Pemilik Usaha',
    email: 'umkm@example.com',
    noHp: '081234567890',
    passwordHash: 'test-hash',
    role: 'umkm',
    status: 'aktif',
  });

  const staf = await User.create({
    nama: 'Staf Kurasi',
    email: 'staf@example.com',
    noHp: '081234567891',
    passwordHash: 'test-hash',
    role: 'staf',
    status: 'aktif',
  });

  const kabid = await User.create({
    nama: 'Kepala Bidang',
    email: 'kabid@example.com',
    noHp: '081234567892',
    passwordHash: 'test-hash',
    role: 'kabid',
    status: 'aktif',
  });

  const business = await BusinessProfile.create({
    userId: umkm._id,
    namaUsaha: 'Tenun Kanekes Sejahtera',
    kecamatan: 'Leuwidamar',
    alamat: 'Desa Kanekes, Kabupaten Lebak',
    tahunMulai: 2020,
    waUsaha: '081234567890',
    nib: '1234567890123',
    kategoriUtama: 'kriya_tenun',
    subKomoditas: ['Tenun Baduy'],
  });

  const product = await Product.create({
    businessId: business._id,
    nama: 'Kain Tenun Baduy Premium',
    kategori: 'kriya_tenun',
    subKomoditas: 'Tenun Baduy',
    satuan: 'lembar',
    hargaAcuan: 150000,
    kapasitasBulanan: 20,
    deskripsi:
      'Kain tenun tradisional Baduy dibuat secara manual oleh pengrajin lokal.',
    statusKurasi: 'menunggu_verifikasi',
  });

  const checks = checksAwal('kriya_tenun');

  checks.hak_merek = {
    status: statusHakMerek,
    catatan:
      statusHakMerek === 'perlu_revisi'
        ? 'Dokumen hak merek perlu diperbaiki.'
        : undefined,
  };

  checks.spp_irt = {
    status: statusSppIrt,
  };

  const submission = await KurasiSubmission.create({
    kode: 'KUR-2026-001',
    productId: product._id,
    businessId: business._id,
    status,
    tahapAktif: status === 'menunggu_approval' ? 4 : 2,
    putaran: 1,
    assignedTo: staf._id,
    checks,
  });

  return {
    umkm,
    staf,
    kabid,
    business,
    product,
    submission,
    stafUser: {
      id: String(staf._id),
      role: 'staf',
    },
    kabidUser: {
      id: String(kabid._id),
      role: 'kabid',
    },
  };
}

describe('PBI-04 - Validasi butir revisi', () => {
  describe('Rekomendasi staf', () => {
    it('menolak butir yang tidak berlaku untuk kategori kriya', async () => {
      const { submission, stafUser } = await buatFixture();

      await assert.rejects(
        rekomendasi({
          id: String(submission._id),
          user: stafUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: ['spp_irt'],
        }),
        {
          message: /tidak berlaku untuk kategori produk ini/i,
        },
      );

      const updated = await KurasiSubmission.findById(submission._id);
      assert.equal(updated.status, 'dalam_pemeriksaan');
    });

    it('menolak butir yang belum ditandai bermasalah', async () => {
      const { submission, stafUser } = await buatFixture({
        statusHakMerek: 'belum',
      });

      await assert.rejects(
        rekomendasi({
          id: String(submission._id),
          user: stafUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: ['hak_merek'],
        }),
        {
          message: /belum ditandai perlu revisi atau tidak valid/i,
        },
      );
    });

    it('menerima butir berlaku yang berstatus perlu_revisi', async () => {
      const { submission, stafUser } = await buatFixture();

      const result = await rekomendasi({
        id: String(submission._id),
        user: stafUser,
        hasil: 'revisi',
        catatan: 'Mohon perbaiki dokumen hak merek.',
        butirRevisi: ['hak_merek'],
      });

      assert.equal(result.status, 'perlu_revisi');

      const updated = await KurasiSubmission.findById(submission._id);

      assert.equal(updated.status, 'perlu_revisi');
      assert.equal(updated.checks.hak_merek.status, 'perlu_revisi');
      assert.equal(
        updated.checks.hak_merek.catatan,
        'Dokumen hak merek perlu diperbaiki.',
      );
    });

    it('menolak daftar butir revisi kosong', async () => {
      const { submission, stafUser } = await buatFixture();

      await assert.rejects(
        rekomendasi({
          id: String(submission._id),
          user: stafUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: [],
        }),
        {
          message: /pilih minimal satu butir/i,
        },
      );
    });
  });

  describe('Keputusan Kabid', () => {
    it('menolak butir yang tidak berlaku untuk kategori kriya', async () => {
      const { submission, kabidUser } = await buatFixture({
        status: 'menunggu_approval',
      });

      await assert.rejects(
        keputusan({
          id: String(submission._id),
          user: kabidUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: ['spp_irt'],
        }),
        {
          message: /tidak berlaku untuk kategori produk ini/i,
        },
      );

      const updated = await KurasiSubmission.findById(submission._id);
      assert.equal(updated.status, 'menunggu_approval');
    });

    it('menolak butir yang belum ditandai bermasalah', async () => {
      const { submission, kabidUser } = await buatFixture({
        status: 'menunggu_approval',
        statusHakMerek: 'valid',
      });

      await assert.rejects(
        keputusan({
          id: String(submission._id),
          user: kabidUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: ['hak_merek'],
        }),
        {
          message: /belum ditandai perlu revisi atau tidak valid/i,
        },
      );
    });

    it('menerima butir berlaku yang berstatus tidak_valid', async () => {
      const { submission, kabidUser } = await buatFixture({
        status: 'menunggu_approval',
        statusHakMerek: 'tidak_valid',
      });

      const result = await keputusan({
        id: String(submission._id),
        user: kabidUser,
        hasil: 'revisi',
        catatan: 'Dokumen hak merek harus diperbaiki.',
        butirRevisi: ['hak_merek'],
      });

      assert.equal(result.status, 'perlu_revisi');

      const updated = await KurasiSubmission.findById(submission._id);

      assert.equal(updated.status, 'perlu_revisi');
      assert.equal(updated.checks.hak_merek.status, 'tidak_valid');
    });

    it('menolak daftar butir revisi kosong', async () => {
      const { submission, kabidUser } = await buatFixture({
        status: 'menunggu_approval',
      });

      await assert.rejects(
        keputusan({
          id: String(submission._id),
          user: kabidUser,
          hasil: 'revisi',
          catatan: 'Mohon perbaiki dokumen.',
          butirRevisi: [],
        }),
        {
          message: /pilih minimal satu butir/i,
        },
      );
    });
  });
});
