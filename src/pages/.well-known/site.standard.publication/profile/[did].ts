import { l } from '@atproto/lex'
import type { APIRoute } from 'astro'
import { loadWebConfig } from '../../../../lib/config.ts'
import { loadProfile } from '../../../../lib/xrpc.ts'

export const GET: APIRoute = async ({ params }) => {
  const rawDid = params.did ?? ''
  if (!l.isDidString(rawDid)) {
    return new Response('not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' },
    })
  }

  const config = loadWebConfig()
  const result = await loadProfile(config.internalApiUrl, rawDid)
  if (result.status === 'error') {
    return new Response('error', {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' },
    })
  }
  if (result.status === 'not_found' || !result.view.publication) {
    return new Response('not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' },
    })
  }

  return new Response(result.view.publication, {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' },
  })
}
