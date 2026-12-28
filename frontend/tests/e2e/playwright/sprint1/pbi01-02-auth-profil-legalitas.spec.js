
import { expect, test } from '@playwright/test';
import { ACCOUNTS, login, loginAsUmkm } from '../helpers/auth.js';

test.describe('PBI-01 & PBI-02 - Autentikasi, RBAC, Profil Usaha, dan Legalitas Resmi', () => {
  test('TC-PBI01-001 login gagal dengan kata sandi salah menampilkan pesan error', async ({ page }) => {
    await login(page, ACCOUNTS.umkmAktif, 'SalahBanget99!');
    await expect(page.getByText(/Email\/NIB atau kata sandi salah/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-PBI01-002 login berhasil sebagai UMKM aktif diarahkan ke dasbor UMKM', async ({ page }) => {
    await loginAsUmkm(page);
    await expect(page.getByText(/Status Akun Dinas/i)).toBeVisible();
  });

  test('TC-PBI01-003 RBAC menolak UMKM mengakses halaman khusus Dinas', async ({ page }) => {
    await loginAsUmkm(page);
    await page.goto('/dinas/dasbor');
    await expect(page.getByText(/Akses Ditolak/i)).toBeVisible();
    await expect(page.getByText(/Dasbor Analitik Pembinaan/i)).toHaveCount(0);
  });

  test('TC-PBI01-004 halaman profil usaha mengunci NIB yang sudah terdaftar', async ({ page }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/profil');

    await expect(
      page.getByRole('heading', { name: /Profil Usaha & Kelengkapan Dokumen/i })
    ).toBeVisible();

    const nibField = page.getByPlaceholder('Masukkan 13 digit NIB (opsional)');

    await expect(nibField).toBeVisible();
    await expect(nibField).toBeDisabled();

    await expect(
      page.getByText(/NIB sudah terdaftar dan dikunci demi integritas data perizinan OSS-RBA/i)
    ).toBeVisible();
  });

  test('TC-PBI02-001 dokumen legalitas menampilkan penerbit resmi termasuk PT Cipta Karya Pangan Pasundan', async ({ page }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/profil');

    await expect(page.getByText(/Dinas Kesehatan Kabupaten Lebak/i)).toBeVisible();
    await expect(page.getByText(/Badan Penyelenggara Produk Halal/i)).toHaveCount(0);
    await expect(page.getByText(/Badan Penyelenggara Jaminan Produk Halal \(BPJPH\)/i)).toBeVisible();
    await expect(page.getByText(/PT Cipta Karya Pangan Pasundan/i)).toBeVisible();
    await expect(page.getByText(/Direktorat Jenderal Kekayaan Intelektual \(DJKI\)/i)).toBeVisible();
  });
});
