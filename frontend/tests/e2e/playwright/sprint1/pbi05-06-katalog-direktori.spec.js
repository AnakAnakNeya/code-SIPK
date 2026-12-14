import { expect, test } from '@playwright/test';
import { loginAsStaf } from '../helpers/auth.js';

test.describe('PBI-05 & PBI-06 - Katalog Produk Publik dan Direktori UMKM 28 Kecamatan', () => {
  test('TC-PBI05-001 pengunjung publik melihat katalog terkurasi dan memfilter kategori', async ({
    page,
  }) => {
    await page.goto('/katalog');
    await expect(page.getByText(/Gula Aren Semut Organik Sobang/i).first()).toBeVisible();

    const kriyaBtn = page.getByRole('button', { name: /Kriya/i }).first();
    if (await kriyaBtn.isVisible()) {
      await kriyaBtn.click();
      await expect(page.getByText(/Tenun/i).first()).toBeVisible();
    }
  });

  test('TC-PBI05-002 klik Lihat Detail pada katalog menampilkan legalitas terverifikasi & proteksi kontak publik', async ({
    page,
  }) => {
    await page.goto('/katalog');
    await page.getByRole('button', { name: /Lihat Detail/i }).first().click();
    await expect(page.getByText(/Dokumen Perizinan Terverifikasi Dinas/i)).toBeVisible();
    await expect(page.getByText(/Nomor kontak langsung pelaku usaha dilindungi/i)).toBeVisible();
  });

  test('TC-PBI06-001 staf dinas membuka direktori UMKM 28 kecamatan beserta fitur ekspor & daftar manual', async ({
    page,
  }) => {
    await loginAsStaf(page);
    await page.goto('/dinas/umkm');
    await expect(page.getByText(/KUB Aren Jaya/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Ekspor Excel/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Daftarkan UMKM Manual/i })).toBeVisible();
  });
});
