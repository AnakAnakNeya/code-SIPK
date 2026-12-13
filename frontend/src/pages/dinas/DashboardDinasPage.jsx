// ============================================================================
// Halaman Dasbor Analitik Dinas (frontend/src/pages/dinas/DashboardDinasPage.jsx)
// Terhubung real-time dengan /api/v1/dashboard/dinas + Basis Data Makro Sensus Dinkop (141.436 UMKM)
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Calendar,
  ArrowRight,
  CheckCircle2,
  UserPlus,
  FileText,
  Database,
  ShieldAlert,
  Users,
  Smartphone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { Badge } from '../../components/ui/Badge.jsx';

const fmtNum = (n) => Number(n || 0).toLocaleString('id-ID');

export function DashboardDinasPage() {
  const { user } = useAuth();
  const isKabid = user?.role === 'kabid';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [showAllKbli, setShowAllKbli] = useState(false);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const res = await api.get('/dashboard/dinas');
      setData(res.data);
    } catch (err) {
      console.warn('Gagal memuat dasbor dinas:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      setExporting(true);
      const res = await api.get('/dashboard/dinas/export', { responseType: 'blob' });
      const blob = res instanceof Blob ? res : new Blob([res]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Rekapitulasi_Dasbor_Dinas_Lebak_${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Gagal mengunduh rekapitulasi dasbor.');
    } finally {
      setExporting(false);
    }
  };

  const kpi = data?.kpi || {
    umkmTerdaftar: 0,
    produkLolosKurasi: 0,
    rfqTerpenuhi: 0,
    antreanSintesa: 0,
  };
  const kpiMeta = data?.kpiMeta || {
    akunMenunggu: 0,
    totalProduk: 0,
    persenLolos: 0,
    rfqTerbukaCount: 0,
    sisaKuotaSintesa: 100,
  };
  const antreanInfo = data?.antreanHariIni || {};
  const antreanVerifikasi = data?.antreanVerifikasi || [];
  const sebaranKecamatan = (data?.sebaranKecamatan || []).slice(0, 6);
  const agendaEvent = data?.agendaEvent || [];
  const sensus = data?.sensusDinkop;
  const renstra = sensus?.renstra2025_2029;
  const instansi = sensus?.instansi;
  const kbliList = sensus?.sektorKbli || [];
  const displayedKbli = showAllKbli ? kbliList : kbliList.slice(0, 6);
  const maxKbliCount = Math.max(1, ...(kbliList.map((k) => k.jumlah) || [1]));

  return (
    <div className="space-y-6">
      {/* Header Dasbor */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 tracking-tight">
            Dasbor Analitik Pembinaan & Pengawasan
          </h1>
          <p className="text-[13px] text-slate-500 mt-1">
            Monitoring operasional kurasi komoditas unggulan, Rumah Kemasan SINTESA, dan basis data
            makro UMKM Kabupaten Lebak.
          </p>
        </div>

        <button
          onClick={handleExport}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition self-start shrink-0 shadow-xs cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Menyiapkan Excel...' : 'Unduh Rekapitulasi & Sensus (.xlsx)'}</span>
        </button>
      </div>

      {/* Notifikasi Antrean Lintas Modul (Akun Baru & RFQ Mitra) */}
      {(antreanInfo.akunMenunggu > 0 || antreanInfo.rfqMenungguVerifikasi > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {antreanInfo.akunMenunggu > 0 && (
            <Link
              to="/dinas/umkm?status=menunggu_persetujuan"
              className="flex items-center justify-between p-3.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100/70 transition"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-amber-950">
                    {antreanInfo.akunMenunggu} Pendaftaran Akun UMKM Baru Menunggu Persetujuan
                  </p>
                  <p className="text-amber-800 text-[11px]">
                    Periksa salinan NIB OSS-RBA dan aktifkan akun di Direktori UMKM
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-amber-800 shrink-0" />
            </Link>
          )}

          {antreanInfo.rfqMenungguVerifikasi > 0 && (
            <Link
              to="/dinas/rfq"
              className="flex items-center justify-between p-3.5 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100/70 transition"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <p className="font-bold text-blue-950">
                    {antreanInfo.rfqMenungguVerifikasi} Permintaan Pesanan (RFQ) Mitra Menunggu
                    Verifikasi
                  </p>
                  <p className="text-blue-800 text-[11px]">
                    Tinjau kewajaran harga acuan dan sebarkan ke pelaku UMKM terkurasi
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-blue-800 shrink-0" />
            </Link>
          )}
        </div>
      )}

      {/* 4 Kartu KPI Operasional Portal SIPK-Lebak */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/dinas/umkm"
          className="bg-navy-900 hover:bg-navy-800 text-white rounded-xl p-5 shadow-xs flex flex-col justify-between transition"
        >
          <p className="text-xs font-medium text-slate-300">UMKM Binaan Terverifikasi (Portal)</p>
          <div className="my-2">
            <p className="text-3xl font-extrabold text-white">
              {loading ? '...' : kpi.umkmTerdaftar}
            </p>
          </div>
          <p className="text-[11px] text-amber-300 font-medium">
            {kpiMeta.akunMenunggu > 0
              ? `${kpiMeta.akunMenunggu} pendaftaran menunggu verifikasi`
              : 'Seluruh pendaftaran terverifikasi'}
          </p>
        </Link>

        <Link
          to="/katalog"
          className="bg-white hover:border-navy-900 rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between transition"
        >
          <p className="text-xs font-semibold text-slate-600">Produk Lolos Kurasi</p>
          <div className="my-2">
            <p className="text-3xl font-extrabold text-navy-900">
              {loading ? '...' : kpi.produkLolosKurasi}
            </p>
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold">
            {kpiMeta.persenLolos}% dari {kpiMeta.totalProduk} total produk terdaftar
          </p>
        </Link>

        <Link
          to="/dinas/rfq"
          className="bg-white hover:border-navy-900 rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between transition"
        >
          <p className="text-xs font-semibold text-slate-600">RFQ Terpenuhi (PO Terbit)</p>
          <div className="my-2">
            <p className="text-3xl font-extrabold text-navy-900">
              {loading ? '...' : kpi.rfqTerpenuhi}
            </p>
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold">
            {kpiMeta.rfqTerbukaCount} RFQ sedang terbuka untuk agregasi
          </p>
        </Link>

        <Link
          to="/dinas/sintesa"
          className="bg-white hover:border-navy-900 rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between transition"
        >
          <p className="text-xs font-semibold text-slate-600">Pesanan Aktif Kemasan SINTESA</p>
          <div className="my-2">
            <p className="text-3xl font-extrabold text-navy-900">
              {loading ? '...' : kpi.antreanSintesa}
            </p>
          </div>
          <p className="text-[11px] text-amber-600 font-semibold">
            Sisa {kpiMeta.sisaKuotaSintesa} paket subsidi cetak tahun ini
          </p>
        </Link>
      </div>

      {/* Tabel: Antrean Verifikasi Kurasi Aktif (100% Sinkron dengan /dinas/kurasi) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-navy-900">Antrean Verifikasi Kurasi Produk</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Klik tombol tindakan untuk membuka pemeriksaan 4 tahap secara langsung pada pengajuan
              terkait.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              {antreanVerifikasi.length} Pengajuan Menunggu Tinjauan
            </span>
            <Link
              to="/dinas/kurasi"
              className="text-xs font-bold text-navy-900 hover:text-amber-600 inline-flex items-center gap-1"
            >
              <span>Semua Kurasi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Memuat antrean verifikasi kurasi...
            </div>
          ) : antreanVerifikasi.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-xs font-bold text-slate-700">
                Seluruh Pengajuan Kurasi Telah Selesai Ditinjau
              </p>
              <p className="text-[11px] text-slate-400">
                Tidak ada berkas kurasi produk yang tertunda saat ini.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                <tr>
                  <th className="px-3.5 py-3">Kode & Nama Produk</th>
                  <th className="px-3 py-3">Pelaku Usaha</th>
                  <th className="px-3 py-3">Kecamatan</th>
                  <th className="px-3 py-3">Dokumen</th>
                  <th className="px-3 py-3">Tanggal</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {antreanVerifikasi.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/70 transition">
                    <td className="px-3.5 py-3.5">
                      <span className="font-mono text-[10px] font-bold text-amber-700 block">
                        {item.kode}
                      </span>
                      <span className="font-bold text-navy-900">{item.produk}</span>
                    </td>
                    <td className="px-3 py-3.5 text-slate-700 font-medium">{item.usaha}</td>
                    <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">Kec. {item.kecamatan}</td>
                    <td
                      className="px-3 py-3.5 text-slate-500 max-w-[150px] truncate"
                      title={item.dokumen}
                    >
                      {item.dokumen}
                    </td>
                    <td className="px-3 py-3.5 text-slate-500 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <Badge status={item.status} size="sm" />
                    </td>
                    <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/dinas/kurasi?open=${item._id}`}
                        className="inline-block px-3 py-1.5 bg-navy-900 hover:bg-[#1E3A8A] text-white text-[11px] font-semibold rounded-md transition"
                      >
                        {isKabid && item.status === 'menunggu_approval'
                          ? 'Putuskan SK'
                          : 'Verifikasi Berkas'}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ======================================================================== */}
      {/* PANEL BASIS DATA MAKRO UMKM KAB. LEBAK (SUMBER RESMI DINKOP — 141.436) */}
      {/* ======================================================================== */}
      {sensus && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                <Database className="w-3 h-3" /> Data Sensus Resmi Dinkop & UKM Kab. Lebak
              </span>
              <h3 className="font-extrabold text-base text-navy-900 pt-1">
                Peta Makro Populasi UMKM Berdasarkan Kelas Usaha & 17 Sektor KBLI ({fmtNum(sensus.totalUmkm)} Unit)
              </h3>
              <p className="text-xs text-slate-500">
                Acuan strategis daerah dalam memprioritaskan legalisasi NIB, kurasi mutu komoditas,
                dan subsidi kemasan.
              </p>
            </div>
          </div>

          <div className="p-5 space-y-6">
            {/* Strip Capaian Kinerja Renstra Bidang UMKM 2025–2029 (Perbup Lebak No. 12 Tahun 2023) */}
            {renstra && (
              <div className="rounded-xl border border-navy-900/15 bg-gradient-to-br from-navy-900 to-[#1E3A8A] text-white p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/15 pb-2.5">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Capaian Kinerja Renstra Bidang UMKM {renstra.periode}
                    </span>
                    <h4 className="text-sm font-extrabold text-white">
                      Evaluasi Sasaran Strategis Tahun 2025 &amp; Target Renstra 2029
                    </h4>
                  </div>
                  {instansi?.dasarHukum && (
                    <span className="text-[10px] font-medium text-slate-200 bg-white/10 px-2.5 py-1 rounded-full self-start sm:self-auto">
                      {instansi.dasarHukum}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-lg bg-white/10 border border-white/15 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-200">
                      Nilai Tambah Usaha Mikro (2025)
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-amber-300">
                        {renstra.nilaiTambahUsahaMikro.capaian2025Persen}%
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/30">
                        {renstra.nilaiTambahUsahaMikro.kategori}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Indikator sasaran meningkatnya nilai tambah usaha mikro binaan.
                    </p>
                  </div>

                  <div className="rounded-lg bg-white/10 border border-white/15 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-200">
                      Rasio Kewirausahaan (Pemberdayaan)
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-white">
                        {renstra.rasioKewirausahaan.realisasi2025.toFixed(3).replace('.', ',')}%
                      </span>
                      <span className="text-[10px] font-bold text-emerald-300">
                        Capaian {renstra.rasioKewirausahaan.capaian2025Persen.toFixed(2).replace('.', ',')}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Target 2025: {renstra.rasioKewirausahaan.target2025.toFixed(3).replace('.', ',')}% &bull; Target Renstra 2029:{' '}
                      <strong className="text-amber-300">
                        {renstra.rasioKewirausahaan.targetRenstra2029.toFixed(3).replace('.', ',')}%
                      </strong>
                    </p>
                  </div>

                  <div className="rounded-lg bg-white/10 border border-white/15 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-200">
                      Peningkatan Aset/Omset Terfasilitasi
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-white">
                        {renstra.peningkatanAsetOmset.realisasi2025.toFixed(2).replace('.', ',')}%
                      </span>
                      <span className="text-[10px] font-bold text-amber-300">
                        Capaian {renstra.peningkatanAsetOmset.capaian2025Persen.toFixed(2).replace('.', ',')}%
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Target 2025: {renstra.peningkatanAsetOmset.target2025.toFixed(2).replace('.', ',')}% &bull; Target Renstra 2029:{' '}
                      <strong className="text-amber-300">
                        {renstra.peningkatanAsetOmset.targetRenstra2029.toFixed(2).replace('.', ',')}%
                      </strong>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 4 Kartu Ringkasan Makro Resmi */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 1. Kelas Usaha */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase">Populasi Kelas Usaha</p>
                <p className="text-2xl font-black text-navy-900">{fmtNum(sensus.totalUmkm)}</p>
                <div className="space-y-1 pt-1 text-[11px] text-slate-600 border-t border-slate-200/70">
                  {sensus.kelasUsaha.map((ku) => (
                    <div key={ku.kelas} className="flex items-center justify-between">
                      <span>Usaha {ku.kelas}</span>
                      <strong className="text-slate-800">
                        {fmtNum(ku.jumlah)} ({ku.persen}%)
                      </strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Kesenjangan NIB (Urgensi SIPK) */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-amber-900 uppercase">
                    Kepemilikan Izin NIB
                  </p>
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                </div>
                <p className="text-2xl font-black text-amber-950">
                  {fmtNum(sensus.izinNib.berNib)}{' '}
                  <span className="text-xs font-bold text-amber-700">
                    ({sensus.izinNib.persenBerNib}% Ber-NIB)
                  </span>
                </p>
                <div className="space-y-1 pt-1 text-[11px] text-amber-900 border-t border-amber-200/70">
                  <div className="flex items-center justify-between">
                    <span>Belum Ber-NIB</span>
                    <strong>{fmtNum(sensus.izinNib.nonNib)} (99,70%)</strong>
                  </div>
                  <p className="text-[10px] text-amber-800 leading-snug pt-0.5">
                    Menjadi target utama pembinaan legalitas NIB & kurasi SIPK-Lebak.
                  </p>
                </div>
              </div>

              {/* 3. Demografi Gender */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">
                    Demografi Pelaku Usaha
                  </p>
                  <Users className="w-4 h-4 text-slate-500" />
                </div>
                <p className="text-2xl font-black text-navy-900">
                  {fmtNum(sensus.gender.perempuan)}{' '}
                  <span className="text-xs font-semibold text-slate-500">Perempuan</span>
                </p>
                <div className="space-y-1 pt-1 text-[11px] text-slate-600 border-t border-slate-200/70">
                  <div className="flex items-center justify-between">
                    <span>Laki-laki</span>
                    <strong className="text-slate-800">{fmtNum(sensus.gender.lakiLaki)}</strong>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Belum Terklasifikasi</span>
                    <span>{fmtNum(sensus.gender.belumTerklasifikasi)}</span>
                  </div>
                </div>
              </div>

              {/* 4. Metode Pemasaran */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-slate-500 uppercase">
                    Metode Pemasaran
                  </p>
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-black text-emerald-700">
                  {fmtNum(sensus.metodePemasaran.digital)}{' '}
                  <span className="text-xs font-semibold text-slate-500">Digital</span>
                </p>
                <div className="space-y-1 pt-1 text-[11px] text-slate-600 border-t border-slate-200/70">
                  <div className="flex items-center justify-between">
                    <span>Non-Digital / Konvensional</span>
                    <strong className="text-slate-800">
                      {fmtNum(sensus.metodePemasaran.nonDigital)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Perantara & Lainnya</span>
                    <strong className="text-slate-800">
                      {fmtNum(sensus.metodePemasaran.perantara + sensus.metodePemasaran.lainnya)}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Tabel & Grafik Sebaran 17 Sektor KBLI */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-navy-900 uppercase tracking-wide">
                    Sebaran UMKM per Sektor Lapangan Usaha (Klasifikasi KBLI)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Sektor KBLI C (Industri Pengolahan) & KBLI I (Kuliner) merupakan fokus utama
                    kurasi katalog & agregasi B2B SIPK-Lebak.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllKbli((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-navy-900 transition cursor-pointer"
                >
                  <span>
                    {showAllKbli
                      ? 'Ringkas 6 Sektor Terbesar'
                      : `Lihat Seluruh ${kbliList.length} Sektor KBLI`}
                  </span>
                  {showAllKbli ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 w-20">KBLI</th>
                      <th className="px-4 py-2.5">Lapangan Usaha & Proporsi</th>
                      <th className="px-3 py-2.5 text-right">Mikro</th>
                      <th className="px-3 py-2.5 text-right">Kecil</th>
                      <th className="px-3 py-2.5 text-right">Menengah</th>
                      <th className="px-4 py-2.5 text-right">Total Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedKbli.map((item) => {
                      const barPct = Math.max(2, Math.round((item.jumlah / maxKbliCount) * 100));
                      const sharePct = ((item.jumlah / sensus.totalUmkm) * 100).toFixed(2);
                      return (
                        <tr
                          key={item.kode}
                          className={
                            item.fokusSipk ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'
                          }
                        >
                          <td className="px-4 py-3 font-mono font-bold text-navy-900 whitespace-nowrap">
                            KBLI {item.kode}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="font-semibold text-slate-800">{item.nama}</span>
                              {item.fokusSipk && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                  Sektor Prioritas Kurasi SIPK
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 max-w-md bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    item.fokusSipk ? 'bg-amber-500' : 'bg-navy-900'
                                  }`}
                                  style={{ width: `${barPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {sharePct}%
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            {fmtNum(item.mikro)}
                          </td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            {fmtNum(item.kecil)}
                          </td>
                          <td className="px-3 py-3 text-right text-slate-600">
                            {fmtNum(item.menengah)}
                          </td>
                          <td className="px-4 py-3 text-right font-extrabold text-navy-900">
                            {fmtNum(item.jumlah)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Grid 2 Kolom: Distribusi Kecamatan Binaan Portal & Agenda Pembinaan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-sm text-navy-900">
              Distribusi UMKM Terdaftar Portal per Kecamatan Utama
            </h3>
            <Link
              to="/dinas/umkm"
              className="text-xs text-[#1E3A8A] font-semibold hover:underline"
            >
              Lihat 28 Kecamatan &rarr;
            </Link>
          </div>

          <div className="space-y-4">
            {sebaranKecamatan.map((k) => (
              <div key={k.kecamatan} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">Kec. {k.kecamatan}</span>
                  <span className="text-slate-500 text-[11px]">
                    <strong>{k.aktif} Aktif</strong> / {k.legal} Legalitas Lengkap
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-navy-900 rounded-full transition-all"
                    style={{ width: `${k.pctAktif}%` }}
                  />
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${k.pctLegal}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center gap-6 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-navy-900" />
              <span>UMKM Aktif Berproduksi</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-emerald-600" />
              <span>Legalitas Wajib Terverifikasi</span>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Agenda Pembinaan Terdekat */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-sm text-navy-900">Agenda Pameran & Pelatihan</h3>
            <Link to="/dinas/event" className="text-xs text-[#1E3A8A] font-semibold hover:underline">
              Kelola Event
            </Link>
          </div>

          {agendaEvent.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <Calendar className="w-7 h-7 mx-auto mb-1.5 opacity-40" />
              <p>Belum ada agenda event terbuka.</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {agendaEvent.map((ev) => {
                const tgl = new Date(ev.tanggalMulai);
                const hari = tgl.getDate();
                const bulan = tgl
                  .toLocaleDateString('id-ID', { month: 'short' })
                  .toUpperCase();
                return (
                  <Link
                    key={ev._id}
                    to="/dinas/event"
                    className="flex items-start gap-3.5 p-3 rounded-lg border border-slate-100 bg-slate-50/50 hover:bg-slate-100/70 transition"
                  >
                    <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center shrink-0">
                      <span className="text-base font-extrabold text-navy-900 leading-none">
                        {hari}
                      </span>
                      <span className="text-[10px] uppercase font-bold text-slate-400 mt-0.5">
                        {bulan}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-xs text-navy-900 leading-snug line-clamp-2">
                        {ev.nama}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-1 truncate">
                        {ev.lokasi} &bull; {ev.terisi}/{ev.kuota} Stan
                      </p>
                      <span
                        className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          ev.penyelenggara === 'eo'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {ev.penyelenggara === 'eo' ? 'EO • Berbayar' : 'Fasilitasi Dinas • Gratis'}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DashboardDinasPage;
