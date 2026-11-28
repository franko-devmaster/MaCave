import { expect, test } from '@playwright/test';
import { LABEL_PNG } from './claude-mock';
import { importBackup, sampleTasting, sampleWine } from './helpers';

const now = new Date().toISOString();
const move = (id: string, wineId: string, delta: number, reason: string) => ({ id, wineId, delta, reason, pricePaid: null, date: now });

const DATA = {
  wines: [
    sampleWine('w1', 'Cornalin', ['Cornalin']),
    sampleWine('w2', 'Dézaley', ['Chasselas']),
    sampleWine('w3', 'Humagne Rouge', ['Humagne Rouge']),
    { ...sampleWine('w4', 'Syrah Cayas', ['Syrah']), wishlist: true },
  ],
  stockMovements: [move('m1', 'w1', 3, 'achat'), move('m2', 'w1', -1, 'ouverture'), move('m3', 'w2', 1, 'achat'), move('m4', 'w2', -1, 'ouverture'), move('m5', 'w3', 2, 'achat')],
  tastings: [sampleTasting('t1', 'w4', 4)],
};

test.describe('Liste de la cave : aperçu d’étiquette et vins déjà bus', () => {
  test('« Déjà bus » montre les vins ouverts ou goûtés, même épuisés', async ({ page }) => {
    await importBackup(page, DATA);
    await page.getByRole('link', { name: 'Cave' }).tap();
    await expect(page.getByRole('link', { name: /Dézaley/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Déjà bus' }).tap();

    await expect(page.getByRole('link', { name: /Cornalin/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Dézaley/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Syrah Cayas/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Humagne/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Voir les vins épuisés/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Déjà bus' }).tap();
    await expect(page.getByRole('link', { name: /Humagne/ })).toBeVisible();
  });

  test('la ligne montre l’aperçu de l’étiquette et l’année après le nom', async ({ page }) => {
    await page.goto('ajouter');
    await page.getByLabel('Nom du vin').fill('Cornalin');
    await page.getByLabel('Millésime').fill('2019');
    await page.getByRole('button', { name: 'Ajouter à ma cave' }).tap();
    await page.getByRole('link', { name: 'Voir la fiche' }).tap();
    await page.getByLabel('Ajouter une photo').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: LABEL_PNG });
    await expect(page.getByRole('button', { name: 'Photo de la bouteille' })).toBeVisible();

    await page.getByRole('link', { name: 'Cave' }).tap();
    const row = page.getByRole('link', { name: /Cornalin 2019/ });
    await expect(row).toBeVisible();
    await expect(row.locator('app-label-thumb img')).toHaveAttribute('src', /^blob:/);
  });
});
