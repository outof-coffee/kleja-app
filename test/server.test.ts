import assert from 'node:assert/strict'
import { createServer, type RequestListener } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { l } from '@atproto/lex'
import { countGraphemes, LIMITS, validateLength } from '../src/lib/limits.ts'
import { nextTid } from '../src/lib/tid.ts'
import { safeLink, wayLabel } from '../src/lib/ways.ts'

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
const rkey = '3l2s5t6u7v8w2'
const publication = `at://${did}/site.standard.publication/pub123`

const validProfile = {
  $type: 'app.kleja.profile',
  name: 'Alice',
  description: 'Mutual aid organizer',
  ways: [
    { kind: 'donate', link: 'https://example.com/donate', note: 'Groceries' },
    { kind: 'provide', link: 'javascript:alert(1)', note: 'Hostile <script>alert(1)</script>' },
    { kind: 'custom', link: `https://kleja.app/profile/${did}`, note: 'DM on Bluesky' },
  ],
  createdAt: '2026-12-01T00:00:00.000Z',
}

const validProfileView = {
  did,
  handle: 'alice.outof.coffee',
  verified: true,
  publication,
  profile: validProfile,
}

const validRequestView = {
  did,
  uri: `at://${did}/app.kleja.request/${rkey}`,
  handle: 'alice.outof.coffee',
  verified: true,
  request: {
    $type: 'app.kleja.request',
    profile: `at://${did}/app.kleja.profile/self`,
    title: 'Winter boots',
    text: 'Need size 9 winter boots before snow.',
    open: true,
    createdAt: '2026-12-02T00:00:00.000Z',
  },
  profile: validProfile,
}

async function withServer(listener: RequestListener, fn: (baseUrl: string) => Promise<void>) {
  const server = createServer(listener)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  try {
    await fn(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

test('grapheme limits, TIDs, and safe links behave per spec', () => {
  assert.equal(countGraphemes('👩‍🌾☕️'), 2)
  assert.equal(validateLength('Name', 'a'.repeat(LIMITS.profileName), LIMITS.profileName), null)
  assert.match(
    validateLength('Name', 'a'.repeat(LIMITS.profileName + 1), LIMITS.profileName)!,
    /64 characters or fewer/,
  )
  assert.equal(safeLink('https://example.com'), 'https://example.com')
  assert.equal(safeLink('javascript:alert(1)'), undefined)
  assert.equal(wayLabel('shoppingList'), 'Shopping list')

  const t1 = nextTid()
  const t2 = nextTid()
  assert.ok(l.isTidString(t1))
  assert.ok(t2 > t1)
})

test('Astro SSR renders OpenGraph cards, verification, standard.site links, 404s, and schema errors', async () => {
  let corruptSchema = false

  await withServer(
    (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      res.setHeader('content-type', 'application/json')

      if (corruptSchema) {
        res.writeHead(200).end(JSON.stringify({ wrong: 'shape' }))
        return
      }

      if (url.pathname === '/xrpc/app.kleja.getProfile') {
        if (url.searchParams.get('did') === did) {
          res.writeHead(200).end(JSON.stringify(validProfileView))
        } else {
          res.writeHead(400).end(JSON.stringify({ error: 'ProfileNotFound' }))
        }
        return
      }

      if (url.pathname === '/xrpc/app.kleja.getRequest') {
        if (url.searchParams.get('did') === did && url.searchParams.get('rkey') === rkey) {
          res.writeHead(200).end(JSON.stringify(validRequestView))
        } else {
          res.writeHead(400).end(JSON.stringify({ error: 'RequestNotFound' }))
        }
        return
      }

      if (url.pathname === '/xrpc/app.kleja.listRequests') {
        const filterDid = url.searchParams.get('did')
        const requests = !filterDid || filterDid === did ? [validRequestView] : []
        res.writeHead(200).end(JSON.stringify({ requests }))
        return
      }

      res.writeHead(404).end('not found')
    },
    async (apiBase) => {
      process.env.ASTRO_NODE_AUTOSTART = 'disabled'
      process.env.SITE_URL = 'https://kleja.app'
      process.env.API_URL = apiBase
      process.env.PUBLIC_API_URL = 'https://api.kleja.app'

      const { handler } = (await import('../dist/server/entry.mjs')) as { handler: RequestListener }

      await withServer(handler, async (webBase) => {
        const home = await fetch(`${webBase}/`)
        assert.equal(home.status, 200)
        const homeHtml = await home.text()
        assert.match(homeHtml, /Winter boots/)
        assert.match(homeHtml, /Verified/)
        assert.match(homeHtml, /id="sign-in-handle"[^>]*disabled/)
        assert.match(homeHtml, /id="sign-in-btn"[^>]*disabled/)

        const profile = await fetch(`${webBase}/profile/${did}`)
        assert.equal(profile.status, 200)
        const profileHtml = await profile.text()
        assert.match(profileHtml, /property="og:type" content="profile"/)
        assert.match(profileHtml, /property="og:title" content="Alice"/)
        assert.match(profileHtml, new RegExp(`property="og:url" content="https://kleja\\.app/profile/${did}"`))
        assert.ok(profileHtml.includes(`rel="site.standard.publication" href="${publication}"`))
        assert.ok(!profileHtml.includes('javascript:alert(1)'))
        assert.ok(!profileHtml.includes('<script>alert(1)</script>'))
        assert.match(profileHtml, /Winter boots/)

        const wellKnown = await fetch(`${webBase}/.well-known/site.standard.publication/profile/${did}`)
        assert.equal(wellKnown.status, 200)
        assert.equal(await wellKnown.text(), publication)

        const atprotoDid = await fetch(`${webBase}/.well-known/atproto-did`)
        assert.equal(atprotoDid.status, 200)
        assert.equal((await atprotoDid.text()).trim(), 'did:plc:sunpcbbvpnp77xjmqp2uylzz')

        const reqPage = await fetch(`${webBase}/profile/${did}/request/${rkey}`)
        assert.equal(reqPage.status, 200)
        const reqHtml = await reqPage.text()
        assert.match(reqHtml, /property="og:type" content="article"/)
        assert.match(reqHtml, /property="og:title" content="Winter boots — Alice"/)
        assert.ok(reqHtml.includes(`rel="site.standard.document" href="at://${did}/site.standard.document/${rkey}"`))

        const missingProfile = await fetch(`${webBase}/profile/did:plc:bbbbbbbbbbbbbbbbbbbbbbbb`)
        assert.equal(missingProfile.status, 404)

        const missingRequest = await fetch(`${webBase}/profile/${did}/request/3l2s5t6u7v999`)
        assert.equal(missingRequest.status, 404)

        delete process.env.LOG_CLIENT_ERRORS
        const errDisabled = await fetch(`${webBase}/api/client-error`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ context: 'oauth.init', name: 'Error', message: 'ignored' }),
        })
        assert.equal(errDisabled.status, 404)

        process.env.LOG_CLIENT_ERRORS = '1'
        const errOk = await fetch(`${webBase}/api/client-error`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            context: 'oauth.signIn',
            name: 'FetchResponseError',
            message: 'Missing response Content-Type header',
            responseUrl: 'https://example.com/.well-known/oauth-protected-resource',
            responseStatus: 200,
          }),
        })
        assert.equal(errOk.status, 204)

        const errBig = await fetch(`${webBase}/api/client-error`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: 'x'.repeat(3000),
        })
        assert.equal(errBig.status, 413)
        delete process.env.LOG_CLIENT_ERRORS

        corruptSchema = true
        const invalidFeed = await fetch(`${webBase}/`)
        assert.equal(invalidFeed.status, 502)
        assert.match(await invalidFeed.text(), /Could not load requests\./)
      })
    },
  )
})
