# StyleSeek – Apparel & Accessories Analyzer

> Take a photo of any clothing or accessory and instantly identify the item, see its attributes, and find where to buy it — powered by **Azure AI Vision**.

---

## ✨ Features

| Feature | Details |
|---|---|
| 📸 Photo upload | Drag-and-drop or file-picker (JPG / PNG / WEBP, max 4 MB) |
| 📷 Camera capture | Live camera feed directly in the browser |
| 🔍 Item identification | Detects clothing type (shirt, jacket, sneakers, bag …) with confidence score |
| 🏷️ Attributes & tags | Style features extracted by Azure AI Vision |
| 🎨 Color palette | Dominant foreground & background colors |
| 🛒 Where to buy | Direct shopping links to Amazon, ASOS, Zara, H&M, Nordstrom, Google Shopping |

---

## 🏗️ Azure Architecture (Low-Cost)

```
User browser
    │
    ▼
Azure Static Web Apps (Free tier)
    ├── src/          ← static frontend (HTML / CSS / JS)
    └── api/          ← managed Azure Functions (Node 18, consumption)
            │
            ▼
    Azure AI Vision – Image Analysis 4.0
    (Free tier F0: 5 000 calls / month)
```

| Azure Service | SKU / Tier | Estimated cost |
|---|---|---|
| Azure Static Web Apps | **Free** | $0/month |
| Azure AI Vision (Computer Vision) | **F0 Free** | $0 up to 5 000 calls/month |
| Azure Functions (built into SWA) | Managed / consumption | $0 for low traffic |

> For production workloads exceeding 5 000 Vision calls/month, upgrade to S1 (~$1 per 1 000 calls).

---

## 📁 Repository Structure

```
StyleSeek/
├── src/                          # Static frontend
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── api/                          # Azure Functions backend
│   ├── analyze/
│   │   ├── function.json         # HTTP trigger binding
│   │   └── index.js              # Handler – calls Azure AI Vision
│   ├── __tests__/
│   │   └── analyze.test.js       # Jest unit tests
│   ├── host.json
│   ├── local.settings.json       # Local dev settings (not committed)
│   └── package.json
├── infra/                        # Infrastructure as Code (Bicep)
│   ├── main.bicep
│   └── main.parameters.json
├── staticwebapp.config.json      # SWA routing & security headers
└── .github/workflows/deploy.yml  # CI/CD pipeline
```

---

## 🚀 Deploy to Azure

### Prerequisites

- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) ≥ 2.50
- An Azure subscription

### 1 – Create the Azure resources

```bash
# Log in
az login

# Create a resource group
az group create --name rg-styleseek --location eastus2

# Deploy infrastructure (Static Web Apps + AI Vision)
az deployment group create \
  --resource-group rg-styleseek \
  --template-file infra/main.bicep \
  --parameters infra/main.parameters.json
```

The deployment outputs:

- `staticWebAppUrl` – your live app URL
- `visionEndpoint` – the Computer Vision endpoint

### 2 – Configure GitHub Actions deployment

1. In the Azure portal, open your **Static Web App → Deployment tokens** and copy the token.
2. In your GitHub repository go to **Settings → Secrets → Actions** and add:
   - `AZURE_STATIC_WEB_APPS_API_TOKEN` = _paste the token_

Push to `main` and GitHub Actions will deploy automatically.

---

## 🛠️ Local Development

### Backend (Azure Functions)

```bash
# Install Azure Functions Core Tools (v4)
npm install -g azure-functions-core-tools@4 --unsafe-perm true

# Install dependencies
cd api
npm install

# Copy and edit local settings
# Set AZURE_VISION_ENDPOINT and AZURE_VISION_KEY
cp local.settings.json.example local.settings.json   # or edit local.settings.json directly

# Start the function host
func start
```

The API will be available at `http://localhost:7071/api/analyze`.

### Frontend

Open `src/index.html` directly in a browser, or use the [Azure Static Web Apps CLI](https://azure.github.io/static-web-apps-cli/):

```bash
npm install -g @azure/static-web-apps-cli
swa start src --api-location api
```

### Run Tests

```bash
cd api
npm test
```

---

## 🔑 Environment Variables

| Variable | Description |
|---|---|
| `AZURE_VISION_ENDPOINT` | Full URL of your Azure AI Vision resource, e.g. `https://<name>.cognitiveservices.azure.com/` |
| `AZURE_VISION_KEY` | Primary or secondary subscription key for the Vision resource |

In production these are automatically injected by the Bicep deployment via the **Static Web App app settings**.

---

## 🔒 Security

- Content Security Policy restricts script/style/connect sources.
- `X-Frame-Options: DENY` prevents clickjacking.
- `X-Content-Type-Options: nosniff` prevents MIME sniffing.
- All HTML user-visible output is XSS-escaped in `app.js`.
- `local.settings.json` is excluded from version control via `.gitignore`.
