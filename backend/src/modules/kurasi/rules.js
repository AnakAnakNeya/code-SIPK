// ============================================================================
// [PBI-04] Aturan murni kurasi: butir pemeriksaan, tahap, dan syarat persetujuan.
// Tidak menyentuh database supaya mudah diuji.
// ============================================================================

export const KUNCI_BUTIR = [
  'profil',
  'nib',
  'spp_irt',
  'halal',
  'uji_umur_simpan',
  'kemasan_label',
  'hak_merek',
];

export const LABEL_BUTIR = {
  profil: 'Profil usaha',
  nib: 'NIB',
  spp_irt: 'SPP-IRT',
  halal: 'Sertifikat Halal',
  uji_umur_simpan: 'Uji umur simpan',
  kemasan_label: 'Kemasan dan label',
  hak_merek: 'Hak merek',
};

// Tahap 1..3 diperiksa staf, tahap 4 adalah keputusan.
export const TAHAP_BUTIR = {
  1: ['profil'],
  2: ['nib', 'spp_irt', 'halal', 'hak_merek'],
  3: ['uji_umur_simpan', 'kemasan_label'],
};

// Butir yang berasal dari dokumen legalitas (PBI-02).
export const BUTIR_DOKUMEN = ['nib', 'spp_irt', 'halal', 'uji_umur_simpan', 'hak_merek'];

export function butirWajib(kategori) {
  return kategori === 'kriya_tenun'
    ? ['profil', 'nib', 'kemasan_label']
    : ['profil', 'nib', 'spp_irt', 'halal', 'uji_umur_simpan', 'kemasan_label'];
}

// AC-04-09: butir yang tidak berlaku ditandai `na` otomatis.
export function butirTidakBerlaku(kategori) {
  return kategori === 'kriya_tenun'
    ? ['spp_irt', 'halal', 'uji_umur_simpan']
    : ['hak_merek'];
}

export function checksAwal(kategori) {
  const na = new Set(butirTidakBerlaku(kategori));
  return Object.fromEntries(
    KUNCI_BUTIR.map((k) => [k, { status: na.has(k) ? 'na' : 'belum' }]),
  );
}

// { profil: { status, catatan } } -> { profil: 'valid' }
export function ratakanChecks(checks = {}) {
  return Object.fromEntries(KUNCI_BUTIR.map((k) => [k, checks[k]?.status ?? 'belum']));
}

// AC-04-10: setuju hanya jika semua butir wajib berstatus valid (atau na).
export function bolehSetuju(kategori, checks) {
  const flat = ratakanChecks(checks);
  return butirWajib(kategori).every((k) => flat[k] === 'valid' || flat[k] === 'na');
}

export function butirBelumValid(kategori, checks) {
  const flat = ratakanChecks(checks);
  return butirWajib(kategori).filter((k) => !(flat[k] === 'valid' || flat[k] === 'na'));
}

// Butir yang harus diperbaiki UMKM.
export function butirBermasalah(checks) {
  const flat = ratakanChecks(checks);
  return KUNCI_BUTIR.filter((k) => flat[k] === 'perlu_revisi' || flat[k] === 'tidak_valid');
}

// AC-04-14: kabid boleh menurunkan grade (A ke B), tidak boleh menaikkan.
const PERINGKAT = { A: 2, B: 1 };
export function gradeBolehDipilih(gradeSistem, gradePilihan) {
  if (!gradeSistem) return false;
  if (!gradePilihan) return true;
  return PERINGKAT[gradePilihan] !== undefined && PERINGKAT[gradePilihan] <= PERINGKAT[gradeSistem];
}
