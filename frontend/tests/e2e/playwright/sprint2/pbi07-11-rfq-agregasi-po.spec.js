import { expect, test } from '@playwright/test';
import { loginAsMitra, loginAsStaf, loginAsUmkm } from '../helpers/auth.js';

test.describe('PBI-07 s/d PBI-11 - RFQ Mitra, Verifikasi Dinas, Agregasi Kuota, dan PO Summary PDF', () => {
  test('TC-PBI07-001 mitra melihat daftar RFQ dan membuka modal Buat RFQ Baru', async ({ page }) => {
    await loginAsMitra(page);
    await page.goto('/mitra/rfq');
    await expect(page.getByText(/RFQ-2026-0001/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Buat RFQ Baru/i }).click();
    await expect(page.getByText(/Formulir Permintaan Pesanan Baru/i)).toBeVisible();
  });

  test('TC-PBI08-001 staf dinas membuka antrean verifikasi RFQ dan daftar harga acuan resmi', async ({
    page,
  }) => {
    await loginAsStaf(page);
    await page.goto('/dinas/rfq');
    await expect(page.getByText(/RFQ-2026-0002/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Harga Acuan/i }).click();
    await expect(page.getByText(/Gula Aren Semut/i).first()).toBeVisible();
  });

  test('TC-PBI09-10-001 UMKM melihat RFQ terbuka dan membuka modal kelola komitmen kuota', async ({
    page,
  }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/rfq');
    await expect(page.getByText(/RFQ-2026-0001/i).first()).toBeVisible();
    await expect(page.getByText(/40% Terpenuhi/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Kelola Komitmen|Ambil Kuota/i }).first().click();
    await expect(page.getByText(/Komitmen/i).first()).toBeVisible();
  });

  test('TC-PBI11-001 mitra membuka pratinjau resmi Purchase Order Summary PDF', async ({ page }) => {
    await loginAsMitra(page);
    await page.goto('/mitra/rfq');
    await page.getByRole('button', { name: /Lihat PO/i }).first().click();
    await expect(page.getByText(/Purchase Order Summary/i).first()).toBeVisible();
    await expect(page.getByText(/PO-RFQ/i).first()).toBeVisible();
  });
});
