// ============================================================================
// Halaman Dasbor Mitra Pengadaan B2B (frontend/src/pages/mitra/DashboardMitraPage.jsx)
// Terhubung 100% real-time dengan /api/v1/dashboard/mitra, RFQ, Katalog, dan PO PDF
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  FileText,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  PlusCircle,
  ArrowRight,
  ShoppingBag,
  FileCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { Card, CardHeader, CardContent } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { PoViewModal } from '../shared/po/PoViewModal.jsx';

export function DashboardMitraPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activePoRfqId, setActivePoRfqId] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await api.get('/dashboard/mitra');
        setSummary(res.data);
      } catch (err) {
        console.warn('Gagal memuat dasbor mitra:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const kpi = summary?.kpi || {
    rfqAktif: 0,
    totalRfq: 0,
    umkmTergabung: 0,
    kecamatanTergabung: 0,
    poTerbit: 0,
    totalNilaiPo: 0,
  };
  const rfqTerbaru = summary?.rfqTerbaru || [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 rounded-2xl p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold border border-amber-500/40">
              <Sparkles className="w-4 h-4" />
              <span>Portal Mitra Bisnis & Pengadaan B2B ({user?.mitraId || 'Mitra Terdaftar'})</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Dasbor Kemitraan Komoditas Lebak
            </h1>
            <p className="text-sm text-slate-300">
              Pusat penerbitan Permintaan Penawaran (RFQ), pemantauan kuota agregasi UMKM, dan unduh dokumen Purchase Order resmi berkop Dinas.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link to="/katalog">
              <Button variant="outline-white" size="sm" className="gap-1.5">
                <ShoppingBag className="w-4 h-4" />
                <span>Telusuri Katalog</span>
              </Button>
            </Link>
            <Link to="/mitra/rfq?new=1">
              <Button className="bg-amber-500 hover:bg-amber-400 text-navy-950 font-bold gap-1.5">
                <PlusCircle className="w-4 h-4" />
                <span>Buat RFQ Baru</span>
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 4 KPI Stats Nyata */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/mitra/rfq">
          <Card className="p-5 hover:border-navy-900 transition h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">RFQ Berjalan</span>
              <ShoppingCart className="w-5 h-5 text-amber-600" />
            </div>
            <p className="text-2xl font-extrabold text-navy-900 mt-2">
              {loading ? '...' : kpi.rfqAktif}
            </p>
            <span className="text-[11px] text-slate-400 mt-1 block">
              Dari {kpi.totalRfq} total dokumen RFQ Anda
            </span>
          </Card>
        </Link>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">UMKM Binaan Pemasok</span>
            <TrendingUp className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-navy-900 mt-2">
            {loading ? '...' : kpi.umkmTergabung}
          </p>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
            {kpi.kecamatanTergabung > 0
              ? `Tersebar di ${kpi.kecamatanTergabung} kecamatan Lebak`
              : 'Siap menerima agregasi kuota'}
          </span>
        </Card>

        <Link to="/mitra/rfq">
          <Card className="p-5 hover:border-navy-900 transition h-full">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Purchase Order (PO)</span>
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <p className="text-2xl font-extrabold text-navy-900 mt-2">
              {loading ? '...' : kpi.poTerbit}
            </p>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Nilai: Rp{kpi.totalNilaiPo?.toLocaleString('id-ID')}
            </span>
          </Card>
        </Link>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Status Kemitraan</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-base font-extrabold text-emerald-700 mt-2">Mitra Terverifikasi</p>
          <span className="text-[11px] text-slate-400 mt-1 block">
            Dinas Koperasi & UKM Kab. Lebak
          </span>
        </Card>
      </div>

      {/* Daftar RFQ Terbaru Milik Mitra */}
      <Card>
        <CardHeader className="p-5 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-navy-900">Permintaan Pesanan (RFQ) Terbaru Anda</h2>
            <p className="text-xs text-slate-500">
              Progres pemenuhan kuota bersama oleh pelaku UMKM terkurasi Kabupaten Lebak
            </p>
          </div>
          <Link
            to="/mitra/rfq"
            className="text-xs font-bold text-navy-900 hover:text-amber-600 inline-flex items-center gap-1"
          >
            <span>Kelola Semua RFQ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Memuat daftar RFQ...</div>
          ) : rfqTerbaru.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-slate-500">Anda belum memiliki dokumen RFQ.</p>
              <Link to="/mitra/rfq?new=1">
                <Button variant="primary" size="sm">
                  Buat RFQ Pertama Anda
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-100">
                  <tr>
                    <th className="px-5 py-3">Kode & Komoditas</th>
                    <th className="px-4 py-3">Target Volume</th>
                    <th className="px-4 py-3">Progres Kuota</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rfqTerbaru.map((r) => {
                    const pct = Math.min(
                      100,
                      Math.round(((r.kuotaTerkumpul || 0) / (r.kuotaTotal || 1)) * 100),
                    );
                    return (
                      <tr key={r._id} className="hover:bg-slate-50/70 transition">
                        <td className="px-5 py-3.5">
                          <span className="font-mono font-bold text-navy-900 block">{r.kode}</span>
                          <span className="text-slate-600">{r.komoditasNama}</span>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800">
                          {r.kuotaTotal} {r.satuan}
                          <span className="block text-[11px] font-normal text-slate-400">
                            @ Rp{r.hargaAcuan?.toLocaleString('id-ID')}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 w-48">
                          <div className="flex justify-between text-[11px] mb-1">
                            <span>
                              {r.kuotaTerkumpul}/{r.kuotaTotal} {r.satuan}
                            </span>
                            <span className="font-bold text-navy-900">{pct}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge status={r.status} size="sm" />
                        </td>
                        <td className="px-5 py-3.5 text-right space-x-2">
                          {r.status === 'terpenuhi' && (
                            <Button
                              size="sm"
                              onClick={() => setActivePoRfqId(r._id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px]"
                            >
                              <FileCheck className="w-3.5 h-3.5 mr-1" />
                              Lihat PO (.PDF)
                            </Button>
                          )}
                          <Link to="/mitra/rfq">
                            <Button variant="outline" size="sm" className="text-[11px]">
                              Kelola
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {activePoRfqId && (
        <PoViewModal
          isOpen={true}
          onClose={() => setActivePoRfqId(null)}
          rfqId={activePoRfqId}
        />
      )}
    </div>
  );
}

export default DashboardMitraPage;
