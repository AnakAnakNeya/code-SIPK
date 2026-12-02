// ============================================================================
// [PBI-03] Form Tambah / Ubah Produk + Unggah Foto (AC-03-02 s/d AC-03-07, AC-03-11)
// PIC: Fariz
// - Kategori terkunci ke kategori utama usaha (AC-03-03)
// - Foto maks 5, input maks 5 MB jpg/png/webp, pratinjau sebelum simpan (AC-03-04, AC-03-06)
// - Produk terkurasi hanya boleh ubah harga acuan, kapasitas, deskripsi (AC-03-11)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, X, Info } from 'lucide-react';
import api from '../../api/client.js';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { Alert } from '../../components/ui/Alert.jsx';

const MAX_FOTO = 5;
const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const TIPE_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const SATUAN = ['pak', 'lembar', 'botol', 'kemasan', 'pcs', 'kg'];
const LABEL_KATEGORI = { kriya_tenun: 'Kriya & Tenun', olahan_pangan: 'Olahan Pangan' };

const EMPTY = {
  nama: '',
  varian: [],
  subKomoditas: '',
  satuan: 'pak',
  hargaAcuan: '',
  kapasitasBulanan: '',
  deskripsi: '',
};

// Header khusus: instance axios default mengirim JSON, FormData harus multipart.
const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

export function ProdukFormModal({ product, kategoriUsaha, onClose, onSaved }) {
  const isEdit = Boolean(product);
  const terkurasi = product?.statusKurasi === 'terkurasi';
  const bolehUbahFoto = !isEdit || ['draf', 'perlu_revisi'].includes(product.statusKurasi);

  const [form, setForm] = useState(() =>
    isEdit
      ? {
          nama: product.nama ?? '',
          varian: product.varian ?? [],
          subKomoditas: product.subKomoditas ?? '',
          satuan: product.satuan ?? 'pak',
          hargaAcuan: product.hargaAcuan ?? '',
          kapasitasBulanan: product.kapasitasBulanan ?? '',
          deskripsi: product.deskripsi ?? '',
        }
      : EMPTY,
  );
  const [varianInput, setVarianInput] = useState('');
  const [fotoLama, setFotoLama] = useState(product?.fotos ?? []);
  const [fotoBaru, setFotoBaru] = useState([]); // [{ file, url }]
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  // Bebaskan memori object URL pratinjau saat modal ditutup (hanya saat unmount).
  const fotoBaruRef = useRef(fotoBaru);
  fotoBaruRef.current = fotoBaru;
  useEffect(() => () => fotoBaruRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const sisaSlot = MAX_FOTO - fotoLama.length - fotoBaru.length;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const tambahVarian = () => {
    const v = varianInput.trim();
    if (!v || form.varian.includes(v) || form.varian.length >= 10) return;
    setForm((f) => ({ ...f, varian: [...f.varian, v] }));
    setVarianInput('');
  };

  const pilihFoto = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const ditolak = [];
    const diterima = [];
    for (const file of files) {
      if (!TIPE_FOTO.includes(file.type)) ditolak.push(`${file.name}: format harus JPG, PNG, atau WebP`);
      else if (file.size > MAX_FOTO_BYTES) ditolak.push(`${file.name}: lebih dari 5 MB`);
      else diterima.push(file);
    }
    if (diterima.length > sisaSlot) {
      ditolak.push(`Maksimal ${MAX_FOTO} foto per produk. Sisa slot: ${sisaSlot}.`);
      diterima.length = Math.max(0, sisaSlot);
    }
    setError(ditolak.length ? ditolak.join('. ') : null);
    setFotoBaru((prev) => [...prev, ...diterima.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const hapusFotoBaru = (idx) => {
    setFotoBaru((prev) => {
      URL.revokeObjectURL(prev[idx].url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const hapusFotoLama = async (urutan) => {
    if (!window.confirm('Hapus foto ini dari produk?')) return;
    try {
      const res = await api.delete(`/products/${product._id}/foto/${urutan}`);
      setFotoLama(res.data.fotos);
    } catch (e) {
      setError(e.message || 'Gagal menghapus foto');
    }
  };

  const payload = useMemo(() => {
    const full = {
      nama: form.nama.trim(),
      varian: form.varian,
      subKomoditas: form.subKomoditas.trim(),
      satuan: form.satuan,
      hargaAcuan: Number(form.hargaAcuan),
      kapasitasBulanan: Number(form.kapasitasBulanan),
      deskripsi: form.deskripsi.trim(),
    };
    if (!terkurasi) return full;
    const { hargaAcuan, kapasitasBulanan, deskripsi } = full;
    return { hargaAcuan, kapasitasBulanan, deskripsi };
  }, [form, terkurasi]);

  const simpan = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);
    let saved = product;
    try {
      const res = isEdit
        ? await api.put(`/products/${product._id}`, payload)
        : await api.post('/products', payload);
      saved = res.data;
    } catch (err) {
      setError(err.message || 'Gagal menyimpan produk');
      setFieldErrors(err.fields || {});
      setSaving(false);
      return;
    }

    if (fotoBaru.length > 0) {
      const fd = new FormData();
      fotoBaru.forEach((f) => fd.append('fotos', f.file));
      try {
        await api.post(`/products/${saved._id}/foto`, fd, MULTIPART);
      } catch (err) {
        // Data produk sudah tersimpan; beri tahu bahwa fotonya yang gagal.
        setSaving(false);
        onSaved(`Data produk tersimpan, tetapi foto gagal diunggah: ${err.message}`, true);
        return;
      }
    }
    setSaving(false);
    onSaved(isEdit ? 'Produk berhasil diperbarui' : 'Draf produk berhasil disimpan');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-lg font-bold text-navy-900">
            {isEdit ? `Ubah Produk: ${product.nama}` : 'Tambah Draf Produk Baru'}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Tutup">
            <X className="w-5 h-5" />
          </button>
        </div>

        {terkurasi && (
          <Alert type="info">
            Produk sudah terkurasi. Hanya harga acuan, kapasitas bulanan, dan deskripsi yang bisa diubah.
          </Alert>
        )}
        {product?.statusKurasi === 'perlu_revisi' && product.catatanRevisi && (
          <Alert type="warning">
            <b>Catatan verifikator:</b> {product.catatanRevisi}
          </Alert>
        )}
        {error && <Alert type="error">{error}</Alert>}

        <form onSubmit={simpan} className="space-y-4">
          <Input
            label="Nama Produk"
              name="nama"
            required
            disabled={terkurasi}
            minLength={5}
            maxLength={120}
            placeholder="contoh: Gula Aren Semut Organik 500g"
            value={form.nama}
            onChange={set('nama')}
            error={fieldErrors.nama}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Kategori"
              name="kategori"
              value={LABEL_KATEGORI[product?.kategori ?? kategoriUsaha] ?? '-'}
              disabled
              helperText="Mengikuti kategori utama usaha Anda"
            />
            <Input
              label="Sub-Komoditas"
              name="subKomoditas"
              required
              disabled={terkurasi}
              minLength={3}
              maxLength={40}
              placeholder="contoh: Gula Aren Semut"
              value={form.subKomoditas}
              onChange={set('subKomoditas')}
              error={fieldErrors.subKomoditas}
              helperText="Jenis komoditas umum, dipakai untuk mencocokkan permintaan pesanan"
            />
          </div>

          {/* Varian opsional sebagai chip (AC-03-02) */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">Varian (opsional)</label>
            <div className="flex gap-2">
              <input
                value={varianInput}
                disabled={terkurasi}
                maxLength={40}
                onChange={(e) => setVarianInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    tambahVarian();
                  }
                }}
                placeholder="contoh: 250 g, lalu tekan Enter"
                className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-navy-900 disabled:bg-slate-50"
              />
              <Button variant="outline" onClick={tambahVarian} disabled={terkurasi}>
                Tambah
              </Button>
            </div>
            {form.varian.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {form.varian.map((v) => (
                  <span
                    key={v}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-xs font-semibold text-slate-700"
                  >
                    {v}
                    {!terkurasi && (
                      <button
                        type="button"
                        aria-label={`Hapus varian ${v}`}
                        onClick={() => setForm((f) => ({ ...f, varian: f.varian.filter((x) => x !== v) }))}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Satuan"
              name="satuan"
              required
              disabled={terkurasi}
              value={form.satuan}
              onChange={set('satuan')}
              options={SATUAN}
              error={fieldErrors.satuan}
            />
            <Input
              label="Harga Acuan (Rp)"
              name="hargaAcuan"
              type="number"
              min="1000"
              step="1"
              required
              value={form.hargaAcuan}
              onChange={set('hargaAcuan')}
              error={fieldErrors.hargaAcuan}
            />
            <Input
              label="Kapasitas / Bulan"
              name="kapasitasBulanan"
              type="number"
              min="1"
              step="1"
              required
              value={form.kapasitasBulanan}
              onChange={set('kapasitasBulanan')}
              error={fieldErrors.kapasitasBulanan}
              helperText={`dalam ${form.satuan}`}
            />
          </div>

          <div>
            <label htmlFor="deskripsi" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Deskripsi Keunggulan Lokal <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="deskripsi"
              required
              minLength={30}
              maxLength={2000}
              rows={4}
              placeholder="Jelaskan bahan baku asli Lebak, cara produksi, atau tradisi di balik produk..."
              value={form.deskripsi}
              onChange={set('deskripsi')}
              className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-navy-900 ${
                fieldErrors.deskripsi ? 'border-rose-400' : 'border-slate-300'
              }`}
            />
            <p className={`mt-1 text-xs ${fieldErrors.deskripsi ? 'text-rose-600' : 'text-slate-500'}`}>
              {fieldErrors.deskripsi ?? `${form.deskripsi.trim().length} karakter (minimal 30)`}
            </p>
          </div>

          {/* Foto produk (AC-03-04 & AC-03-06) */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Foto Produk ({fotoLama.length + fotoBaru.length}/{MAX_FOTO})
            </label>
            <p className="flex items-center gap-1.5 text-xs text-slate-500 mb-2">
              <Info className="w-3.5 h-3.5" />
              Foto otomatis dikompresi di bawah 300 KB. Format JPG, PNG, atau WebP, maksimal 5 MB per foto.
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {fotoLama.map((f) => (
                <div key={f.path} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200">
                  <img src={f.thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
                  {bolehUbahFoto && (
                    <button
                      type="button"
                      onClick={() => hapusFotoLama(f.urutan)}
                      className="absolute top-1 right-1 bg-white/90 rounded-full p-1 text-rose-600 shadow"
                      aria-label="Hapus foto"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {fotoBaru.map((f, i) => (
                <div key={f.url} className="relative aspect-square rounded-lg overflow-hidden border-2 border-dashed border-amber-400">
                  <img src={f.url} alt={f.file.name} className="w-full h-full object-cover" />
                  <span className="absolute bottom-0 inset-x-0 bg-amber-500/90 text-[10px] font-bold text-center text-navy-950">
                    Belum disimpan
                  </span>
                  <button
                    type="button"
                    onClick={() => hapusFotoBaru(i)}
                    className="absolute top-1 right-1 bg-white/90 rounded-full p-1 text-rose-600 shadow"
                    aria-label="Batalkan foto"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {bolehUbahFoto && sisaSlot > 0 && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-slate-300 hover:border-navy-900 flex flex-col items-center justify-center text-slate-400 hover:text-navy-900 cursor-pointer text-xs font-semibold">
                  <ImagePlus className="w-6 h-6 mb-1" />
                  Tambah
                  <input type="file" accept=".jpg,.jpeg,.png,.webp" multiple onChange={pilihFoto} className="hidden" />
                </label>
              )}
            </div>
            {!bolehUbahFoto && (
              <p className="text-xs text-slate-500 mt-2">Foto produk yang sudah terkurasi tidak dapat diubah.</p>
            )}
          </div>

          <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving} className="font-bold">
              {isEdit ? 'Simpan Perubahan' : 'Simpan Draf'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ProdukFormModal;
