import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  native: vi.fn(),
  getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(),
  setKeyPrefix: vi.fn(), setSynchronize: vi.fn(), setDefaultKeychainAccess: vi.fn(),
  then: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: mocks.native } }))
vi.mock('@aparajita/capacitor-secure-storage', () => ({
  SecureStorage: mocks,
  KeychainAccess: { whenUnlockedThisDeviceOnly: 1 },
}))

describe('native auth persistence', () => {
  let getNativeAuthStorage: typeof import('../native-auth-storage').getNativeAuthStorage
  beforeEach(async () => {
    vi.resetModules()
    vi.resetAllMocks()
    mocks.native.mockReturnValue(true)
    getNativeAuthStorage = (await import('../native-auth-storage')).getNativeAuthStorage
  })

  it('keeps the existing browser storage path without touching the native store', () => {
    mocks.native.mockReturnValue(false)
    expect(getNativeAuthStorage()).toBeUndefined()
    expect(mocks.setKeyPrefix).not.toHaveBeenCalled()
  })

  it('restores stored strings and removes them on sign-out, with one isolated initialization', async () => {
    const storage = getNativeAuthStorage()!
    mocks.getItem.mockResolvedValue('synthetic-session')
    await storage.setItem('session', 'synthetic-session')
    expect(await storage.getItem('session')).toBe('synthetic-session')
    await storage.removeItem('session')
    expect(mocks.setKeyPrefix).toHaveBeenCalledExactlyOnceWith('tenaceiq-auth_')
    expect(mocks.setSynchronize).toHaveBeenCalledExactlyOnceWith(false)
    expect(mocks.setDefaultKeychainAccess).toHaveBeenCalledExactlyOnceWith(1)
    expect(mocks.setItem).toHaveBeenCalledWith('session', 'synthetic-session')
    expect(mocks.removeItem).toHaveBeenCalledWith('session')
    expect(mocks.then).not.toHaveBeenCalled()
  })

  it('shares one setup across parallel readers without sharing account values', async () => {
    const auth = getNativeAuthStorage()!, tabs = getNativeAuthStorage()!, tiq = getNativeAuthStorage()!
    expect(mocks.setKeyPrefix).not.toHaveBeenCalled()
    mocks.getItem.mockImplementation(async (key: string) => 'stored-' + key)
    expect(await Promise.all([
      auth.getItem('session'), tabs.getItem('opening-screen:v1:a'), tiq.getItem('tiq-account-pending:v1:a'),
    ])).toEqual(['stored-session', 'stored-opening-screen:v1:a', 'stored-tiq-account-pending:v1:a'])
    expect(await getNativeAuthStorage()!.getItem('opening-screen:v1:b')).toBe('stored-opening-screen:v1:b')
    mocks.getItem.mockResolvedValueOnce(null)
    expect(await auth.getItem('session')).toBeNull()
    expect(mocks.getItem).toHaveBeenCalledTimes(5)
    expect(mocks.setKeyPrefix).toHaveBeenCalledExactlyOnceWith('tenaceiq-auth_')
    expect(mocks.setSynchronize).toHaveBeenCalledExactlyOnceWith(false)
    expect(mocks.setDefaultKeychainAccess).toHaveBeenCalledExactlyOnceWith(1)
    expect(mocks.then).not.toHaveBeenCalled()
  })

  it('blocks all callers on an incomplete setup and retries on the next request', async () => {
    mocks.setDefaultKeychainAccess.mockRejectedValueOnce(new Error('setup interrupted'))
    const auth = getNativeAuthStorage()!, tabs = getNativeAuthStorage()!
    const attempts = await Promise.allSettled([auth.getItem('session'), tabs.setItem('tab', 'lab')])
    expect(attempts.map(attempt => attempt.status)).toEqual(['rejected', 'rejected'])
    expect(mocks.getItem).not.toHaveBeenCalled()
    expect(mocks.setItem).not.toHaveBeenCalled()
    mocks.getItem.mockResolvedValueOnce('synthetic-session')
    expect(await auth.getItem('session')).toBe('synthetic-session')
    expect(mocks.setKeyPrefix).toHaveBeenCalledTimes(2)
    expect(mocks.setSynchronize).toHaveBeenCalledTimes(2)
    expect(mocks.setDefaultKeychainAccess).toHaveBeenCalledTimes(2)
  })

  it('preserves missing sessions and propagates secure-store errors', async () => {
    const storage = getNativeAuthStorage()!
    mocks.getItem.mockResolvedValue(null)
    expect(await storage.getItem('missing')).toBeNull()
    mocks.setItem.mockRejectedValue(new Error('native store unavailable'))
    await expect(storage.setItem('session', 'synthetic-session')).rejects.toThrow('native store unavailable')
  })
})
