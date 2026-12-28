
import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';

import { createApp } from '../src/app.js';
import User from '../src/models/User.js';
import BusinessProfile from '../src/models/BusinessProfile.js';
import Product from '../src/models/Product.js';
import AuditLog from '../src/models/AuditLog.js';
import { KODE_SEKTOR_KBLI } from '../src/constants/kbli.js';

let mongod;
let app;

let kabidCookie;
let stafCookie;
let umkmCookie;

let kabidUser;
let stafUser;
let umkmUser;
let business;
let product;
let asepUserId;

const PASSWORD_PLAIN = 'Password123!';

describe('Sprint 3: Dasbor Analitik dan Manajemen Akun', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    app = createApp();

    const passwordHash = await bcrypt.hash(PASSWORD_PLAIN, 10);

    // 1. User Kabid
    kabidUser = await User.create({
      nama: 'Juli Zakiah, S.Sos., M.Si.',
      email: 'kabid@dinkop.lebakkab.go.id',
      noHp: '081299881122',
      passwordHash,
      role: 'kabid',
      status: 'aktif',
    });

    // 2. User Staf
    stafUser = await User.create({
      nama: 'Staf Bidang UMKM',
      email: 'staf@dinkop.lebakkab.go.id',
      noHp: '081299883344',
      passwordHash,
      role: 'staf',
      status: 'aktif',
    });

    // 3. User UMKM
    umkmUser = await User.create({
      nama: 'Pelaku Usaha Tenun Baduy',
      email: 'tenun@baduy.id',
      noHp: '081255443322',
      passwordHash,
      role: 'umkm',
      status: 'aktif',
    });

    // 4. Profil UMKM
    business = await BusinessProfile.create({
      userId: umkmUser._id,
      namaUsaha: 'UMKM Tenun Baduy Asli',
      nib: '1234567890999',
      kecamatan: 'Leuwidamar',
      alamat: 'Kanekes',
      waUsaha: '081255443322',
      tahunMulai: 2019,
      kategoriUtama: 'kriya_tenun',
      kbli: KODE_SEKTOR_KBLI[0],
      statusUsaha: 'aktif',
      statusUsahaUpdatedAt: new Date(),
    });

    // 5. Produk UMKM
    product = await Product.create({
      businessId: business._id,
      nama: 'Kain Tenun Suat Songket Super',
      kategori: 'kriya_tenun',
      subKomoditas: 'Tenun Suat Songket',
      satuan: 'lembar',
      hargaAcuan: 350000,
      kapasitasBulanan: 50,
      deskripsi:
        'Kain tenun ikat khas Baduy Luar dibuat dengan alat tenun tradisional.',
      statusKurasi: 'terkurasi',
      gradeKurasi: 'A',
    });

    // 6. Login Kabid
    const resKabid = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'kabid@dinkop.lebakkab.go.id',
        password: PASSWORD_PLAIN,
      });

    assert.equal(resKabid.status, 200);
    kabidCookie = resKabid.headers['set-cookie'];

    // 7. Login Staf
    const resStaf = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'staf@dinkop.lebakkab.go.id',
        password: PASSWORD_PLAIN,
      });

    assert.equal(resStaf.status, 200);
    stafCookie = resStaf.headers['set-cookie'];

    // 8. Login UMKM
    const resUmkm = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'tenun@baduy.id',
        password: PASSWORD_PLAIN,
      });

    assert.equal(resUmkm.status, 200);
    umkmCookie = resUmkm.headers['set-cookie'];
  });

  after(async () => {
    await mongoose.disconnect();

    if (mongod) {
      await mongod.stop();
    }
  });

  // ==========================================
  // PBI-15: Dasbor Analitik Dinas & UMKM
  // ==========================================

  test('PBI-15: Staf mengakses dashboard analitik pendataan UMKM', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/dinas?periode=30d')
      .set('Cookie', stafCookie);

    assert.equal(res.status, 200);

    const data = res.body.data;

    assert.ok(data.kpi);
    assert.equal(data.kpi.umkmTerdaftar, 1);
    assert.equal(data.kpi.usahaAktif, 1);
    assert.equal(data.kpi.usahaTidakAktif, 0);
    assert.equal(data.kpi.perluPembaruan, 0);
    assert.equal(data.kpi.produkLolosKurasi, 1);

    assert.ok(data.kpiMeta);
    assert.equal(data.kpiMeta.batasPembaruanBulan, 6);
    assert.equal(data.kpiMeta.akunMenunggu, 0);

    assert.ok(data.antreanHariIni);
    assert.equal(
      typeof data.antreanHariIni.totalKurasiAktif,
      'number',
    );
    assert.ok(Array.isArray(data.antreanVerifikasi));

    assert.ok(Array.isArray(data.sebaranKecamatan));
    assert.ok(data.sebaranKecamatan.length > 0);

    const kecamatanDenganData = data.sebaranKecamatan.find(
      (item) => item.total > 0,
    );

    assert.ok(kecamatanDenganData);
    assert.equal(kecamatanDenganData.aktif, 1);
    assert.equal(kecamatanDenganData.tidakAktif, 0);
    assert.equal(kecamatanDenganData.perluPembaruan, 0);

    assert.ok(data.sensusDinkop);
    assert.equal(data.sensusDinkop.totalUmkm, 141436);
    assert.equal(data.sensusDinkop.sektorKbli.length, 17);
    assert.match(data.sensusDinkop.sumber, /PL-KUMKM/i);

    assert.equal(data.kpi.rfqTerpenuhi, undefined);
    assert.equal(data.kpi.antreanSintesa, undefined);
    assert.equal(data.agendaEvent, undefined);
    assert.equal(data.forumTerbaru, undefined);
  });

  test('PBI-15: UMKM mengakses ringkasan dashboard personal', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/umkm')
      .set('Cookie', umkmCookie);

    assert.equal(res.status, 200);

    const data = res.body.data;

    assert.ok(data.profil);
    assert.equal(data.profil.namaUsaha, 'UMKM Tenun Baduy Asli');

    assert.ok(data.profil.kbli);
    assert.equal(data.profil.statusUsaha, 'aktif');
    assert.ok(data.profil.statusUsahaUpdatedAt);
    assert.equal(typeof data.profil.perluPembaruan, 'boolean');
    assert.equal(data.profil.batasPembaruanBulan, 6);

    assert.ok(data.produk);
    assert.equal(data.produk.terkurasi, 1);
    assert.equal(data.produk.total, 1);

    assert.ok(Array.isArray(data.pengajuanTerakhir));

    assert.equal(data.rfqCocokCount, undefined);
    assert.equal(data.sintesaAktif, undefined);
    assert.equal(data.eventDiikutiCount, undefined);
  });

  // ==========================================
  // PBI-16: Manajemen Akun & Log Audit
  // ==========================================

  test('PBI-16: Pengguna tanpa login ditolak mengakses manajemen akun', async () => {
    const res = await request(app).get('/api/v1/accounts');

    assert.equal(res.status, 401);
  });

  test('PBI-16: Staf ditolak mengakses menu akun Kabid (403)', async () => {
    const res = await request(app)
      .get('/api/v1/accounts')
      .set('Cookie', stafCookie);

    assert.equal(res.status, 403);
  });

  test('PBI-16: Kabid membuat akun staf baru dengan kata sandi sementara', async () => {
    const res = await request(app)
      .post('/api/v1/accounts')
      .set('Cookie', kabidCookie)
      .send({
        nama: 'Asep Saepudin, S.E.',
        email: 'asep.staf@dinkop.lebakkab.go.id',
        noHp: '081288776655',
        role: 'staf',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.role, 'staf');
    assert.equal(res.body.data.user.mustChangePassword, true);
    assert.ok(res.body.data.tempPassword);

    asepUserId = res.body.data.user._id;
    assert.ok(asepUserId);
  });

  test('PBI-16: Kabid wajib memberikan alasan saat menonaktifkan akun', async () => {
    const invalidRes = await request(app)
      .patch(`/api/v1/accounts/${asepUserId}/status`)
      .set('Cookie', kabidCookie)
      .send({ status: 'nonaktif' });

    assert.notEqual(invalidRes.status, 200);

    const validRes = await request(app)
      .patch(`/api/v1/accounts/${asepUserId}/status`)
      .set('Cookie', kabidCookie)
      .send({
        status: 'nonaktif',
        alasan: 'Penonaktifan untuk pengujian PBI-16.',
      });

    assert.equal(validRes.status, 200);

    const reactivationRes = await request(app)
      .patch(`/api/v1/accounts/${asepUserId}/status`)
      .set('Cookie', kabidCookie)
      .send({ status: 'aktif' });

    assert.equal(reactivationRes.status, 200);
  });

  test('PBI-16: Kabid dapat mengubah role staf menjadi mitra', async () => {
    const res = await request(app)
      .patch(`/api/v1/accounts/${asepUserId}/role`)
      .set('Cookie', kabidCookie)
      .send({ role: 'mitra' });

    assert.equal(res.status, 200);

    const updatedUser = await User.findById(asepUserId);
    assert.equal(updatedUser.role, 'mitra');
  });

  test('PBI-16: Reset password menghasilkan password sementara baru', async () => {
    const res = await request(app)
      .post(`/api/v1/accounts/${asepUserId}/reset-password`)
      .set('Cookie', kabidCookie);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.tempPassword);

    const updatedUser = await User.findById(asepUserId)
      .select('+passwordHash');

    assert.ok(updatedUser);
    assert.equal(updatedUser.mustChangePassword, true);

    const passwordMatches = await bcrypt.compare(
      res.body.data.tempPassword,
      updatedUser.passwordHash,
    );

    assert.equal(passwordMatches, true);
  });

  test('PBI-16: Kabid melihat matriks hak akses dan riwayat log audit', async () => {
    const resMatrix = await request(app)
      .get('/api/v1/permissions/matrix')
      .set('Cookie', kabidCookie);

    assert.equal(resMatrix.status, 200);
    assert.ok(Array.isArray(resMatrix.body.data));

    const resAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Cookie', kabidCookie);

    assert.equal(resAudit.status, 200);
    assert.ok(resAudit.body.data.items.length > 0);
  });
});
