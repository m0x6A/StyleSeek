// StyleSeek – BDD step definitions (jest-cucumber)
// Each scenario in analyze.feature maps to a test() block here.
// Step text must match the feature file exactly.

'use strict';

const path = require('path');
const { defineFeature, loadFeature } = require('jest-cucumber');

const analyzeHandler = require('../analyze/index');

jest.mock('node-fetch');
const fetch = require('node-fetch');

const feature = loadFeature(path.join(__dirname, '../features/analyze.feature'));

// ── Shared fixtures ───────────────────────────────────────
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U' +
  'HRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgN' +
  'DRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy' +
  'MjL/wAARCAABAAEDASIAAhEBAxEB/8QAFgABAQEAAAAAAAAAAAAAAAAABgUE/8QAIhAAAgIB' +
  'BAMBAAAAAAAAAAAAAQIDBAUREiFBUf/EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUEQEAAAAA' +
  'AAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AmK5arpnKWaWpzCFrJSWRSVObOVxBllKhNsJDJO' +
  'FAAAP/2Q==';

const DATA_URL = `data:image/jpeg;base64,${TINY_JPEG_BASE64}`;

const JACKET_VISION_RESPONSE = {
  tagsResult: {
    values: [
      { name: 'jacket', confidence: 0.95 },
      { name: 'clothing', confidence: 0.92 },
      { name: 'fashion', confidence: 0.88 },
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

function makeContext() {
  return {
    res: null,
    log: Object.assign(jest.fn(), { error: jest.fn() }),
  };
}

function setValidCredentials() {
  process.env.AZURE_VISION_ENDPOINT = 'https://fake.cognitiveservices.azure.com';
  process.env.AZURE_VISION_KEY = 'fake-key-123';
}

function clearCredentials() {
  delete process.env.AZURE_VISION_ENDPOINT;
  delete process.env.AZURE_VISION_KEY;
}

// ── Feature definition ────────────────────────────────────
defineFeature(feature, (test) => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => clearCredentials());

  // ── Scenario 1 ────────────────────────────────────────────
  test('Analysing a jacket image returns structured results', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision service identifies a jacket with high confidence', () => {
      fetch.mockResolvedValue({
        ok: true,
        json: async () => JACKET_VISION_RESPONSE,
      });
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 200', () => {
      expect(context.res.status).toBe(200);
    });

    and('the item name in the response is "Jacket"', () => {
      expect(JSON.parse(context.res.body).item).toBe('Jacket');
    });

    and('the confidence score exceeds 0.9', () => {
      expect(JSON.parse(context.res.body).confidence).toBeGreaterThan(0.9);
    });

    and('the response body contains a description', () => {
      expect(JSON.parse(context.res.body).description).toBeTruthy();
    });

    and('the response body contains at least one colour', () => {
      expect(JSON.parse(context.res.body).colors.length).toBeGreaterThan(0);
    });
  });

  // ── Scenario 2 ────────────────────────────────────────────
  test('Image not matching apparel vocabulary falls back to first tag', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision service returns only non-apparel tags', () => {
      fetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          tagsResult: { values: [{ name: 'object', confidence: 0.72 }] },
          captionResult: { text: 'an object', confidence: 0.5 },
          colorResult: {},
        }),
      });
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 200', () => {
      expect(context.res.status).toBe(200);
    });

    and('the item name falls back to the highest-confidence tag', () => {
      expect(JSON.parse(context.res.body).item).toBe('Object');
    });
  });

  // ── Scenario 3 ────────────────────────────────────────────
  test('Missing image field in the request body returns 400', ({ given, when, then, and }) => {
    let context;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    when('I send a POST request with no image field', async () => {
      await analyzeHandler(context, { method: 'POST', body: {} });
    });

    then('the response status code is 400', () => {
      expect(context.res.status).toBe(400);
    });

    and('the error message contains "missing"', () => {
      expect(JSON.parse(context.res.body).error).toMatch(/missing/i);
    });
  });

  // ── Scenario 4 ────────────────────────────────────────────
  test('Azure Vision credentials are absent returns 500', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Azure Vision credentials are absent', () => {
      clearCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 500', () => {
      expect(context.res.status).toBe(500);
    });

    and('the error message contains "not configured"', () => {
      expect(JSON.parse(context.res.body).error).toMatch(/not configured/i);
    });
  });

  // ── Scenario 5 ────────────────────────────────────────────
  test('Azure Vision API returns a server error returns 502', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision API responds with a server error', () => {
      fetch.mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => 'Service Unavailable',
      });
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 502', () => {
      expect(context.res.status).toBe(502);
    });

    and('the error message contains "Azure AI Vision"', () => {
      expect(JSON.parse(context.res.body).error).toMatch(/azure ai vision/i);
    });
  });

  // ── Scenario 6 ────────────────────────────────────────────
  test('Network failure contacting Azure Vision returns 502', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision API throws a network error', () => {
      fetch.mockRejectedValue(new Error('ECONNREFUSED'));
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 502', () => {
      expect(context.res.status).toBe(502);
    });
  });

  // ── Scenario 7 ────────────────────────────────────────────
  test('CORS preflight returns 204', ({ given, when, then }) => {
    let context;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    when('I send an OPTIONS preflight request', async () => {
      await analyzeHandler(context, { method: 'OPTIONS', body: {} });
    });

    then('the response status code is 204', () => {
      expect(context.res.status).toBe(204);
    });
  });

  // ── Scenario 8 ────────────────────────────────────────────
  test('Duplicate colours returned by the Vision API are deduplicated', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision API returns the same colour multiple times', () => {
      fetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          tagsResult: { values: [{ name: 'dress', confidence: 0.88 }] },
          captionResult: {},
          colorResult: {
            dominantColorForeground: 'Black',
            dominantColorBackground: 'Black',
            dominantColors: ['Black', 'Black'],
          },
        }),
      });
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 200', () => {
      expect(context.res.status).toBe(200);
    });

    and('each colour name appears only once in the response', () => {
      const colors = JSON.parse(context.res.body).colors;
      const names = colors.map((c) => c.name.toLowerCase());
      expect(new Set(names).size).toBe(names.length);
    });
  });

  // ── Scenario 9 ────────────────────────────────────────────
  test('Low-confidence tags are excluded from the response', ({ given, and, when, then }) => {
    let context;
    let imageInput;

    given('the Vision service is configured with valid credentials', () => {
      setValidCredentials();
      context = makeContext();
    });

    and('I have a valid base64-encoded JPEG image', () => {
      imageInput = DATA_URL;
    });

    and('the Vision API returns tags with varying confidence scores', () => {
      fetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          tagsResult: {
            values: [
              { name: 'sneakers', confidence: 0.91 },
              { name: 'casual',   confidence: 0.55 },
              { name: 'blurry',   confidence: 0.18 }, // below threshold
              { name: 'partial',  confidence: 0.05 }, // below threshold
            ],
          },
          captionResult: {},
          colorResult: {},
        }),
      });
    });

    when('I send the image to the analyze endpoint', async () => {
      await analyzeHandler(context, { method: 'POST', body: { image: imageInput } });
    });

    then('the response status code is 200', () => {
      expect(context.res.status).toBe(200);
    });

    and('no tag with confidence below 0.3 appears in the response', () => {
      const { tags } = JSON.parse(context.res.body);
      // 'blurry' and 'partial' should be absent; 'sneakers' is the primary item so
      // excluded from tags array; 'casual' (0.55 >= 0.3) should be present
      expect(tags).not.toContain('blurry');
      expect(tags).not.toContain('partial');
      expect(tags).toContain('casual');
    });
  });
});
