// ============================================================================
// [PBI-04] Perhitungan grade kurasi (fungsi murni, PRD Sprint 1 Seksi 9.3)
// `checks` berbentuk peta datar { kunciButir: 'valid' | 'perlu_revisi' | ... }
// Kriteria grade masih usulan dan perlu dikonfirmasi ke dinas (K-05).
// ============================================================================
export function hitungGrade({ kategori, checks, masaSimpanBulan }) {
  const ok = (k) => checks?.[k] === 'valid';
  const dasar = ok('profil') && ok('nib') && ok('kemasan_label');

  if (kategori === 'kriya_tenun') {
    if (!dasar) return null; // belum layak
    return ok('hak_merek') ? 'A' : 'B';
  }

  // olahan_pangan
  if (!(dasar && ok('spp_irt'))) return null;
  const siapRitel = ok('halal') && ok('uji_umur_simpan') && Number(masaSimpanBulan) >= 12;
  return siapRitel ? 'A' : 'B';
}

export default hitungGrade;
