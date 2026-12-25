import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Package,
  Award,
  ArrowRight,
  Clock,
  Plus,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';

const BATAS_PEMBARUAN_BULAN = 6;

function formatTanggal(tanggal) {
  if (!tanggal) return '-';

  const date = new Date(tanggal);

  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getStatusUsahaLabel(status) {
  if (status === 'aktif') return 'Aktif';
  if (status === 'tidak_aktif') return 'Tidak Aktif';
  return 'Belum diatur';
}

export function DashboardUmkmPage() {
  const { user } = useAuth();

  const isPending = user?.status === 'menunggu_persetujuan';
  const isRejected = user?.status === 'ditolak';
  const isActive = user?.status === 'aktif';

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isActive) {
      fetchSummary();
    } else {
      setLoading(false);
    }
  }, [isActive]);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      setError('');

      const res = await api.get('/dashboard/umkm');
      setSummary(res.data);
    } catch (err) {
      console.warn('Gagal memuat ringkasan dasbor UMKM:', err);
      setError('Ringkasan dasbor belum dapat dimuat. Silakan coba kembali.');
    } finally {
      setLoading(false);
    }
  };

  // Menggunakan data terbaru dari API, dengan fallback ke data akun.
  const profil = summary?.profil || user?.business || {};

  const produk = summary?.produk || {
    draf: 0,
    menunggu: 0,
    terkurasi: 0,
    total: 0,
  };

  const pengajuanTerakhir = summary?.pengajuanTerakhir || [];

  const statusUsaha = profil.statusUsaha || 'aktif';
  const statusDiperbaruiAt = profil.statusUsahaUpdatedAt;
  const perluPembaruan = Boolean(profil.perluPembaruan);

  const namaUsaha = profil.namaUsaha || 'Unit Usaha Anda';
  const namaPemilik = user?.nama || '-';
  const kecamatan = profil.kecamatan || '-';
  const kodeKbli = profil.kbli || '-';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
            Dasbor Pelaku UMKM
          </span>

          <h1 className="text-2xl font-extrabold text-navy-900 mt-1">
            {namaUsaha}
          </h1>

          <p className="text-sm text-slate-500 mt-1">
            Kecamatan {kecamatan} &bull; {namaPemilik}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/umkm/profil">
            <Button variant="outline" size="sm" className="gap-2">
              <Building2 className="w-4 h-4" />
              Profil Usaha
            </Button>
          </Link>

          <Link to="/umkm/produk">
            <Button variant="primary" size="sm" className="gap-2">
              <Plus className="w-4 h-4" />
              Kelola Produk
            </Button>
          </Link>
        </div>
      </div>

      {/* Status akun menunggu persetujuan */}
      {isPending && (
        <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>

            <div>
              <h3 className="font-extrabold text-amber-900">
                Pendaftaran Akun Sedang Diverifikasi
              </h3>

              <p className="text-sm text-amber-800 mt-1">
                Data pendaftaran usaha Anda sedang menunggu pemeriksaan
                oleh Staf Dinas Koperasi dan UKM Kabupaten Lebak.
              </p>

              <p className="text-xs text-amber-700 mt-3">
                Anda dapat memeriksa kembali data profil dan legalitas usaha
                melalui menu Profil Usaha.
              </p>

              <Link
                to="/umkm/profil"
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 mt-3 hover:underline"
              >
                Periksa Profil Usaha
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Status akun ditolak */}
      {isRejected && (
        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <XCircle className="w-5 h-5" />
            </div>

            <div>
              <h3 className="font-extrabold text-rose-900">
                Pendaftaran Akun Belum Disetujui
              </h3>

              <p className="text-sm text-rose-800 mt-1">
                Pendaftaran usaha Anda belum disetujui oleh Dinas.
                Silakan periksa informasi profil dan legalitas usaha
                atau hubungi Staf Dinas untuk memperoleh informasi
                mengenai hasil verifikasi.
              </p>

              <Link
                to="/umkm/profil"
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-900 mt-3 hover:underline"
              >
                Periksa Profil Usaha
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Pengingat pembaruan status usaha */}
      {isActive && perluPembaruan && (
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="flex-1">
              <h3 className="font-extrabold text-amber-900">
                Status Usaha Perlu Diperbarui
              </h3>

              <p className="text-sm text-amber-800 mt-1">
                Status usaha Anda sudah melewati batas pembaruan
                {` ${BATAS_PEMBARUAN_BULAN} bulan`}.
                Silakan konfirmasi kembali apakah usaha masih aktif
                atau sudah tidak aktif.
              </p>

              <p className="text-xs text-amber-700 mt-2">
                Terakhir diperbarui: {formatTanggal(statusDiperbaruiAt)}
              </p>

              <Link
                to="/umkm/profil"
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 mt-3 hover:underline"
              >
                Perbarui Status Usaha
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {isActive && !perluPembaruan && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />

          <div>
            <p className="text-sm font-bold text-emerald-900">
              Status Usaha Tercatat
            </p>
            <p className="text-xs text-emerald-800 mt-1">
              Terakhir diperbarui: {formatTanggal(statusDiperbaruiAt)}.
              Pembaruan status dilakukan secara berkala setiap
              {` ${BATAS_PEMBARUAN_BULAN} bulan`}.
            </p>
          </div>
        </div>
      )}

      {/* Ringkasan akun dan usaha */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Status Akun
            </span>

            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3">
            <Badge status={user?.status} size="md" />
          </div>

          <p className="text-[11px] text-slate-400 mt-2">
            Status persetujuan dari Dinas
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Status Usaha
            </span>

            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>

          <p className="text-xl font-black text-navy-900 mt-3">
            {getStatusUsahaLabel(statusUsaha)}
          </p>

          <p className="text-[11px] text-slate-400 mt-2">
            Kondisi kegiatan usaha
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Produk Terkurasi
            </span>

            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>

          <p className="text-2xl font-black text-navy-900 mt-2">
            {produk.terkurasi || 0} / {produk.total || 0}
          </p>

          <p className="text-[11px] text-slate-400 mt-1">
            {produk.menunggu || 0} Menunggu &bull; {produk.draf || 0} Draf
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Sektor Usaha
            </span>

            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
          </div>

          <p className="text-2xl font-black text-navy-900 mt-2">
            {kodeKbli}
          </p>

          <p className="text-[11px] text-slate-400 mt-1">
            Kode sektor KBLI
          </p>
        </Card>
      </div>

      {/* Informasi status dan pembaruan */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-extrabold text-navy-900 text-sm">
              Informasi Status Usaha
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Informasi kondisi dan pembaruan data usaha Anda
            </p>
          </div>

          <Link
            to="/umkm/profil"
            className="text-xs font-bold text-navy-900 hover:text-amber-600 inline-flex items-center gap-1"
          >
            <span>Lihat Profil</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50">
            <p className="text-xs text-slate-500">Nama Usaha</p>
            <p className="text-sm font-bold text-navy-900 mt-1">
              {namaUsaha}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50">
            <p className="text-xs text-slate-500">Kecamatan</p>
            <p className="text-sm font-bold text-navy-900 mt-1">
              {kecamatan}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50">
            <p className="text-xs text-slate-500">
              Terakhir Diperbarui
            </p>
            <p className="text-sm font-bold text-navy-900 mt-1">
              {formatTanggal(statusDiperbaruiAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Konfirmasi kondisi usaha secara berkala setiap
            {` ${BATAS_PEMBARUAN_BULAN} bulan`} agar data tetap relevan.
          </p>

          <Link to="/umkm/profil">
            <Button variant="outline" size="sm" className="gap-2">
              <RefreshCw className="w-4 h-4" />
              Perbarui Profil
            </Button>
          </Link>
        </div>
      </Card>

      {/* Riwayat pengajuan kurasi */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-extrabold text-navy-900 text-sm">
              Riwayat Pengajuan Kurasi
            </h3>

            <p className="text-xs text-slate-400 mt-1">
              Informasi perkembangan pemeriksaan produk Anda
            </p>
          </div>

          <Link
            to="/umkm/produk"
            className="text-xs font-bold text-navy-900 hover:text-amber-600 inline-flex items-center gap-1"
          >
            Semua Produk
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 text-center py-6">
            Memuat ringkasan dasbor...
          </p>
        ) : error ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-xs text-rose-600">{error}</p>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchSummary}
            >
              Coba Lagi
            </Button>
          </div>
        ) : pengajuanTerakhir.length === 0 ? (
          <div className="text-center py-8">
            <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />

            <p className="text-sm font-semibold text-slate-600">
              Belum Ada Pengajuan Kurasi
            </p>

            <p className="text-xs text-slate-400 mt-1">
              Anda dapat mengelola produk dan mengajukan produk untuk
              proses kurasi melalui menu produk.
            </p>

            <Link to="/umkm/produk">
              <Button variant="outline" size="sm" className="mt-4 gap-2">
                <Plus className="w-4 h-4" />
                Kelola Produk
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {pengajuanTerakhir.map((sub) => (
              <div
                key={sub._id}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h4 className="text-xs font-bold text-navy-900">
                    {sub.productId?.nama || 'Produk'}
                  </h4>

                  <p className="text-[11px] text-slate-400 mt-1">
                    Diajukan: {formatTanggal(sub.createdAt)}
                  </p>
                </div>

                <Badge status={sub.status} />
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Pintasan fitur sesuai ruang lingkup */}
      <Card className="p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="font-extrabold text-navy-900 text-sm">
            Akses Cepat
          </h3>

          <p className="text-xs text-slate-400 mt-1">
            Kelola informasi usaha dan produk UMKM Anda
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Link
            to="/umkm/profil"
            className="p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>

              <div>
                <p className="text-xs font-bold text-slate-800">
                  Profil dan Legalitas Usaha
                </p>
                <p className="text-[11px] text-slate-400">
                  Periksa dan perbarui data usaha
                </p>
              </div>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </Link>

          <Link
            to="/umkm/produk"
            className="p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-slate-100 transition flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-800 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </div>

              <div>
                <p className="text-xs font-bold text-slate-800">
                  Kelola Produk
                </p>
                <p className="text-[11px] text-slate-400">
                  Tambahkan produk dan ajukan kurasi
                </p>
              </div>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </Link>
        </div>
      </Card>
    </div>
  );
}

export default DashboardUmkmPage;
