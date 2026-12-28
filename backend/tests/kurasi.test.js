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
import request from 'supertest';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { BusinessProfile } from '../src/models/BusinessProfile.js';
import { Product } from '../src/models/Product.js';
import { LegalDocument } from '../src/models/LegalDocument.js';
import { KurasiSubmission } from '../src/models/KurasiSubmission.js';
import { hashPassword } from '../src/modules/auth/service.js';
import { PRODUCTS_DIR } from '../src/middleware/upload.js';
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
  kbli: 'C',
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

  describe('Integrasi End-to-End HTTP PBI-03 (Fariz) + PBI-04 (Abdullah) + UI Kontrak DTO', () => {
    it('menguji alur penuh: unggah foto WebP -> ajukan kurasi -> ?status=all -> revisi -> ajukan ulang -> SK Kabid', async () => {
      const app = createApp();
      const pw = await hashPassword('Password123!');

      const umkm = await User.create({
        nama: 'Sarmi Baduy',
        email: 'sarmi.e2e@example.com',
        noHp: '081234560001',
        passwordHash: pw,
        role: 'umkm',
        status: 'aktif',
      });
      const staf = await User.create({
        nama: 'Rina Staf',
        email: 'rina.e2e@example.com',
        noHp: '081234560002',
        passwordHash: pw,
        role: 'staf',
        status: 'aktif',
      });
      const kabid = await User.create({
        nama: 'Juli Kabid',
        email: 'juli.e2e@example.com',
        noHp: '081234560003',
        passwordHash: pw,
        role: 'kabid',
        status: 'aktif',
      });

      const biz = await BusinessProfile.create({
  userId: umkm._id,
  namaUsaha: 'Sanggar Tenun E2E',
  kbli: 'C',
  kecamatan: 'Leuwidamar',
        alamat: 'Desa Kanekes',
        tahunMulai: 2019,
        waUsaha: '081234560001',
        nib: '9120300459999',
        kategoriUtama: 'kriya_tenun',
      });
      await LegalDocument.create({
        businessId: biz._id,
        jenis: 'nib',
        nomor: '9120300459999',
        statusVerifikasi: 'valid',
        file: { path: 'dummy.pdf', namaAsli: 'nib.pdf', mime: 'application/pdf', ukuran: 1024 },
      });

      const loginAs = async (email) => {
        const r = await request(app)
          .post('/api/v1/auth/login')
          .send({ identifier: email, password: 'Password123!' });
        assert.equal(r.status, 200);
        return r.headers['set-cookie'];
      };

      const cUmkm = await loginAs('sarmi.e2e@example.com');
      const cStaf = await loginAs('rina.e2e@example.com');
      const cKabid = await loginAs('juli.e2e@example.com');

      // 1. UMKM buat produk draf + unggah foto WebP + ajukan kurasi
      const pRes = await request(app).post('/api/v1/products').set('Cookie', cUmkm).send({
        nama: 'Tenun Suat Songket E2E',
        subKomoditas: 'Tenun Suat',
        satuan: 'lembar',
        hargaAcuan: 250000,
        kapasitasBulanan: 30,
        deskripsi: 'Kain tenun ikat tradisional Baduy pewarna alami berkualitas tinggi.',
      });
      assert.equal(pRes.status, 201);
      const prodId = pRes.body.data._id;

      try {
        const png = await sharp({
          create: { width: 600, height: 450, channels: 3, background: '#1e3a8a' },
        })
          .png()
          .toBuffer();
        const upRes = await request(app)
          .post(`/api/v1/products/${prodId}/foto`)
          .set('Cookie', cUmkm)
          .attach('fotos', png, { filename: 'tenun.png', contentType: 'image/png' });
        assert.equal(upRes.status, 201);

        const ajukanRes = await request(app)
          .post(`/api/v1/products/${prodId}/ajukan-kurasi`)
          .set('Cookie', cUmkm);
        assert.equal(ajukanRes.status, 201);
        const subId = ajukanRes.body.data.id;

        // 2. Staf buka /kurasi?status=all (kontrak paginated KurasiDinasPage)
        const listAll = await request(app)
          .get('/api/v1/kurasi?status=all&limit=50')
          .set('Cookie', cStaf);
        assert.equal(listAll.status, 200);
        const queueItems = listAll.body.data.items;
        assert.equal(queueItems.length, 1);
        assert.equal(queueItems[0].id, subId);
        assert.equal(queueItems[0]._id, subId);
        assert.equal(queueItems[0].productId._id, prodId);

        // 3. Staf ambil, tandai kemasan_label perlu_revisi, kembalikan ke UMKM
        assert.equal(
          (await request(app).post(`/api/v1/kurasi/${subId}/ambil`).set('Cookie', cStaf)).status,
          200,
        );
        assert.equal(
          (
            await request(app)
              .patch(`/api/v1/kurasi/${subId}/tahap/3`)
              .set('Cookie', cStaf)
              .send({
                items: [
                  {
                    kunci: 'kemasan_label',
                    status: 'perlu_revisi',
                    catatan: 'Tambahkan label ukuran kain.',
                  },
                ],
              })
          ).status,
          200,
        );
        const revRes = await request(app)
          .post(`/api/v1/kurasi/${subId}/rekomendasi`)
          .set('Cookie', cStaf)
          .send({
            hasil: 'revisi',
            catatan: 'Mohon perbaiki label kemasan.',
            butirRevisi: ['kemasan_label'],
          });
        assert.equal(revRes.status, 200);
        assert.equal(revRes.body.data.status, 'perlu_revisi');

        // 4. UMKM cek /kurasi/mine (kontrak ProdukSayaPage) & ajukan ulang
        const mineRes = await request(app).get('/api/v1/kurasi/mine').set('Cookie', cUmkm);
        assert.equal(mineRes.status, 200);
        assert.equal(mineRes.body.data[0].produk.id, prodId);
        assert.equal(mineRes.body.data[0].productId._id, prodId);
        assert.ok(mineRes.body.data[0].catatanRevisi);

        const ulangRes = await request(app)
          .post(`/api/v1/kurasi/${subId}/ajukan-ulang`)
          .set('Cookie', cUmkm);
        assert.equal(ulangRes.status, 201);
        assert.equal(ulangRes.body.data.putaran, 2);

        // 5. Putaran 2: Staf validasi tahap 1, 2, 3 -> rekomendasi setuju -> Kabid terbitkan SK
        await request(app).post(`/api/v1/kurasi/${subId}/ambil`).set('Cookie', cStaf);
        await request(app)
          .patch(`/api/v1/kurasi/${subId}/tahap/1`)
          .set('Cookie', cStaf)
          .send({ items: [{ kunci: 'profil', status: 'valid' }] });
        await request(app)
          .patch(`/api/v1/kurasi/${subId}/tahap/2`)
          .set('Cookie', cStaf)
          .send({ items: [{ kunci: 'nib', status: 'valid' }] });
        await request(app)
          .patch(`/api/v1/kurasi/${subId}/tahap/3`)
          .set('Cookie', cStaf)
          .send({ items: [{ kunci: 'kemasan_label', status: 'valid' }] });

        const okRec = await request(app)
          .post(`/api/v1/kurasi/${subId}/rekomendasi`)
          .set('Cookie', cStaf)
          .send({ hasil: 'setuju', catatan: 'Semua syarat kriya valid.' });
        assert.equal(okRec.status, 200);
        assert.equal(okRec.body.data.status, 'menunggu_approval');
        assert.equal(okRec.body.data.gradeUsulanSistem, 'B');

        const skRes = await request(app)
          .post(`/api/v1/kurasi/${subId}/keputusan`)
          .set('Cookie', cKabid)
          .send({ hasil: 'setuju', grade: 'B', catatan: 'Disahkan masuk katalog.' });
        assert.equal(skRes.status, 200);
        assert.equal(skRes.body.data.status, 'disetujui');
        assert.match(skRes.body.data.keputusan.nomorSK, /^SK-KUR\//);
      } finally {
        fs.rmSync(path.join(PRODUCTS_DIR, String(prodId)), { recursive: true, force: true });
      }
    });
  });
});
