import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: BusinessProfile } = await import('../src/models/BusinessProfile.js');
const { default: AuditLog } = await import('../src/models/AuditLog.js');
const { hashPassword } = await import('../src/modules/auth/service.js');

const API = '/api/v1';
const app = createApp();
let mongod;

const payload = (over = {}) => ({
  nama: 'Hj. Entin',
  email: 'entin@example.com',
  noHp: '081377112233',
  password: 'Password123!',
  konfirmasiPassword: 'Password123!',
  namaUsaha: 'KUB Aren Jaya',
  kecamatan: 'Sobang',
  tahunMulai: 2015,
  alamat: 'Desa Sobang RT 01/RW 03',
  waUsaha: '081377112233',
  nib: '1234567890123',
  kbli: 'C',
  kategoriUtama: 'olahan_pangan',
  subKomoditas: ['Gula Aren Semut'],
  pernyataanBenar: true,
  ...over,
});

async function makeUser(over = {}) {
  return User.create({
    nama: 'Staf Uji',
    email: 'staf@example.com',
    noHp: '081200000009',
    passwordHash: await hashPassword('Password123'),
    role: 'staf',
    status: 'aktif',
    ...over,
  });
}

const cookieOf = (res) => res.headers['set-cookie']?.find((c) => c.startsWith('token='));

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    BusinessProfile.deleteMany({}),
  ]);
});

describe('POST /auth/register', () => {
  it('membuat akun menunggu_persetujuan, profil usaha, dan auto-login', async () => {
    const res = await request(app).post(`${API}/auth/register`).send(payload());

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'menunggu_persetujuan');
    assert.equal(res.body.data.role, 'umkm');
    assert.equal(res.body.data.business.nib, '1234567890123');
    assert.ok(cookieOf(res), 'cookie token harus diset');
    assert.match(cookieOf(res), /HttpOnly/i);
    assert.equal(JSON.stringify(res.body).includes('passwordHash'), false);

    const stored = await User.findOne({ email: 'entin@example.com' }).select('+passwordHash');
    assert.notEqual(stored.passwordHash, 'Password123!');
  });

  it('mengizinkan registrasi UMKM tanpa NIB', async () => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send(payload({ nib: undefined }));

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);

    // Registrasi mandiri menghasilkan akun UMKM yang menunggu persetujuan.
    assert.equal(res.body.data.status, 'menunggu_persetujuan');
    assert.equal(res.body.data.role, 'umkm');

    // Profil usaha tersimpan tanpa NIB.
    const stored = await BusinessProfile.findOne({
      namaUsaha: 'KUB Aren Jaya',
    });

    assert.ok(stored, 'Profil usaha harus tersimpan');
    assert.equal(stored.nib, undefined);

    // Akun pengguna juga tersimpan dengan status yang benar.
    const user = await User.findOne({
      email: 'entin@example.com',
    });

    assert.ok(user, 'Akun UMKM harus tersimpan');
    assert.equal(user.status, 'menunggu_persetujuan');
    assert.equal(user.role, 'umkm');

    // Registrasi otomatis menghasilkan cookie autentikasi.
    assert.ok(cookieOf(res), 'cookie token harus diset');
  });

  it('menolak NIB bukan 13 digit dengan pesan per field (422)', async () => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send(payload({ nib: '123' }));

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.equal(res.body.error.fields.nib, 'NIB harus 13 digit angka');
  });

  it('menolak email & NIB ganda (409) dengan fields', async () => {
    await request(app).post(`${API}/auth/register`).send(payload());

    const res = await request(app).post(`${API}/auth/register`).send(payload());

    assert.equal(res.status, 409);
    assert.equal(res.body.error.fields.email, 'Email sudah terdaftar');
    assert.equal(res.body.error.fields.nib, 'NIB sudah terdaftar');
  });

  it('menolak registrasi tanpa memilih sektor KBLI (422)', async () => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send(payload({ kbli: '' }));

    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.ok(res.body.error.fields.kbli);

    assert.equal(await User.countDocuments(), 0);
    assert.equal(await BusinessProfile.countDocuments(), 0);
  });
  it('memvalidasi kata sandi, kecamatan, dan pernyataan', async () => {
    const res = await request(app).post(`${API}/auth/register`).send(
      payload({
        password: 'abc',
        konfirmasiPassword: 'abc',
        kecamatan: 'Bandung',
        pernyataanBenar: false,
      }),
    );

    assert.equal(res.status, 422);
    assert.ok(res.body.error.fields.password);
    assert.ok(res.body.error.fields.kecamatan);
    assert.ok(res.body.error.fields.pernyataanBenar);
  });
});

describe('POST /auth/login', () => {
  beforeEach(async () => {
    await request(app).post(`${API}/auth/register`).send(payload());
  });

  it('login dengan email', async () => {
    const res = await request(app).post(`${API}/auth/login`).send({
      identifier: 'ENTIN@example.com',
      password: 'Password123!',
    });

    assert.equal(res.status, 200);
    assert.ok(cookieOf(res));
  });

  it('login dengan NIB 13 digit', async () => {
    const res = await request(app).post(`${API}/auth/login`).send({
      identifier: '1234567890123',
      password: 'Password123!',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.email, 'entin@example.com');
  });

  it('pesan gagal sama untuk akun tidak ada dan sandi salah', async () => {
    const a = await request(app).post(`${API}/auth/login`).send({
      identifier: 'entin@example.com',
      password: 'salah12345',
    });

    const b = await request(app).post(`${API}/auth/login`).send({
      identifier: 'tidakada@example.com',
      password: 'salah12345',
    });

    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error.message, 'Email/NIB atau kata sandi salah');
    assert.equal(a.body.error.message, b.body.error.message);
  });

  it('akun nonaktif tidak bisa login (403)', async () => {
    await User.updateOne({ email: 'entin@example.com' }, { status: 'nonaktif' });

    const res = await request(app).post(`${API}/auth/login`).send({
      identifier: 'entin@example.com',
      password: 'Password123!',
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.message, 'Akun dinonaktifkan, hubungi dinas.');
  });

  it('memblokir setelah 5 percobaan gagal (429), kombinasi lain tidak terdampak', async () => {
    const body = {
      identifier: 'brute@example.com',
      password: 'salah12345',
    };

    for (let i = 0; i < 5; i += 1) {
      const r = await request(app).post(`${API}/auth/login`).send(body);
      assert.equal(r.status, 401);
    }

    const blocked = await request(app).post(`${API}/auth/login`).send(body);

    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'RATE_LIMITED');

    const other = await request(app).post(`${API}/auth/login`).send({
      identifier: 'entin@example.com',
      password: 'Password123!',
    });

    assert.equal(other.status, 200);
  });

  it('login gagal tercatat di audit log', async () => {
    await request(app).post(`${API}/auth/login`).send({
      identifier: 'audit@example.com',
      password: 'salah12345',
    });

    assert.ok(await AuditLog.exists({
      action: 'auth.login_gagal',
      'meta.identifier': 'audit@example.com',
    }));
  });
});

describe('sesi, RBAC, dan logout', () => {
  it('GET /auth/me butuh login (401) dan mengembalikan user + profil', async () => {
    assert.equal((await request(app).get(`${API}/auth/me`)).status, 401);

    const agent = request.agent(app);
    await agent.post(`${API}/auth/register`).send(
      payload({ email: 'me@example.com', nib: '1111111111111' }),
    );

    const res = await agent.get(`${API}/auth/me`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.business.namaUsaha, 'KUB Aren Jaya');
  });

  it('authorize: staf lolos, umkm 403; kabid mewarisi staf', async () => {
    const { default: express } = await import('express');
    const { default: cookieParser } = await import('cookie-parser');
    const { authenticate } = await import('../src/middleware/authenticate.js');
    const { authorize } = await import('../src/middleware/authorize.js');
    const { errorHandler } = await import('../src/middleware/errorHandler.js');

    const mini = express();
    mini.use(cookieParser());
    mini.get('/staf', authenticate, authorize('staf'), (req, res) => res.json({ ok: true }));
    mini.get('/kabid', authenticate, authorize('kabid'), (req, res) => res.json({ ok: true }));
    mini.use(errorHandler);

    await makeUser({ email: 'staf@example.com', role: 'staf' });
    await makeUser({ email: 'kabid@example.com', role: 'kabid' });
    await makeUser({ email: 'umkm@example.com', role: 'umkm' });

    const login = async (email) => {
      const r = await request(app).post(`${API}/auth/login`).send({
        identifier: email,
        password: 'Password123',
      });
      return cookieOf(r);
    };

    const [cStaf, cKabid, cUmkm] = await Promise.all([
      login('staf@example.com'),
      login('kabid@example.com'),
      login('umkm@example.com'),
    ]);

    assert.equal((await request(mini).get('/staf').set('Cookie', cStaf)).status, 200);
    assert.equal((await request(mini).get('/staf').set('Cookie', cKabid)).status, 200);
    assert.equal((await request(mini).get('/staf').set('Cookie', cUmkm)).status, 403);
    assert.equal((await request(mini).get('/kabid').set('Cookie', cStaf)).status, 403);
    assert.equal((await request(mini).get('/kabid').set('Cookie', cKabid)).status, 200);
    assert.equal((await request(mini).get('/staf')).status, 401);
  });

  it('akun yang dinonaktifkan langsung terputus walau token masih valid', async () => {
    const agent = request.agent(app);

    await agent.post(`${API}/auth/register`).send(
      payload({ email: 'cut@example.com', nib: '2222222222222' }),
    );

    await User.updateOne({ email: 'cut@example.com' }, { status: 'nonaktif' });

    assert.equal((await agent.get(`${API}/auth/me`)).status, 403);
  });

  it('logout menghapus cookie', async () => {
    const agent = request.agent(app);

    await agent.post(`${API}/auth/register`).send(
      payload({ email: 'out@example.com', nib: '3333333333333' }),
    );

    const res = await agent.post(`${API}/auth/logout`);

    assert.equal(res.status, 200);
    assert.equal((await agent.get(`${API}/auth/me`)).status, 401);
  });

  it('mustChangePassword memblokir halaman lain sampai sandi diganti', async () => {
    await makeUser({
      email: 'baru@example.com',
      role: 'umkm',
      mustChangePassword: true,
    });

    const agent = request.agent(app);

    await agent.post(`${API}/auth/login`).send({
      identifier: 'baru@example.com',
      password: 'Password123',
    });

    const blocked = await agent.get(`${API}/profil/saya`);

    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error.code, 'MUST_CHANGE_PASSWORD');

    const change = await agent.post(`${API}/auth/change-password`).send({
      currentPassword: 'Password123',
      newPassword: 'SandiBaru456!',
    });

    assert.equal(change.status, 200);
    assert.equal((await User.findOne({ email: 'baru@example.com' })).mustChangePassword, false);
  });
});

describe('lupa & ganti sandi', () => {
  it('reset sandi: token sekali pakai dan hash tersimpan', async () => {
    await makeUser({ email: 'lupa@example.com', role: 'staf' });

    const { sendMail } = await import('../src/utils/mailer.js');
    assert.equal(typeof sendMail, 'function');

    const res = await request(app).post(`${API}/auth/forgot-password`).send({
      email: 'lupa@example.com',
    });

    assert.equal(res.status, 200);

    const unknown = await request(app).post(`${API}/auth/forgot-password`).send({
      email: 'tidak.ada@example.com',
    });

    assert.equal(unknown.status, 200);

    const user = await User.findOne({ email: 'lupa@example.com' }).select('+resetTokenHash +resetExpires');
    assert.ok(user.resetTokenHash && user.resetExpires > new Date());

    const crypto = await import('node:crypto');
    const token = 'a'.repeat(64);

    user.resetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await user.save();

    const ok = await request(app).post(`${API}/auth/reset-password`).send({
      token,
      password: 'SandiBaru456!',
    });

    assert.equal(ok.status, 200);

    const again = await request(app).post(`${API}/auth/reset-password`).send({
      token,
      password: 'LainLagi789!',
    });

    assert.equal(again.status, 422);

    const login = await request(app).post(`${API}/auth/login`).send({
      identifier: 'lupa@example.com',
      password: 'SandiBaru456!',
    });

    assert.equal(login.status, 200);
  });

  it('token reset kedaluwarsa ditolak', async () => {
    const crypto = await import('node:crypto');
    const token = 'b'.repeat(64);

    await makeUser({
      email: 'exp@example.com',
      resetTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      resetExpires: new Date(Date.now() - 1000),
    });

    const res = await request(app).post(`${API}/auth/reset-password`).send({
      token,
      password: 'SandiBaru456!',
    });

    assert.equal(res.status, 422);
  });
});

describe('profil usaha', () => {
  it('UMKM dapat menambahkan NIB jika belum terdaftar, tetapi tidak dapat mengubah NIB yang sudah ada', async () => {
    const agent = request.agent(app);

    await agent.post(`${API}/auth/register`).send(
      payload({ email: 'prof@example.com', nib: undefined }),
    );

    const tambahNib = await agent.put(`${API}/profil/saya`).send({
      namaUsaha: 'Nama Baru Usaha',
      nib: '9999999999999',
    });

    assert.equal(tambahNib.status, 200);
    assert.equal(tambahNib.body.data.namaUsaha, 'Nama Baru Usaha');
    assert.equal(tambahNib.body.data.nib, '9999999999999');

    const ubahNib = await agent.put(`${API}/profil/saya`).send({
      nib: '8888888888888',
    });

    assert.notEqual(ubahNib.status, 200);

    const bad = await agent.put(`${API}/profil/saya`).send({
      kecamatan: 'Jakarta',
    });

    assert.equal(bad.status, 422);

    await makeUser({ email: 'staf2@example.com', role: 'staf' });

    const staf = request.agent(app);

    await staf.post(`${API}/auth/login`).send({
      identifier: 'staf2@example.com',
      password: 'Password123',
    });

    assert.equal((await staf.get(`${API}/profil/saya`)).status, 403);
  });
});

describe('PBI-06: Pendaftaran UMKM Manual & Ajukan Ulang Akun [Naila]', () => {
  it('AC-06-09: Staf mendaftarkan UMKM manual lapangan -> akun langsung aktif dengan temporary password', async () => {
    await makeUser({
      email: 'staf-manual@example.com',
      role: 'staf',
    });

    const staf = request.agent(app);

    await staf.post(`${API}/auth/login`).send({
      identifier: 'staf-manual@example.com',
      password: 'Password123',
    });

    const manualData = {
      nama: 'Pak Jaja Kanekes',
      email: 'jaja.baduy@example.com',
      noHp: '081298765432',
      namaUsaha: 'Tenun Baduy Jaja Indah',
      kecamatan: 'Leuwidamar',
      kategoriUtama: 'kriya_tenun',
      kbli: 'C',
      subKomoditas: 'Tenun Baduy',
      nib: '8888777766665',
      alamat: 'Kp. Gazebo Desa Kanekes',
    };

    const res = await staf.post(`${API}/umkm/manual`).send(manualData);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.status, 'aktif');
    assert.equal(res.body.data.user.email, 'jaja.baduy@example.com');
    assert.ok(res.body.data.temporaryPassword);
    assert.equal(res.body.data.temporaryPassword.length >= 10, true);

    const umkmAgent = request.agent(app);

    const loginRes = await umkmAgent.post(`${API}/auth/login`).send({
      identifier: 'jaja.baduy@example.com',
      password: res.body.data.temporaryPassword,
    });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.mustChangePassword, true);
  });

  it('AC-06-07: UMKM yang ditolak dinas dapat mengajukan ulang verifikasi', async () => {
    const umkmUser = await makeUser({
      email: 'umkm-revisi@example.com',
      role: 'umkm',
      status: 'ditolak',
      catatanStatus: 'NIB tidak terbaca jelas',
    });

    await BusinessProfile.create({
      userId: umkmUser._id,
      namaUsaha: 'Usaha Revisi Jaya',
      kbli: 'C',
      kecamatan: 'Rangkasbitung',
      alamat: 'Jl. Multatuli No. 10, Rangkasbitung',
      kategoriUtama: 'olahan_pangan',
      waUsaha: '081234567890',
      nib: '1234567890123',
    });

    const umkmAgent = request.agent(app);

    await umkmAgent.post(`${API}/auth/login`).send({
      identifier: 'umkm-revisi@example.com',
      password: 'Password123',
    });

    const res = await umkmAgent.post(`${API}/profil/saya/ajukan-ulang`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'menunggu_persetujuan');

    const meRes = await umkmAgent.get(`${API}/auth/me`);

    assert.equal(meRes.body.data.status, 'menunggu_persetujuan');
    assert.equal(meRes.body.data.catatanStatus, null);
  });

  it('AC-06-04 & AC-06-10: Staf melihat detail UMKM & mengekspor direktori ke Excel', async () => {
    await makeUser({
      email: 'staf-test-detail@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-test-detail@diskop-lebak.go.id',
      password: 'Password123',
    });

    const umkmUser = await makeUser({
      email: 'umkm-export@example.com',
      role: 'umkm',
      status: 'aktif',
    });

    const biz = await BusinessProfile.create({
      userId: umkmUser._id,
      namaUsaha: 'Usaha Export Lebak',
      kbli: 'C',
      kecamatan: 'Cibeber',
      alamat: 'Jl. Raya Cibeber KM 5',
      kategoriUtama: 'kriya_tenun',
      waUsaha: '081234567891',
      nib: '9876543210987',
    });

    const detailRes = await stafAgent.get(`${API}/umkm/${biz._id}`);

    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.namaUsaha, 'Usaha Export Lebak');
    assert.ok(Array.isArray(detailRes.body.data.documents));
    assert.ok(Array.isArray(detailRes.body.data.products));

    const exportRes = await stafAgent.get(`${API}/umkm/export`);

    assert.equal(exportRes.status, 200);
    assert.match(
      exportRes.headers['content-type'],
      /application\/vnd.openxmlformats-officedocument.spreadsheetml.sheet/,
    );
  });

  it('AC-06: Filter UMKM yang belum memperbarui status usaha lebih dari enam bulan', async () => {
    await makeUser({
      email: 'staf-filter-status@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    const loginRes = await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-filter-status@diskop-lebak.go.id',
      password: 'Password123',
    });

    assert.equal(loginRes.status, 200);

    const umkmLama = await makeUser({
      nama: 'Pemilik UMKM Lama',
      email: 'umkm-lama@example.com',
      role: 'umkm',
      status: 'aktif',
    });

    const umkmBaru = await makeUser({
      nama: 'Pemilik UMKM Baru',
      email: 'umkm-baru@example.com',
      role: 'umkm',
      status: 'aktif',
    });

    const tujuhBulanLalu = new Date();
    tujuhBulanLalu.setMonth(tujuhBulanLalu.getMonth() - 7);

    const hariIni = new Date();

    await BusinessProfile.create([
      {
        userId: umkmLama._id,
        namaUsaha: 'UMKM Belum Update Tujuh Bulan',
        kbli: 'C',
        kecamatan: 'Cibeber',
        alamat: 'Desa Cibeber',
        kategoriUtama: 'olahan_pangan',
        waUsaha: '081234567891',
        statusUsaha: 'aktif',
        statusUsahaUpdatedAt: tujuhBulanLalu,
      },
      {
        userId: umkmBaru._id,
        namaUsaha: 'UMKM Sudah Update Hari Ini',
        kbli: 'C',
        kecamatan: 'Sobang',
        alamat: 'Desa Sobang',
        kategoriUtama: 'olahan_pangan',
        waUsaha: '081234567892',
        statusUsaha: 'aktif',
        statusUsahaUpdatedAt: hariIni,
      },
    ]);

    const lamaRes = await stafAgent
      .get(`${API}/umkm?belumDiperbarui=true&limit=100`);

    assert.equal(lamaRes.status, 200);
    assert.equal(lamaRes.body.pagination.total, 1);
    assert.equal(
      lamaRes.body.data[0].namaUsaha,
      'UMKM Belum Update Tujuh Bulan',
    );

    const baruRes = await stafAgent
      .get(`${API}/umkm?belumDiperbarui=false&limit=100`);

    assert.equal(baruRes.status, 200);
    assert.equal(baruRes.body.pagination.total, 1);
    assert.equal(
      baruRes.body.data[0].namaUsaha,
      'UMKM Sudah Update Hari Ini',
    );
  });

  it('AC-06-06: Persetujuan akun berhasil meskipun dokumen NIB belum diunggah', async () => {
    await makeUser({
      email: 'staf-test-nib@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-test-nib@diskop-lebak.go.id',
      password: 'Password123',
    });

    const umkmUser = await makeUser({
      email: 'umkm-nonib@example.com',
      role: 'umkm',
      status: 'menunggu_persetujuan',
    });

    const biz = await BusinessProfile.create({
      userId: umkmUser._id,
      namaUsaha: 'Usaha Tanpa NIB',
      kbli: 'C',
      kecamatan: 'Bayah',
      alamat: 'Jl. Pantai Bayah No. 1',
      kategoriUtama: 'olahan_pangan',
      waUsaha: '081234567892',
    });

    const res = await stafAgent
      .patch(`${API}/umkm/${biz._id}/persetujuan`)
      .send({
        keputusan: 'setuju',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const updatedUser = await User.findById(umkmUser._id);
    assert.equal(updatedUser.status, 'aktif');

    const updatedBiz = await BusinessProfile.findById(biz._id);
    assert.equal(updatedBiz.nib, undefined);
  });

  it('AC-06-02: filter status akun memengaruhi total & paginasi (bukan hanya halaman aktif)', async () => {
    await makeUser({
      email: 'staf-filter@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-filter@diskop-lebak.go.id',
      password: 'Password123',
    });

    for (let i = 0; i < 3; i += 1) {
      const u = await makeUser({
        email: `filter-${i}@example.com`,
        role: 'umkm',
        status: i === 0 ? 'ditolak' : 'aktif',
      });

      await BusinessProfile.create({
        userId: u._id,
        namaUsaha: `Usaha Filter ${i}`,
        kbli: 'C',
        kecamatan: 'Rangkasbitung',
        alamat: 'Jl. Filter Rangkasbitung No. 1',
        kategoriUtama: 'olahan_pangan',
        waUsaha: '081234567890',
        nib: `55500000000${i}0`.slice(0, 13),
      });
    }

    const res = await stafAgent.get(`${API}/umkm?statusAkun=ditolak&limit=1`);

    assert.equal(res.status, 200);
    assert.equal(res.body.pagination.total, 1);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].user.status, 'ditolak');
  });

  it('AC-06-09: pendaftaran manual menolak data tidak valid (422) dan duplikat (409)', async () => {
    await makeUser({
      email: 'staf-valid@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-valid@diskop-lebak.go.id',
      password: 'Password123',
    });

    const bad = await stafAgent.post(`${API}/umkm/manual`).send({
      nama: 'Al',
      email: 'bukan-email',
      nib: '123',
    });

    assert.equal(bad.status, 422);
    assert.ok(bad.body.error.fields.email);
    assert.ok(bad.body.error.fields.nib);

    const data = {
      nama: 'Bu Entin Cibeber',
      email: 'entin.cibeber@example.com',
      noHp: '081377788899',
      namaUsaha: 'Keripik Entin',
      kecamatan: 'Cibeber',
      kategoriUtama: 'olahan_pangan',
      kbli: 'C',
      subKomoditas: 'Keripik, Dodol',
      nib: '9990001112223',
      alamat: 'Kp. Cibeber Girang RT 01',
    };

    const ok1 = await stafAgent.post(`${API}/umkm/manual`).send(data);

    assert.equal(ok1.status, 201);

    const dup = await stafAgent.post(`${API}/umkm/manual`).send(data);

    assert.equal(dup.status, 409);
    assert.ok(dup.body.error.fields.email);
  });

  it('AC-06-04/06: ID tidak valid -> 422 dan penolakan akun wajib beralasan', async () => {
    await makeUser({
      email: 'staf-param@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-param@diskop-lebak.go.id',
      password: 'Password123',
    });

    const badId = await stafAgent.get(`${API}/umkm/bukan-objectid`);

    assert.equal(badId.status, 422);

    const noReason = await stafAgent
      .patch(`${API}/umkm/507f1f77bcf86cd799439011/persetujuan`)
      .send({ keputusan: 'tolak' });

    assert.equal(noReason.status, 422);
    assert.ok(noReason.body.error.fields.catatan);
  });

  it('Validasi dasar: HP angka 10-13 digit, nama tanpa angka, kebijakan kata sandi lengkap', async () => {
    await makeUser({
      email: 'staf-dasar@diskop-lebak.go.id',
      role: 'staf',
      status: 'aktif',
    });

    const stafAgent = request.agent(app);

    await stafAgent.post(`${API}/auth/login`).send({
      identifier: 'staf-dasar@diskop-lebak.go.id',
      password: 'Password123',
    });

    const base = {
      nama: 'Bu Eni Warunggunung',
      email: 'eni.warung@example.com',
      namaUsaha: 'Dodol Eni',
      kecamatan: 'Warunggunung',
      kategoriUtama: 'olahan_pangan',
      kbli: 'C',
      subKomoditas: 'Dodol',
      nib: '1231231231231',
      alamat: 'Kp. Warung Gunung RT 02',
    };

    const cek = (over) => stafAgent.post(`${API}/umkm/manual`).send({
      ...base,
      noHp: '081234567890',
      ...over,
    });

    for (const [hp, pesan] of [
      ['08123abc4567', 'angka'],
      ['0812345', 'minimal 10'],
      ['08123456789012345', 'maksimal 13'],
      ['0212345678901', 'diawali 08'],
    ]) {
      const r = await cek({ noHp: hp });
      assert.equal(r.status, 422, `HP ${hp}`);
      assert.match(r.body.error.fields.noHp, new RegExp(pesan), `pesan HP ${hp}`);
    }

    const namaAngka = await cek({ nama: 'Eni 123' });

    assert.equal(namaAngka.status, 422);
    assert.ok(namaAngka.body.error.fields.nama);

    const ok = await cek({ noHp: '+62 812-3456-7891' });

    assert.equal(ok.status, 201);
  });

  it('Kebijakan kata sandi baru: huruf besar, kecil, angka, simbol, 8-64, tanpa spasi', async () => {
    const lemah = [
      ['Pendek1!', null],
      ['password123!', 'huruf besar'],
      ['PASSWORD123!', 'huruf kecil'],
      ['Password!!!', 'angka'],
      ['Password123', 'simbol'],
      ['Pass word1!', 'spasi'],
      [`Aa1!${'x'.repeat(65)}`, 'maksimal 64'],
      ['Aa1!', 'minimal 8'],
    ];

    for (const [pw, pesan] of lemah) {
      const res = await request(app)
        .post(`${API}/auth/reset-password`)
        .send({ token: 'x'.repeat(20), password: pw });

      if (pesan === null) {
        assert.equal(res.body.error.fields.password, undefined, pw);
      } else {
        assert.match(res.body.error.fields.password, new RegExp(pesan), pw);
      }
    }
  });
});
