// ============================================================================
// [PBI-04] Antrean Kurasi & Stepper 4 Tahap Verifikasi Mutu Dinas (FR-04)
// PIC: Abdullah | Terintegrasi penuh dengan rules.js, PATCH /tahap/1..3, Foto WebP & Dasbor Dinas
// ============================================================================

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileCheck,
  CheckCircle2,
  UserCheck,
  Award,
  ExternalLink,
  FileText,
  ImageOff,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Alert } from '../../components/ui/Alert.jsx';

const FILTER_TABS = [
  { value: 'all', label: 'Semua Pengajuan' },
  { value: 'menunggu_verifikasi', label: 'Menunggu Verifikasi' },
  { value: 'dalam_pemeriksaan', label: 'Dalam Pemeriksaan' },
  { value: 'menunggu_approval', label: 'Menunggu Approval Kabid' },
  { value: 'disetujui', label: 'Disetujui (SK Terbit)' },
  { value: 'perlu_revisi', label: 'Perlu Revisi' },
];

const BUTIR_LABELS = {
  profil: 'Profil & Identitas Usaha',
  nib: 'Salinan NIB OSS-RBA (13 Digit)',
  spp_irt: 'Sertifikat Pangan P-IRT (Dinkes Kab. Lebak)',
  halal: 'Sertifikat Halal BPJPH',
  hak_merek: 'Sertifikat HKI Merek Dagang (DJKI Kemenkum)',
  uji_umur_simpan: 'Laporan Uji Mutu & Umur Simpan (PT Cipta Karya Pangan Pasundan)',
  kemasan_label: 'Foto Produk, Kelayakan Kemasan & Label',
};

const TAHAP_BUTIR = {
  1: ['profil'],
  2: ['nib', 'spp_irt', 'halal', 'hak_merek'],
  3: ['uji_umur_simpan', 'kemasan_label'],
};

const BUTIR_DOKUMEN = ['nib', 'spp_irt', 'halal', 'uji_umur_simpan', 'hak_merek'];

function stageOfKey(kunci) {
  if (TAHAP_BUTIR[1].includes(kunci)) return 1;
  if (TAHAP_BUTIR[2].includes(kunci)) return 2;
  return 3;
}

export function KurasiDinasPage() {
  const { user } = useAuth();
  const isKabid = user?.role === 'kabid';
  const [searchParams, setSearchParams] = useSearchParams();

  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState(searchParams.get('status') || 'all');

  const [activeModal, setActiveModal] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [modalErr, setModalErr] = useState(null);
  const [actionMsg, setActionMsg] = useState(null);
  const [actionErr, setActionErr] = useState(null);

  // State Pemeriksaan 4 Tahap
  const [stepModal, setStepModal] = useState(1);
  const [draftChecks, setDraftChecks] = useState({});
  const [savingStage, setSavingStage] = useState(false);
  const [rekomendasi, setRekomendasi] = useState('setuju');
  const [butirRevisi, setButirRevisi] = useState([]);
  const [catatan, setCatatan] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('A');
  const [submitting, setSubmitting] = useState(false);

  const hydrateDetail = (detail) => {
    setActiveModal(detail);
    const na = new Set(detail.butirTidakBerlaku || []);
    const nextDraft = {};
    const initialRevisi = [];

    Object.keys(BUTIR_LABELS).forEach((k) => {
      if (na.has(k)) {
        nextDraft[k] = { status: 'na', catatan: '' };
        return;
      }
      const cur = detail.checks?.[k];
      const st =
        cur?.status && cur.status !== 'belum' && cur.status !== 'na' ? cur.status : 'valid';
      nextDraft[k] = { status: st, catatan: cur?.catatan || '' };
      if (cur?.status === 'perlu_revisi' || cur?.status === 'tidak_valid') {
        initialRevisi.push(k);
      }
    });

    setDraftChecks(nextDraft);
    setButirRevisi(initialRevisi);
    const sysGrade = detail.keputusan?.grade || detail.gradeUsulanSistem || 'A';
    setSelectedGrade(sysGrade);
  };

  const openSubmissionModal = async (subOrId) => {
    const subId = typeof subOrId === 'string' ? subOrId : subOrId?.id || subOrId?._id;
    if (!subId) return;
    setModalErr(null);
    setCatatan('');
    setRekomendasi('setuju');
    setLoadingDetail(true);

    try {
      const res = await api.get(`/kurasi/${subId}`);
      const detail = res.data;
      hydrateDetail(detail);
      setStepModal(
        detail.status === 'disetujui' || (isKabid && detail.status === 'menunggu_approval')
          ? 4
          : Math.min(Math.max(detail.tahapAktif || 1, 1), 4),
      );
    } catch (e) {
      setActionErr(e.message || 'Gagal memuat detail pengajuan kurasi');
    } finally {
      setLoadingDetail(false);
    }
  };

  const loadSubmissions = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/kurasi?status=${filterStatus}&limit=50`);
      const list = Array.isArray(res.data) ? res.data : res.data?.items || [];
      setSubmissions(list);

      const openId = searchParams.get('open');
      if (openId) {
        await openSubmissionModal(openId);
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('open');
        setSearchParams(nextParams, { replace: true });
      }
    } catch (e) {
      setActionErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
  }, [filterStatus]);

  const handleClaim = async (id) => {
    try {
      await api.post(`/kurasi/${id}/ambil`);
      setActionMsg('Pengajuan kurasi berhasil Anda ambil untuk pemeriksaan berkas.');
      loadSubmissions();
    } catch (e) {
      setActionErr(e.message || 'Gagal mengambil pengajuan');
    }
  };

  const updateDraftItem = (kunci, patch) => {
    setDraftChecks((prev) => {
      const next = { ...prev, [kunci]: { ...(prev[kunci] || { status: 'valid', catatan: '' }), ...patch } };
      const st = next[kunci].status;
      if (st === 'perlu_revisi' || st === 'tidak_valid') {
        setButirRevisi(( list ) => (list.includes(kunci) ? list : [...list, kunci]));
      } else {
        setButirRevisi((list) => list.filter((x) => x !== kunci));
      }
      return next;
    });
  };

  const getApplicableKeysForStage = (detail, stageNum, checksMap) => {
    const na = new Set(detail.butirTidakBerlaku || []);
    const wajib = new Set(detail.butirWajib || []);
    const uploadedTypes = new Set((detail.dokumen || []).map((d) => d.jenis));

    return (TAHAP_BUTIR[stageNum] || []).filter((k) => {
      if (na.has(k)) return false;
      if (BUTIR_DOKUMEN.includes(k) && !uploadedTypes.has(k)) {
        // Dokumen opsional (mis. hak_merek kriya) yang tidak diunggah dilewati
        if (!wajib.has(k)) return false;
      }
      return Boolean(checksMap[k]);
    });
  };

  const ensureClaimed = async (detail) => {
    const id = detail.id || detail._id;
    if (detail.status === 'menunggu_verifikasi') {
      await api.post(`/kurasi/${id}/ambil`);
      const refreshed = await api.get(`/kurasi/${id}`);
      return refreshed.data;
    }
    return detail;
  };

  const handleSaveStage = async (stageNum, nextStep) => {
    if (!activeModal) return;
    setModalErr(null);

    // Jika status sudah disetujui / perlu_revisi (hanya lihat), langsung pindah tab
    if (!['menunggu_verifikasi', 'dalam_pemeriksaan', 'menunggu_approval'].includes(activeModal.status)) {
      setStepModal(nextStep);
      return;
    }
    if (activeModal.status === 'menunggu_approval' && !isKabid) {
      setStepModal(nextStep);
      return;
    }

    const keys = getApplicableKeysForStage(activeModal, stageNum, draftChecks);
    for (const k of keys) {
      const item = draftChecks[k];
      if (item.status !== 'valid' && (!item.catatan || item.catatan.trim().length < 3)) {
        setModalErr(`Isi catatan minimal 3 karakter untuk butir "${BUTIR_LABELS[k]}".`);
        return;
      }
    }

    setSavingStage(true);
    try {
      const curDetail = await ensureClaimed(activeModal);
      const id = curDetail.id || curDetail._id;
      if (keys.length > 0) {
        const payloadItems = keys.map((k) => ({
          kunci: k,
          status: draftChecks[k].status,
          ...(draftChecks[k].catatan?.trim() ? { catatan: draftChecks[k].catatan.trim() } : {}),
        }));
        const res = await api.patch(`/kurasi/${id}/tahap/${stageNum}`, { items: payloadItems });
        hydrateDetail(res.data);
      } else {
        hydrateDetail(curDetail);
      }
      setStepModal(nextStep);
      loadSubmissions();
    } catch (e) {
      setModalErr(e.message || `Gagal menyimpan pemeriksaan Tahap ${stageNum}`);
    } finally {
      setSavingStage(false);
    }
  };

  // Sinkronkan butir yang belum tersimpan di server sebelum kirim rekomendasi / keputusan
  const syncPendingChecks = async (detail, mode, targetRevisiKeys, fallbackNote) => {
    let cur = await ensureClaimed(detail);
    const id = cur.id || cur._id;

    if (mode === 'setuju' && cur.status === 'dalam_pemeriksaan') {
      for (const stg of [1, 2, 3]) {
        const keys = getApplicableKeysForStage(cur, stg, draftChecks);
        const needsSync = keys.some(
          (k) => cur.checks?.[k]?.status !== draftChecks[k]?.status || cur.checks?.[k]?.status === 'belum',
        );
        if (needsSync && keys.length > 0) {
          const items = keys.map((k) => ({
            kunci: k,
            status: draftChecks[k]?.status === 'na' ? 'valid' : draftChecks[k]?.status || 'valid',
            ...(draftChecks[k]?.catatan?.trim() ? { catatan: draftChecks[k].catatan.trim() } : {}),
          }));
          const res = await api.patch(`/kurasi/${id}/tahap/${stg}`, { items });
          cur = res.data;
        }
      }
    } else if (mode === 'revisi' && ['dalam_pemeriksaan', 'menunggu_approval'].includes(cur.status)) {
      const byStage = { 1: [], 2: [], 3: [] };
      for (const k of targetRevisiKeys) {
        const curSt = cur.checks?.[k]?.status;
        if (curSt !== 'perlu_revisi' && curSt !== 'tidak_valid') {
          const desiredStatus =
            draftChecks[k]?.status === 'tidak_valid' ? 'tidak_valid' : 'perlu_revisi';
          byStage[stageOfKey(k)].push({
            kunci: k,
            status: desiredStatus,
            catatan: draftChecks[k]?.catatan?.trim() || fallbackNote,
          });
        }
      }
      for (const stg of [1, 2, 3]) {
        if (byStage[stg].length > 0) {
          const res = await api.patch(`/kurasi/${id}/tahap/${stg}`, { items: byStage[stg] });
          cur = res.data;
        }
      }
    }
    return cur;
  };

  const handleRekomendasiStaf = async () => {
    if (!activeModal) return;
    setModalErr(null);

    if (rekomendasi === 'revisi') {
      if (!catatan.trim() || catatan.trim().length < 3) {
        setModalErr('Catatan perbaikan wajib diisi minimal 3 karakter.');
        return;
      }
      if (butirRevisi.length === 0) {
        setModalErr('Pilih minimal satu butir pemeriksaan yang perlu diperbaiki UMKM.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const synced = await syncPendingChecks(activeModal, rekomendasi, butirRevisi, catatan.trim());
      const id = synced.id || synced._id;
      await api.post(`/kurasi/${id}/rekomendasi`, {
        hasil: rekomendasi,
        ...(catatan.trim() ? { catatan: catatan.trim() } : {}),
        ...(rekomendasi === 'revisi' ? { butirRevisi } : {}),
      });
      setActionMsg(
        rekomendasi === 'setuju'
          ? 'Rekomendasi lolos kurasi berhasil diajukan ke Kepala Bidang.'
          : 'Pengajuan dikembalikan ke pelaku UMKM beserta rincian butir revisi.',
      );
      setActiveModal(null);
      loadSubmissions();
    } catch (e) {
      setModalErr(e.message || 'Gagal mengirim rekomendasi staf');
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeputusanKabid = async () => {
    if (!activeModal) return;
    setModalErr(null);

    if (rekomendasi === 'revisi') {
      if (!catatan.trim() || catatan.trim().length < 3) {
        setModalErr('Catatan revisi wajib diisi minimal 3 karakter oleh Kepala Bidang.');
        return;
      }
      if (butirRevisi.length === 0) {
        setModalErr('Pilih minimal satu butir pemeriksaan yang perlu diperbaiki UMKM.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let cur = activeModal;
      const id = cur.id || cur._id;

      // Jika Kabid memeriksa langsung pengajuan yang belum melewati rekomendasi staf,
      // jalankan klaim + validasi tahap + rekomendasi terlebih dahulu agar SOP 4 tahap tetap utuh
      if (['menunggu_verifikasi', 'dalam_pemeriksaan'].includes(cur.status)) {
        cur = await syncPendingChecks(cur, rekomendasi, butirRevisi, catatan.trim());
        if (rekomendasi === 'revisi') {
          await api.post(`/kurasi/${id}/rekomendasi`, {
            hasil: 'revisi',
            catatan: catatan.trim(),
            butirRevisi,
          });
          setActionMsg('Pengajuan kurasi telah dikembalikan ke UMKM dengan catatan revisi.');
          setActiveModal(null);
          loadSubmissions();
          return;
        }
        const recRes = await api.post(`/kurasi/${id}/rekomendasi`, {
          hasil: 'setuju',
          catatan: catatan.trim() || 'Pemeriksaan berkas disetujui langsung oleh Kepala Bidang.',
        });
        cur = recRes.data;
      } else if (rekomendasi === 'revisi' && cur.status === 'menunggu_approval') {
        cur = await syncPendingChecks(cur, 'revisi', butirRevisi, catatan.trim());
      }

      const finalGrade =
        cur.gradeUsulanSistem === 'B' && selectedGrade === 'A' ? 'B' : selectedGrade;

      await api.post(`/kurasi/${id}/keputusan`, {
        hasil: rekomendasi,
        ...(rekomendasi === 'setuju' ? { grade: finalGrade } : { butirRevisi }),
        ...(catatan.trim() ? { catatan: catatan.trim() } : {}),
      });

      setActionMsg(
        rekomendasi === 'setuju'
          ? `SK Kurasi resmi diterbitkan (Grade ${finalGrade})! Produk kini tayang di Katalog Publik.`
          : 'Pengajuan kurasi telah dikembalikan ke UMKM dengan catatan revisi.',
      );
      setActiveModal(null);
      loadSubmissions();
    } catch (e) {
      setModalErr(e.message || 'Gagal menetapkan keputusan kurasi');
    } finally {
      setSubmitting(false);
    }
  };

  const renderCheckControl = (kunci, disabled = false) => {
    const cur = draftChecks[kunci] || { status: 'valid', catatan: '' };
    if (cur.status === 'na') {
      return (
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
          Tidak Berlaku (N/A)
        </span>
      );
    }
    return (
      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { val: 'valid', label: 'Valid', cls: 'bg-emerald-600 text-white border-emerald-600' },
            {
              val: 'perlu_revisi',
              label: 'Perlu Revisi',
              cls: 'bg-amber-500 text-navy-950 border-amber-500',
            },
            {
              val: 'tidak_valid',
              label: 'Tidak Valid',
              cls: 'bg-rose-600 text-white border-rose-600',
            },
          ].map((opt) => {
            const active = cur.status === opt.val;
            return (
              <button
                key={opt.val}
                type="button"
                disabled={disabled}
                onClick={() => updateDraftItem(kunci, { status: opt.val })}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer disabled:opacity-50 ${
                  active ? opt.cls : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        {cur.status !== 'valid' && (
          <input
            type="text"
            disabled={disabled}
            placeholder={`Catatan perbaikan untuk ${BUTIR_LABELS[kunci]}...`}
            value={cur.catatan}
            onChange={(e) => updateDraftItem(kunci, { catatan: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-amber-50/50 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        )}
      </div>
    );
  };

  const canEditChecks =
    activeModal &&
    (['menunggu_verifikasi', 'dalam_pemeriksaan'].includes(activeModal.status) ||
      (isKabid && activeModal.status === 'menunggu_approval'));

  const applicableRevisiKeys = activeModal
    ? Object.keys(BUTIR_LABELS).filter((k) => !(activeModal.butirTidakBerlaku || []).includes(k))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
            Standardisasi Mutu Pemkab Lebak
          </span>
          <h1 className="text-2xl font-extrabold text-navy-900 mt-1">
            {isKabid ? 'Persetujuan Kurasi & Penerbitan SK' : 'Antrean Pemeriksaan Kurasi Produk'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            SOP 4 tahap verifikasi profil, berkas perizinan, foto/umur simpan kemasan, dan penetapan
            Grade A/B.
          </p>
        </div>
      </div>

      {actionMsg && (
        <Alert type="success" onClose={() => setActionMsg(null)}>
          {actionMsg}
        </Alert>
      )}
      {actionErr && (
        <Alert type="error" onClose={() => setActionErr(null)}>
          {actionErr}
        </Alert>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilterStatus(tab.value)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              filterStatus === tab.value
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tabel Antrean Kurasi (AC-04-03) */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-4">Kode & Tanggal</th>
                <th className="p-4">UMKM & Kecamatan</th>
                <th className="p-4">Produk Komoditas</th>
                <th className="p-4">Verifikator Staf</th>
                <th className="p-4">Status Kurasi</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400 text-xs">
                    Memuat data pengajuan kurasi...
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400">
                    <FileCheck className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="font-semibold text-slate-600">
                      Tidak ada pengajuan pada status ini
                    </p>
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => {
                  const subId = sub.id || sub._id;
                  const umkm = sub.umkm || sub.businessId;
                  const produk = sub.produk || sub.productId;
                  const verifikator = sub.diambilOleh || sub.assignedTo;
                  const tgl = sub.tanggalMasuk || sub.createdAt;
                  const grade = sub.keputusan?.grade || produk?.gradeKurasi;

                  return (
                    <tr key={subId} className="hover:bg-slate-50/80 transition">
                      <td className="p-4 font-mono font-bold text-navy-900">
                        <div>{sub.kode}</div>
                        <span className="text-[11px] font-normal text-slate-400">
                          {tgl ? new Date(tgl).toLocaleDateString('id-ID') : '-'}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="font-bold text-navy-900">{umkm?.namaUsaha}</div>
                        <span className="text-[11px] text-slate-500">
                          Kec. {umkm?.kecamatan} &bull; NIB: {umkm?.nib}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-800">{produk?.nama}</div>
                        <span className="text-[11px] text-slate-400 capitalize">
                          {produk?.kategori?.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="p-4 text-slate-600">
                        {verifikator?.nama ? (
                          <span className="font-semibold text-navy-900 inline-flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                            {verifikator.nama}
                          </span>
                        ) : (
                          <span className="text-amber-600 italic">Belum diambil</span>
                        )}
                      </td>
                      <td className="p-4">
                        <Badge status={sub.status} size="sm" />
                        {sub.status === 'disetujui' && grade && (
                          <span className="ml-1.5 px-2 py-0.5 rounded text-[11px] font-black bg-amber-500 text-navy-950">
                            Grade {grade}
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right space-x-2 whitespace-nowrap">
                        {!isKabid && !verifikator && sub.status === 'menunggu_verifikasi' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleClaim(subId)}
                            className="font-bold text-xs"
                          >
                            Ambil Pengajuan
                          </Button>
                        )}

                        <Button
                          variant={sub.status === 'disetujui' ? 'outline' : 'primary'}
                          size="sm"
                          onClick={() => openSubmissionModal(subId)}
                          className="font-bold text-xs"
                        >
                          {sub.status === 'disetujui'
                            ? 'Lihat SK Kurasi'
                            : isKabid && sub.status === 'menunggu_approval'
                            ? 'Tinjau & Putuskan'
                            : 'Periksa Berkas'}
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Stepper 4 Tahap Pemeriksaan Kurasi (AC-04-05 s/d AC-04-16) */}
      {(activeModal || loadingDetail) && (
        <div className="!mt-0 fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            {loadingDetail || !activeModal ? (
              <p className="py-12 text-center text-xs text-slate-400">
                Memuat rincian berkas & dokumen kurasi...
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <span className="text-xs font-mono font-bold text-amber-600">
                      {activeModal.kode} &bull; Putaran ke-{activeModal.putaran || 1}
                    </span>
                    <h3 className="text-lg font-bold text-navy-900 mt-0.5">
                      Verifikasi Mutu: {activeModal.produk?.nama}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeModal.umkm?.namaUsaha} &bull; Kec. {activeModal.umkm?.kecamatan}
                    </p>
                  </div>
                  <Badge status={activeModal.status} size="sm" />
                </div>

                {modalErr && (
                  <Alert type="error" onClose={() => setModalErr(null)}>
                    {modalErr}
                  </Alert>
                )}

                {/* Stepper Indikator 4 Tahap (AC-04-05) */}
                <div className="grid grid-cols-4 gap-2 text-center text-xs font-bold">
                  {[
                    { n: 1, label: '1. Profil Usaha' },
                    { n: 2, label: '2. Berkas Izin' },
                    { n: 3, label: '3. Foto & Mutu' },
                    { n: 4, label: '4. Keputusan' },
                  ].map((s) => (
                    <button
                      key={s.n}
                      type="button"
                      onClick={() => setStepModal(s.n)}
                      className={`p-2 rounded-lg border transition cursor-pointer ${
                        stepModal === s.n
                          ? s.n === 4
                            ? 'bg-amber-500 text-navy-950 border-amber-500 font-extrabold'
                            : 'bg-navy-900 text-white border-navy-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {/* TAHAP 1: PROFIL USAHA */}
                {stepModal === 1 && (
                  <div className="p-4 bg-slate-50 rounded-xl space-y-3 text-xs sm:text-sm">
                    <h4 className="font-bold text-navy-900 text-sm">
                      Tahap 1: Pemeriksaan Identitas & Domisili Usaha
                    </h4>
                    <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block">Nama Usaha:</span>
                          <span className="font-bold text-navy-900">
                            {activeModal.umkm?.namaUsaha}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">13-digit NIB:</span>
                          <span className="font-mono font-bold text-navy-900">
                            {activeModal.umkm?.nib}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Sentra Kecamatan:</span>
                          <span className="font-bold text-navy-900">
                            Kec. {activeModal.umkm?.kecamatan}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">WhatsApp Usaha:</span>
                          <span className="font-bold text-navy-900">
                            {activeModal.umkm?.waUsaha}
                          </span>
                        </div>
                      </div>
                      {renderCheckControl('profil', !canEditChecks)}
                    </div>
                    <div className="pt-2 text-right">
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingStage}
                        onClick={() => handleSaveStage(1, 2)}
                      >
                        {canEditChecks ? 'Simpan Tahap 1 & Lanjut →' : 'Lanjut ke Tahap 2 →'}
                      </Button>
                    </div>
                  </div>
                )}

                {/* TAHAP 2: BERKAS PERIZINAN */}
                {stepModal === 2 && (
                  <div className="p-4 bg-slate-50 rounded-xl space-y-3 text-xs sm:text-sm">
                    <h4 className="font-bold text-navy-900 text-sm">
                      Tahap 2: Pemeriksaan Dokumen Legalitas (NIB, SPP-IRT, Halal, HKI)
                    </h4>
                    <div className="space-y-2.5 text-xs">
                      {TAHAP_BUTIR[2].map((kunci) => {
                        const isNa = (activeModal.butirTidakBerlaku || []).includes(kunci);
                        const isWajib = (activeModal.butirWajib || []).includes(kunci);
                        const doc = (activeModal.dokumen || []).find((d) => d.jenis === kunci);

                        return (
                          <div
                            key={kunci}
                            className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <span className="font-bold text-slate-800">
                                  {BUTIR_LABELS[kunci]}
                                </span>
                                {isWajib && !isNa && (
                                  <span className="ml-1.5 text-[10px] font-bold text-rose-600">
                                    *Wajib
                                  </span>
                                )}
                                {doc && (
                                  <span className="block text-[11px] text-slate-500 mt-0.5">
                                    Nomor: <strong>{doc.nomor || '-'}</strong>
                                  </span>
                                )}
                              </div>

                              {isNa ? (
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                  Tidak Berlaku (N/A)
                                </span>
                              ) : doc ? (
                                <div className="flex items-center gap-2 shrink-0">
                                  <Badge status={doc.statusVerifikasi} size="sm" />
                                  <a
                                    href={`/api/v1/documents/${doc.id}/file`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 font-semibold text-[11px] transition"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>Lihat PDF</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              ) : (
                                <span className="text-[11px] font-semibold text-amber-700">
                                  {isWajib ? 'Belum Diunggah' : 'Tidak Diunggah (Opsional)'}
                                </span>
                              )}
                            </div>

                            {!isNa && (doc || isWajib) && renderCheckControl(kunci, !canEditChecks)}
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={() => setStepModal(1)}>
                        &larr; Kembali
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingStage}
                        onClick={() => handleSaveStage(2, 3)}
                      >
                        {canEditChecks ? 'Simpan Tahap 2 & Lanjut →' : 'Lanjut ke Tahap 3 →'}
                      </Button>
                    </div>
                  </div>
                )}

                {/* TAHAP 3: FOTO PRODUK, UJI UMUR SIMPAN, & KEMASAN */}
                {stepModal === 3 && (
                  <div className="p-4 bg-slate-50 rounded-xl space-y-3 text-xs sm:text-sm">
                    <h4 className="font-bold text-navy-900 text-sm">
                      Tahap 3: Pemeriksaan Foto Produk, Uji Umur Simpan, & Standar Label
                    </h4>

                    {/* Galeri Foto Produk (Integrasi PBI-03 Fariz) */}
                    <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2 text-xs">
                      <p className="font-bold text-slate-700">
                        Foto Produk Terunggah ({activeModal.produk?.fotos?.length || 0} Foto):
                      </p>
                      {activeModal.produk?.fotos?.length > 0 ? (
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                          {activeModal.produk.fotos.map((f, idx) => (
                            <a
                              key={idx}
                              href={f.path || f.thumb}
                              target="_blank"
                              rel="noreferrer"
                              className="aspect-square rounded-lg overflow-hidden border border-slate-200 block bg-slate-100"
                            >
                              <img
                                src={f.thumb || f.path}
                                alt={activeModal.produk.nama}
                                className="w-full h-full object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-slate-400 py-2">
                          <ImageOff className="w-4 h-4" />
                          <span>Belum ada pratinjau foto pada produk ini.</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-slate-100 text-slate-600">
                        <span>
                          Harga Acuan:{' '}
                          <strong className="text-navy-900">
                            Rp{activeModal.produk?.hargaAcuan?.toLocaleString('id-ID')} /{' '}
                            {activeModal.produk?.satuan}
                          </strong>
                        </span>
                        <span>
                          Kapasitas:{' '}
                          <strong className="text-navy-900">
                            {activeModal.produk?.kapasitasBulanan} {activeModal.produk?.satuan}/bln
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Uji Umur Simpan (bila berlaku) */}
                    {!(activeModal.butirTidakBerlaku || []).includes('uji_umur_simpan') && (
                      <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5 text-xs">
                        {(() => {
                          const docUji = (activeModal.dokumen || []).find(
                            (d) => d.jenis === 'uji_umur_simpan',
                          );
                          return (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <span className="font-bold text-slate-800">
                                    {BUTIR_LABELS.uji_umur_simpan}
                                  </span>
                                  {docUji && (
                                    <span className="block text-[11px] text-slate-500">
                                      Nomor: <strong>{docUji.nomor || '-'}</strong> &bull; Masa
                                      Simpan: <strong>{docUji.masaSimpanBulan || '-'} bulan</strong>{' '}
                                      {docUji.masaSimpanBulan >= 12 ? '(Syarat Grade A)' : '(Grade B)'}
                                    </span>
                                  )}
                                </div>
                                {docUji && (
                                  <a
                                    href={`/api/v1/documents/${docUji.id}/file`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-navy-900 hover:text-white text-navy-900 font-semibold text-[11px] transition"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>Lihat PDF</span>
                                  </a>
                                )}
                              </div>
                              {renderCheckControl('uji_umur_simpan', !canEditChecks)}
                            </>
                          );
                        })()}
                      </div>
                    )}

                    {/* Kemasan & Label */}
                    <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5 text-xs">
                      <span className="font-bold text-slate-800 block">
                        {BUTIR_LABELS.kemasan_label}
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Kesesuaian komposisi, identitas produsen Lebak, berat bersih, dan kelayakan
                        kemasan ritel.
                      </p>
                      {renderCheckControl('kemasan_label', !canEditChecks)}
                    </div>

                    <div className="pt-2 flex justify-between">
                      <Button variant="outline" size="sm" onClick={() => setStepModal(2)}>
                        &larr; Kembali
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        loading={savingStage}
                        onClick={() => handleSaveStage(3, 4)}
                      >
                        {canEditChecks ? 'Simpan Tahap 3 & Lanjut →' : 'Lanjut ke Keputusan →'}
                      </Button>
                    </div>
                  </div>
                )}

                {/* TAHAP 4: REKOMENDASI STAF / KEPUTUSAN SK KABID */}
                {stepModal === 4 && (
                  <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 space-y-4 text-xs sm:text-sm">
                    {activeModal.status === 'disetujui' ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-emerald-800">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          <h4 className="font-extrabold text-sm">
                            Surat Keputusan (SK) Kurasi Telah Diterbitkan
                          </h4>
                        </div>
                        <div className="p-3.5 bg-white rounded-xl border border-emerald-200 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="text-slate-400 block">Nomor SK Kurasi:</span>
                            <span className="font-mono font-bold text-navy-900">
                              {activeModal.keputusan?.nomorSK || activeModal.produk?.nomorSK || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">Predikat Mutu:</span>
                            <span className="font-extrabold text-emerald-700">
                              Grade {activeModal.keputusan?.grade || activeModal.produk?.gradeKurasi || 'A'} (Terkurasi Dinas)
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-slate-400 block">Catatan Pengesahan:</span>
                            <span className="text-slate-700">
                              {activeModal.keputusan?.catatan ||
                                'Memenuhi standar kurasi resmi Pemkab Lebak.'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Award className="w-5 h-5 text-amber-600" />
                            <h4 className="font-bold text-navy-900 text-sm">
                              {isKabid
                                ? 'Keputusan Akhir Kepala Bidang (Penerbitan SK Kurasi)'
                                : 'Rekomendasi Staf Verifikator ke Kepala Bidang'}
                            </h4>
                          </div>
                          {activeModal.gradeUsulanSistem && (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-200">
                              Usulan Sistem: Grade {activeModal.gradeUsulanSistem}
                            </span>
                          )}
                        </div>

                        {activeModal.rekomendasi?.hasil && (
                          <div className="p-3 bg-white rounded-lg border border-blue-200 text-xs space-y-1">
                            <span className="font-bold text-blue-900 block">
                              Rekomendasi Staf Verifikator:{' '}
                              <span className="uppercase">{activeModal.rekomendasi.hasil}</span>
                            </span>
                            <p className="text-slate-600">
                              {activeModal.rekomendasi.catatan || 'Berkas telah diperiksa lengkap.'}
                            </p>
                          </div>
                        )}

                        <div className="space-y-3">
                          <div>
                            <label className="block text-xs font-bold text-navy-900 mb-1">
                              {isKabid ? 'Keputusan Kepala Bidang:' : 'Hasil Rekomendasi Staf:'}
                            </label>
                            <div className="flex gap-4">
                              <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-800">
                                <input
                                  type="radio"
                                  name="rekomendasi"
                                  value="setuju"
                                  checked={rekomendasi === 'setuju'}
                                  onChange={() => setRekomendasi('setuju')}
                                />
                                <span>Setujui (Lolos Kurasi)</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer font-bold text-rose-800">
                                <input
                                  type="radio"
                                  name="rekomendasi"
                                  value="revisi"
                                  checked={rekomendasi === 'revisi'}
                                  onChange={() => setRekomendasi('revisi')}
                                />
                                <span>Kembalikan untuk Revisi</span>
                              </label>
                            </div>
                          </div>

                          {/* Pilihan Butir Revisi Wajib Sesuai PBI-04 schemas.js */}
                          {rekomendasi === 'revisi' && (
                            <div className="p-3 bg-white rounded-xl border border-rose-200 space-y-2 text-xs">
                              <p className="font-bold text-rose-900 flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                Pilih Butir yang Wajib Diperbaiki UMKM:
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                {applicableRevisiKeys.map((k) => {
                                  const checked = butirRevisi.includes(k);
                                  return (
                                    <label
                                      key={k}
                                      className="flex items-center gap-2 p-1.5 rounded hover:bg-rose-50/60 cursor-pointer text-slate-700"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            setButirRevisi((prev) => [...prev, k]);
                                          } else {
                                            setButirRevisi((prev) => prev.filter((x) => x !== k));
                                          }
                                        }}
                                      />
                                      <span>{BUTIR_LABELS[k]}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isKabid && rekomendasi === 'setuju' && (
                            <div>
                              <label className="block text-xs font-bold text-navy-900 mb-1">
                                Grade Kurasi yang Ditetapkan (AC-04-14: Tidak Boleh Melebihi Usulan
                                Sistem):
                              </label>
                              <select
                                value={
                                  activeModal.gradeUsulanSistem === 'B' ? 'B' : selectedGrade
                                }
                                onChange={(e) => setSelectedGrade(e.target.value)}
                                className="text-xs font-bold py-2 px-3 rounded-lg border border-slate-300 bg-white w-full"
                              >
                                <option
                                  value="A"
                                  disabled={activeModal.gradeUsulanSistem === 'B'}
                                >
                                  Grade A (Siap Ritel Modern & Pengadaan B2B)
                                  {activeModal.gradeUsulanSistem === 'B'
                                    ? ' — Tidak memenuhi syarat Grade A'
                                    : ''}
                                </option>
                                <option value="B">
                                  Grade B (Layak Katalog Publik & Pameran Daerah)
                                </option>
                              </select>
                            </div>
                          )}

                          <div>
                            <label className="block text-xs font-bold text-navy-900 mb-1">
                              Catatan Pertimbangan / Revisi:
                            </label>
                            <textarea
                              rows={3}
                              placeholder={
                                rekomendasi === 'revisi'
                                  ? 'Jelaskan detail perbaikan yang harus dilakukan oleh UMKM (min. 3 karakter)...'
                                  : 'Catatan rekomendasi / pertimbangan pengesahan SK...'
                              }
                              value={catatan}
                              onChange={(e) => setCatatan(e.target.value)}
                              className="w-full p-2.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900"
                            />
                          </div>
                        </div>

                        <div className="pt-3 flex justify-between border-t border-amber-200">
                          <Button variant="outline" size="sm" onClick={() => setStepModal(3)}>
                            &larr; Kembali
                          </Button>
                          {isKabid ? (
                            <Button
                              variant={rekomendasi === 'setuju' ? 'secondary' : 'danger'}
                              size="sm"
                              loading={submitting}
                              onClick={handleKeputusanKabid}
                              className="font-extrabold"
                            >
                              {rekomendasi === 'setuju'
                                ? 'Terbitkan SK & Tayangkan di Katalog'
                                : 'Kirim Catatan Revisi'}
                            </Button>
                          ) : (
                            <Button
                              variant={rekomendasi === 'setuju' ? 'primary' : 'danger'}
                              size="sm"
                              loading={submitting}
                              disabled={activeModal.status === 'menunggu_approval'}
                              onClick={handleRekomendasiStaf}
                              className="font-bold"
                            >
                              {activeModal.status === 'menunggu_approval'
                                ? 'Menunggu Keputusan Kabid'
                                : rekomendasi === 'setuju'
                                ? 'Kirim Rekomendasi ke Kabid'
                                : 'Kembalikan ke UMKM'}
                            </Button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="pt-2 text-right">
              <Button variant="ghost" size="sm" onClick={() => setActiveModal(null)}>
                Tutup Jendela
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default KurasiDinasPage;
