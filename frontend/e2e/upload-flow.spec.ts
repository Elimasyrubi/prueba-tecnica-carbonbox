import { expect, test, type Page } from '@playwright/test';
import path from 'path';

const SAMPLE_CSV = path.join(__dirname, '..', '..', 'sample-data.csv');

/**
 * Selecciona el archivo por el file chooser real del navegador, que es el
 * camino que recorre una persona (el input esta oculto tras el boton).
 */
const chooseFile = async (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) => {
  // El boton solo abre el selector cuando React ya hidrato la pagina.
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button', { name: 'Seleccionar archivo' })).toBeEnabled();

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Seleccionar archivo' }).click(),
  ]);

  await chooser.setFiles(file);
};

test.describe('Flujo critico de procesamiento asincrono', () => {
  test('sube un CSV, espera el procesamiento y muestra los resultados', async ({ page }) => {
    await page.goto('/uploads/new');

    await chooseFile(page, SAMPLE_CSV);
    await expect(page.getByTestId('selected-file-name')).toHaveText('sample-data.csv');

    await page.getByTestId('submit-upload').click();

    // Redireccion automatica al detalle del upload recien creado.
    await expect(page).toHaveURL(/\/uploads\/[0-9a-f-]{36}$/);

    // El polling actualiza la vista sin recargar hasta llegar al estado terminal.
    await expect(page.getByTestId('status-badge-COMPLETED')).toBeVisible({ timeout: 60000 });

    // 50 filas validas y 5 rechazadas del sample-data.csv.
    await expect(page.getByTestId('results-table')).toBeVisible();
    await expect(page.getByTestId('results-table')).toContainText('50 filas');
    await expect(page.getByTestId('validation-errors')).toBeVisible();
    await expect(page.getByTestId('validation-errors')).toContainText('La cantidad debe ser mayor a cero');
  });

  test('rechaza en el cliente un archivo que no es csv', async ({ page }) => {
    await page.goto('/uploads/new');

    await chooseFile(page, { name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('esto no es un csv') });

    await expect(page.getByText('Solo se aceptan archivos con extension .csv')).toBeVisible();
    await expect(page.getByTestId('selected-file-name')).toHaveCount(0);
    await expect(page.getByTestId('submit-upload')).toBeDisabled();
  });

  test('la lista muestra las cargas con su estado y permite abrir el detalle', async ({ page }) => {
    await page.goto('/uploads');

    const firstRow = page.getByTestId('uploads-table').locator('tbody tr').first();
    await expect(firstRow).toBeVisible();

    await firstRow.getByRole('link', { name: 'Ver' }).click();

    await expect(page).toHaveURL(/\/uploads\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId('upload-status')).toBeVisible();
  });

  test('el dashboard refleja los conteos por estado', async ({ page }) => {
    await page.goto('/');

    // Espera a que el dato reemplace al skeleton antes de leer el numero.
    await expect(page.getByTestId('stat-total')).toContainText(/\d/);

    const totalText = await page.getByTestId('stat-total').innerText();
    expect(Number(totalText.replace(/\D/g, ''))).toBeGreaterThan(0);

    await expect(page.getByTestId('stat-completed')).toContainText(/\d/);
    await expect(page.getByTestId('stat-failed')).toContainText(/\d/);
  });
});
