import { expect, test } from '@playwright/test';
import { loginAsStaf, loginAsUmkm } from '../helpers/auth.js';

test.describe('PBI-12 & PBI-13 - Event Daerah (Dinas Gratis vs EO Berbayar) dan Forum Komunitas', () => {
  test('TC-PBI12-001 pengunjung publik melihat agenda pameran dengan badge skema Dinas & EO', async ({
    page,
  }) => {
    await page.goto('/agenda');
    await expect(page.getByText(/Dinas Koperasi, Usaha Kecil dan Menengah Kabupaten Lebak/i)).toBeVisible();
    await expect(page.getByText(/Fasilitasi Dinas • Gratis/i).first()).toBeVisible();
    await expect(page.getByText(/Pengelolaan EO • Berbayar/i).first()).toBeVisible();
  });

  test('TC-PBI12-002 staf dinas melihat peserta event dan memilih skema EO di modal Buat Agenda Event', async ({
    page,
  }) => {
    await loginAsStaf(page);
    await page.goto('/dinas/event');
    await expect(page.getByText(/Dinas • Gratis/i).first()).toBeVisible();
    await expect(page.getByText(/EO • Berbayar/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Peserta/i }).first().click();
    await expect(page.getByText(/Daftar Peserta Stan/i)).toBeVisible();
    await page.getByRole('button', { name: /Tutup modal/i }).click();

    await page.getByRole('button', { name: /Buat Agenda Event/i }).click();
    await page.getByRole('button', { name: /Kerja Sama Event Organizer \/ EO/i }).click();
    await expect(page.getByText(/Nama Event Organizer \(EO\)/i)).toBeVisible();
    await expect(page.getByText(/Keterangan Biaya Stand/i)).toBeVisible();
  });

  test('TC-PBI12-003 UMKM melihat agenda event terbuka dengan skema biaya dan kapasitas stan', async ({
    page,
  }) => {
    await loginAsUmkm(page);
    await page.goto('/umkm/event');
    await expect(page.getByText(/Fasilitasi Dinas • Gratis/i).first()).toBeVisible();
    await expect(page.getByText(/Pengelolaan EO • Berbayar/i).first()).toBeVisible();
  });

  test('TC-PBI13-001 UMKM membuka forum komunitas dan membaca detail diskusi beserta jawaban resmi', async ({
    page,
  }) => {
    await loginAsUmkm(page);
    await page.goto('/forum');
    await expect(page.getByRole('heading', { name: /Forum/i }).first()).toBeVisible();

    await page.getByText(/Panduan|Sertifikat Halal|benang/i).first().click();
    await expect(page.getByText(/Balasan Diskusi/i).first()).toBeVisible();
  });
});
