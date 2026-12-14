import { atprotoLoopbackClientMetadata, BrowserOAuthClient } from '@atproto/oauth-client-browser'
// TODO: the OAuth scope grants only blob:image/*; widen it to accept file uploads (app.kleja.embed.files).
import metadata from '../public/oauth-client-metadata.json'

const handleResolver = 'https://outof.coffee'

function createClient() {
  if (!import.meta.env.DEV) {
    return BrowserOAuthClient.load({ clientId: metadata.client_id, handleResolver })
  }
  const redirect = encodeURIComponent(`${location.origin}${import.meta.env.BASE_URL}`)
  const scope = encodeURIComponent(metadata.scope)
  return Promise.resolve(
    new BrowserOAuthClient({
      clientMetadata: atprotoLoopbackClientMetadata(`http://localhost?redirect_uri=${redirect}&scope=${scope}`),
      handleResolver,
    }),
  )
}

export const oauth = createClient()
