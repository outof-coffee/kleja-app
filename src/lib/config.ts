export interface WebConfig {
  siteUrl: string
  internalApiUrl: string
  publicApiUrl: string
  handleResolver: string
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

export function loadWebConfig(source: NodeJS.ProcessEnv = process.env): WebConfig {
  const siteUrl = trimSlash(source.SITE_URL ?? 'https://kleja.app')
  const publicApiUrl = trimSlash(source.PUBLIC_API_URL ?? source.API_URL ?? 'https://api.kleja.app')
  const internalApiUrl = trimSlash(source.API_URL ?? publicApiUrl)
  const handleResolver = trimSlash(source.HANDLE_RESOLVER ?? 'https://outof.coffee')
  return { siteUrl, internalApiUrl, publicApiUrl, handleResolver }
}
