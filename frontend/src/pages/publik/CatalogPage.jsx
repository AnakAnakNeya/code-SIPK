// ============================================================================
// [PBI-05] Halaman Katalog Komoditas Terkurasi Lebak (frontend/src/pages/publik/CatalogPage.jsx)
// Terhubung 100% real-time dengan /api/v1/catalog/products, Kurasi Dinas, & RFQ Mitra
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MapPin,
  Package,
  Download,
  RotateCcw,
  X,
  ShieldCheck,
  ShoppingBag,
  Phone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { AppLayout } from '../../layouts/AppLayout.jsx';
import { PublicNavbar } from '../../layouts/PublicNavbar.jsx';
import { Modal } from '../../components/Modal.jsx';
import { CustomSelect } from '../../components/ui/CustomSelect.jsx';
import { KECAMATAN } from '../../constants/kecamatan.js';

const KATEGORI_OPTIONS = [
  { value: '', label: 'Semua Kategori Komoditas' },
  { value: 'olahan_pangan', label: 'Olahan Pangan & Minuman' },
  { value: 'kriya_tenun', label: 'Kriya Tradisional & Tenun' },
];

const KECAMATAN_OPTIONS = [
  { value: '', label: 'Semua Kecamatan (28 Wilayah)' },
  ...KECAMATAN.map((kec) => ({ value: kec, label: `Kecamatan ${kec}` })),
];

const SORT_OPTIONS = [
  { value: 'terbaru', label: 'Terbaru Ditambahkan' },
  { value: 'harga_asc', label: 'Harga: Rendah ke Tinggi' },
  { value: 'harga_desc', label: 'Harga: Tinggi ke Rendah' },
];

function toWaInternational(rawPhone = '') {
  const digits = String(rawPhone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function CatalogPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKecamatan, setSelectedKecamatan] = useState('');
  const [selectedKategori, setSelectedKategori] = useState('');
  const [sortBy, setSortBy] = useState('terbaru');

  const [activeModalProduct, setActiveModalProduct] = useState(null);
  const [contactData, setContactData] = useState(null);
  const [contactLoading, setContactLoading] = useState(false);

  const hasActiveFilter = Boolean(
    searchTerm || selectedKecamatan || selectedKategori || sortBy !== 'terbaru',
  );

  const handleResetFilter = () => {
    setSearchTerm('');
    setSelectedKecamatan('');
    setSelectedKategori('');
    setSortBy('terbaru');
  };

  useEffect(() => {
    let cancelled = false;
    const fetchCatalog = async () => {
      try {
        setLoading(true);
        const res = await api.get('/catalog/products', {
          params: {
            q: searchTerm || undefined,
            kategori: selectedKategori || undefined,
            kecamatan: selectedKecamatan || undefined,
            sort: sortBy,
            limit: 50,
          },
        });
        if (!cancelled) {
          setProducts(res.data || []);
        }
      } catch (err) {
        console.warn('Gagal memuat katalog produk:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchCatalog();
    return () => {
      cancelled = true;
    };
  }, [searchTerm, selectedKategori, selectedKecamatan, sortBy]);

  const handleOpenDetail = async (prod) => {
    setActiveModalProduct(prod);
    setContactData(null);
    if (user) {
      setContactLoading(true);
      try {
        const res = await api.get(`/catalog/products/${prod.id}/kontak`);
        setContactData(res.data);
      } catch {
        setContactData(null);
      } finally {
        setContactLoading(false);
      }
    }
  };

  const handleDownloadPdf = async () => {
    try {
      setExporting(true);
      const res = await api.get('/catalog/export', {
        params: {
          q: searchTerm || undefined,
          kategori: selectedKategori || undefined,
          kecamatan: selectedKecamatan || undefined,
          sort: sortBy,
        },
        responseType: 'blob',
      });
      const blob = res instanceof Blob ? res : new Blob([res], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `EKatalog_UMKM_Lebak_${Date.now()}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Gagal mengunduh E-Katalog PDF.');
    } finally {
      setExporting(false);
    }
  };

  const waDigits = contactData?.waUsaha ? toWaInternational(contactData.waUsaha) : '';

  const content = (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-navy-900 tracking-tight">
            Katalog Produk Unggulan Terkurasi
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Menampilkan komoditas UMKM Kabupaten Lebak yang telah lulus kurasi resmi dan memiliki SK Kepala Bidang.
          </p>
        </div>

        <button
          onClick={handleDownloadPdf}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2 bg-navy-900 hover:bg-[#1E3A8A] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition self-start shrink-0 shadow-xs cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{exporting ? 'Menyiapkan PDF...' : 'Unduh E-Katalog (.pdf)'}</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari nama produk, sub-komoditas, atau nama unit usaha UMKM..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 pl-10 pr-10 text-xs rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white focus:bg-white transition focus:outline-none focus:ring-2 focus:ring-navy-900/15 focus:border-navy-900 placeholder:text-slate-400"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
          <CustomSelect
            label="Kategori Komoditas"
            value={selectedKategori}
            onChange={(val) => setSelectedKategori(val)}
            options={KATEGORI_OPTIONS}
            placeholder="Semua Kategori Komoditas"
          />

          <CustomSelect
            label="Kecamatan Sentra Usaha"
            value={selectedKecamatan}
            onChange={(val) => setSelectedKecamatan(val)}
            options={KECAMATAN_OPTIONS}
            placeholder="Semua Kecamatan (28 Wilayah)"
          />

          <CustomSelect
            label="Urutkan Harga"
            value={sortBy}
            onChange={(val) => setSortBy(val)}
            options={SORT_OPTIONS}
            placeholder="Terbaru Ditambahkan"
          />
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 text-[11px] font-semibold">Filter aktif:</span>
            {!hasActiveFilter && (
              <span className="text-slate-400 italic text-[11px]">Semua komoditas ditampilkan</span>
            )}
            {selectedKategori && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-50 text-navy-900 font-semibold border border-navy-200/80">
                <span>
                  {selectedKategori === 'olahan_pangan' ? 'Olahan Pangan' : 'Kriya & Tenun'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedKategori('')}
                  className="hover:text-rose-600 ml-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {selectedKecamatan && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-50 text-navy-900 font-semibold border border-navy-200/80">
                <span>Kec. {selectedKecamatan}</span>
                <button
                  type="button"
                  onClick={() => setSelectedKecamatan('')}
                  className="hover:text-rose-600 ml-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {searchTerm && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-50 text-navy-900 font-semibold border border-navy-200/80">
                <span>&ldquo;{searchTerm}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="hover:text-rose-600 ml-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilter}
                className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold inline-flex items-center gap-1 ml-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <span className="font-semibold text-slate-500 text-[11px]">
            Menampilkan{' '}
            <strong className="text-navy-900 font-extrabold">{products.length}</strong> produk
            terkurasi
          </span>
        </div>
      </div>

      {/* Grid Kartu Produk */}
      {loading ? (
        <div className="py-16 text-center text-xs text-slate-400">
          Memuat etalase komoditas terkurasi...
        </div>
      ) : products.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border border-slate-200 p-8 space-y-2">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Tidak Ada Produk yang Cocok</p>
          <p className="text-xs text-slate-400">
            Coba ubah kata kunci pencarian atau atur ulang filter kecamatan dan kategori.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((prod) => (
            <div
              key={prod.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
            >
              <div>
                <div className="relative h-44 bg-slate-100 flex flex-col items-center justify-center text-slate-400 border-b border-slate-100 overflow-hidden">
                  {prod.fotos?.[0]?.thumb || prod.fotos?.[0]?.path ? (
                    <img
                      src={prod.fotos[0].thumb || prod.fotos[0].path}
                      alt={prod.nama}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <>
                      <Package className="w-11 h-11 stroke-1 text-slate-300 mb-1" />
                      <span className="text-[11px] font-medium text-slate-400">
                        {prod.subKomoditas}
                      </span>
                    </>
                  )}
                  <span className="absolute top-3 left-3 text-[10px] font-black px-2 py-0.5 rounded bg-amber-500 text-navy-950 shadow-xs">
                    GRADE {prod.gradeKurasi || 'A'}
                  </span>
                  <span className="absolute top-3 right-3 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100/95 text-emerald-800 border border-emerald-200 shadow-xs">
                    TERKURASI DINAS
                  </span>
                </div>

                <div className="p-5 space-y-2">
                  <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                    {prod.kategoriLabel}
                  </p>
                  <h3 className="font-bold text-base text-navy-900 leading-snug">{prod.nama}</h3>
                  <p className="text-xs text-slate-600 font-medium">{prod.namaUsaha}</p>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>Kecamatan {prod.kecamatan}</span>
                  </p>
                </div>
              </div>

              <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400">Harga Acuan</p>
                  <p className="text-sm font-extrabold text-navy-900">
                    Rp{prod.hargaAcuan?.toLocaleString('id-ID')}{' '}
                    <span className="text-xs font-normal text-slate-500">/ {prod.satuan}</span>
                  </p>
                </div>

                <button
                  onClick={() => handleOpenDetail(prod)}
                  className="px-3.5 py-1.5 rounded-md border border-slate-200 hover:border-navy-900 hover:bg-navy-900 hover:text-white text-navy-900 text-xs font-semibold transition cursor-pointer"
                >
                  Lihat Detail
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Detail Produk Terkurasi */}
      <Modal
        isOpen={!!activeModalProduct}
        onClose={() => setActiveModalProduct(null)}
        title={activeModalProduct?.nama || 'Detail Komoditas'}
        size="md"
      >
        {activeModalProduct && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-navy-900 text-sm">
                  {activeModalProduct.namaUsaha}
                </span>
                <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800">
                  Grade {activeModalProduct.gradeKurasi}
                </span>
              </div>
              <p className="text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>Kecamatan {activeModalProduct.kecamatan}, Kab. Lebak</span>
              </p>
              <p className="text-slate-600 leading-relaxed">{activeModalProduct.deskripsi}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-slate-700">
              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                <p className="text-[11px] text-slate-400">Harga Acuan Resmi</p>
                <p className="font-bold text-sm text-navy-900 mt-0.5">
                  Rp{activeModalProduct.hargaAcuan?.toLocaleString('id-ID')} /{' '}
                  {activeModalProduct.satuan}
                </p>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                <p className="text-[11px] text-slate-400">Kapasitas Produksi</p>
                <p className="font-bold text-sm text-navy-900 mt-0.5">
                  {activeModalProduct.kapasitasBulanan} {activeModalProduct.satuan} / bln
                </p>
              </div>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2">
              <div>
                <p className="text-[11px] text-slate-400">Surat Keputusan (SK) Kurasi Mutu</p>
                <p className="font-mono font-bold text-navy-900 mt-0.5">
                  {activeModalProduct.nomorSK || '-'}
                </p>
              </div>
              {activeModalProduct.izinTerverifikasi?.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-[11px] text-slate-400 mb-1.5">
                    Dokumen Perizinan Terverifikasi Dinas (Berkas Asli Dilindungi):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalProduct.izinTerverifikasi.map((iz) => (
                      <span
                        key={iz}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]"
                      >
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        {iz}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pintasan Pesanan Kolektif untuk Mitra B2B */}
            {user?.role === 'mitra' && (
              <Link
                to={`/mitra/rfq?new=1&komoditas=${encodeURIComponent(
                  activeModalProduct.subKomoditasSlug || '',
                )}`}
                className="w-full py-2.5 px-4 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-bold flex items-center justify-center gap-2 transition"
              >
                <ShoppingBag className="w-4 h-4 text-amber-400" />
                <span>Ajukan Permintaan Pesanan Borongan (RFQ) Komoditas Ini</span>
              </Link>
            )}

            {/* Proteksi Kontak sesuai PRD AC-05-08 & AC-05-09 */}
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-amber-900">Kontak WhatsApp Pelaku Usaha:</p>
                    <p className="text-amber-800 font-mono mt-0.5">
                      {contactLoading
                        ? 'Memuat kontak terverifikasi...'
                        : contactData?.waUsaha
                        ? `${contactData.waUsaha} (Terverifikasi)`
                        : 'Kontak tersedia melalui fasilitator dinas'}
                    </p>
                  </div>
                  {waDigits && (
                    <a
                      href={`https://wa.me/${waDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-xs hover:bg-emerald-700 shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Hubungi WA</span>
                    </a>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-amber-900 text-[11px]">
                    Nomor kontak langsung pelaku usaha dilindungi. Silakan masuk untuk melihat kontak atau mengajukan RFQ.
                  </p>
                  <Link
                    to="/login"
                    className="px-3 py-1.5 bg-navy-900 text-white rounded-lg font-bold text-xs whitespace-nowrap"
                  >
                    Masuk
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );

  if (user) {
    return <AppLayout>{content}</AppLayout>;
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] flex flex-col">
      <PublicNavbar />
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">{content}</main>
    </div>
  );
}

export default CatalogPage;
