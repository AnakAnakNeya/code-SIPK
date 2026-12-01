import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungGrade } from '../src/modules/kurasi/grade.js';
import {
  butirWajib, butirTidakBerlaku, checksAwal, bolehSetuju, butirBelumValid,
  butirBermasalah, gradeBolehDipilih, ratakanChecks, TAHAP_BUTIR,
} from '../src/modules/kurasi/rules.js';

const semuaValid = (keys) => Object.fromEntries(keys.map((k) => [k, { status: 'valid' }]));

test('kriya: dasar valid tanpa hak merek = B, dengan hak merek = A', () => {
  const base = { profil: 'valid', nib: 'valid', kemasan_label: 'valid' };
  assert.equal(hitungGrade({ kategori: 'kriya_tenun', checks: base }), 'B');
  assert.equal(hitungGrade({ kategori: 'kriya_tenun', checks: { ...base, hak_merek: 'valid' } }), 'A');
});

test('kriya: butir dasar belum valid = tidak layak (null)', () => {
  assert.equal(hitungGrade({ kategori: 'kriya_tenun', checks: { profil: 'valid', nib: 'valid', kemasan_label: 'perlu_revisi' } }), null);
});

test('pangan: butuh spp_irt valid; halal + uji simpan >= 12 bulan = A', () => {
  const base = { profil: 'valid', nib: 'valid', kemasan_label: 'valid', spp_irt: 'valid' };
  assert.equal(hitungGrade({ kategori: 'olahan_pangan', checks: { ...base, halal: 'valid', uji_umur_simpan: 'valid' }, masaSimpanBulan: 12 }), 'A');
  assert.equal(hitungGrade({ kategori: 'olahan_pangan', checks: { ...base, halal: 'valid', uji_umur_simpan: 'valid' }, masaSimpanBulan: 11 }), 'B');
  assert.equal(hitungGrade({ kategori: 'olahan_pangan', checks: { ...base, halal: 'valid' }, masaSimpanBulan: 24 }), 'B');
  assert.equal(hitungGrade({ kategori: 'olahan_pangan', checks: { profil: 'valid', nib: 'valid', kemasan_label: 'valid' } }), null);
});

test('butir wajib dan tidak berlaku per kategori', () => {
  assert.deepEqual(butirWajib('kriya_tenun'), ['profil', 'nib', 'kemasan_label']);
  assert.equal(butirWajib('olahan_pangan').length, 6);
  assert.deepEqual(butirTidakBerlaku('kriya_tenun'), ['spp_irt', 'halal', 'uji_umur_simpan']);
  assert.deepEqual(butirTidakBerlaku('olahan_pangan'), ['hak_merek']);
});

test('checksAwal menandai na otomatis (AC-04-09)', () => {
  const k = checksAwal('kriya_tenun');
  assert.equal(k.spp_irt.status, 'na');
  assert.equal(k.halal.status, 'na');
  assert.equal(k.nib.status, 'belum');
  assert.equal(checksAwal('olahan_pangan').hak_merek.status, 'na');
});

test('bolehSetuju: semua wajib valid atau na (AC-04-10)', () => {
  const kriya = { ...checksAwal('kriya_tenun'), ...semuaValid(['profil', 'nib', 'kemasan_label']) };
  assert.equal(bolehSetuju('kriya_tenun', kriya), true);
  kriya.nib = { status: 'perlu_revisi' };
  assert.equal(bolehSetuju('kriya_tenun', kriya), false);
  assert.deepEqual(butirBelumValid('kriya_tenun', kriya), ['nib']);
});

test('bolehSetuju pangan menolak jika satu butir wajib belum valid', () => {
  const p = { ...checksAwal('olahan_pangan'), ...semuaValid(['profil', 'nib', 'spp_irt', 'halal', 'kemasan_label']) };
  assert.equal(bolehSetuju('olahan_pangan', p), false); // uji_umur_simpan masih belum
});

test('butirBermasalah mengambil perlu_revisi dan tidak_valid', () => {
  const c = { ...checksAwal('olahan_pangan'), nib: { status: 'perlu_revisi' }, halal: { status: 'tidak_valid' }, profil: { status: 'valid' } };
  assert.deepEqual(butirBermasalah(c).sort(), ['halal', 'nib']);
});

test('grade boleh diturunkan, tidak boleh dinaikkan (AC-04-14)', () => {
  assert.equal(gradeBolehDipilih('A', 'B'), true);
  assert.equal(gradeBolehDipilih('A', 'A'), true);
  assert.equal(gradeBolehDipilih('B', 'A'), false);
  assert.equal(gradeBolehDipilih('A', undefined), true);
  assert.equal(gradeBolehDipilih(null, 'B'), false);
});

test('ratakanChecks dan pembagian tahap', () => {
  assert.equal(ratakanChecks({ nib: { status: 'valid' } }).nib, 'valid');
  assert.equal(ratakanChecks({}).profil, 'belum');
  assert.deepEqual(TAHAP_BUTIR[1], ['profil']);
});
