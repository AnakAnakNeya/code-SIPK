import { expect, test } from '@playwright/test';
import { loginAsKabid, loginAsUmkm } from '../helpers/auth.js';

test.describe('PBI-03 & PBI-04 - Kelola Produk UMKM dan Verifikasi Kurasi 4 Tahap', () => {
  test('TC-PBI03-001 UMKM melihat daftar produk dan membuka modal tambah draf produk', async ({ page }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/produk');
    await expect(page.getByText(/Gula Aren Semut Organik Sobang/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Tambah Produk/i }).click();
    await expect(page.getByText(/Tambah Draf Produk Baru/i)).toBeVisible();
  });

  test('TC-PBI04-001 klik tombol antrean kurasi di dasbor membuka modal pemeriksaan 4 tahap', async ({
    page,
  }) => {
    await loginAsKabid(page);
    await expect(page.getByText(/Antrean Verifikasi Kurasi Produk/i)).toBeVisible();

    const actionLink = page.getByRole('link', { name: /Putuskan SK|Verifikasi Berkas/i }).first();
    await expect(actionLink).toBeVisible();
    await actionLink.click();

    await expect(page).toHaveURL(/\/dinas\/kurasi\?open=/);
    await expect(page.getByRole('button', { name: '1. Profil Usaha' })).toBeVisible();
    await expect(page.getByRole('button', { name: '2. Berkas Izin' })).toBeVisible();
    await expect(page.getByRole('button', { name: '3. Foto & Mutu' })).toBeVisible();
    await expect(page.getByRole('button', { name: '4. Keputusan' })).toBeVisible();
  });

  test('TC-PBI04-002 modal kurasi menampilkan dokumen legalitas dan lab PT Cipta Karya Pangan Pasundan', async ({
    page,
  }) => {
    await loginAsKabid(page);
    await page.goto('/dinas/kurasi');
    await expect(page.getByRole('heading', { name: /Persetujuan Kurasi/i })).toBeVisible();

    await page.getByRole('button', { name: 'Dalam Pemeriksaan' }).click();
    const inspectBtn = page.getByRole('button', { name: /Periksa|Lanjutkan|Tinjau/i }).first();
    await inspectBtn.click();

    await page.getByRole('button', { name: '2. Berkas Izin' }).click();
    await expect(page.getByText(/Tahap 2/i).first()).toBeVisible();
    await page.getByRole('button', { name: '3. Foto & Mutu' }).click();
    await expect(page.getByText(/PT Cipta Karya Pangan Pasundan/i)).toBeVisible();
  });
});
