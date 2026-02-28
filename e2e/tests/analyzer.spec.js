// StyleSeek – Playwright E2E tests
// Tests the frontend UI against a mocked /api/analyze endpoint.

'use strict';

const { test, expect } = require('@playwright/test');

// ── Shared fixtures ───────────────────────────────────────
const MOCK_SUCCESS_RESPONSE = {
  item:        'Jacket',
  description: 'a blue denim jacket on a white background',
  confidence:  0.95,
  tags:        ['clothing', 'fashion', 'denim'],
  colors:      [{ name: 'Blue', hex: '#2563eb' }, { name: 'White', hex: '#ffffff' }],
};

const MOCK_ERROR_RESPONSE = { error: 'Azure AI Vision is not configured.' };

/** A tiny buffer that satisfies the file-type and size checks in app.js */
const FAKE_JPEG_BUFFER = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDB' +
  'kSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAAR' +
  'CAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAA' +
  'AAAAAAAAAAAAAP/EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUEQEAAAAAAAAAAAAA' +
  'AAAAAAAA/9oADAMBAAIRAxEAPwCwABmX/9k=',
  'base64'
);

// ── Helper: mock the analyze API ──────────────────────────
async function mockAnalyzeApi(page, response, status = 200) {
  await page.route('**/api/analyze', async (route) => {
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(response),
    });
  });
}

// ── Helper: upload a fake JPEG via the hidden file input ──
async function uploadFakeImage(page) {
  await page.setInputFiles('#fileInput', {
    name:     'test-jacket.jpg',
    mimeType: 'image/jpeg',
    buffer:   FAKE_JPEG_BUFFER,
  });
  // Wait for FileReader.onload → preview section visible
  await expect(page.locator('#previewSection')).toBeVisible({ timeout: 5_000 });
}

// ═══════════════════════════════════════════════════════════
// Test suite
// ═══════════════════════════════════════════════════════════
test.describe('StyleSeek Analyzer UI', () => {

  // ── Page load ───────────────────────────────────────────
  test.describe('Page load', () => {
    test('displays the logo and tagline', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('.logo-text')).toHaveText('StyleSeek');
      await expect(page.locator('.tagline')).toBeVisible();
    });

    test('shows the upload drop zone', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#dropZone')).toBeVisible();
      await expect(page.locator('#browseBtn')).toBeVisible();
    });

    test('shows the camera button', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#cameraBtn')).toBeVisible();
    });

    test('hides preview, loading, results and error sections on load', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#previewSection')).toBeHidden();
      await expect(page.locator('#loadingSection')).toBeHidden();
      await expect(page.locator('#resultsSection')).toBeHidden();
      await expect(page.locator('#errorSection')).toBeHidden();
    });
  });

  // ── File upload → preview ────────────────────────────────
  test.describe('Image upload', () => {
    test('shows the preview section after selecting a file', async ({ page }) => {
      await mockAnalyzeApi(page, MOCK_SUCCESS_RESPONSE);
      await page.goto('/');
      await uploadFakeImage(page);

      await expect(page.locator('#previewSection')).toBeVisible();
      await expect(page.locator('#uploadSection')).toBeHidden();
      await expect(page.locator('#previewImage')).toHaveAttribute('src', /^data:image/);
    });

    test('shows both Analyze and Start Over buttons in preview', async ({ page }) => {
      await page.goto('/');
      await uploadFakeImage(page);

      await expect(page.locator('#analyzeBtn')).toBeVisible();
      await expect(page.locator('#resetBtn')).toBeVisible();
    });

    test('returns to upload section when Start Over is clicked', async ({ page }) => {
      await page.goto('/');
      await uploadFakeImage(page);

      await page.click('#resetBtn');

      await expect(page.locator('#uploadSection')).toBeVisible();
      await expect(page.locator('#previewSection')).toBeHidden();
    });
  });

  // ── Successful analysis ──────────────────────────────────
  test.describe('Successful analysis', () => {
    test.beforeEach(async ({ page }) => {
      await mockAnalyzeApi(page, MOCK_SUCCESS_RESPONSE);
      await page.goto('/');
      await uploadFakeImage(page);
      await page.click('#analyzeBtn');
      await expect(page.locator('#resultsSection')).toBeVisible({ timeout: 10_000 });
    });

    test('displays the identified item name', async ({ page }) => {
      await expect(page.locator('.item-name')).toContainText('Jacket');
    });

    test('displays the confidence percentage', async ({ page }) => {
      await expect(page.locator('.item-confidence')).toContainText('95%');
    });

    test('displays the item description', async ({ page }) => {
      await expect(page.locator('.item-description')).toContainText('denim jacket');
    });

    test('renders tag chips for detected attributes', async ({ page }) => {
      const tags = page.locator('.tag');
      await expect(tags).toHaveCount(3);
      await expect(tags.first()).toBeVisible();
    });

    test('renders colour swatches for detected colours', async ({ page }) => {
      await expect(page.locator('.color-chip')).toHaveCount(2);
    });

    test('renders shopping links to all six retailers', async ({ page }) => {
      await expect(page.locator('.shop-link')).toHaveCount(6);
    });

    test('shopping links open in a new tab', async ({ page }) => {
      const firstLink = page.locator('.shop-link').first();
      await expect(firstLink).toHaveAttribute('target', '_blank');
      await expect(firstLink).toHaveAttribute('rel', /noopener/);
    });

    test('clicking Analyze Another returns to the upload section', async ({ page }) => {
      await page.click('#newAnalysisBtn');
      await expect(page.locator('#uploadSection')).toBeVisible();
      await expect(page.locator('#resultsSection')).toBeHidden();
    });
  });

  // ── API error handling ───────────────────────────────────
  test.describe('API error handling', () => {
    test('shows the error section when the API returns 500', async ({ page }) => {
      await mockAnalyzeApi(page, MOCK_ERROR_RESPONSE, 500);
      await page.goto('/');
      await uploadFakeImage(page);
      await page.click('#analyzeBtn');

      await expect(page.locator('#errorSection')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('#resultsSection')).toBeHidden();
    });

    test('displays the error message text', async ({ page }) => {
      await mockAnalyzeApi(page, MOCK_ERROR_RESPONSE, 500);
      await page.goto('/');
      await uploadFakeImage(page);
      await page.click('#analyzeBtn');

      await expect(page.locator('#errorMessage')).toContainText('Azure AI Vision');
    });

    test('Try Again button on error returns to upload section', async ({ page }) => {
      await mockAnalyzeApi(page, MOCK_ERROR_RESPONSE, 500);
      await page.goto('/');
      await uploadFakeImage(page);
      await page.click('#analyzeBtn');

      await expect(page.locator('#errorSection')).toBeVisible({ timeout: 10_000 });
      await page.click('#errorRetryBtn');

      await expect(page.locator('#uploadSection')).toBeVisible();
      await expect(page.locator('#errorSection')).toBeHidden();
    });
  });

  // ── Drag-and-drop ────────────────────────────────────────
  test.describe('Drag and drop', () => {
    test('drop zone receives drag-over CSS class on dragover event', async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => {
        document.getElementById('dropZone').dispatchEvent(
          new DragEvent('dragover', { bubbles: true, cancelable: true })
        );
      });
      await expect(page.locator('#dropZone')).toHaveClass(/drag-over/);
    });

    test('drop zone loses drag-over class on dragleave', async ({ page }) => {
      await page.goto('/');
      await page.evaluate(() => {
        const zone = document.getElementById('dropZone');
        zone.dispatchEvent(new DragEvent('dragover',  { bubbles: true, cancelable: true }));
        zone.dispatchEvent(new DragEvent('dragleave', { bubbles: true }));
      });
      await expect(page.locator('#dropZone')).not.toHaveClass(/drag-over/);
    });
  });

  // ── Accessibility ─────────────────────────────────────────
  test.describe('Accessibility', () => {
    test('drop zone has role="button" and tabindex="0"', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#dropZone')).toHaveAttribute('role', 'button');
      await expect(page.locator('#dropZone')).toHaveAttribute('tabindex', '0');
    });

    test('loading section has aria-live="polite"', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#loadingSection')).toHaveAttribute('aria-live', 'polite');
    });

    test('error section has aria-live="assertive"', async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('#errorSection')).toHaveAttribute('aria-live', 'assertive');
    });
  });
});
