// ============================================================================
// [PBI-14] Model SintesaRequest (backend/src/models/SintesaRequest.js)
// Digitalisasi & Percepatan SOP Layanan Rumah Kemasan SINTESA Dinkop UKM Lebak
// Memangkas 7 tahap fisik manual menjadi 4 tahap digital terintegrasi:
//   1. diajukan          -> Pengajuan & Brief Digital (tanpa antre Front Office)
//   2. desain_dikerjakan -> Proses Desain & Proofing Digital (ACC daring oleh UMKM)
//   3. produksi_qc       -> Cetak, Produksi Packaging & Quality Control Manajer
//   4. siap_diambil      -> Lolos QC, Siap Diambil di Front Office (1x datang fisik)
//   5. selesai           -> Produk Kemasan Diserahkan ke UMKM
//   (dijadwalkan tetap didukung bila UMKM memilih sesi konsultasi tatap muka)
// ============================================================================

import mongoose from 'mongoose';

const fotoKemasanSubSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    ukuran: { type: Number },
  },
  { _id: false },
);

const sintesaTimelineSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    oleh: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, required: true },
    catatan: { type: String },
  },
  { _id: false },
);

const sintesaRequestSchema = new mongoose.Schema(
  {
    kode: {
      type: String,
      unique: true,
      trim: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusinessProfile',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    tahun: {
      type: Number,
      required: true,
      index: true,
    },
    jenisFasilitasi: {
      type: String,
      enum: ['desain_kemasan', 'desain_label', 'keduanya'],
      required: true,
    },
    metodeKonsultasi: {
      type: String,
      enum: ['daring', 'tatap_muka'],
      default: 'daring',
    },
    spesifikasiKemasan: {
      jenisBahan: { type: String, trim: true, default: 'Standing Pouch Aluminium / Ziplock' },
      ukuranKemasan: { type: String, trim: true, default: '250g (14x22 cm)' },
      jumlahCetak: { type: Number, min: 50, max: 5000, default: 500 },
    },
    kondisiKemasan: {
      type: String,
      required: true,
      trim: true,
    },
    targetPasar: {
      type: String,
      required: true,
      trim: true,
    },
    fotoKemasan: [fotoKemasanSubSchema],
    usulanJadwal: {
      type: Date,
    },
    jadwalFinal: {
      type: Date,
    },
    desainerNama: {
      type: String,
      trim: true,
    },
    tautanDesain: {
      type: String,
      trim: true,
    },
    catatanDesainer: {
      type: String,
      trim: true,
    },
    accDesainAt: {
      type: Date,
    },
    produksiInfo: {
      operatorCetak: { type: String, trim: true },
      operatorPackaging: { type: String, trim: true },
      qcManajerNama: { type: String, trim: true },
      qcPassedAt: { type: Date },
      catatanQc: { type: String, trim: true },
      estimasiSelesai: { type: Date },
      diserahkanOleh: { type: String, trim: true },
      diserahkanAt: { type: Date },
    },
    status: {
      type: String,
      default: 'diajukan',
      index: true,
      enum: [
        'diajukan',
        'dijadwalkan',
        'desain_dikerjakan',
        'produksi_qc',
        'siap_diambil',
        'selesai',
        'ditolak',
        'dibatalkan',
      ],
    },
    alasanTolak: {
      type: String,
      trim: true,
    },
    catatanHasil: {
      type: String,
      trim: true,
    },
    timeline: [sintesaTimelineSchema],
  },
  { timestamps: true },
);

export const SintesaRequest =
  mongoose.models.SintesaRequest || mongoose.model('SintesaRequest', sintesaRequestSchema);
export default SintesaRequest;
