// ============================================================================
// Halaman Layanan Rumah Kemasan Sintesa (frontend/src/pages/sintesa/SintesaPage.jsx)
// [PBI-14] Rekayasa Proses Bisnis (BPR) Digital SOP Rumah Kemasan SINTESA Dinkop Lebak
// Memangkas 7 tahap antrean fisik menjadi 4 tahap jalur cepat digital (1x kunjungan ambil)
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  PackageCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Zap,
  Printer,
  ShieldCheck,
  ExternalLink,
  Send,
  Building2,
  Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { Card, CardContent } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Modal } from '../../components/Modal.jsx';
import { Input } from '../../components/ui/Input.jsx';

const BAHAN_OPTIONS = [
  'Standing Pouch Aluminium Foil + Ziplock',
  'Standing Pouch Metalized Window + Stiker Vinyl',
  'Flat Bottom Pouch One-Way Valve (Khusus Kopi)',
  'Kotak Karton Duplex / Ivory Full Color (Kriya & Makanan)',
  'Label Stiker Chromo / Vinyl Tahan Air (Botol/Toples)',
];

const STATUS_TABS = [
  { key: '', label: 'Semua Antrean' },
  { key: 'diajukan', label: 'Brief Masuk' },
  { key: 'desain_dikerjakan', label: 'Desain & Proofing' },
  { key: 'produksi_qc', label: 'Cetak & QC' },
  { key: 'siap_diambil', label: 'Siap Diambil' },
  { key: 'selesai', label: 'Selesai' },
];

function getStageProgress(status) {
  switch (status) {
    case 'diajukan':
    case 'dijadwalkan':
      return 1;
    case 'desain_dikerjakan':
      return 2;
    case 'produksi_qc':
      return 3;
    case 'siap_diambil':
    case 'selesai':
      return 4;
    default:
      return 0;
  }
}

export function SintesaPage() {
  const { user } = useAuth();
  const isDinas = ['staf', 'kabid'].includes(user?.role);
  const isUmkm = user?.role === 'umkm';

  const [quota, setQuota] = useState({ total: 100, terpakai: 0, sisa: 100 });
  const [loading, setLoading] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // UMKM States
  const [eligibility, setEligibility] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    productId: '',
    jenisFasilitasi: 'desain_kemasan',
    metodeKonsultasi: 'daring',
    jenisBahan: BAHAN_OPTIONS[0],
    ukuranKemasan: '250g (14x22 cm)',
    jumlahCetak: 500,
    kondisiKemasan: '',
    targetPasar: '',
    usulanJadwal: '',
  });
  const [submittingApply, setSubmittingApply] = useState(false);

  // Modal ACC Desain Daring oleh UMKM
  const [accTarget, setAccTarget] = useState(null);
  const [catatanAcc, setCatatanAcc] = useState('');
  const [submittingAcc, setSubmittingAcc] = useState(false);

  // Dinas States
  const [dinasRequests, setDinasRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [actionTarget, setActionTarget] = useState(null);
  const [actionType, setActionType] = useState(null); // 'jadwal' | 'desainer' | 'produksi' | 'siap_diambil' | 'selesai' | 'tolak'
  const [actionPayload, setActionPayload] = useState({
    jadwalFinal: '',
    desainerNama: '',
    tautanDesain: '',
    catatanDesainer: '',
    operatorCetak: 'Unit Mesin Cetak Rotogravure/Digital SINTESA',
    operatorPackaging: 'Unit Finishing Packaging SINTESA',
    estimasiHari: 4,
    qcManajerNama: 'Manajer QC Rumah Kemasan SINTESA',
    catatanQc: 'Cetakan presisi, warna sesuai standar, segel kemasan rapat (Lolos QC).',
    diserahkanOleh: 'Front Office Rumah Kemasan SINTESA',
    catatanHasil: '',
    alasan: '',
  });
  const [actionSubmitting, setActionSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        if (isUmkm) {
          await Promise.all([fetchQuota(), fetchEligibility(), fetchMyRequests()]);
        } else {
          await Promise.all([fetchQuota(), fetchDinasRequests()]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, [isUmkm, statusFilter]);

  const fetchQuota = async () => {
    try {
      const res = await api.get('/sintesa/kuota');
      if (res.data) setQuota(res.data);
    } catch (err) {
      console.warn('Gagal memuat kuota Sintesa:', err);
    }
  };

  const fetchEligibility = async () => {
    try {
      const res = await api.get('/sintesa/syarat');
      setEligibility(res.data);
    } catch (err) {
      console.warn('Gagal memuat syarat Sintesa:', err);
    }
  };

  const fetchMyRequests = async () => {
    try {
      const res = await api.get('/sintesa/mine');
      setMyRequests(res.data?.items || res.data || []);
    } catch (err) {
      console.warn('Gagal memuat pengajuan Sintesa saya:', err);
    }
  };

  const fetchDinasRequests = async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      const res = await api.get('/sintesa', { params });
      setDinasRequests(res.data?.items || res.data || []);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memuat antrean Sintesa');
    }
  };

  const showToast = (msg) => {
    setSuccessMsg(msg);
    setErrorMsg('');
    setTimeout(() => setSuccessMsg(''), 5500);
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmittingApply(true);
      await api.post('/sintesa', {
        productId: applyForm.productId,
        jenisFasilitasi: applyForm.jenisFasilitasi,
        metodeKonsultasi: applyForm.metodeKonsultasi,
        spesifikasiKemasan: {
          jenisBahan: applyForm.jenisBahan,
          ukuranKemasan: applyForm.ukuranKemasan,
          jumlahCetak: Number(applyForm.jumlahCetak) || 500,
        },
        kondisiKemasan: applyForm.kondisiKemasan,
        targetPasar: applyForm.targetPasar,
        ...(applyForm.metodeKonsultasi === 'tatap_muka' && applyForm.usulanJadwal
          ? { usulanJadwal: applyForm.usulanJadwal }
          : {}),
      });
      showToast(
        applyForm.metodeKonsultasi === 'daring'
          ? 'Brief digital terkirim! Anda tidak perlu antre di Front Office — desainer SINTESA akan langsung memproses draf kemasan Anda.'
          : 'Pengajuan fasilitasi & permohonan jadwal konsultasi Rumah Kemasan SINTESA berhasil dikirim.',
      );
      setIsApplyOpen(false);
      setApplyForm({
        productId: '',
        jenisFasilitasi: 'desain_kemasan',
        metodeKonsultasi: 'daring',
        jenisBahan: BAHAN_OPTIONS[0],
        ukuranKemasan: '250g (14x22 cm)',
        jumlahCetak: 500,
        kondisiKemasan: '',
        targetPasar: '',
        usulanJadwal: '',
      });
      fetchMyRequests();
      fetchEligibility();
      fetchQuota();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengajukan layanan Sintesa');
    } finally {
      setSubmittingApply(false);
    }
  };

  const handleApproveDesign = async (e) => {
    e.preventDefault();
    if (!accTarget) return;
    try {
      setSubmittingAcc(true);
      await api.post(`/sintesa/${accTarget._id}/acc-desain`, { catatanAcc });
      showToast(
        'Desain berhasil di-ACC secara daring! Pesanan Anda otomatis diteruskan ke Mesin Cetak & Produksi Packaging tanpa perlu datang ke kantor.',
      );
      setAccTarget(null);
      setCatatanAcc('');
      fetchMyRequests();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menyetujui draf desain');
    } finally {
      setSubmittingAcc(false);
    }
  };

  const handleCancelRequest = async (id) => {
    if (!window.confirm('Batalkan pengajuan kemasan Sintesa ini?')) return;
    try {
      await api.post(`/sintesa/${id}/batalkan`);
      showToast('Pengajuan kemasan berhasil dibatalkan.');
      fetchMyRequests();
      fetchEligibility();
      fetchQuota();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal membatalkan pengajuan');
    }
  };

  const openActionModal = (req, type) => {
    setActionTarget(req);
    setActionType(type);
    setActionPayload({
      jadwalFinal: req.usulanJadwal
        ? new Date(req.usulanJadwal).toISOString().split('T')[0]
        : new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      desainerNama: req.desainerNama || 'Rian Pratama (Desainer Grafis SINTESA)',
      tautanDesain: req.tautanDesain || '',
      catatanDesainer:
        req.catatanDesainer ||
        'Draf kemasan telah disesuaikan standar label P-IRT, Halal, komposisi, dan identitas komoditas Lebak.',
      operatorCetak:
        req.produksiInfo?.operatorCetak || 'Unit Mesin Cetak Rotogravure/Digital SINTESA',
      operatorPackaging:
        req.produksiInfo?.operatorPackaging || 'Unit Finishing Packaging SINTESA',
      estimasiHari: 4,
      qcManajerNama:
        req.produksiInfo?.qcManajerNama || 'H. Deden Suryana (Manajer Rumah Kemasan SINTESA)',
      catatanQc:
        req.produksiInfo?.catatanQc ||
        'Cetakan presisi, warna sesuai draf ACC, dan kerapatan segel kemasan lolos uji.',
      diserahkanOleh: 'Front Office Rumah Kemasan SINTESA',
      catatanHasil: `Diserahkan ${req.spesifikasiKemasan?.jumlahCetak || 500} pcs kemasan terkurasi kepada pelaku UMKM di Front Office.`,
      alasan: '',
    });
  };

  const handleDinasAction = async (e) => {
    e.preventDefault();
    if (!actionTarget || !actionType) return;

    try {
      setActionSubmitting(true);
      if (actionType === 'jadwal') {
        await api.post(`/sintesa/${actionTarget._id}/jadwal`, {
          jadwalFinal: actionPayload.jadwalFinal,
        });
        showToast('Jadwal konsultasi tatap muka berhasil ditetapkan.');
      } else if (actionType === 'desainer') {
        await api.post(`/sintesa/${actionTarget._id}/desainer`, {
          desainerNama: actionPayload.desainerNama,
          tautanDesain: actionPayload.tautanDesain,
          catatanDesainer: actionPayload.catatanDesainer,
        });
        showToast(
          'Desainer ditugaskan, draf proofing dikirim ke UMKM & 1 paket kuota subsidi resmi dipotong atomik.',
        );
      } else if (actionType === 'produksi') {
        await api.post(`/sintesa/${actionTarget._id}/produksi`, {
          operatorCetak: actionPayload.operatorCetak,
          operatorPackaging: actionPayload.operatorPackaging,
          estimasiHari: Number(actionPayload.estimasiHari) || 4,
        });
        showToast('Berhasil diteruskan ke antrean Mesin Cetak (1–4 jam) & Produksi Packaging (3–7 jam).');
      } else if (actionType === 'siap_diambil') {
        await api.post(`/sintesa/${actionTarget._id}/siap-diambil`, {
          qcManajerNama: actionPayload.qcManajerNama,
          catatanQc: actionPayload.catatanQc,
        });
        showToast(
          'Lolos Quality Control Manajer! Notifikasi "Siap Diambil di Front Office" telah dikirim ke UMKM.',
        );
      } else if (actionType === 'selesai') {
        await api.post(`/sintesa/${actionTarget._id}/selesai`, {
          diserahkanOleh: actionPayload.diserahkanOleh,
          catatanHasil: actionPayload.catatanHasil,
        });
        showToast('Serah terima kemasan di Front Office tercatat selesai.');
      } else if (actionType === 'tolak') {
        await api.post(`/sintesa/${actionTarget._id}/tolak`, {
          alasan: actionPayload.alasan,
        });
        showToast('Pengajuan kemasan ditolak.');
      }

      setActionTarget(null);
      setActionType(null);
      fetchDinasRequests();
      fetchQuota();
    } catch (err) {
      setErrorMsg(err.message || 'Gagal memproses tahapan SINTESA');
    } finally {
      setActionSubmitting(false);
    }
  };

  const sisaQuota = Math.max(0, quota.total - (quota.terpakai || 0));
  const quotaPct = Math.round(((quota.terpakai || 0) / (quota.total || 1)) * 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
            Rumah Kemasan SINTESA • Dinkop & UKM Kab. Lebak
          </span>
          <h1 className="text-2xl font-extrabold text-navy-900 mt-1">
            {isDinas
              ? 'Manajemen Jalur Cepat Desain, Produksi & QC Kemasan'
              : 'Layanan Digital Desain & Subsidi Kemasan SINTESA'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Transformasi digital SOP Rumah Kemasan: tanpa antre pendataan Front Office, ACC desain
            dari rumah, cukup 1x datang saat kemasan siap diambil.
          </p>
        </div>

        {isUmkm && (
          <Button
            variant="primary"
            onClick={() => setIsApplyOpen(true)}
            disabled={!eligibility?.eligible}
            className="gap-2 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Ajukan Brief Kemasan Digital</span>
          </Button>
        )}
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-3">
          <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Hero Kuota Subsidi + Inovasi Pemangkasan Alur SOP SINTESA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 bg-gradient-to-br from-navy-900 to-slate-800 text-white p-6 shadow-md border-none flex flex-col justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 bg-amber-400/10 px-3 py-1 rounded-full border border-amber-400/20">
              <PackageCheck className="w-3.5 h-3.5" /> Kuota Subsidi Cetak {quota.tahun || 2026}
            </span>
            <h2 className="text-2xl font-extrabold text-white pt-1">
              Tersisa {sisaQuota} dari {quota.total} Paket
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Fasilitasi desain grafis & subsidi cetak kemasan perdana gratis bagi produk terkurasi
              Grade A/B (1 paket komoditas per UMKM setiap tahun anggaran).
            </p>
          </div>

          <div className="mt-5 bg-white/10 p-3.5 rounded-xl border border-white/10">
            <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-1.5">
              <span>Kuota Terpakai</span>
              <span>
                {quota.terpakai} paket ({quotaPct}%)
              </span>
            </div>
            <div className="h-2 w-full bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        </Card>

        {/* Ringkasan Efisiensi Digitalisasi SOP SINTESA (7 Tahap Fisik -> 4 Tahap Digital) */}
        <Card className="lg:col-span-7 p-5 border-slate-200 bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-navy-900 uppercase tracking-wide">
                  Pemangkasan Birokrasi SOP Rumah Kemasan SINTESA
                </h3>
                <p className="text-[11px] text-slate-500">
                  Menyederhanakan 7 tahap antrean manual menjadi 4 tahap terintegrasi (hemat 2–3x
                  perjalanan kecamatan ke Rangkasbitung)
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="font-bold text-navy-900">1. Brief Digital Otomatis (0 Menit Antre FO)</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Profil, NIB & SK Kurasi terisi otomatis; memangkas antre Front Office (5–10 mnt) &
                konsultasi fisik (20–45 mnt).
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="font-bold text-navy-900">2. Desain & ACC Daring (SLA 1–4 Jam)</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Desainer mengunggah draf kemasan; UMKM cukup klik <strong>ACC Desain</strong> dari
                rumah tanpa bolak-balik kantor.
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <p className="font-bold text-navy-900">3. Lacak Cetak, Produksi & QC Manajer</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Transparansi antrean Mesin Cetak (1–4 jam), Packaging (3–7 jam), dan Quality
                Control Manajer (1–3 jam).
              </p>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
              <p className="font-bold text-emerald-900">4. Cukup 1x Datang Saat Siap Diambil</p>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                Notifikasi otomatis begitu lolos QC (3–5 hari kerja) untuk serah terima produk
                kemasan di Front Office.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* ====================================================================== */}
      {/* TAMPILAN PELAKU UMKM */}
      {/* ====================================================================== */}
      {isUmkm && (
        <div className="space-y-6">
          {eligibility && !eligibility.eligible && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Status Kelayakan Fasilitasi Kemasan SINTESA:
              </p>
              <ul className="list-disc pl-6 space-y-0.5 text-slate-700">
                {eligibility.reasons?.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-4">
            <h3 className="text-base font-extrabold text-navy-900">
              Pelacakan Pesanan & Fasilitasi Kemasan Saya
            </h3>

            {loading ? (
              <Card className="p-8 text-center text-slate-400 text-xs">
                Memuat data pengajuan Rumah Kemasan SINTESA...
              </Card>
            ) : myRequests.length === 0 ? (
              <Card className="p-8 text-center text-slate-400 text-xs">
                Anda belum mengajukan fasilitasi desain & cetak kemasan Rumah Kemasan SINTESA pada
                periode ini.
              </Card>
            ) : (
              <div className="space-y-4">
                {myRequests.map((req) => {
                  const canCancel = ['diajukan', 'dijadwalkan'].includes(req.status);
                  const stage = getStageProgress(req.status);

                  return (
                    <Card key={req._id} className="p-5 overflow-hidden space-y-4">
                      {/* Header Kartu Pesanan */}
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-xs text-navy-900 bg-slate-100 px-2.5 py-0.5 rounded">
                              {req.kode}
                            </span>
                            <Badge status={req.status} />
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                              {req.metodeKonsultasi === 'tatap_muka'
                                ? 'Konsultasi Tatap Muka'
                                : 'Jalur Cepat Daring (Tanpa Antre FO)'}
                            </span>
                          </div>
                          <h4 className="text-base font-extrabold text-navy-900 pt-0.5">
                            {req.productId?.nama || 'Produk Komoditas Terkurasi'}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span>
                              Fasilitasi:{' '}
                              <strong className="text-slate-700 uppercase">
                                {req.jenisFasilitasi?.replace('_', ' ')}
                              </strong>
                            </span>
                            {req.spesifikasiKemasan?.jenisBahan && (
                              <span>
                                Spesifikasi:{' '}
                                <strong className="text-slate-700">
                                  {req.spesifikasiKemasan.jenisBahan} ({req.spesifikasiKemasan.ukuranKemasan} &bull;{' '}
                                  {req.spesifikasiKemasan.jumlahCetak || 500} pcs)
                                </strong>
                              </span>
                            )}
                            <span>Target Pasar: {req.targetPasar}</span>
                          </div>
                        </div>

                        {canCancel && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 self-start shrink-0"
                            onClick={() => handleCancelRequest(req._id)}
                          >
                            Batalkan Pengajuan
                          </Button>
                        )}
                      </div>

                      {/* Kotak Aksi Interaktif UMKM: ACC Desain Daring (Saat status = desain_dikerjakan) */}
                      {req.status === 'desain_dikerjakan' && (
                        <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="space-y-1 text-xs">
                            <p className="font-extrabold text-purple-950 flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4 text-purple-700" />
                              Draf Desain Kemasan Siap Ditinjau Secara Daring!
                            </p>
                            <p className="text-purple-900">
                              Desainer: <strong>{req.desainerNama || 'Tim Grafis SINTESA'}</strong>
                              {req.catatanDesainer ? ` — "${req.catatanDesainer}"` : ''}
                            </p>
                            {req.tautanDesain && (
                              <a
                                href={req.tautanDesain}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-purple-700 font-bold underline pt-0.5"
                              >
                                <ExternalLink className="w-3.5 h-3.5" /> Buka Pratinjau Berkas Desain
                              </a>
                            )}
                          </div>
                          <Button
                            variant="primary"
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0 gap-1.5"
                            onClick={() => {
                              setAccTarget(req);
                              setCatatanAcc('');
                            }}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Setujui Desain (ACC Masuk Cetak)</span>
                          </Button>
                        </div>
                      )}

                      {/* Kotak Notifikasi Siap Diambil di Front Office (Saat status = siap_diambil) */}
                      {req.status === 'siap_diambil' && (
                        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="space-y-1 text-xs">
                            <p className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-emerald-700" />
                              Lolos Quality Control Manajer — Kemasan Siap Diambil di Front Office!
                            </p>
                            <p className="text-emerald-900">
                              Pemeriksa QC:{' '}
                              <strong>
                                {req.produksiInfo?.qcManajerNama || 'Manajer Rumah Kemasan SINTESA'}
                              </strong>{' '}
                              &bull; {req.produksiInfo?.catatanQc}
                            </p>
                            <p className="text-[11px] text-emerald-800 font-semibold">
                              Silakan datang ke Front Office Rumah Kemasan SINTESA pada jam kerja
                              dengan menunjukkan kode pesanan <strong>{req.kode}</strong>.
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Pelacak 4 Tahap Digital SOP SINTESA */}
                      <div>
                        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                          Progres Jalur Cepat Rumah Kemasan SINTESA:
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                          <div
                            className={`p-3 rounded-xl border ${
                              stage >= 1
                                ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-bold mb-1">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>1. Brief & Konsultasi</span>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              {req.metodeKonsultasi === 'tatap_muka' && req.jadwalFinal
                                ? `Jadwal: ${new Date(req.jadwalFinal).toLocaleDateString('id-ID')}`
                                : 'Data NIB & brief terverifikasi digital'}
                            </p>
                          </div>

                          <div
                            className={`p-3 rounded-xl border ${
                              stage >= 2
                                ? stage === 2
                                  ? 'bg-purple-50 border-purple-200 text-purple-950'
                                  : 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-bold mb-1">
                              {stage >= 2 ? (
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 ${
                                    stage === 2 ? 'text-purple-600' : 'text-emerald-600'
                                  }`}
                                />
                              ) : (
                                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <span>2. Desain & ACC Daring</span>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              {req.desainerNama
                                ? `${req.desainerNama} (SLA 1–4 jam)`
                                : 'Menunggu alokasi desainer'}
                            </p>
                          </div>

                          <div
                            className={`p-3 rounded-xl border ${
                              stage >= 3
                                ? stage === 3
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                                  : 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-bold mb-1">
                              {stage >= 3 ? (
                                <Printer
                                  className={`w-4 h-4 shrink-0 ${
                                    stage === 3 ? 'text-indigo-600' : 'text-emerald-600'
                                  }`}
                                />
                              ) : (
                                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <span>3. Cetak, Produksi & QC</span>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              {stage >= 3
                                ? 'Cetak (1–4j) • Packaging (3–7j) • QC (1–3j)'
                                : 'Menunggu ACC desain UMKM'}
                            </p>
                          </div>

                          <div
                            className={`p-3 rounded-xl border ${
                              stage >= 4
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-bold mb-1">
                              {stage >= 4 ? (
                                <PackageCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : (
                                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                              )}
                              <span>
                                {req.status === 'selesai'
                                  ? '4. Selesai Diserahkan'
                                  : '4. Siap Diambil (FO)'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600">
                              {req.status === 'selesai'
                                ? 'Telah diterima pelaku UMKM'
                                : req.status === 'siap_diambil'
                                ? 'Siap diambil di Front Office (1x kunjungan)'
                                : 'Estimasi 3–5 hari kerja'}
                            </p>
                          </div>
                        </div>

                        {req.alasanTolak && (
                          <div className="mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
                            <strong>Alasan Penolakan:</strong> {req.alasanTolak}
                          </div>
                        )}
                        {req.catatanHasil && (
                          <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs">
                            <strong>Berita Acara Penyerahan Front Office:</strong> {req.catatanHasil}
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================== */}
      {/* TAMPILAN STAF / KABID DINAS */}
      {/* ====================================================================== */}
      {isDinas && (
        <div className="space-y-4">
          {/* Pill Filter Bar Tanpa Native Select */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-navy-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Button variant="outline" size="sm" onClick={fetchDinasRequests} className="text-xs">
              Segarkan Antrean
            </Button>
          </div>

          {/* Tabel Antrean Terpadu SINTESA */}
          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Memuat antrean operasional Rumah Kemasan SINTESA...
                </div>
              ) : dinasRequests.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Tidak ada permohonan kemasan pada tahapan ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-3">Kode & Unit UMKM</th>
                        <th className="px-4 py-3">Produk & Spesifikasi Cetak</th>
                        <th className="px-4 py-3">Metode</th>
                        <th className="px-4 py-3">PIC Tahapan (SOP)</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Tindakan Cepat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {dinasRequests.map((req) => (
                        <tr key={req._id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-4">
                            <span className="font-mono font-bold text-navy-900 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                              {req.kode}
                            </span>
                            <p className="font-bold text-navy-900 mt-1">
                              {req.businessId?.namaUsaha || 'UMKM Binaan'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Kec. {req.businessId?.kecamatan || '-'} &bull; NIB{' '}
                              {req.businessId?.nib || '-'}
                            </p>
                          </td>
                          <td className="px-4 py-4 max-w-xs">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-slate-800">
                                {req.productId?.nama || 'Produk'}
                              </p>
                              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Grade {req.productId?.gradeKurasi || 'A'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 mt-0.5">
                              {req.spesifikasiKemasan?.jenisBahan || 'Kemasan Standar Ritel'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Ukuran {req.spesifikasiKemasan?.ukuranKemasan || '250g'} &bull;{' '}
                              <strong>{req.spesifikasiKemasan?.jumlahCetak || 500} pcs</strong>
                            </p>
                            {req.kondisiKemasan && (
                              <p
                                className="text-[11px] text-slate-500 italic truncate mt-0.5 max-w-[260px]"
                                title={`Brief: ${req.kondisiKemasan} | Pasar: ${req.targetPasar}`}
                              >
                                &ldquo;{req.kondisiKemasan}&rdquo;
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${
                                req.metodeKonsultasi === 'tatap_muka'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-blue-50 text-blue-700'
                              }`}
                            >
                              {req.metodeKonsultasi === 'tatap_muka'
                                ? 'Tatap Muka'
                                : 'Daring Cepat'}
                            </span>
                          </td>
                          <td className="px-4 py-4 text-[11px]">
                            {req.desainerNama ? (
                              <p className="text-slate-800 font-semibold">{req.desainerNama}</p>
                            ) : (
                              <p className="text-slate-400">Menunggu penugasan desainer</p>
                            )}
                            {req.accDesainAt && (
                              <p className="text-emerald-700 font-semibold mt-0.5">
                                ✓ Desain di-ACC UMKM
                              </p>
                            )}
                            {req.produksiInfo?.qcManajerNama && (
                              <p className="text-indigo-700 mt-0.5">
                                QC: {req.produksiInfo.qcManajerNama}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            <Badge status={req.status} />
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              {req.status === 'diajukan' && (
                                <>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    className="text-[11px] px-2.5 py-1 bg-purple-600 hover:bg-purple-700"
                                    onClick={() => openActionModal(req, 'desainer')}
                                  >
                                    Langsung Proses Desain
                                  </Button>
                                  {req.metodeKonsultasi === 'tatap_muka' && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-[11px] px-2.5 py-1"
                                      onClick={() => openActionModal(req, 'jadwal')}
                                    >
                                      Jadwalkan
                                    </Button>
                                  )}
                                </>
                              )}

                              {req.status === 'dijadwalkan' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  className="text-[11px] px-2.5 py-1 bg-purple-600 hover:bg-purple-700"
                                  onClick={() => openActionModal(req, 'desainer')}
                                >
                                  Tugaskan Desainer
                                </Button>
                              )}

                              {req.status === 'desain_dikerjakan' && (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-[11px] px-2.5 py-1"
                                    onClick={() => openActionModal(req, 'desainer')}
                                  >
                                    Update Draf
                                  </Button>
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    className="text-[11px] px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700"
                                    onClick={() => openActionModal(req, 'produksi')}
                                  >
                                    Masuk Cetak & Produksi
                                  </Button>
                                </>
                              )}

                              {req.status === 'produksi_qc' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  className="text-[11px] px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700"
                                  onClick={() => openActionModal(req, 'siap_diambil')}
                                >
                                  Lolos QC & Siap Diambil
                                </Button>
                              )}

                              {req.status === 'siap_diambil' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  className="text-[11px] px-2.5 py-1 bg-navy-900 hover:bg-navy-800"
                                  onClick={() => openActionModal(req, 'selesai')}
                                >
                                  Serahkan Kemasan (FO)
                                </Button>
                              )}

                              {['diajukan', 'dijadwalkan'].includes(req.status) && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-[11px] px-2.5 py-1 text-rose-600 border-rose-200 hover:bg-rose-50"
                                  onClick={() => openActionModal(req, 'tolak')}
                                >
                                  Tolak
                                </Button>
                              )}

                              <Button
                                variant="outline"
                                size="sm"
                                className="text-[11px] px-2.5 py-1 text-slate-600"
                                onClick={() => openActionModal(req, 'detail')}
                              >
                                Brief
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ====================================================================== */}
      {/* MODAL AJUKAN BRIEF KEMASAN DIGITAL (UMKM) */}
      {/* ====================================================================== */}
      <Modal
        isOpen={isApplyOpen}
        onClose={() => setIsApplyOpen(false)}
        title="Formulir Digital Desain & Subsidi Kemasan SINTESA"
        size="lg"
      >
        <form onSubmit={handleApplySubmit} className="space-y-4">
          {/* Identitas Usaha Otomatis — Bukti 0 Antre Pendataan Front Office */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-start gap-3 text-xs">
            <div className="w-8 h-8 rounded-lg bg-navy-900 text-amber-400 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <p className="font-bold text-navy-900">
                Pendataan Front Office Terisi Otomatis (Tanpa Antre Registrasi)
              </p>
              <p className="text-slate-600">
                Unit Usaha: <strong>{eligibility?.profil?.namaUsaha || user?.nama}</strong> &bull;
                NIB Valid: <strong>{eligibility?.profil?.nib || 'Terverifikasi'}</strong> &bull;
                Kec. {eligibility?.profil?.kecamatan || 'Lebak'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Pilih Produk Terkurasi <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={applyForm.productId}
                onChange={(e) => setApplyForm({ ...applyForm, productId: e.target.value })}
                className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-300 bg-white focus:outline-navy-900"
              >
                <option value="">-- Pilih Produk Terkurasi Anda --</option>
                {(eligibility?.eligibleProducts || eligibility?.products || []).map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.nama} (Grade {p.gradeKurasi || 'A'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Lingkup Fasilitasi <span className="text-rose-500">*</span>
              </label>
              <select
                value={applyForm.jenisFasilitasi}
                onChange={(e) => setApplyForm({ ...applyForm, jenisFasilitasi: e.target.value })}
                className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-300 bg-white focus:outline-navy-900"
              >
                <option value="desain_kemasan">Desain & Cetak Kemasan Utuh</option>
                <option value="desain_label">Desain & Cetak Label Stiker</option>
                <option value="keduanya">Paket Lengkap (Kemasan & Label)</option>
              </select>
            </div>
          </div>

          {/* Pilihan Metode Konsultasi: Daring Cepat (Default) vs Tatap Muka */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Metode Konsultasi Pemesanan <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setApplyForm({ ...applyForm, metodeKonsultasi: 'daring' })}
                className={`text-left p-3 rounded-xl border text-xs transition cursor-pointer ${
                  applyForm.metodeKonsultasi === 'daring'
                    ? 'border-navy-900 bg-navy-900/5 ring-1 ring-navy-900'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="font-bold text-navy-900 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  Brief & Proofing Daring Cepat (Direkomendasikan)
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Langsung masuk antrean desainer & ACC draf dari rumah. Hanya 1x datang saat ambil.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setApplyForm({ ...applyForm, metodeKonsultasi: 'tatap_muka' })}
                className={`text-left p-3 rounded-xl border text-xs transition cursor-pointer ${
                  applyForm.metodeKonsultasi === 'tatap_muka'
                    ? 'border-navy-900 bg-navy-900/5 ring-1 ring-navy-900'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="font-bold text-navy-900">Sesi Tatap Muka di Rumah Kemasan</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Bawa sampel produk fisik untuk diskusi langsung (20–45 menit) di kantor SINTESA.
                </p>
              </button>
            </div>
          </div>

          {applyForm.metodeKonsultasi === 'tatap_muka' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Usulan Tanggal Kunjungan Konsultasi <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                required
                value={applyForm.usulanJadwal}
                onChange={(e) => setApplyForm({ ...applyForm, usulanJadwal: e.target.value })}
              />
              <span className="text-[10px] text-slate-400">Minimal 2 hari ke depan (hari kerja)</span>
            </div>
          )}

          {/* Spesifikasi Teknis Kemasan */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <p className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-slate-600" /> Spesifikasi Teknis Kemasan & Kuantitas
              Subsidi
            </p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jenis Bahan Kemasan
                </label>
                <select
                  value={applyForm.jenisBahan}
                  onChange={(e) => setApplyForm({ ...applyForm, jenisBahan: e.target.value })}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {BAHAN_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ukuran / Gramasi
                </label>
                <Input
                  required
                  placeholder="Mis: 250g (14x22 cm)"
                  value={applyForm.ukuranKemasan}
                  onChange={(e) => setApplyForm({ ...applyForm, ukuranKemasan: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jumlah Subsidi (pcs)
                </label>
                <Input
                  type="number"
                  min={50}
                  max={1000}
                  required
                  value={applyForm.jumlahCetak}
                  onChange={(e) => setApplyForm({ ...applyForm, jumlahCetak: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Target Pasar & Kanal Distribusi <span className="text-rose-500">*</span>
            </label>
            <Input
              required
              placeholder="Contoh: Ritel Modern Alfamart, Hotel Banten, & Pusat Oleh-oleh"
              value={applyForm.targetPasar}
              onChange={(e) => setApplyForm({ ...applyForm, targetPasar: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Brief Kebutuhan Desain & Kendala Kemasan Saat Ini <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              placeholder="Tuliskan warna dominan yang diinginkan, informasi pada label, serta kendala kemasan lama..."
              value={applyForm.kondisiKemasan}
              onChange={(e) => setApplyForm({ ...applyForm, kondisiKemasan: e.target.value })}
              className="w-full text-xs p-3 rounded-lg border border-slate-300 focus:outline-navy-900"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsApplyOpen(false)}
              disabled={submittingApply}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={submittingApply} className="gap-1.5">
              <Send className="w-3.5 h-3.5" />
              <span>{submittingApply ? 'Mengirim Brief...' : 'Kirim Brief Kemasan Digital'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* ====================================================================== */}
      {/* MODAL ACC DESAIN DARING OLEH UMKM */}
      {/* ====================================================================== */}
      <Modal
        isOpen={!!accTarget}
        onClose={() => setAccTarget(null)}
        title="Konfirmasi Persetujuan (ACC) Draf Desain Kemasan"
        size="md"
      >
        <form onSubmit={handleApproveDesign} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
            <p className="font-bold">
              {accTarget?.kode} &bull; {accTarget?.productId?.nama}
            </p>
            <p className="text-emerald-800">
              Dengan menyetujui draf ini secara daring, pesanan Anda (
              <strong>{accTarget?.spesifikasiKemasan?.jumlahCetak || 500} pcs</strong>) langsung
              masuk ke <strong>Mesin Cetak & Produksi Packaging SINTESA</strong> tanpa perlu datang
              ke kantor.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Persetujuan untuk Operator Cetak (Opsional)
            </label>
            <Input
              placeholder="Contoh: Penulisan komposisi, nomor P-IRT, dan warna sudah sesuai, silakan naik cetak."
              value={catatanAcc}
              onChange={(e) => setCatatanAcc(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" onClick={() => setAccTarget(null)}>
              Tinjau Kembali
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={submittingAcc}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {submittingAcc ? 'Memproses ACC...' : 'Setujui & Naik Cetak Sekarang'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ====================================================================== */}
      {/* MODAL TINDAKAN OPERASIONAL DINAS (SOP SINTESA) */}
      {/* ====================================================================== */}
      <Modal
        isOpen={!!actionTarget && !!actionType}
        onClose={() => {
          setActionTarget(null);
          setActionType(null);
        }}
        title={
          actionType === 'detail'
            ? 'Rincian Brief UMKM & Jejak Riwayat SOP SINTESA'
            : actionType === 'jadwal'
            ? 'Tetapkan Jadwal Konsultasi Tatap Muka'
            : actionType === 'desainer'
            ? 'Tugaskan Desainer & Kirim Draf Proofing (SLA 1–4 Jam)'
            : actionType === 'produksi'
            ? 'Teruskan ke Mesin Cetak & Produksi Packaging'
            : actionType === 'siap_diambil'
            ? 'Verifikasi Quality Control (QC) Manajer & Siap Diambil'
            : actionType === 'selesai'
            ? 'Catat Penyerahan Kemasan oleh Front Office'
            : 'Tolak Pengajuan Kemasan SINTESA'
        }
        size="md"
      >
        <form onSubmit={handleDinasAction} className="space-y-4">
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
            <p>
              Kode: <strong>{actionTarget?.kode}</strong> &bull; UMKM:{' '}
              <strong>{actionTarget?.businessId?.namaUsaha}</strong> (NIB{' '}
              {actionTarget?.businessId?.nib || '-'})
            </p>
            <p>
              Produk: <strong>{actionTarget?.productId?.nama}</strong> (
              {actionTarget?.spesifikasiKemasan?.jumlahCetak || 500} pcs &bull;{' '}
              {actionTarget?.spesifikasiKemasan?.jenisBahan || 'Kemasan Subsidi'} &bull;{' '}
              {actionTarget?.spesifikasiKemasan?.ukuranKemasan || '250g'})
            </p>
            <p className="pt-1 border-t border-slate-200/80 text-slate-700">
              <strong>Target Pasar:</strong> {actionTarget?.targetPasar || '-'}
            </p>
            <p className="text-slate-700">
              <strong>Brief / Kendala Kemasan UMKM:</strong> {actionTarget?.kondisiKemasan || '-'}
            </p>
          </div>

          {actionType === 'detail' && (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              <p className="text-xs font-bold text-navy-900">Jejak Audit Tahapan SINTESA:</p>
              {(actionTarget?.timeline || []).map((t, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg border border-slate-100 bg-white text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <Badge status={t.status} size="sm" />
                    <span className="text-[10px] text-slate-400">
                      {t.at ? new Date(t.at).toLocaleString('id-ID') : '-'}
                    </span>
                  </div>
                  <p className="text-slate-600 pt-1">{t.catatan}</p>
                </div>
              ))}
            </div>
          )}

          {actionType === 'jadwal' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Konsultasi di Rumah Kemasan <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                required
                value={actionPayload.jadwalFinal}
                onChange={(e) =>
                  setActionPayload({ ...actionPayload, jadwalFinal: e.target.value })
                }
              />
            </div>
          )}

          {actionType === 'desainer' && (
            <div className="space-y-3">
              {['diajukan', 'dijadwalkan'].includes(actionTarget?.status) && (
                <div className="p-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-lg text-xs">
                  <strong>Pemotongan Kuota Atomik:</strong> Menugaskan desainer akan memotong{' '}
                  <strong>1 paket kuota subsidi cetak</strong> dan mengirimkan notifikasi proofing
                  daring ke akun UMKM.
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Desainer Rumah Kemasan SINTESA <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  placeholder="Contoh: Rian Pratama (Desainer Grafis SINTESA)"
                  value={actionPayload.desainerNama}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, desainerNama: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tautan Pratinjau Draf Desain (Opsional)
                </label>
                <Input
                  placeholder="https://sintesa.lebakkab.go.id/proofing/draf-kemasan.pdf"
                  value={actionPayload.tautanDesain}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, tautanDesain: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Proofing untuk Ditinjau UMKM
                </label>
                <textarea
                  rows={2}
                  value={actionPayload.catatanDesainer}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, catatanDesainer: e.target.value })
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {actionType === 'produksi' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Unit / Operator Mesin Cetak (SOP SLA: 1–4 Jam)
                </label>
                <Input
                  required
                  value={actionPayload.operatorCetak}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, operatorCetak: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Unit / Operator Produksi Packaging (SOP SLA: 3–7 Jam)
                </label>
                <Input
                  required
                  value={actionPayload.operatorPackaging}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, operatorPackaging: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          {actionType === 'siap_diambil' && (
            <div className="space-y-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs">
                Setelah dinyatakan <strong>Lolos Quality Control (SLA 1–3 Jam)</strong>, sistem
                otomatis mengabari UMKM agar datang 1x ke Front Office untuk mengambil kemasan.
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pejabat / Manajer Quality Control <span className="text-rose-500">*</span>
                </label>
                <Input
                  required
                  value={actionPayload.qcManajerNama}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, qcManajerNama: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Pemeriksaan Mutu Kemasan
                </label>
                <textarea
                  rows={2}
                  required
                  value={actionPayload.catatanQc}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, catatanQc: e.target.value })
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {actionType === 'selesai' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Petugas Front Office yang Menyerahkan
                </label>
                <Input
                  required
                  value={actionPayload.diserahkanOleh}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, diserahkanOleh: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Catatan Berita Acara Serah Terima <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={actionPayload.catatanHasil}
                  onChange={(e) =>
                    setActionPayload({ ...actionPayload, catatanHasil: e.target.value })
                  }
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
                />
              </div>
            </div>
          )}

          {actionType === 'tolak' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Penolakan <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                placeholder="Tuliskan alasan penolakan agar pelaku UMKM dapat memperbaikinya..."
                value={actionPayload.alasan}
                onChange={(e) => setActionPayload({ ...actionPayload, alasan: e.target.value })}
                className="w-full text-xs p-2.5 rounded-lg border border-slate-300"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setActionTarget(null);
                setActionType(null);
              }}
            >
              {actionType === 'detail' ? 'Tutup' : 'Batal'}
            </Button>
            {actionType !== 'detail' && (
              <Button type="submit" variant="primary" disabled={actionSubmitting}>
                {actionSubmitting ? 'Menyimpan...' : 'Simpan & Lanjutkan Tahap'}
              </Button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default SintesaPage;
