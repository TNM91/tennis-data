const prefix = 'synthetic-native:'

export function getNativeAuthStorage() {
  const query = new URL(location.href).searchParams
  if (!query.has('secure-score-drafts') && !query.has('secure-invite-names')) return undefined
  return {
    getItem: (key: string) => sessionStorage.getItem(prefix + key),
    setItem: (key: string, value: string) => sessionStorage.setItem(prefix + key, value),
    removeItem: (key: string) => sessionStorage.removeItem(prefix + key),
  }
}
