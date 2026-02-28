// StyleSeek – API unit tests
// Tests the analyze Azure Function handler without calling real Azure services.

'use strict';

const analyzeHandler = require('../analyze/index');

// ── Helper: tiny 1×1 red pixel JPEG in base64 ───────────
// (Real image bytes so Buffer.from works correctly)
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U' +
  'HRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgN' +
  'DRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy' +
  'MjL/wAARCAABAAEDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABgUE/8QAIhAAAgIB' +
  'BAMBAAAAAAAAAAAAAQIDBAUREiFBUf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUEQEAAAAA' +
  'AAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AmK5arpnKWaWpzCFrJSWRSVObOVxBllKhNsJDJO' +
  'FAAAP/2Q==';

const DATA_URL = `data:image/jpeg;base64,${TINY_JPEG_BASE64}`;

// ── Mock fetch ───────────────────────────────────────────
jest.mock('node-fetch');
const fetch = require('node-fetch');

// ── Mock context ─────────────────────────────────────────
function makeContext() {
  return {
    res: null,
    log: Object.assign(jest.fn(), { error: jest.fn() }),
  };
}

// ── Mock Vision API response (happy path) ────────────────
const MOCK_VISION_RESPONSE = {
  tagsResult: {
    values: [
      { name: 'jacket', confidence: 0.95 },
      { name: 'clothing', confidence: 0.92 },
      { name: 'fashion', confidence: 0.88 },
      { name: 'blue', confidence: 0.75 },
    ],
  },
  captionResult: {
    text: 'a blue denim jacket on a white background',
    confidence: 0.85,
  },
  colorResult: {
    dominantColorForeground: 'Blue',
    dominantColorBackground: 'White',
    dominantColors: ['Blue', 'White'],
  },
};

describe('analyze function', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AZURE_VISION_ENDPOINT = 'https://fake.cognitiveservices.azure.com';
    process.env.AZURE_VISION_KEY      = 'fake-key-123';
  });

  afterEach(() => {
    delete process.env.AZURE_VISION_ENDPOINT;
    delete process.env.AZURE_VISION_KEY;
  });

  // ── Happy path ──────────────────────────────────────────
  test('returns 200 with structured result for a valid image', async () => {
    fetch.mockResolvedValue({
      ok:   true,
      json: async () => MOCK_VISION_RESPONSE,
    });

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(200);
    const body = JSON.parse(context.res.body);
    expect(body.item).toBe('Jacket');
    expect(body.confidence).toBeCloseTo(0.95);
    expect(body.description).toBe('a blue denim jacket on a white background');
    expect(body.tags).toContain('clothing');
    expect(body.tags).toContain('fashion');
    expect(body.colors.length).toBeGreaterThan(0);
    expect(body.colors[0].name).toBe('Blue');
  });

  test('strips data-URL prefix from base64 input', async () => {
    fetch.mockResolvedValue({
      ok:   true,
      json: async () => MOCK_VISION_RESPONSE,
    });

    const context = makeContext();
    // Pass a bare base64 string (no data: prefix)
    await analyzeHandler(context, { method: 'POST', body: { image: TINY_JPEG_BASE64 } });

    expect(context.res.status).toBe(200);
    // fetch should have been called with a Buffer
    const callArgs = fetch.mock.calls[0];
    expect(Buffer.isBuffer(callArgs[1].body)).toBe(true);
  });

  // ── Missing config ──────────────────────────────────────
  test('returns 500 when AZURE_VISION_ENDPOINT is missing', async () => {
    delete process.env.AZURE_VISION_ENDPOINT;

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(500);
    expect(JSON.parse(context.res.body).error).toMatch(/not configured/i);
  });

  test('returns 500 when AZURE_VISION_KEY is missing', async () => {
    delete process.env.AZURE_VISION_KEY;

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(500);
    expect(JSON.parse(context.res.body).error).toMatch(/not configured/i);
  });

  // ── Missing body ────────────────────────────────────────
  test('returns 400 when image field is missing', async () => {
    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: {} });

    expect(context.res.status).toBe(400);
    expect(JSON.parse(context.res.body).error).toMatch(/missing/i);
  });

  test('returns 400 when body is absent', async () => {
    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: null });

    expect(context.res.status).toBe(400);
  });

  // ── Vision API error ────────────────────────────────────
  test('returns 502 when Azure Vision API returns non-OK', async () => {
    fetch.mockResolvedValue({
      ok:     false,
      status: 401,
      text:   async () => 'Unauthorized',
    });

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(502);
    expect(JSON.parse(context.res.body).error).toMatch(/azure ai vision/i);
  });

  test('returns 502 when fetch throws (network error)', async () => {
    fetch.mockRejectedValue(new Error('Network failure'));

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(502);
  });

  // ── Fallback item name ──────────────────────────────────
  test('falls back to first tag when no apparel keyword matches', async () => {
    fetch.mockResolvedValue({
      ok:   true,
      json: async () => ({
        tagsResult: {
          values: [{ name: 'object', confidence: 0.6 }],
        },
        captionResult: { text: 'an object', confidence: 0.5 },
        colorResult:   {},
      }),
    });

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(200);
    const body = JSON.parse(context.res.body);
    expect(body.item).toBe('Object');
  });

  test('uses "Clothing item" when no tags are returned', async () => {
    fetch.mockResolvedValue({
      ok:   true,
      json: async () => ({
        tagsResult:    { values: [] },
        captionResult: {},
        colorResult:   {},
      }),
    });

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    expect(context.res.status).toBe(200);
    const body = JSON.parse(context.res.body);
    expect(body.item).toBe('Clothing item');
  });

  // ── CORS preflight ──────────────────────────────────────
  test('responds to OPTIONS preflight with 204', async () => {
    const context = makeContext();
    await analyzeHandler(context, { method: 'OPTIONS', body: {} });

    expect(context.res.status).toBe(204);
  });

  // ── Color deduplication ─────────────────────────────────
  test('deduplicates color entries', async () => {
    fetch.mockResolvedValue({
      ok:   true,
      json: async () => ({
        tagsResult:    { values: [{ name: 'shirt', confidence: 0.9 }] },
        captionResult: {},
        colorResult:   {
          dominantColorForeground: 'Black',
          dominantColorBackground: 'Black',
          dominantColors:          ['Black', 'Black'],
        },
      }),
    });

    const context = makeContext();
    await analyzeHandler(context, { method: 'POST', body: { image: DATA_URL } });

    const body = JSON.parse(context.res.body);
    const blackCount = body.colors.filter((c) => c.name === 'Black').length;
    expect(blackCount).toBe(1);
  });
});
