// ============================================================================
// [PBI-03 & PBI-04] Produk Saya (FR-03) & Tombol Ajukan Kurasi (FR-04)
// PIC: Fariz (PBI-03) & Abdullah (PBI-04)
// Kriteria:
// - AC-03-01: Tabel produk dengan foto, nama, kategori, kapasitas, badge status
// - AC-03-02 s/d AC-03-07: Form produk + foto (lihat ProdukFormModal.jsx)
// - AC-03-08 & AC-03-13: Ajukan Kurasi hanya untuk akun aktif & produk berfoto
// - AC-03-10: Produk perlu_revisi menampilkan catatan verifikator + tombol Perbaiki
// - AC-03-11: Produk terkurasi hanya bisa ubah harga, kapasitas, deskripsi
// - AC-03-12: Hapus hanya berlaku untuk produk berstatus 'draf'
// ============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { Package, Plus, Trash2, Send, CheckCircle2, Clock, Edit, ImageOff, AlertTriangle } from 'lucide-react';
import api from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { ProdukFormModal } from './ProdukFormModal.jsx';

const LABEL_KATEGORI = { kriya_tenun: 'Kriya & Tenun', olahan_pangan: 'Olahan Pangan' };

/** Catatan revisi terbaru dari pengajuan kurasi (PBI-04, modul Abdullah). */
function ambilCatatanRevisi(sub) {
  if (!sub) return null;
  const butirDto = (sub.butirBermasalah ?? [])
    .filter((b) => b?.catatan)
    .map((b) => `${b.label || b.kunci}: ${b.catatan}`);
  const terakhir = [...(sub.riwayat ?? [])]
    .reverse()
    .find((r) => r.keStatus === 'perlu_revisi' && r.catatan);
  const butirRaw = Object.entries(sub.checks ?? {})
    .filter(
      ([, c]) => (c?.status === 'perlu_revisi' || c?.status === 'tidak_valid') && c.catatan,
    )
    .map(([k, c]) => `${k.replace(/_/g, ' ')}: ${c.catatan}`);
  const utama =
    sub.catatanRevisi ||
    terakhir?.catatan ||
    sub.keputusan?.catatan ||
    sub.rekomendasi?.catatan;
  const rincian = butirDto.length ? butirDto : butirRaw;
  return [...new Set([utama, ...rincian].filter(Boolean))].join(' • ') || null;
}

export function ProdukSayaPage() {
  const { user } = useAuth();
  const akunAktif = user?.status === 'aktif';
  const kategoriUsaha = user?.business?.kategoriUtama;

  const [products, setProducts] = useState([]);
  const [submissions, setSubmissions] = useState({}); // productId -> pengajuan kurasi terbaru
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const [modal, setModal] = useState(null); // null | { product?: object }

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const [resProduk, resKurasi] = await Promise.all([
        api.get('/products/mine'),
        api.get('/kurasi/mine').catch(() => ({ data: [] })),
      ]);
      // listMine kurasi sudah urut terbaru dulu -> ambil yang pertama per produk.
      const map = {};
      for (const sub of resKurasi.data || []) {
        const pid = String(sub.produk?.id ?? sub.productId?._id ?? sub.productId ?? '');
        if (pid && !map[pid]) map[pid] = sub;
      }
      setSubmissions(map);
      setProducts(resProduk.data || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Yakin ingin menghapus draf produk ini? Foto produk juga akan dihapus.')) return;
    try {
      await api.delete(`/products/${id}`);
      setMsg('Draf produk berhasil dihapus');
      loadProducts();
    } catch (e) {
      setErr(e.message || 'Gagal menghapus produk');
    }
  };

  const handleAjukanKurasi = async (p) => {
    if (!window.confirm('Ajukan produk ini ke tim verifikator Dinas Koperasi & UMKM Lebak?')) return;
    try {
      await api.post(`/products/${p._id}/ajukan-kurasi`);
      setMsg('Pengajuan kurasi berhasil dibuat. Tim dinas akan memeriksa berkas Anda.');
      loadProducts();
    } catch (e) {
      // Pesan dari server sudah menyebut dokumen yang kurang (AC-03-08).
      setErr(e.message || 'Gagal mengajukan kurasi');
    }
  };

  const handleAjukanUlang = async (p) => {
    const sub = submissions[p._id];
    const subId = sub?.id || sub?._id;
    if (!subId) return setErr('Data pengajuan kurasi sebelumnya tidak ditemukan.');
    if (!window.confirm('Sudah memperbaiki sesuai catatan? Ajukan ulang produk ini ke dinas?')) return;
    try {
      await api.post(`/kurasi/${subId}/ajukan-ulang`);
      setMsg('Produk berhasil diajukan ulang untuk kurasi.');
      loadProducts();
    } catch (e) {
      setErr(e.message || 'Gagal mengajukan ulang');
    }
  };

  const onSaved = (text, isWarning = false) => {
    setModal(null);
    if (isWarning) setErr(text);
    else setMsg(text);
    loadProducts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">Manajemen Komoditas</span>
          <h1 className="text-2xl font-extrabold text-navy-900 mt-1">Produk Saya</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar produk usaha, penetapan kapasitas produksi, dan pengajuan kurasi mutu dinas.
          </p>
        </div>

        <Button variant="primary" onClick={() => setModal({})} className="gap-2">
          <Plus className="w-4 h-4" />
          <span>Tambah Produk Baru</span>
        </Button>
      </div>

      {/* AC-03-13: akun belum aktif boleh membuat draf, tetapi belum bisa mengajukan kurasi */}
      {user && !akunAktif && (
        <Alert type="warning">
          Akun Anda masih <b>menunggu persetujuan dinas</b>. Anda tetap bisa menyiapkan draf produk dan fotonya,
          tetapi tombol <b>Ajukan Kurasi</b> baru aktif setelah akun disetujui.
        </Alert>
      )}
      {msg && <Alert type="success" onClose={() => setMsg(null)}>{msg}</Alert>}
      {err && <Alert type="error" onClose={() => setErr(null)}>{err}</Alert>}

      {/* Tabel Produk (AC-03-01) */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-4">Produk</th>
                <th className="p-4">Kategori</th>
                <th className="p-4">Harga Acuan</th>
                <th className="p-4">Kapasitas</th>
                <th className="p-4">Status Kurasi</th>
                <th className="p-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && products.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400">
                    Memuat produk...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-12 text-slate-400">
                    <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="font-semibold text-slate-600">Belum ada produk yang didaftarkan</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Klik tombol "Tambah Produk Baru" untuk membuat draf produk pertama Anda.
                    </p>
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const foto = p.fotos?.[0];
                  const adaFoto = (p.fotos?.length ?? 0) > 0;
                  const catatan = p.statusKurasi === 'perlu_revisi' ? ambilCatatanRevisi(submissions[p._id]) : null;
                  const alasanTidakBisaAjukan = !akunAktif
                    ? 'Akun belum disetujui dinas'
                    : !adaFoto
                      ? 'Unggah minimal 1 foto produk dulu'
                      : null;

                  return (
                    <tr key={p._id} className="hover:bg-slate-50/80 transition align-top">
                      <td className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-14 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                            {foto ? (
                              <img src={foto.thumb} alt={p.nama} className="w-full h-full object-cover" loading="lazy" />
                            ) : (
                              <ImageOff className="w-5 h-5 text-slate-300" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-navy-900">{p.nama}</div>
                            <span className="text-[11px] text-slate-400 block truncate max-w-xs">
                              {p.subKomoditas}
                              {p.varian?.length ? ` · ${p.varian.join(', ')}` : ''}
                            </span>
                            <span className="text-[11px] text-slate-400">{p.fotos?.length ?? 0}/5 foto</span>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-slate-600">{LABEL_KATEGORI[p.kategori] ?? p.kategori}</td>
                      <td className="p-4 font-extrabold text-navy-900 font-mono whitespace-nowrap">
                        Rp{p.hargaAcuan?.toLocaleString('id-ID')}
                        <span className="text-[11px] font-normal text-slate-400"> /{p.satuan}</span>
                      </td>
                      <td className="p-4 font-semibold text-slate-700 whitespace-nowrap">
                        {p.kapasitasBulanan?.toLocaleString('id-ID')} {p.satuan}/bln
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5">
                          <Badge status={p.statusKurasi} size="sm" />
                          {p.gradeKurasi && (
                            <span className="px-2 py-0.5 rounded text-[11px] font-black bg-amber-500 text-navy-950">
                              Grade {p.gradeKurasi}
                            </span>
                          )}
                        </div>
                        {p.nomorSK && (
                          <span className="text-[10px] text-slate-400 font-mono block mt-1">SK: {p.nomorSK}</span>
                        )}
                        {/* AC-03-10: catatan verifikator */}
                        {catatan && (
                          <p className="mt-2 text-[11px] text-orange-700 bg-orange-50 border border-orange-200 rounded-md p-2 max-w-xs flex gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                            <span>{catatan}</span>
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          {p.statusKurasi === 'draf' && (
                            <>
                              <Button variant="outline" size="sm" onClick={() => setModal({ product: p })} className="gap-1">
                                <Edit className="w-3.5 h-3.5" />
                                <span>Ubah</span>
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleAjukanKurasi(p)}
                                disabled={Boolean(alasanTidakBisaAjukan)}
                                title={alasanTidakBisaAjukan ?? 'Ajukan ke dinas untuk dikurasi'}
                                className="gap-1 font-bold"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Ajukan Kurasi</span>
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteProduct(p._id)}
                                className="text-rose-600 hover:bg-rose-50"
                                aria-label="Hapus draf"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}

                          {p.statusKurasi === 'perlu_revisi' && (
                            <>
                              <Button variant="outline" size="sm" onClick={() => setModal({ product: { ...p, catatanRevisi: catatan } })} className="gap-1">
                                <Edit className="w-3.5 h-3.5" />
                                <span>Perbaiki</span>
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleAjukanUlang(p)}
                                disabled={!akunAktif}
                                title={akunAktif ? 'Ajukan ulang setelah diperbaiki' : 'Akun belum aktif'}
                                className="gap-1"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Ajukan Ulang</span>
                              </Button>
                            </>
                          )}

                          {p.statusKurasi === 'terkurasi' && (
                            <>
                              <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4" /> Tampil di Katalog
                              </span>
                              <Button variant="outline" size="sm" onClick={() => setModal({ product: p })} className="gap-1">
                                <Edit className="w-3.5 h-3.5" />
                                <span>Ubah Harga/Kapasitas</span>
                              </Button>
                            </>
                          )}

                          {p.statusKurasi === 'menunggu_verifikasi' && (
                            <span className="text-xs text-amber-700 font-semibold inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" /> Sedang diverifikasi (terkunci)
                            </span>
                          )}
                        </div>
                        {p.statusKurasi === 'draf' && alasanTidakBisaAjukan && (
                          <p className="text-[11px] text-slate-400 text-right mt-1">{alasanTidakBisaAjukan}</p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {modal && (
        <ProdukFormModal
          product={modal.product}
          kategoriUsaha={kategoriUsaha}
          onClose={() => {
            setModal(null);
            loadProducts(); // foto lama mungkin sudah dihapus dari dalam modal
          }}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
export default ProdukSayaPage;
