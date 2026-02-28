// StyleSeek – Azure infrastructure
// Low-cost architecture using:
//   - Azure AI Vision (Computer Vision) – Free tier (F0): 5 000 calls/month
//   - Azure Static Web Apps – Free tier
//
// Deploy: az deployment group create -g <rg> -f main.bicep -p main.parameters.json

targetScope = 'resourceGroup'

@description('Azure region for all resources')
param location string = resourceGroup().location

@description('Short environment name, e.g. "prod" or "dev"')
@maxLength(8)
param environmentName string = 'prod'

@description('GitHub repository URL for Static Web Apps (optional)')
param repositoryUrl string = ''

@description('GitHub branch for Static Web Apps deployment')
param repositoryBranch string = 'main'

// ── Naming ────────────────────────────────────────────────
var baseName = 'styleseek-${environmentName}'

// ── Azure AI Vision (Computer Vision) ────────────────────
// F0 = Free tier: 5 000 transactions/month, no charge
resource visionAccount 'Microsoft.CognitiveServices/accounts@2023-05-01' = {
  name: '${baseName}-vision'
  location: location
  kind: 'ComputerVision'
  sku: {
    name: 'F0'   // Free tier
  }
  properties: {
    publicNetworkAccess: 'Enabled'
    customSubDomainName: '${baseName}-vision'
  }
}

// ── Azure Static Web Apps ─────────────────────────────────
// Free tier: hosting + integrated Azure Functions (managed)
resource staticWebApp 'Microsoft.Web/staticSites@2023-01-01' = {
  name: baseName
  location: location   // Must be a supported SWA region
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    repositoryUrl:    repositoryUrl == '' ? null : repositoryUrl
    branch:           repositoryBranch
    buildProperties: {
      appLocation:    'src'
      apiLocation:    'api'
      outputLocation: ''
    }
  }
}

// ── Static Web App: application settings (env vars for the API) ──
resource swaAppSettings 'Microsoft.Web/staticSites/config@2023-01-01' = {
  parent: staticWebApp
  name: 'appsettings'
  properties: {
    AZURE_VISION_ENDPOINT: visionAccount.properties.endpoint
    AZURE_VISION_KEY:      visionAccount.listKeys().key1
  }
}

// ── Outputs ───────────────────────────────────────────────
output staticWebAppUrl    string = 'https://${staticWebApp.properties.defaultHostname}'
output visionEndpoint     string = visionAccount.properties.endpoint
output visionResourceName string = visionAccount.name
