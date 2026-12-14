import { expect, test } from '@playwright/test';
import { loginAsKabid, loginAsStaf, loginAsUmkm } from '../helpers/auth.js';

test.describe('PBI-14, PBI-15, & PBI-16 - Rumah Kemasan SINTESA, Dasbor Renstra & Sensus, dan Manajemen Akun', () => {
  test('TC-PBI14-001 UMKM melihat kuota SINTESA tersinkron 98/100 dan status SIN-2026-001', async ({
    page,
  }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/sintesa');
    await expect(page.getByText(/Tersisa 98 dari 100 Paket/i)).toBeVisible();
    await expect(page.getByText(/SIN-2026-001/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Setujui Desain \(ACC Masuk Cetak\)/i })).toBeVisible();
  });

  test('TC-PBI14-002 staf dinas melihat antrean SINTESA dan membuka modal update draf', async ({
    page,
  }) => {
    await loginAsStaf(page);
    await page.goto('/dinas/sintesa');
    await expect(page.getByText(/Tersisa 98 dari 100 Paket/i)).toBeVisible();
    await expect(page.getByText(/SIN-2026-001/i)).toBeVisible();
    await page.getByRole('button', { name: /Update Draf/i }).first().click();
    await expect(page.getByText(/Desainer/i).first()).toBeVisible();
  });

  test('TC-PBI15-001 dasbor dinas menampilkan capaian Renstra 2025-2029 dan sensus makro 141.436 UMKM', async ({
    page,
  }) => {
    await loginAsKabid(page);
    await expect(page.getByText(/Capaian Kinerja Renstra Bidang UMKM 2025–2029/i)).toBeVisible();
    await expect(page.getByText(/Peraturan Bupati Lebak Nomor 12 Tahun 2023/i)).toBeVisible();
    await expect(page.getByText(/226%/)).toBeVisible();
    await expect(page.getByText(/0,150%/)).toBeVisible();
    await expect(page.getByText(/0,18%/)).toBeVisible();
    await expect(page.getByText(/141\.436/).first()).toBeVisible();
  });

  test('TC-PBI15-002 dasbor UMKM menampilkan 4 kartu ringkasan personal', async ({ page }) => {
    await loginAsUmkm(page);
    await expect(page.getByText(/Status Akun Dinas/i)).toBeVisible();
    await expect(page.getByText(/Produk Terkurasi/i).first()).toBeVisible();
    await expect(page.getByText(/Pesanan RFQ Cocok/i)).toBeVisible();
    await expect(page.getByText(/Agenda & Kemasan Sintesa/i)).toBeVisible();
  });

  test('TC-PBI16-001 kabid mengakses manajemen akun, matriks RBAC, dan log audit', async ({ page }) => {
    await loginAsKabid(page);
    await page.goto('/dinas/akun');
    await expect(page.getByRole('button', { name: /Pengguna \(9\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Nonaktif/i }).first()).toBeVisible();

    await page.getByRole('button', { name: /Matriks Hak Akses/i }).click();
    await expect(page.getByText(/Matriks/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Log Audit/i }).click();
    await expect(page.getByText(/Log Audit/i).first()).toBeVisible();
  });

  test('TC-PBI16-002 staf biasa ditolak mengakses halaman manajemen akun khusus kabid', async ({
    page,
  }) => {
    await loginAsStaf(page);
    await page.goto('/dinas/akun');
    await expect(page.getByText(/Pengguna \(9\)/i)).toHaveCount(0);
  });
});
