import type { APIRoute } from 'astro'

const MAX_BYTES = 2048

function clean(value: unknown, max = 300): string | undefined {
  if (typeof value !== 'string') return undefined
  const stripped = value.replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim()
  return stripped ? stripped.slice(0, max) : undefined
}

export const POST: APIRoute = async ({ request }) => {
  if (process.env.LOG_CLIENT_ERRORS !== '1') {
    return new Response(null, { status: 404 })
  }

  try {
    const raw = await request.text()
    if (raw.length > MAX_BYTES) {
      return new Response(null, { status: 413 })
    }

    const body = JSON.parse(raw) as Record<string, unknown>
    const context = clean(body.context, 64) ?? 'unknown'
    const name = clean(body.name, 80) ?? 'Error'
    const message = clean(body.message, 300) ?? ''
    const causeName = clean(body.causeName, 80)
    const causeMessage = clean(body.causeMessage, 300)
    const responseUrl = clean(body.responseUrl, 300)
    const responseStatus =
      typeof body.responseStatus === 'number' && Number.isInteger(body.responseStatus)
        ? body.responseStatus
        : undefined
    const oauthError = clean(body.oauthError, 80)
    const oauthDescription = clean(body.oauthDescription, 200)
    const ua = clean(request.headers.get('user-agent'), 160)

    const parts = [`[client-error] ${context}: ${name}`]
    if (message) parts.push(`- ${message}`)
    if (causeName || causeMessage) {
      parts.push(`cause=${[causeName, causeMessage].filter(Boolean).join(': ')}`)
    }
    if (responseStatus !== undefined) parts.push(`status=${responseStatus}`)
    if (responseUrl) parts.push(`url="${responseUrl}"`)
    if (oauthError) parts.push(`oauthError=${oauthError}`)
    if (oauthDescription) parts.push(`oauthDescription=${oauthDescription}`)
    if (ua) parts.push(`ua="${ua}"`)
    console.error(parts.join(' '))
  } catch {
    return new Response(null, { status: 400 })
  }

  return new Response(null, { status: 204 })
}
