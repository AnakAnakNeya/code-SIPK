import assert from 'node:assert/strict';
import { after, before, beforeEach, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { BusinessProfile } from '../src/models/BusinessProfile.js';
import { LegalDocument } from '../src/models/LegalDocument.js';
import { hashPassword } from '../src/modules/auth/service.js';

let mongo;
let app;
let tempDir;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    BusinessProfile.deleteMany({}),
    LegalDocument.deleteMany({}),
  ]);
});

after(async () => {
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  await mongoose.disconnect();
  await mongo.stop();
});

it('membatasi akses file dokumen legalitas hanya untuk pemilik atau petugas dinas', async () => {
  const passwordHash = await hashPassword('Password123!');

  async function buatUmkm(nama, email, noHp, namaUsaha, nib) {
    const user = await User.create({
      nama,
      email,
      noHp,
      passwordHash,
      role: 'umkm',
      status: 'aktif',
    });

    const business = await BusinessProfile.create({
      userId: user._id,
      namaUsaha,
      kbli: 'C',
      kecamatan: 'Leuwidamar',
      alamat: 'Kabupaten Lebak',
      tahunMulai: 2020,
      waUsaha: noHp,
      nib,
      kategoriUtama: 'kriya_tenun',
    });

    return { user, business };
  }

  const a = await buatUmkm(
    'Pemilik A',
    'pemilik-a@example.com',
    '081234560001',
    'Usaha A',
    '9120300459991',
  );

  await buatUmkm(
    'Pemilik B',
    'pemilik-b@example.com',
    '081234560002',
    'Usaha B',
    '9120300459992',
  );

  const login = async (email) => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'Password123!' });

    assert.equal(response.status, 200, `Login gagal untuk ${email}`);
    return response.headers['set-cookie'];
  };

  const cookieA = await login('pemilik-a@example.com');
  const cookieB = await login('pemilik-b@example.com');

  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sipk-doc-test-'));
  const filePath = path.join(tempDir, 'dokumen-dummy.pdf');
  fs.writeFileSync(filePath, '%PDF-1.4 dokumen dummy untuk pengujian');

  const document = await LegalDocument.create({
    businessId: a.business._id,
    jenis: 'nib',
    nomor: '9120300459991',
    statusVerifikasi: 'valid',
    file: {
      path: filePath,
      namaAsli: 'dokumen-dummy.pdf',
      mime: 'application/pdf',
      ukuran: fs.statSync(filePath).size,
    },
  });

  const url = `/api/v1/documents/${document._id}/file`;

  const ownerResponse = await request(app)
    .get(url)
    .set('Cookie', cookieA);

  assert.equal(ownerResponse.status, 200);
  assert.match(ownerResponse.headers['content-type'], /application\/pdf/);

  const otherUmkmResponse = await request(app)
    .get(url)
    .set('Cookie', cookieB);

  assert.equal(otherUmkmResponse.status, 403);

  const guestResponse = await request(app).get(url);
  assert.equal(guestResponse.status, 401);
});
