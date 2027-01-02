import { Capacitor } from '@capacitor/core'
import type { SupportedStorage } from '@supabase/auth-js'

// The plugin settings are shared by all consumers in this WebView. Initialize
// them once even when auth, tab preferences and TiQ open storage together.
// Never cache an account key, session or value here.
let ready: Promise<{ storage: typeof import('@aparajita/capacitor-secure-storage').SecureStorage }> | undefined
async function configureStore() {
  const { SecureStorage, KeychainAccess } = await import('@aparajita/capacitor-secure-storage')
  await SecureStorage.setKeyPrefix('tenaceiq-auth_')
  await SecureStorage.setSynchronize(false)
  await SecureStorage.setDefaultKeychainAccess(KeychainAccess.whenUnlockedThisDeviceOnly)
  // Wrap the Capacitor proxy so its synthetic `then` cannot stall a login.
  return { storage: SecureStorage }
}

function store() {
  ready ??= configureStore().catch(error => {
    // Reject every waiting operation. A later request can retry setup.
    ready = undefined
    throw error
  })
  return ready
}

/** Browsers retain Supabase's existing storage; native apps use OS-backed encryption. */
export function getNativeAuthStorage(): SupportedStorage | undefined {
  if (!Capacitor.isNativePlatform()) return undefined
  // Do not fall back to plaintext browser storage if the native plugin fails.
  return {
    async getItem(key) { return (await store()).storage.getItem(key) },
    async setItem(key, value) { await (await store()).storage.setItem(key, value) },
    async removeItem(key) { await (await store()).storage.removeItem(key) },
  }
}
