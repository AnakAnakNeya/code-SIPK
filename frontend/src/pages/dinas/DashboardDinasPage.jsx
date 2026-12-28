import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  ArrowRight,
  CheckCircle2,
  UserPlus,
  Database,
  Users,
  Activity,
  AlertCircle,
  Building2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { Badge } from '../../components/ui/Badge.jsx';

const fmtNum = (n) => Number(n || 0).toLocaleString('id-ID');

const fmtDate = (date) => {
  if (!date) return '-';

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '-';

  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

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

      const res = await api.get('/dashboard/dinas/export', {
        responseType: 'blob',
      });

      const blob =
        res.data instanceof Blob
          ? res.data
          : res instanceof Blob
            ? res
            : new Blob([res.data ?? res]);

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.setAttribute(
        'download',
        `Rekapitulasi_Dashboard_Dinas_Lebak_${Date.now()}.xlsx`,
      );

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Gagal mengunduh rekapitulasi:', err);
      alert('Gagal mengunduh rekapitulasi dasbor.');
    } finally {
      setExporting(false);
    }
  };

  const kpi = data?.kpi || {};
  const kpiMeta = data?.kpiMeta || {};
  const antreanInfo = data?.antreanHariIni || {};
  const antreanVerifikasi = data?.antreanVerifikasi || [];
  const sebaranKecamatan = data?.sebaranKecamatan || [];
  const sensus = data?.sensusDinkop;
  const kbliList = sensus?.sektorKbli || [];

  const displayedKbli = showAllKbli
    ? kbliList
    : kbliList.slice(0, 6);

  const maxKbliCount = Math.max(
    1,
    ...kbliList.map((item) => Number(item.jumlah || 0)),
  );

  const batasPembaruan = kpiMeta.batasPembaruanBulan || 6;

  const totalTerdaftar = Number(kpi.umkmTerdaftar || 0);
  const totalAktif = Number(kpi.usahaAktif || 0);
  const totalTidakAktif = Number(kpi.usahaTidakAktif || 0);
  const totalPerluPembaruan = Number(kpi.perluPembaruan || 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 tracking-tight">
            Dasbor Pendataan dan Monitoring UMKM
          </h1>

          <p className="text-[13px] text-slate-500 mt-1">
            Monitoring pendataan mandiri, status usaha, verifikasi legalitas,
            dan kurasi produk UMKM Kabupaten Lebak.
          </p>
        </div>

        <button
          onClick={handleExport}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition self-start shrink-0 shadow-xs cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>
            {exporting ? 'Menyiapkan Excel...' : 'Unduh Rekapitulasi Excel'}
          </span>
        </button>
      </div>

      {/* Notifikasi pendaftaran */}
      {(antreanInfo.akunMenunggu || kpiMeta.akunMenunggu || 0) > 0 && (
        <Link
          to="/dinas/umkm?status=menunggu_persetujuan"
          className="flex items-center justify-between p-3.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100/70 transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>

            <div className="text-xs">
              <p className="font-bold text-amber-950">
                {fmtNum(
                  antreanInfo.akunMenunggu || kpiMeta.akunMenunggu,
                )}{' '}
                Pendaftaran UMKM Menunggu Persetujuan
              </p>
              <p className="text-amber-800 text-[11px]">
                Periksa data pendaftaran dan dokumen legalitas sebelum
                mengaktifkan akun.
              </p>
            </div>
          </div>

          <ArrowRight className="w-4 h-4 text-amber-800 shrink-0" />
        </Link>
      )}

      {/* KPI Pendataan UMKM */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/dinas/umkm"
          className="bg-navy-900 hover:bg-navy-800 text-white rounded-xl p-5 shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">
              UMKM Terdaftar
            </p>
            <Users className="w-5 h-5 text-slate-300" />
          </div>

          <p className="text-3xl font-extrabold mt-3">
            {loading ? '...' : fmtNum(totalTerdaftar)}
          </p>

          <p className="text-[11px] text-slate-300 mt-2">
            Data pendataan melalui portal SIPK-Lebak
          </p>
        </Link>

        <Link
          to="/dinas/umkm"
          className="bg-white hover:border-emerald-500 rounded-xl border border-slate-200 p-5 shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-600">
              Usaha Aktif
            </p>
            <Activity className="w-5 h-5 text-emerald-600" />
          </div>

          <p className="text-3xl font-extrabold text-emerald-700 mt-3">
            {loading ? '...' : fmtNum(totalAktif)}
          </p>

          <p className="text-[11px] text-slate-500 mt-2">
            UMKM dengan status usaha aktif
          </p>
        </Link>

        <Link
          to="/dinas/umkm"
          className="bg-white hover:border-rose-400 rounded-xl border border-slate-200 p-5 shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-600">
              Usaha Tidak Aktif
            </p>
            <Building2 className="w-5 h-5 text-rose-500" />
          </div>

          <p className="text-3xl font-extrabold text-rose-600 mt-3">
            {loading ? '...' : fmtNum(totalTidakAktif)}
          </p>

          <p className="text-[11px] text-slate-500 mt-2">
            UMKM dengan status usaha tidak aktif
          </p>
        </Link>

        <Link
          to="/dinas/umkm"
          className="bg-white hover:border-amber-400 rounded-xl border border-slate-200 p-5 shadow-xs transition"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-600">
              Perlu Pembaruan
            </p>
            <AlertCircle className="w-5 h-5 text-amber-600" />
          </div>

          <p className="text-3xl font-extrabold text-amber-600 mt-3">
            {loading ? '...' : fmtNum(totalPerluPembaruan)}
          </p>

          <p className="text-[11px] text-slate-500 mt-2">
            Belum diperbarui lebih dari {batasPembaruan} bulan
          </p>
        </Link>
      </div>

      {/* Ringkasan kurasi */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/dinas/kurasi"
          className="bg-white border border-slate-200 hover:border-navy-900 rounded-xl p-5 shadow-xs transition"
        >
          <p className="text-xs font-semibold text-slate-500">
            Produk Lolos Kurasi
          </p>

          <p className="text-2xl font-extrabold text-navy-900 mt-2">
            {loading ? '...' : fmtNum(kpi.produkLolosKurasi)}
          </p>

          <p className="text-[11px] text-slate-500 mt-1">
            Produk yang telah dinyatakan lolos proses kurasi
          </p>
        </Link>

        <Link
          to="/dinas/kurasi"
          className="bg-white border border-slate-200 hover:border-amber-400 rounded-xl p-5 shadow-xs transition"
        >
          <p className="text-xs font-semibold text-slate-500">
            Antrean Verifikasi Kurasi
          </p>

          <p className="text-2xl font-extrabold text-amber-600 mt-2">
            {loading ? '...' : fmtNum(antreanVerifikasi.length)}
          </p>

          <p className="text-[11px] text-slate-500 mt-1">
            Pengajuan produk yang menunggu tinjauan
          </p>
        </Link>
      </div>

      {/* Antrean Verifikasi Kurasi */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-navy-900">
              Antrean Verifikasi Kurasi Produk
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Daftar pengajuan kurasi yang memerlukan pemeriksaan staf atau
              keputusan Kepala Bidang.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              {antreanVerifikasi.length} Pengajuan
            </span>

            <Link
              to="/dinas/kurasi"
              className="text-xs font-bold text-navy-900 hover:text-amber-600 inline-flex items-center gap-1"
            >
              Semua Kurasi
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
                Tidak Ada Pengajuan Kurasi yang Menunggu
              </p>
              <p className="text-[11px] text-slate-400">
                Belum terdapat pengajuan yang memerlukan tinjauan saat ini.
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
                  <tr
                    key={item._id}
                    className="hover:bg-slate-50/70 transition"
                  >
                    <td className="px-3.5 py-3.5">
                      <span className="font-mono text-[10px] font-bold text-amber-700 block">
                        {item.kode || '-'}
                      </span>
                      <span className="font-bold text-navy-900">
                        {item.produk || '-'}
                      </span>
                    </td>

                    <td className="px-3 py-3.5 text-slate-700 font-medium">
                      {item.usaha || '-'}
                    </td>

                    <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">
                      {item.kecamatan ? `Kec. ${item.kecamatan}` : '-'}
                    </td>

                    <td
                      className="px-3 py-3.5 text-slate-500 max-w-[150px] truncate"
                      title={item.dokumen || ''}
                    >
                      {item.dokumen || '-'}
                    </td>

                    <td className="px-3 py-3.5 text-slate-500 whitespace-nowrap">
                      {fmtDate(item.createdAt)}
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

      {/* Data Acuan PL-KUMKM */}
      {sensus && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-amber-700" />
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">
                Data Acuan PL-KUMKM
              </span>
            </div>

            <h3 className="font-extrabold text-base text-navy-900">
              Data Referensi UMKM Kabupaten Lebak
            </h3>

            <p className="text-xs text-slate-500 mt-1">
              Data acuan makro PL-KUMKM digunakan sebagai referensi wilayah
              dan tidak sama dengan jumlah UMKM yang mendaftar melalui
              aplikasi SIPK-Lebak.
            </p>
          </div>

          <div className="p-5 space-y-5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5">
              <p className="text-xs font-semibold text-slate-500">
                Total Data Acuan PL-KUMKM
              </p>

              <p className="text-3xl font-extrabold text-navy-900 mt-2">
                {fmtNum(sensus.totalUmkm)}
              </p>

              <p className="text-[11px] text-slate-500 mt-1">
                Unit UMKM dalam data referensi wilayah Kabupaten Lebak.
              </p>

              {sensus.keterangan && (
                <p className="text-[11px] text-slate-500 mt-2">
                  {sensus.keterangan}
                </p>
              )}
            </div>

            {/* Sebaran sektor KBLI */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-navy-900 uppercase tracking-wide">
                    Sebaran Data Berdasarkan Sektor KBLI
                  </h4>

                  <p className="text-[11px] text-slate-500 mt-1">
                    Referensi sektor lapangan usaha dalam data acuan
                    PL-KUMKM.
                  </p>
                </div>

                {kbliList.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllKbli((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-navy-900 transition cursor-pointer"
                  >
                    {showAllKbli
                      ? 'Ringkas'
                      : `Lihat Seluruh ${kbliList.length} Sektor`}

                    {showAllKbli ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {kbliList.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Data sektor KBLI belum tersedia.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Kode Sektor</th>
                        <th className="px-4 py-3">Nama Sektor</th>
                        <th className="px-4 py-3 text-right">Jumlah UMKM</th>
                        <th className="px-4 py-3">Proporsi</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {displayedKbli.map((item) => {
                        const jumlah = Number(item.jumlah || 0);
                        const sharePct =
                          sensus.totalUmkm > 0
                            ? ((jumlah / sensus.totalUmkm) * 100).toFixed(2)
                            : '0.00';

                        const barPct = Math.max(
                          0,
                          Math.min(100, (jumlah / maxKbliCount) * 100),
                        );

                        return (
                          <tr
                            key={item.kode}
                            className="hover:bg-slate-50"
                          >
                            <td className="px-4 py-3 font-mono font-bold text-navy-900">
                              {item.kode || '-'}
                            </td>

                            <td className="px-4 py-3">
                              <span className="font-semibold text-slate-800">
                                {item.nama || '-'}
                              </span>
                            </td>

                            <td className="px-4 py-3 text-right font-bold text-navy-900">
                              {fmtNum(jumlah)}
                            </td>

                            <td className="px-4 py-3 min-w-[150px]">
                              <div className="flex items-center gap-2">
                                <div className="h-2 flex-1 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-navy-900 rounded-full"
                                    style={{ width: `${barPct}%` }}
                                  />
                                </div>

                                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                                  {sharePct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Distribusi UMKM per Kecamatan */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-sm text-navy-900">
              Distribusi Status Usaha per Kecamatan
            </h3>

            <p className="text-[11px] text-slate-500 mt-1">
              Ringkasan status usaha dari UMKM yang terdaftar di portal.
            </p>
          </div>

          <Link
            to="/dinas/umkm"
            className="text-xs text-[#1E3A8A] font-semibold hover:underline"
          >
            Lihat Direktori UMKM →
          </Link>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Memuat distribusi kecamatan...
          </div>
        ) : sebaranKecamatan.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Data distribusi kecamatan belum tersedia.
          </div>
        ) : (
          <div className="space-y-4">
            {sebaranKecamatan.slice(0, 10).map((item) => {
              const total = Number(item.total || 0);
              const aktif = Number(item.aktif || 0);
              const tidakAktif = Number(item.tidakAktif || 0);
              const perluPembaruan = Number(item.perluPembaruan || 0);

              const persenAktif =
                total > 0 ? (aktif / total) * 100 : 0;

              const persenTidakAktif =
                total > 0 ? (tidakAktif / total) * 100 : 0;

              const persenPembaruan =
                total > 0 ? (perluPembaruan / total) * 100 : 0;

              return (
                <div key={item.kecamatan} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800">
                      Kec. {item.kecamatan}
                    </span>

                    <span className="text-slate-500">
                      Total: <strong>{fmtNum(total)}</strong>
                    </span>
                  </div>

                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-600"
                      style={{ width: `${persenAktif}%` }}
                      title={`Aktif: ${aktif}`}
                    />

                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${persenTidakAktif}%` }}
                      title={`Tidak aktif: ${tidakAktif}`}
                    />
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
                    <span>
                      <strong className="text-emerald-700">
                        {fmtNum(aktif)}
                      </strong>{' '}
                      Aktif
                    </span>

                    <span>
                      <strong className="text-rose-600">
                        {fmtNum(tidakAktif)}
                      </strong>{' '}
                      Tidak aktif
                    </span>

                    <span>
                      <strong className="text-amber-600">
                        {fmtNum(perluPembaruan)}
                      </strong>{' '}
                      Perlu pembaruan
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-5 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-emerald-600" />
            <span>Usaha Aktif</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-rose-500" />
            <span>Usaha Tidak Aktif</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-amber-500" />
            <span>Perlu Pembaruan</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DashboardDinasPage;
