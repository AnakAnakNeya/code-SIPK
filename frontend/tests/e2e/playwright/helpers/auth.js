import { expect } from '@playwright/test';

export const SEED_PASSWORD = 'Password123!';

export const ACCOUNTS = {
  kabid: 'juli@diskop-lebak.go.id',
  staf: 'staf1@diskop-lebak.go.id',
  umkmAktif: 'aren.jaya@example.com',
  umkmKriya: 'ambu.kanekes@example.com',
  umkmPending: 'berkah.pangan@example.com',
  mitra: 'procurement@hotelbanten.example',
};

export async function login(page, identifier, password = SEED_PASSWORD, expectedUrl = null) {
  await page.goto('/login');
  await page.locator('#identifier').fill(identifier);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();

  if (expectedUrl) {
    await expect(page).toHaveURL(expectedUrl);
  }
}

export async function loginAsKabid(page) {
  await login(page, ACCOUNTS.kabid, SEED_PASSWORD, /\/dinas\/dasbor/);
}

export async function loginAsStaf(page) {
  await login(page, ACCOUNTS.staf, SEED_PASSWORD, /\/dinas\/dasbor/);
}

export async function loginAsUmkm(page) {
  await login(page, ACCOUNTS.umkmAktif, SEED_PASSWORD, /\/umkm\/dasbor/);
}

export async function loginAsPendingUmkm(page) {
  await login(page, ACCOUNTS.umkmPending, SEED_PASSWORD, /\/umkm\/dasbor/);
}

export async function loginAsMitra(page) {
  await login(page, ACCOUNTS.mitra, SEED_PASSWORD, /\/(katalog|mitra\/dasbor|mitra\/rfq)/);
}
