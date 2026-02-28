// StyleSeek – analyze/index.js
// Azure Function: POST /api/analyze
//
// Accepts a JSON body: { "image": "<data-url or base64 string>" }
// Calls Azure AI Vision (Computer Vision) Image Analysis 4.0
// Returns structured apparel/accessory information.

'use strict';

const fetch = require('node-fetch');

// ── Apparel & accessories vocabulary ────────────────────────
// Used to pick the most relevant detected object/tag as the
// primary item name when the Vision API returns generic labels.
const APPAREL_KEYWORDS = new Set([
  'shirt', 't-shirt', 'blouse', 'top', 'sweater', 'sweatshirt', 'hoodie',
  'jacket', 'coat', 'blazer', 'suit', 'vest', 'cardigan',
  'dress', 'skirt', 'gown', 'romper', 'jumpsuit',
  'pants', 'jeans', 'trousers', 'shorts', 'leggings', 'tights',
  'shoe', 'shoes', 'sneaker', 'sneakers', 'boot', 'boots', 'heel', 'heels',
  'sandal', 'sandals', 'loafer', 'loafers', 'slipper', 'slippers',
  'hat', 'cap', 'beanie', 'beret', 'fedora',
  'bag', 'handbag', 'purse', 'backpack', 'tote', 'clutch', 'wallet',
  'belt', 'tie', 'scarf', 'gloves', 'socks', 'underwear', 'bra',
  'watch', 'jewelry', 'necklace', 'bracelet', 'ring', 'earring', 'earrings',
  'sunglasses', 'glasses', 'eyewear',
  'swimsuit', 'bikini', 'trunks',
  'uniform', 'sportswear', 'activewear', 'athleisure',
]);

// CSS/HTML named colors → hex lookup (subset for common fashion colors)
const COLOR_HEX = {
  black:       '#000000',
  white:       '#ffffff',
  gray:        '#808080',
  grey:        '#808080',
  red:         '#dc2626',
  blue:        '#2563eb',
  navy:        '#172554',
  green:       '#16a34a',
  yellow:      '#ca8a04',
  orange:      '#ea580c',
  purple:      '#7c3aed',
  pink:        '#ec4899',
  brown:       '#92400e',
  beige:       '#d4b896',
  ivory:       '#fffff0',
  cream:       '#fffdd0',
  tan:         '#d2b48c',
  khaki:       '#c3b091',
  teal:        '#0d9488',
  cyan:        '#06b6d4',
  magenta:     '#d946ef',
  maroon:      '#7f1d1d',
  olive:       '#4d7c0f',
  coral:       '#f97316',
  gold:        '#fbbf24',
  silver:      '#94a3b8',
  lavender:    '#c084fc',
  mint:        '#6ee7b7',
  turquoise:   '#2dd4bf',
  indigo:      '#4f46e5',
};

/**
 * Main Azure Function handler.
 */
module.exports = async function (context, req) {
  // CORS headers (needed when running under Azure Static Web Apps or locally)
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  // Preflight
  if (req.method === 'OPTIONS') {
    context.res = { status: 204, headers: corsHeaders, body: '' };
    return;
  }

  // ── Validate environment ────────────────────────────────
  const endpoint = (process.env.AZURE_VISION_ENDPOINT || '').replace(/\/$/, '');
  const key      = process.env.AZURE_VISION_KEY;

  if (!endpoint || !key) {
    context.res = {
      status: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Azure AI Vision is not configured. Set AZURE_VISION_ENDPOINT and AZURE_VISION_KEY.' }),
    };
    return;
  }

  // ── Parse request body ──────────────────────────────────
  const body = req.body || {};
  const imageField = body.image;

  if (!imageField) {
    context.res = {
      status: 400,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Missing "image" field in request body.' }),
    };
    return;
  }

  // Strip data-URL prefix if present ("data:image/jpeg;base64,...")
  const base64Data = imageField.includes(',') ? imageField.split(',')[1] : imageField;
  const imageBuffer = Buffer.from(base64Data, 'base64');

  // ── Call Azure AI Vision 4.0 Image Analysis ─────────────
  // Features: tags (objects/labels), color (dominant colors), caption (description)
  const visionUrl =
    `${endpoint}/computervision/imageanalysis:analyze` +
    `?api-version=2023-02-01-preview` +
    `&features=tags,color,caption` +
    `&language=en`;

  let visionData;
  try {
    const visionResp = await fetch(visionUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/octet-stream',
      },
      body: imageBuffer,
    });

    if (!visionResp.ok) {
      const errBody = await visionResp.text();
      throw new Error(`Azure Vision API error ${visionResp.status}: ${errBody}`);
    }
    visionData = await visionResp.json();
  } catch (err) {
    context.log.error('Vision API call failed:', err.message);
    context.res = {
      status: 502,
      headers: corsHeaders,
      body: JSON.stringify({ error: 'Failed to contact Azure AI Vision. Please try again.' }),
    };
    return;
  }

  // ── Extract tags ─────────────────────────────────────────
  const rawTags = (visionData.tagsResult && visionData.tagsResult.values) || [];

  // Sort by confidence descending
  rawTags.sort((a, b) => b.confidence - a.confidence);

  // Find the best apparel/accessory match
  let primaryItem = null;
  let primaryConfidence = 0;

  for (const t of rawTags) {
    const lower = t.name.toLowerCase();
    if (APPAREL_KEYWORDS.has(lower)) {
      primaryItem       = t.name;
      primaryConfidence = t.confidence;
      break;
    }
  }

  // Fallback: use the highest-confidence tag as item name
  if (!primaryItem && rawTags.length > 0) {
    primaryItem       = rawTags[0].name;
    primaryConfidence = rawTags[0].confidence;
  }

  if (!primaryItem) {
    primaryItem = 'Clothing item';
  }

  // Capitalise
  const itemName = primaryItem.charAt(0).toUpperCase() + primaryItem.slice(1);

  // All tag names (excluding the primary item to avoid duplication) above 30% confidence
  const tagNames = rawTags
    .filter((t) => t.confidence >= 0.3 && t.name.toLowerCase() !== primaryItem.toLowerCase())
    .map((t) => t.name);

  // ── Extract caption / description ────────────────────────
  const captionResult = visionData.captionResult;
  const description   = captionResult && captionResult.text ? captionResult.text : '';

  // ── Extract colors ───────────────────────────────────────
  const colorResult    = visionData.colorResult || {};
  const dominantColors = [
    ...(colorResult.dominantColorForeground ? [colorResult.dominantColorForeground] : []),
    ...(colorResult.dominantColorBackground ? [colorResult.dominantColorBackground] : []),
    ...(Array.isArray(colorResult.dominantColors) ? colorResult.dominantColors : []),
  ];

  // Deduplicate
  const seenColors = new Set();
  const colors = [];
  for (const c of dominantColors) {
    const lower = c.toLowerCase();
    if (!seenColors.has(lower)) {
      seenColors.add(lower);
      colors.push({
        name: c.charAt(0).toUpperCase() + c.slice(1),
        hex:  COLOR_HEX[lower] || null,
      });
    }
  }

  // ── Build response ───────────────────────────────────────
  context.res = {
    status: 200,
    headers: corsHeaders,
    body: JSON.stringify({
      item:        itemName,
      description: description,
      confidence:  parseFloat(primaryConfidence.toFixed(3)),
      tags:        tagNames,
      colors:      colors,
    }),
  };
};
