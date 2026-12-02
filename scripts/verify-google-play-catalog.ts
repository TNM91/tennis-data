import {checkGooglePlayCatalog} from '../lib/google-play-catalog'
import {googlePlayConfiguration} from '../lib/google-play-server'

// Run with Node 22, --conditions=react-server --import tsx, and server credentials.
// The in-memory override allows inspection while checkout remains disabled. It does
// not save configuration, activate products, or change any purchase/entitlement gate.
async function main() {
  const config = googlePlayConfiguration({...process.env, GOOGLE_PLAY_ENABLED: 'true', GOOGLE_PLAY_PURCHASE_MODE: 'test'})
  if (!config) {
    console.log(JSON.stringify({scope: 'Google Play product catalog only', ready: false, issue: 'server_credentials_missing_or_invalid'}))
    process.exitCode = 1
    return
  }
  const result = await checkGooglePlayCatalog(config)
  console.log(JSON.stringify({scope: 'Google Play product catalog only; purchase and notification tests are separate', ...result}, null, 2))
  if (!result.ready) process.exitCode = 1
}
main().catch(() => {
  console.log(JSON.stringify({ready: false, issue: 'catalog_check_unavailable'}))
  process.exitCode = 1
})
