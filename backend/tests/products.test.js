// ============================================================================
// [PBI-03] Test Kelola Produk: validasi whitelist, unggah & kompresi foto (< 300 KB),
//          aturan status (draf / menunggu / terkurasi), hapus draf.
// PIC: Fariz
// ============================================================================
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import sharp from 'sharp';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';

const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/models/User.js');
const { default: BusinessProfile } = await import('../src/models/BusinessProfile.js');
const { default: Product } = await import('../src/models/Product.js');
const { hashPassword } = await import('../src/modules/auth/service.js');
const { PRODUCTS_DIR } = await import('../src/middleware/upload.js');

const API = '/api/v1';
const app = createApp();
const PASSWORD = 'Password123!';
let mongod;
let cookie;
let business;
const createdIds = [];

const validProduct = (over = {}) => ({
  nama: 'Keripik Pisang Kepok Manis',
  subKomoditas: 'Keripik Pisang',
  satuan: 'pak',
  hargaAcuan: 15000,
  kapasitasBulanan: 300,
  deskripsi: 'Keripik pisang kepok asli Lebak, digoreng tanpa pengawet dan renyah.',
  ...over,
});

// Foto "berat" (noise acak, JPEG kualitas tinggi) supaya kompresi benar-benar diuji.
// Default 1800x1400: > 1200 px dan > 300 KB, tetapi masih di bawah batas input 5 MB.
async function heavyJpeg(width = 1800, height = 1400) {
  const raw = crypto.randomBytes(width * height * 3);
  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}
async function smallPng() {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: '#c0392b' } }).png().toBuffer();
}

async function createDraft(over) {
  const res = await request(app).post(`${API}/products`).set('Cookie', cookie).send(validProduct(over));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  createdIds.push(res.body.data._id);
  return res.body.data;
}

describe('PBI-03 Kelola Produk', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    const user = await User.create({
      nama: 'Hj. Entin',
      email: 'entin@example.com',
      noHp: '081377112233',
      passwordHash: await hashPassword(PASSWORD),
      role: 'umkm',
      status: 'aktif',
    });
    business = await BusinessProfile.create({
      userId: user._id,
      namaUsaha: 'Berkah Pangan',
      nib: '9120300451899',
      kecamatan: 'Sobang',
      alamat: 'Desa Sobang RT 01/RW 03',
      waUsaha: '081377112233',
      kategoriUtama: 'olahan_pangan',
    });
    const login = await request(app)
      .post(`${API}/auth/login`)
      .send({ identifier: 'entin@example.com', password: PASSWORD });
    cookie = login.headers['set-cookie'];
    assert.ok(cookie, 'login gagal');
  });

  after(async () => {
    for (const id of createdIds) fs.rmSync(path.join(PRODUCTS_DIR, String(id)), { recursive: true, force: true });
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('membuat draf, kategori dikunci ke kategori utama usaha (AC-03-03)', async () => {
    const p = await createDraft();
    assert.equal(p.statusKurasi, 'draf');
    assert.equal(p.kategori, 'olahan_pangan');
    assert.equal(p.subKomoditasSlug, 'keripik-pisang');
  });

  it('menolak field terlarang saat membuat produk (statusKurasi/grade/kategori)', async () => {
    for (const extra of [{ statusKurasi: 'terkurasi' }, { gradeKurasi: 'A' }, { kategori: 'kriya_tenun' }]) {
      const res = await request(app).post(`${API}/products`).set('Cookie', cookie).send(validProduct(extra));
      assert.equal(res.status, 422, JSON.stringify(extra));
    }
    assert.equal(await Product.countDocuments({ statusKurasi: 'terkurasi' }), 0);
  });

  it('menolak UMKM meloloskan produknya sendiri lewat PUT', async () => {
    const p = await createDraft();
    const res = await request(app)
      .put(`${API}/products/${p._id}`)
      .set('Cookie', cookie)
      .send({ statusKurasi: 'terkurasi', gradeKurasi: 'A' });
    assert.equal(res.status, 422);
    const fresh = await Product.findById(p._id);
    assert.equal(fresh.statusKurasi, 'draf');
  });

  it('validasi field sesuai PRD 8.6 (satuan, harga, deskripsi)', async () => {
    const res = await request(app)
      .post(`${API}/products`)
      .set('Cookie', cookie)
      .send(validProduct({ satuan: 'ton', hargaAcuan: 500, deskripsi: 'pendek' }));
    assert.equal(res.status, 422);
    assert.ok(res.body.error.fields.satuan);
    assert.ok(res.body.error.fields.hargaAcuan);
    assert.ok(res.body.error.fields.deskripsi);
  });

  it('ID tidak valid -> 422, bukan 500', async () => {
    const res = await request(app).get(`${API}/products/bukan-id`).set('Cookie', cookie);
    assert.equal(res.status, 422);
  });

  it('unggah foto: dikompresi ke WebP < 300 KB + thumbnail (AC-03-05)', async () => {
    const p = await createDraft();
    const res = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', await heavyJpeg(), { filename: 'besar.jpg', contentType: 'image/jpeg' })
      .attach('fotos', await smallPng(), { filename: 'kecil.png', contentType: 'image/png' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { fotos } = res.body.data;
    assert.equal(fotos.length, 2);
    assert.deepEqual(fotos.map((f) => f.urutan), [0, 1]);
    for (const f of fotos) {
      assert.ok(f.ukuran < 300 * 1024, `ukuran ${f.ukuran} harus < 300 KB`);
      assert.match(f.path, /^\/uploads\/products\/.+\.webp$/);
      const file = path.join(PRODUCTS_DIR, f.path.replace('/uploads/products/', ''));
      const thumb = path.join(PRODUCTS_DIR, f.thumb.replace('/uploads/products/', ''));
      assert.ok(fs.statSync(file).size < 300 * 1024);
      const meta = await sharp(file).metadata();
      assert.equal(meta.format, 'webp');
      assert.ok(meta.width <= 1200);
      assert.ok((await sharp(thumb).metadata()).width <= 400);
    }
  });

  it('foto bisa dibuka publik di /uploads, folder privat tidak', async () => {
    const p = await createDraft();
    const up = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', await smallPng(), { filename: 'a.png', contentType: 'image/png' });
    const { path: fotoPath, thumb } = up.body.data.fotos[0];

    const res = await request(app).get(fotoPath);
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /image\/webp/);
    assert.equal(res.headers['cross-origin-resource-policy'], 'cross-origin');
    assert.equal((await request(app).get(thumb)).status, 200);

    assert.equal((await request(app).get('/uploads/private/docs/x.pdf')).status, 404);
    assert.notEqual((await request(app).get('/uploads/products/../../private/docs/x.pdf')).status, 200);
  });

  it('foto di atas 5 MB ditolak (AC-03-04)', async () => {
    const p = await createDraft();
    const big = await heavyJpeg(3000, 2000);
    assert.ok(big.length > 5 * 1024 * 1024, 'foto contoh harus > 5 MB');
    const res = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', big, { filename: 'raksasa.jpg', contentType: 'image/jpeg' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'FILE_TOO_LARGE');
  });

  it('foto ke-6 ditolak (AC-03-04)', async () => {
    const p = await createDraft();
    const png = await smallPng();
    let req = request(app).post(`${API}/products/${p._id}/foto`).set('Cookie', cookie);
    for (let i = 0; i < 5; i++) req = req.attach('fotos', png, { filename: `f${i}.png`, contentType: 'image/png' });
    assert.equal((await req).status, 201);

    const res = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', png, { filename: 'f6.png', contentType: 'image/png' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'TOO_MANY_PHOTOS');
  });

  it('file palsu (teks mengaku image/png) ditolak', async () => {
    const p = await createDraft();
    const res = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', Buffer.from('ini bukan gambar'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'INVALID_FILE_TYPE');
  });

  it('hapus foto lalu urutan dirapikan ulang', async () => {
    const p = await createDraft();
    const png = await smallPng();
    const up = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', png, { filename: 'a.png', contentType: 'image/png' })
      .attach('fotos', png, { filename: 'b.png', contentType: 'image/png' })
      .attach('fotos', png, { filename: 'c.png', contentType: 'image/png' });
    const removedPath = up.body.data.fotos[0].path;

    const res = await request(app).delete(`${API}/products/${p._id}/foto/0`).set('Cookie', cookie);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.fotos.map((f) => f.urutan), [0, 1]);
    assert.ok(!fs.existsSync(path.join(PRODUCTS_DIR, removedPath.replace('/uploads/products/', ''))));
  });

  it('ajukan kurasi tanpa foto ditolak (AC-03-08)', async () => {
    const p = await createDraft();
    const res = await request(app).post(`${API}/products/${p._id}/ajukan-kurasi`).set('Cookie', cookie);
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'FOTO_REQUIRED');
  });

  it('produk menunggu verifikasi terkunci (AC-03-09)', async () => {
    const p = await createDraft();
    await Product.updateOne({ _id: p._id }, { statusKurasi: 'menunggu_verifikasi' });
    const put = await request(app).put(`${API}/products/${p._id}`).set('Cookie', cookie).send({ hargaAcuan: 20000 });
    assert.equal(put.status, 409);
    const foto = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', await smallPng(), { filename: 'a.png', contentType: 'image/png' });
    assert.equal(foto.status, 409);
  });

  it('produk terkurasi hanya boleh ubah harga/kapasitas/deskripsi (AC-03-11)', async () => {
    const p = await createDraft();
    await Product.updateOne({ _id: p._id }, { statusKurasi: 'terkurasi', gradeKurasi: 'A' });
    const okRes = await request(app).put(`${API}/products/${p._id}`).set('Cookie', cookie).send({ hargaAcuan: 17000 });
    assert.equal(okRes.status, 200);
    const nama = await request(app).put(`${API}/products/${p._id}`).set('Cookie', cookie).send({ nama: 'Nama Baru Produk' });
    assert.equal(nama.status, 409);
    const foto = await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', await smallPng(), { filename: 'a.png', contentType: 'image/png' });
    assert.equal(foto.status, 409);
  });

  it('hapus draf menghapus folder fotonya; non-draf ditolak (AC-03-12)', async () => {
    const p = await createDraft();
    await request(app)
      .post(`${API}/products/${p._id}/foto`)
      .set('Cookie', cookie)
      .attach('fotos', await smallPng(), { filename: 'a.png', contentType: 'image/png' });
    assert.ok(fs.existsSync(path.join(PRODUCTS_DIR, String(p._id))));
    const del = await request(app).delete(`${API}/products/${p._id}`).set('Cookie', cookie);
    assert.equal(del.status, 200);
    assert.ok(!fs.existsSync(path.join(PRODUCTS_DIR, String(p._id))));

    const q = await createDraft();
    await Product.updateOne({ _id: q._id }, { statusKurasi: 'terkurasi' });
    const del2 = await request(app).delete(`${API}/products/${q._id}`).set('Cookie', cookie);
    assert.equal(del2.status, 409);
  });
});
