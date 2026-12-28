
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Check,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Plus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { AuthLayout } from '../../layouts/AuthLayout.jsx';
import {
  Input,
  Select,
  PhoneInput,
  DigitInput,
  PasswordInput,
} from '../../components/ui/Input.jsx';
import { PasswordChecklist } from '../../components/ui/PasswordChecklist.jsx';
import {
  nameError,
  emailError,
  phoneError,
  nibError,
  passwordError,
  normalizePhone,
} from '../../utils/validators.js';
import { Button } from '../../components/ui/Button.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { KECAMATAN } from '../../constants/kecamatan.js';

// Sektor KBLI berdasarkan referensi data Dinkop UKM Kabupaten Lebak.
// Kode yang digunakan merupakan kode sektor, bukan kode KBLI lima digit.
const SEKTOR_KBLI = [
  { kode: 'G', nama: 'Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor' },
  { kode: 'I', nama: 'Penyediaan Akomodasi dan Penyediaan Makan Minum (Kuliner)' },
  { kode: 'C', nama: 'Industri Pengolahan (Pangan Olahan, Gula Aren, Kriya dan Tenun Baduy)' },
  { kode: 'S', nama: 'Kegiatan Jasa Lainnya' },
  { kode: 'H', nama: 'Pengangkutan dan Pergudangan' },
  { kode: 'J', nama: 'Informasi dan Komunikasi' },
  { kode: 'B', nama: 'Pertambangan dan Penggalian' },
  { kode: 'F', nama: 'Konstruksi' },
  { kode: 'E', nama: 'Pengelolaan Air, Air Limbah dan Daur Ulang Sampah' },
  { kode: 'D', nama: 'Pengadaan Listrik, Gas, Uap/Air Panas dan Udara Dingin' },
  { kode: 'P', nama: 'Pendidikan' },
  { kode: 'Q', nama: 'Aktivitas Kesehatan Manusia dan Aktivitas Sosial' },
  { kode: 'N', nama: 'Aktivitas Penyewaan, Ketenagakerjaan dan Agen Perjalanan' },
  { kode: 'R', nama: 'Kesenian, Hiburan dan Rekreasi' },
  { kode: 'M', nama: 'Aktivitas Profesional, Ilmiah dan Teknis' },
  { kode: 'K', nama: 'Aktivitas Keuangan dan Asuransi' },
  { kode: 'L', nama: 'Real Estat' },
];

export function RegisterWizardPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [subKomoditasInput, setSubKomoditasInput] = useState('');

  const [formData, setFormData] = useState({
    nama: '',
    email: '',
    noHp: '',
    password: '',
    confirmPassword: '',
    namaUsaha: '',
    kecamatan: 'Rangkasbitung',
    kbli: '',
    tahunMulai: new Date().getFullYear(),
    alamat: '',
    waUsaha: '',
    nib: '',
    kategoriUtama: 'olahan_pangan',
    subKomoditas: ['Gula Aren Semut'],
    pernyataanBenar: false,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const addSubKomoditas = () => {
    const item = subKomoditasInput.trim();

    if (!item) return;
    if (formData.subKomoditas.includes(item)) return;
    if (formData.subKomoditas.length >= 5) return;

    setFormData((prev) => ({
      ...prev,
      subKomoditas: [...prev.subKomoditas, item],
    }));

    setSubKomoditasInput('');
  };

  const removeSubKomoditas = (item) => {
    setFormData((prev) => ({
      ...prev,
      subKomoditas: prev.subKomoditas.filter((k) => k !== item),
    }));
  };

  const validateStep1 = () => {
    return (
      nameError(formData.nama, 'Nama pemilik') ||
      emailError(formData.email) ||
      phoneError(formData.noHp, 'Nomor HP pemilik') ||
      passwordError(formData.password) ||
      (formData.password !== formData.confirmPassword
        ? 'Konfirmasi kata sandi tidak cocok'
        : null)
    );
  };

  const validateStep2 = () => {
    if (!formData.namaUsaha || formData.namaUsaha.trim().length < 3) {
      return 'Nama usaha minimal 3 karakter';
    }

    if (!formData.kecamatan) {
      return 'Pilih kecamatan sentra usaha';
    }

    if (!formData.kbli) {
      return 'Pilih sektor KBLI usaha';
    }

    if (
      !formData.tahunMulai ||
      Number(formData.tahunMulai) < 1950 ||
      Number(formData.tahunMulai) > new Date().getFullYear()
    ) {
      return `Tahun mulai usaha harus antara 1950 dan ${new Date().getFullYear()}`;
    }

    if (!formData.alamat || formData.alamat.trim().length < 10) {
      return 'Alamat sentra usaha minimal 10 karakter';
    }

    return (
      phoneError(formData.waUsaha, 'Nomor WhatsApp usaha') ||
      nibError(formData.nib)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (formData.subKomoditas.length === 0) {
      setError('Masukkan minimal 1 produk/sub-komoditas unggulan');
      return;
    }

    if (!formData.pernyataanBenar) {
      setError('Anda wajib mencentang pernyataan kebenaran data');
      return;
    }

    setLoading(true);

    try {
      const payload = {
        nama: formData.nama.trim(),
        email: formData.email.trim().toLowerCase(),
        noHp: normalizePhone(formData.noHp),
        password: formData.password,
        namaUsaha: formData.namaUsaha.trim(),
        kecamatan: formData.kecamatan,
        kbli: formData.kbli,
        tahunMulai: Number(formData.tahunMulai),
        alamat: formData.alamat.trim(),
        waUsaha: normalizePhone(formData.waUsaha),
        ...(formData.nib.trim()
          ? { nib: formData.nib.trim() }
          : {}),
        kategoriUtama: formData.kategoriUtama,
        subKomoditas: formData.subKomoditas,
        pernyataanBenar: true,
      };

      await register(payload);
      navigate('/umkm/dasbor');
    } catch (err) {
      setError(
        err.message || 'Pendaftaran gagal. Periksa kembali isian Anda.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    setError(null);

    if (step === 1) {
      const err = validateStep1();
      if (err) return setError(err);

      setStep(2);
    } else if (step === 2) {
      const err = validateStep2();
      if (err) return setError(err);

      setStep(3);
    }
  };

  return (
    <AuthLayout
      title="Pendaftaran Akun Pelaku UMKM"
      subtitle="Daftarkan usaha Anda secara mandiri untuk pendataan resmi UMKM Kabupaten Lebak."
    >
      <div className="mb-8">
        <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-500">
          <span className={step >= 1 ? 'font-extrabold text-navy-900' : ''}>
            1. Data Pemilik
          </span>
          <span className={step >= 2 ? 'font-extrabold text-navy-900' : ''}>
            2. Profil Usaha
          </span>
          <span className={step >= 3 ? 'font-extrabold text-navy-900' : ''}>
            3. Komoditas & Izin
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((number) => (
            <div
              key={number}
              className={`h-2 rounded-full transition-all ${
                step >= number ? 'bg-navy-900' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>
      </div>

      {error && (
        <Alert type="error" className="mb-6">
          {error}
        </Alert>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <Input
            label="Nama Lengkap Pemilik Sesuai KTP"
            name="nama"
            required
            placeholder="contoh: Sarmi"
            value={formData.nama}
            onChange={handleChange}
          />

          <Input
            label="Alamat Email Aktif"
            name="email"
            type="email"
            required
            placeholder="nama@contoh.com"
            value={formData.email}
            onChange={handleChange}
          />

          <PhoneInput
            label="Nomor HP Pemilik (Aktif WhatsApp)"
            name="noHp"
            required
            placeholder="081234567890"
            helperText="Hanya angka, diawali 08, 10-13 digit. Digunakan untuk notifikasi dan pemulihan akun."
            error={
              formData.noHp
                ? phoneError(formData.noHp, 'Nomor HP')
                : null
            }
            value={formData.noHp}
            onChange={handleChange}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PasswordInput
              label="Kata Sandi"
              name="password"
              required
              placeholder="Buat kata sandi kuat"
              value={formData.password}
              onChange={handleChange}
            />

            <PasswordInput
              label="Ulangi Kata Sandi"
              name="confirmPassword"
              required
              placeholder="Ulangi sandi"
              error={
                formData.confirmPassword &&
                formData.confirmPassword !== formData.password
                  ? 'Konfirmasi kata sandi tidak cocok'
                  : null
              }
              value={formData.confirmPassword}
              onChange={handleChange}
            />
          </div>

          <PasswordChecklist password={formData.password} />

          <div className="flex justify-end pt-4">
            <Button
              variant="primary"
              onClick={handleNext}
              className="gap-2"
            >
              <span>Lanjut ke Profil Usaha</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Input
            label="Nama Unit Usaha / Jenama"
            name="namaUsaha"
            required
            placeholder="contoh: Tenun Ambu Kanekes"
            value={formData.namaUsaha}
            onChange={handleChange}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Select
              label="Kecamatan Sentra Usaha"
              name="kecamatan"
              required
              value={formData.kecamatan}
              onChange={handleChange}
            >
              {KECAMATAN.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Select>

            <Input
              label="Tahun Mulai Beroperasi"
              name="tahunMulai"
              type="number"
              required
              value={formData.tahunMulai}
              onChange={handleChange}
            />
          </div>

          <Select
            label="Sektor Usaha (KBLI)"
            name="kbli"
            required
            value={formData.kbli}
            onChange={handleChange}
          >
            <option value="">Pilih sektor usaha</option>
            {SEKTOR_KBLI.map((sektor) => (
              <option key={sektor.kode} value={sektor.kode}>
                {sektor.kode} — {sektor.nama}
              </option>
            ))}
          </Select>

          <p className="text-xs text-slate-500">
            Pilih sektor yang paling sesuai dengan kegiatan utama usaha Anda.
            Pilihan ini menggunakan klasifikasi sektor dari referensi data
            Dinkop UKM Kabupaten Lebak.
          </p>

          <Input
            label="Alamat Lengkap Sentra / Rumah Produksi"
            name="alamat"
            required
            placeholder="Kampung / Jalan, RT/RW, Desa / Kelurahan"
            value={formData.alamat}
            onChange={handleChange}
          />

          <PhoneInput
            label="Nomor WhatsApp Usaha / Pemasaran"
            name="waUsaha"
            required
            placeholder="081234567890"
            helperText="Hanya angka, 10-13 digit. Nomor ini tampil di katalog untuk dihubungi mitra pembeli."
            error={
              formData.waUsaha
                ? phoneError(formData.waUsaha, 'Nomor WhatsApp')
                : null
            }
            value={formData.waUsaha}
            onChange={handleChange}
          />

          <DigitInput
            label="Nomor Induk Berusaha (NIB) — Opsional"
            name="nib"
            placeholder="Masukkan 13 digit jika sudah memiliki NIB"
            helperText={`NIB tidak wajib saat pendaftaran. Anda dapat melengkapinya melalui Profil Usaha setelah akun dibuat. ${formData.nib.length}/13 digit`}
            error={nibError(formData.nib)}
            value={formData.nib}
            onChange={handleChange}
          />

          <div className="flex items-center justify-between pt-4">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </Button>

            <Button
              variant="primary"
              onClick={handleNext}
              className="gap-2"
            >
              <span>Lanjut ke Komoditas</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <Select
            label="Kategori Utama Komoditas"
            name="kategoriUtama"
            required
            value={formData.kategoriUtama}
            onChange={handleChange}
          >
            <option value="olahan_pangan">
              Olahan Pangan (Gula Aren, Keripik, Kopi, dsb)
            </option>
            <option value="kriya_tenun">
              Kriya & Tenun (Tenun Baduy, Anyaman, dsb)
            </option>
          </Select>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Sub-Komoditas / Produk Utama (Maksimal 5){' '}
              <span className="text-rose-500">*</span>
            </label>

            <div className="mb-2 flex gap-2">
              <input
                type="text"
                placeholder="contoh: Gula Aren Cetak, Tenun Motif Suat"
                value={subKomoditasInput}
                onChange={(e) => setSubKomoditasInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubKomoditas();
                  }
                }}
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-900"
              />

              <Button
                type="button"
                variant="outline"
                onClick={addSubKomoditas}
                size="sm"
                disabled={formData.subKomoditas.length >= 5}
              >
                <Plus className="mr-1 h-4 w-4" />
                Tambah
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {formData.subKomoditas.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-900"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() => removeSubKomoditas(item)}
                    className="hover:text-rose-600"
                    aria-label={`Hapus ${item}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 text-amber-700" />
              <span>Dokumen Legalitas</span>
            </div>
            <p>
              Dokumen NIB dan perizinan lainnya dapat dilengkapi setelah akun
              dibuat melalui menu <strong>Profil Usaha & Legalitas</strong>.
              NIB tetap diperlukan apabila Anda mengajukan kurasi produk
              sesuai persyaratan.
            </p>
          </div>

          <div className="pt-2">
            <label className="flex cursor-pointer select-none items-start gap-3">
              <input
                type="checkbox"
                name="pernyataanBenar"
                checked={formData.pernyataanBenar}
                onChange={handleChange}
                className="mt-1 rounded border-slate-300 text-navy-900 focus:ring-navy-900"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                Saya menyatakan dengan sungguh-sungguh bahwa seluruh data
                usaha, perizinan, dan alamat sentra yang saya masukkan adalah
                benar dan dapat dipertanggungjawabkan kepada Dinas Koperasi
                & UMKM Kabupaten Lebak.{' '}
                <span className="text-rose-500">*</span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-between pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(2)}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </Button>

            <Button
              type="submit"
              variant="secondary"
              loading={loading}
              disabled={!formData.pernyataanBenar}
              className="gap-2 font-bold"
            >
              <Check className="h-4 w-4" />
              <span>Selesaikan dan Ajukan Akun</span>
            </Button>
          </div>
        </form>
      )}

      <div className="mt-8 border-t border-slate-200 pt-6 text-center">
        <p className="text-sm text-slate-600">
          Sudah memiliki akun usaha?{' '}
          <Link
            to="/login"
            className="font-bold text-navy-900 transition hover:text-amber-600"
          >
            Masuk di sini
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default RegisterWizardPage;
