import React, { useState, useEffect } from 'react';
import {
  FileText,
  Upload,
  Activity,
  CalendarDays,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../api/client.js';
import { Card, CardHeader, CardContent, CardFooter } from '../../components/ui/Card.jsx';
import { Input, PhoneInput } from '../../components/ui/Input.jsx';
import { phoneError, normalizePhone } from '../../utils/validators.js';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { CustomSelect } from '../../components/ui/CustomSelect.jsx';
import { KECAMATAN } from '../../constants/kecamatan.js';

const KECAMATAN_OPTIONS = KECAMATAN.map((k) => ({
  value: k,
  label: k,
}));

const SEKTOR_KBLI = [
  { value: 'G', label: 'G - Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor' },
  { value: 'I', label: 'I - Penyediaan Akomodasi dan Penyediaan Makan Minum' },
  { value: 'C', label: 'C - Industri Pengolahan' },
  { value: 'S', label: 'S - Kegiatan Jasa Lainnya' },
  { value: 'H', label: 'H - Pengangkutan dan Pergudangan' },
  { value: 'J', label: 'J - Informasi dan Komunikasi' },
  { value: 'B', label: 'B - Pertambangan dan Penggalian' },
  { value: 'F', label: 'F - Konstruksi' },
  { value: 'E', label: 'E - Pengelolaan Air, Air Limbah dan Daur Ulang Sampah' },
  { value: 'D', label: 'D - Pengadaan Listrik, Gas, Uap/Air Panas dan Udara Dingin' },
  { value: 'P', label: 'P - Pendidikan' },
  { value: 'Q', label: 'Q - Aktivitas Kesehatan Manusia dan Aktivitas Sosial' },
  { value: 'N', label: 'N - Aktivitas Penyewaan, Ketenagakerjaan dan Agen Perjalanan' },
  { value: 'R', label: 'R - Kesenian, Hiburan dan Rekreasi' },
  { value: 'M', label: 'M - Aktivitas Profesional, Ilmiah dan Teknis' },
  { value: 'K', label: 'K - Aktivitas Keuangan dan Asuransi' },
  { value: 'L', label: 'L - Real Estat' },
];

const STATUS_USAHA_OPTIONS = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'tidak_aktif', label: 'Tidak Aktif' },
];

function formatTanggal(value) {
  if (!value) return 'Belum tersedia';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Belum tersedia';

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function ProfilUsahaPage() {
  const { user, refreshUser } = useAuth();

  const [loading, setLoading] = useState(false);
  const [confirmingStatus, setConfirmingStatus] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);
  const [profileErr, setProfileErr] = useState(null);

  const [profile, setProfile] = useState({
    namaUsaha: '',
    kecamatan: 'Rangkasbitung',
    alamat: '',
    tahunMulai: 2020,
    waUsaha: '',
    nib: '',
    kbli: '',
    statusUsaha: 'aktif',
    statusUsahaUpdatedAt: null,
    kategoriUtama: 'olahan_pangan',
    subKomoditas: [],
  });

  const [documents, setDocuments] = useState([]);
  const [docLoading, setDocLoading] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedJenis, setSelectedJenis] = useState('nib');
  const [docNomor, setDocNomor] = useState('');
  const [masaBerlaku, setMasaBerlaku] = useState('');
  const [masaSimpanBulan, setMasaSimpanBulan] = useState(12);
  const [fileToUpload, setFileToUpload] = useState(null);
  const [uploadErr, setUploadErr] = useState(null);
  const [reapplying, setReapplying] = useState(false);

  const nibSudahTerdaftar = Boolean(profile.nib?.trim());

  const loadData = async () => {
    try {
      const res = await api.get('/profil/saya');

      if (res.data) {
        setProfile({
          namaUsaha: res.data.namaUsaha || '',
          kecamatan: res.data.kecamatan || 'Rangkasbitung',
          alamat: res.data.alamat || '',
          tahunMulai: res.data.tahunMulai || 2020,
          waUsaha: res.data.waUsaha || '',
          nib: res.data.nib || '',
          kbli: res.data.kbli || '',
          statusUsaha: res.data.statusUsaha || 'aktif',
          statusUsahaUpdatedAt: res.data.statusUsahaUpdatedAt || null,
          kategoriUtama: res.data.kategoriUtama || 'olahan_pangan',
          subKomoditas: res.data.subKomoditas || [],
        });
      }
    } catch (err) {
      setProfileErr(err.message || 'Gagal memuat profil usaha');
    }

    try {
      setDocLoading(true);
      const resDocs = await api.get('/documents/mine');
      setDocuments(resDocs.data || []);
    } catch {
      // Kegagalan memuat dokumen tidak menghentikan halaman profil.
    } finally {
      setDocLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReapply = async () => {
    setReapplying(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      await api.post('/profil/saya/ajukan-ulang');
      setProfileMsg(
        'Pengajuan ulang verifikasi akun berhasil dikirim ke dinas.',
      );
      await refreshUser();
    } catch (e) {
      setProfileErr(e.message || 'Gagal mengajukan ulang akun');
    } finally {
      setReapplying(false);
    }
  };

  const handleConfirmStatus = async () => {
    setConfirmingStatus(true);
    setProfileErr(null);
    setProfileMsg(null);

    try {
      await api.post('/profil/saya/konfirmasi-status');

      setProfileMsg(
        'Kondisi usaha berhasil dikonfirmasi. Tanggal konfirmasi telah diperbarui.',
      );

      await loadData();
    } catch (err) {
      setProfileErr(
        err.message || 'Gagal mengonfirmasi kondisi usaha.',
      );
    } finally {
      setConfirmingStatus(false);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);

    const hpErr = phoneError(profile.waUsaha, 'Nomor WhatsApp');

    if (hpErr) {
      setProfileErr(hpErr);
      return;
    }

    if (!profile.kbli) {
      setProfileErr('Pilih sektor usaha terlebih dahulu.');
      return;
    }

    if (!['aktif', 'tidak_aktif'].includes(profile.statusUsaha)) {
      setProfileErr('Pilih status usaha yang valid.');
      return;
    }

    const nibValue = profile.nib.trim();

    if (!nibSudahTerdaftar && nibValue && !/^\d{13}$/.test(nibValue)) {
      setProfileErr('NIB harus tepat 13 digit angka.');
      return;
    }

    setLoading(true);

    try {
      const payload = {
        namaUsaha: profile.namaUsaha,
        kecamatan: profile.kecamatan,
        alamat: profile.alamat,
        tahunMulai: Number(profile.tahunMulai),
        waUsaha: normalizePhone(profile.waUsaha),
        subKomoditas: profile.subKomoditas,
        kbli: profile.kbli,
        statusUsaha: profile.statusUsaha,
      };

      if (!nibSudahTerdaftar && nibValue) {
        payload.nib = nibValue;
      }

      await api.put('/profil/saya', payload);

      setProfileMsg('Perubahan profil usaha berhasil disimpan.');
      await loadData();
      await refreshUser();
    } catch (err) {
      setProfileErr(err.message || 'Gagal menyimpan profil usaha');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    setUploadErr(null);

    if (!fileToUpload) {
      setUploadErr('Pilih berkas dokumen PDF atau JPG/PNG terlebih dahulu.');
      return;
    }

    if (fileToUpload.size > 2 * 1024 * 1024) {
      setUploadErr('Ukuran berkas maksimal 2 MB.');
      return;
    }

    if (selectedJenis === 'nib' && !/^\d{13}$/.test(docNomor.trim())) {
      setUploadErr('Nomor NIB harus tepat 13 digit angka.');
      return;
    }

    const formData = new FormData();
    formData.append('file', fileToUpload);
    formData.append('jenis', selectedJenis);

    if (docNomor.trim()) {
      formData.append('nomor', docNomor.trim());
    }

    if (masaBerlaku) {
      formData.append('masaBerlaku', masaBerlaku);
    }

    if (selectedJenis === 'uji_umur_simpan') {
      formData.append('masaSimpanBulan', masaSimpanBulan);
    }

    try {
      await api.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setUploadModalOpen(false);
      setFileToUpload(null);
      setDocNomor('');
      setMasaBerlaku('');
      await loadData();
    } catch (err) {
      setUploadErr(err.message || 'Gagal mengunggah berkas');
    }
  };

  const getDoc = (jenis) =>
    documents.find((d) => d.jenis === jenis);

  const DOC_LIST =
    profile.kategoriUtama === 'kriya_tenun'
      ? [
          {
            jenis: 'nib',
            label: 'NIB (Nomor Induk Berusaha)',
            penerbit: 'OSS-RBA (Kementerian Investasi / BKPM)',
            wajib: true,
          },
          {
            jenis: 'hak_merek',
            label: 'Sertifikat HKI / Merek Dagang',
            penerbit: 'Direktorat Jenderal Kekayaan Intelektual (DJKI) Kemenkum',
            wajib: false,
          },
        ]
      : [
          {
            jenis: 'nib',
            label: 'NIB (Nomor Induk Berusaha)',
            penerbit: 'OSS-RBA (Kementerian Investasi / BKPM)',
            wajib: true,
          },
          {
            jenis: 'spp_irt',
            label: 'Sertifikat SPP-IRT',
            penerbit: 'Dinas Kesehatan Kabupaten Lebak',
            wajib: true,
          },
          {
            jenis: 'halal',
            label: 'Sertifikat Halal (BPJPH)',
            penerbit: 'Badan Penyelenggara Jaminan Produk Halal (BPJPH)',
            wajib: true,
          },
          {
            jenis: 'uji_umur_simpan',
            label: 'Hasil Uji Mutu & Umur Simpan',
            penerbit: 'PT Cipta Karya Pangan Pasundan (Lab. Teknologi Pangan)',
            wajib: true,
          },
          {
            jenis: 'hak_merek',
            label: 'Sertifikat HKI / Merek Dagang',
            penerbit: 'Direktorat Jenderal Kekayaan Intelektual (DJKI) Kemenkum',
            wajib: false,
          },
        ];

  return (
    <div className="space-y-8">
      <div>
        <span className="text-xs font-bold text-amber-600 uppercase tracking-wider">
          Pengaturan Usaha
        </span>
        <h1 className="text-2xl font-extrabold text-navy-900 mt-1">
          Profil Usaha & Kelengkapan Dokumen
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Kelola data usaha, sektor kegiatan, status operasional, dan dokumen legalitas.
        </p>
      </div>

      {user?.status === 'ditolak' && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in">
          <div className="space-y-1">
            <span className="text-xs font-bold text-rose-700 uppercase tracking-wider block">
              Pendaftaran Akun Ditolak oleh Dinas
            </span>
            <p className="text-sm font-semibold text-rose-900">
              Catatan Dinas: {user?.catatanStatus || 'Silakan perbaiki data profil usaha Anda.'}
            </p>
            <p className="text-xs text-rose-600">
              Perbaiki informasi atau lengkapi dokumen, kemudian ajukan ulang verifikasi.
            </p>
          </div>

          <Button
            onClick={handleReapply}
            loading={reapplying}
            className="bg-rose-600 hover:bg-rose-700 text-white font-bold shrink-0"
          >
            Ajukan Ulang Verifikasi
          </Button>
        </div>
      )}

      {user?.status === 'menunggu_persetujuan' && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
          Akun Anda sedang dalam antrean verifikasi staf Dinas Koperasi dan UKM Kabupaten Lebak. Anda tetap dapat melengkapi profil dan dokumen di bawah.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7">
          <Card>
            <CardHeader
              title="Informasi Unit Usaha"
              description="Data alamat, kontak, sektor, dan status operasional usaha."
            />

            <form onSubmit={handleProfileSubmit}>
              <CardContent className="space-y-4">
                {profileMsg && <Alert type="success">{profileMsg}</Alert>}
                {profileErr && <Alert type="error">{profileErr}</Alert>}

                <Input
                  label="Nama Unit Usaha"
                  required
                  value={profile.namaUsaha}
                  onChange={(e) =>
                    setProfile({ ...profile, namaUsaha: e.target.value })
                  }
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <CustomSelect
                    label="Kecamatan Sentra"
                    value={profile.kecamatan}
                    onChange={(val) =>
                      setProfile({ ...profile, kecamatan: val })
                    }
                    options={KECAMATAN_OPTIONS}
                    placeholder="Pilih kecamatan..."
                  />

                  <Input
                    label="Tahun Mulai Beroperasi"
                    type="number"
                    required
                    value={profile.tahunMulai}
                    onChange={(e) =>
                      setProfile({ ...profile, tahunMulai: e.target.value })
                    }
                  />
                </div>

                <Input
                  label="Alamat Sentra / Rumah Produksi"
                  required
                  value={profile.alamat}
                  onChange={(e) =>
                    setProfile({ ...profile, alamat: e.target.value })
                  }
                />

                <PhoneInput
                  label="WhatsApp Usaha / Pemasaran"
                  required
                  helperText="Hanya angka, diawali 08, 10-13 digit."
                  error={
                    profile.waUsaha
                      ? phoneError(profile.waUsaha, 'Nomor WhatsApp')
                      : null
                  }
                  value={profile.waUsaha}
                  onChange={(e) =>
                    setProfile({ ...profile, waUsaha: e.target.value })
                  }
                />

                <div>
                  <CustomSelect
                    label="Sektor Usaha (Referensi KBLI)"
                    value={profile.kbli}
                    onChange={(val) =>
                      setProfile({ ...profile, kbli: val })
                    }
                    options={SEKTOR_KBLI}
                    placeholder="Pilih sektor usaha..."
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Pilih sektor kegiatan usaha yang paling sesuai dengan aktivitas utama UMKM.
                  </p>
                </div>

                <div>
                  <CustomSelect
                    label="Status Kegiatan Usaha"
                    value={profile.statusUsaha}
                    onChange={(val) =>
                      setProfile({ ...profile, statusUsaha: val })
                    }
                    options={STATUS_USAHA_OPTIONS}
                    placeholder="Pilih status usaha..."
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Status ini menunjukkan kondisi operasional usaha dan berbeda dari status verifikasi akun.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <Activity className="w-4 h-4" />
                    Informasi Status Usaha
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      status={
                        profile.statusUsaha === 'aktif'
                          ? 'aktif'
                          : 'tidak_aktif'
                      }
                      size="sm"
                    />
                    <span className="text-xs text-slate-500">
                      Terakhir dikonfirmasi: {formatTanggal(profile.statusUsahaUpdatedAt)}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-200 pt-3">
                    <div className="flex items-start gap-2">
                      <CalendarDays className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                      <p className="text-xs text-slate-600">
                        Konfirmasikan kondisi operasional usaha secara berkala setiap 6 bulan. Konfirmasi ini tidak mengubah status usaha.
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={confirmingStatus}
                      disabled={confirmingStatus || loading}
                      onClick={handleConfirmStatus}
                      className="shrink-0 font-semibold"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                      Konfirmasi Status Usaha
                    </Button>
                  </div>
                </div>

                <div>
                  <Input
                    label="Nomor Induk Berusaha (NIB)"
                    value={profile.nib}
                    disabled={nibSudahTerdaftar}
                    maxLength={13}
                    placeholder="Masukkan 13 digit NIB (opsional)"
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        nib: e.target.value.replace(/\D/g, '').slice(0, 13),
                      })
                    }
                    helperText={
                      nibSudahTerdaftar
                        ? 'NIB sudah terdaftar dan dikunci demi integritas data perizinan OSS-RBA.'
                        : 'Opsional. NIB dapat dilengkapi nanti. Jika diisi, harus tepat 13 digit angka.'
                    }
                  />

                  {!nibSudahTerdaftar && (
                    <p className="text-xs text-slate-500 mt-1">
                      NIB yang telah disimpan tidak dapat diubah melalui halaman ini.
                    </p>
                  )}
                </div>
              </CardContent>

              <CardFooter className="justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  disabled={loading || confirmingStatus}
                  className="font-bold"
                >
                  Simpan Perubahan Profil
                </Button>
              </CardFooter>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <Card>
            <CardHeader
              title="Dokumen Legalitas Izin"
              description="Unggah salinan PDF atau JPG/PNG (maksimal 2 MB)."
            />

            <CardContent className="space-y-3">
              {docLoading && (
                <p className="text-xs text-slate-500">Memuat dokumen...</p>
              )}

              {DOC_LIST.map((item) => {
                const doc = getDoc(item.jenis);

                return (
                  <div
                    key={item.jenis}
                    className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3 hover:border-slate-300 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-navy-900 leading-snug">
                          {item.label}
                        </span>

                        {item.wajib && (
                          <span className="text-[10px] text-rose-500 font-semibold shrink-0">
                            *wajib untuk kurasi
                          </span>
                        )}
                      </div>

                      {item.penerbit && (
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          Penerbit: {item.penerbit}
                        </p>
                      )}

                      <div className="mt-1 flex items-center gap-2">
                        {doc ? (
                          <>
                            <Badge status={doc.statusVerifikasi} size="sm" />

                            {doc.file?.namaAsli && (
                              <a
                                href={`/api/v1/documents/${doc.id}/file`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-navy-900 hover:underline flex items-center gap-1 truncate max-w-[120px]"
                              >
                                <FileText className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {doc.file.namaAsli}
                                </span>
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            Belum diunggah
                          </span>
                        )}
                      </div>

                      {doc?.catatan && (
                        <p className="text-[11px] text-amber-700 bg-amber-50 p-1.5 rounded mt-1.5">
                          Catatan dinas: {doc.catatan}
                        </p>
                      )}
                    </div>

                    <Button
                      variant={doc ? 'outline' : 'secondary'}
                      size="sm"
                      onClick={() => {
                        setSelectedJenis(item.jenis);
                        setDocNomor(
                          doc?.nomor ||
                            (item.jenis === 'nib' ? profile.nib : ''),
                        );
                        setUploadErr(null);
                        setFileToUpload(null);
                        setUploadModalOpen(true);
                      }}
                    >
                      <Upload className="w-3.5 h-3.5 mr-1" />
                      <span>{doc ? 'Ubah' : 'Unggah'}</span>
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>

      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-navy-900">
              Unggah Dokumen: {selectedJenis.toUpperCase()}
            </h3>

            {uploadErr && <Alert type="error">{uploadErr}</Alert>}

            <form onSubmit={handleUploadDoc} className="space-y-4">
              <Input
                label="Nomor Dokumen / Sertifikat"
                required
                value={docNomor}
                onChange={(e) => setDocNomor(e.target.value)}
                placeholder={
                  selectedJenis === 'nib'
                    ? '13 digit NIB'
                    : 'Nomor registrasi resmi'
                }
              />

              {['halal', 'spp_irt'].includes(selectedJenis) && (
                <Input
                  label="Masa Berlaku Sampai"
                  type="date"
                  required
                  value={masaBerlaku}
                  onChange={(e) => setMasaBerlaku(e.target.value)}
                />
              )}

              {selectedJenis === 'uji_umur_simpan' && (
                <Input
                  label="Masa Simpan (Bulan)"
                  type="number"
                  min="1"
                  max="60"
                  required
                  value={masaSimpanBulan}
                  onChange={(e) => setMasaSimpanBulan(e.target.value)}
                />
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Pilih File Berkas (PDF atau JPG/PNG, maks 2 MB){' '}
                  <span className="text-rose-500">*</span>
                </label>

                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png"
                  required
                  onChange={(e) =>
                    setFileToUpload(e.target.files?.[0] || null)
                  }
                  className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-navy-900 file:text-white hover:file:bg-navy-800"
                />
              </div>

              <div className="pt-4 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setUploadModalOpen(false)}
                >
                  Batal
                </Button>

                <Button type="submit" variant="primary">
                  Unggah Berkas
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProfilUsahaPage;
