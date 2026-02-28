/* ============================================================
   StyleSeek – app.js
   Handles image upload, camera capture, and analysis via
   the /api/analyze Azure Function endpoint.
   ============================================================ */

(function () {
  'use strict';

  // ── DOM references ────────────────────────────────────────
  const dropZone        = document.getElementById('dropZone');
  const fileInput       = document.getElementById('fileInput');
  const browseBtn       = document.getElementById('browseBtn');
  const cameraBtn       = document.getElementById('cameraBtn');
  const cameraPreview   = document.getElementById('cameraPreview');
  const cameraCanvas    = document.getElementById('cameraCanvas');
  const captureBtn      = document.getElementById('captureBtn');
  const cancelCameraBtn = document.getElementById('cancelCameraBtn');

  const uploadSection   = document.getElementById('uploadSection');
  const previewSection  = document.getElementById('previewSection');
  const previewImage    = document.getElementById('previewImage');
  const analyzeBtn      = document.getElementById('analyzeBtn');
  const resetBtn        = document.getElementById('resetBtn');

  const loadingSection  = document.getElementById('loadingSection');
  const resultsSection  = document.getElementById('resultsSection');
  const errorSection    = document.getElementById('errorSection');
  const errorMessage    = document.getElementById('errorMessage');
  const errorRetryBtn   = document.getElementById('errorRetryBtn');
  const newAnalysisBtn  = document.getElementById('newAnalysisBtn');

  const itemDetails     = document.getElementById('itemDetails');
  const tagsList        = document.getElementById('tagsList');
  const colorsList      = document.getElementById('colorsList');
  const shoppingLinks   = document.getElementById('shoppingLinks');

  // ── State ─────────────────────────────────────────────────
  let currentImageBase64 = null;
  let cameraStream       = null;

  // ── Section visibility helpers ────────────────────────────
  const sections = [uploadSection, previewSection, loadingSection, resultsSection, errorSection];

  function showOnly(section) {
    sections.forEach((s) => {
      if (s === section) {
        s.hidden = false;
      } else {
        s.hidden = true;
      }
    });
  }

  // ── File input / drag-and-drop ────────────────────────────
  browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (file) handleFile(file);
  });

  // ── Camera ────────────────────────────────────────────────
  cameraBtn.addEventListener('click', async () => {
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      cameraPreview.srcObject = cameraStream;
      cameraPreview.hidden   = false;
      captureBtn.hidden      = false;
      cancelCameraBtn.hidden = false;
      cameraBtn.hidden       = true;
    } catch {
      showError('Camera access denied. Please allow camera permissions and try again.');
    }
  });

  captureBtn.addEventListener('click', () => {
    cameraCanvas.width  = cameraPreview.videoWidth;
    cameraCanvas.height = cameraPreview.videoHeight;
    const ctx = cameraCanvas.getContext('2d');
    ctx.drawImage(cameraPreview, 0, 0);
    const dataUrl = cameraCanvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    loadPreview(dataUrl);
  });

  cancelCameraBtn.addEventListener('click', stopCamera);

  function stopCamera() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    cameraPreview.hidden   = true;
    captureBtn.hidden      = true;
    cancelCameraBtn.hidden = true;
    cameraBtn.hidden       = false;
  }

  // ── File handling ─────────────────────────────────────────
  const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB

  function handleFile(file) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      showError('Unsupported file type. Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      showError('Image is too large. Please upload an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => loadPreview(e.target.result);
    reader.readAsDataURL(file);
  }

  function loadPreview(dataUrl) {
    stopCamera();
    currentImageBase64 = dataUrl;
    previewImage.src   = dataUrl;
    showOnly(previewSection);
  }

  // ── Reset ─────────────────────────────────────────────────
  function reset() {
    currentImageBase64  = null;
    fileInput.value     = '';
    previewImage.src    = '';
    showOnly(uploadSection);
  }

  resetBtn.addEventListener('click', reset);
  newAnalysisBtn.addEventListener('click', reset);
  errorRetryBtn.addEventListener('click', reset);

  // ── Analysis ──────────────────────────────────────────────
  analyzeBtn.addEventListener('click', analyze);

  async function analyze() {
    if (!currentImageBase64) return;

    showOnly(loadingSection);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: currentImageBase64 }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || `Server error: ${response.status}`);
      }

      const data = await response.json();
      renderResults(data);
      showOnly(resultsSection);
    } catch (err) {
      showError(err.message || 'Analysis failed. Please try again.');
    }
  }

  // ── Render results ────────────────────────────────────────
  function renderResults(data) {
    // Item name + description
    const name        = data.item || 'Unknown item';
    const description = data.description || '';
    const confidence  = data.confidence != null ? Math.round(data.confidence * 100) : null;

    itemDetails.innerHTML = `
      <div class="item-name">${escapeHtml(name)}</div>
      ${description ? `<div class="item-description">${escapeHtml(description)}</div>` : ''}
      ${confidence !== null ? `<div class="item-confidence">✅ ${confidence}% confidence</div>` : ''}
    `;

    // Tags
    const tags = Array.isArray(data.tags) ? data.tags : [];
    tagsList.innerHTML = tags.length
      ? tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')
      : '<span class="item-description">No attributes detected.</span>';

    // Colors
    const colors = Array.isArray(data.colors) ? data.colors : [];
    colorsList.innerHTML = colors.length
      ? colors
          .map(
            (c) =>
              `<div class="color-chip">
                <span class="color-swatch" style="background:${escapeHtml(c.hex || '#ccc')};"></span>
                <span>${escapeHtml(c.name || c.hex || 'Color')}</span>
              </div>`
          )
          .join('')
      : '<span class="item-description">No color data detected.</span>';

    // Shopping links
    renderShoppingLinks(name, tags);
  }

  const RETAILERS = [
    { name: 'Amazon',         icon: '🛒', url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}` },
    { name: 'ASOS',           icon: '👗', url: (q) => `https://www.asos.com/search/?q=${encodeURIComponent(q)}` },
    { name: 'Zara',           icon: '👔', url: (q) => `https://www.zara.com/us/en/search?searchTerm=${encodeURIComponent(q)}` },
    { name: 'H&M',            icon: '🧥', url: (q) => `https://www2.hm.com/en_us/search-results.html?q=${encodeURIComponent(q)}` },
    { name: 'Nordstrom',      icon: '🏬', url: (q) => `https://www.nordstrom.com/sr?origin=keywordsearch&keyword=${encodeURIComponent(q)}` },
    { name: 'Google Shopping', icon: '🔍', url: (q) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}` },
  ];

  function renderShoppingLinks(itemName, tags) {
    // Build a search query: primary item name + up to 2 relevant style tags
    const styleTags = tags.filter((t) => t.length > 2).slice(0, 2);
    const query = [itemName, ...styleTags].join(' ');

    shoppingLinks.innerHTML = RETAILERS.map(
      (r) =>
        `<a href="${r.url(query)}" target="_blank" rel="noopener noreferrer" class="shop-link">
          <span class="shop-logo">${r.icon}</span>
          <span>${escapeHtml(r.name)}</span>
        </a>`
    ).join('');
  }

  // ── Error helper ──────────────────────────────────────────
  function showError(msg) {
    errorMessage.textContent = msg;
    showOnly(errorSection);
  }

  // ── XSS guard ─────────────────────────────────────────────
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
