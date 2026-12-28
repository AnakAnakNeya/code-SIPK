import DINKOP_UMKM_CENSUS from './dinkopCensusData.js';

export const SEKTOR_KBLI = DINKOP_UMKM_CENSUS.sektorKbli.map(
  ({ kode, nama }) => ({
    kode,
    nama,
  }),
);

export const KODE_SEKTOR_KBLI = SEKTOR_KBLI.map(({ kode }) => kode);

export const STATUS_USAHA = {
  AKTIF: 'aktif',
  TIDAK_AKTIF: 'tidak_aktif',
};