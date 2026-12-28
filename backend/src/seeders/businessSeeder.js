import BusinessProfile from '../models/BusinessProfile.js';

const BUSINESSES = [
  {
    email: 'ambu.kanekes@example.com',
    namaUsaha: 'Sanggar Tenun Ambu Kanekes',
    kecamatan: 'Leuwidamar',
    nib: '9120300451829',
    kbli: 'C',
    kategoriUtama: 'kriya_tenun',
    subKomoditas: ['Tenun Suat Songket', 'Tas Koja Baduy'],
    alamat: 'Kampung Kadu Ketug RT 02/RW 01, Desa Kanekes',
    tahunMulai: 2018,
    waUsaha: '081298441920',
  },
  {
    email: 'aren.jaya@example.com',
    namaUsaha: 'KUB Aren Jaya Sobang',
    kecamatan: 'Sobang',
    nib: '9120300451830',
    kbli: 'C',
    kategoriUtama: 'olahan_pangan',
    subKomoditas: ['Gula Aren Semut', 'Sirup Nira Aren'],
    alamat: 'Desa Sobang RT 01/RW 03, Kec. Sobang',
    tahunMulai: 2015,
    waUsaha: '081377112233',
  },
  {
    email: 'kopi.hariang@example.com',
    namaUsaha: 'Poktan Barokah Kopi Lebak',
    kecamatan: 'Sobang',
    nib: '9120300451832',
    kbli: 'C',
    kategoriUtama: 'olahan_pangan',
    subKomoditas: ['Kopi Robusta', 'Gula Aren Cetak'],
    alamat: 'Kampung Hariang RT 04/RW 02, Kec. Sobang',
    tahunMulai: 2019,
    waUsaha: '081288990011',
  },
  {
    email: 'salepisan.cibadak@example.com',
    namaUsaha: 'UMKM Barokah Salepisan',
    kecamatan: 'Cibadak',
    nib: '9120300451833',
    kbli: 'C',
    kategoriUtama: 'olahan_pangan',
    subKomoditas: ['Sale Pisang'],
    alamat: 'Jl. Raya Leuwidamar KM 4, Kec. Cibadak',
    tahunMulai: 2020,
    waUsaha: '081366554433',
  },
  {
    email: 'berkah.pangan@example.com',
    namaUsaha: 'UMKM Berkah Pangan',
    kecamatan: 'Rangkasbitung',
    nib: '9120300451831',
    kbli: 'C',
    kategoriUtama: 'olahan_pangan',
    subKomoditas: ['Keripik Pisang'],
    alamat: 'Jl. Multatuli No. 12, Kec. Rangkasbitung',
    tahunMulai: 2021,
    waUsaha: '081355667788',
  },
];

export async function seedBusinesses(usersByEmail) {
  await BusinessProfile.deleteMany({
    nib: { $in: BUSINESSES.map((business) => business.nib) },
  });

  const docs = BUSINESSES.map(({ email, ...rest }) => ({
    ...rest,
    userId: usersByEmail[email]._id,
    pernyataanBenarAt: new Date(),
  }));

  const created = await BusinessProfile.insertMany(docs);

  console.log(`  profil usaha: ${created.length} dibuat`);

  return created;
}
