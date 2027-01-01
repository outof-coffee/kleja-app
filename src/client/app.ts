import { Client, l, xrpcSafe } from '@atproto/lex'
import {
  atprotoLoopbackClientMetadata,
  BrowserOAuthClient,
  type OAuthSession,
} from '@atproto/oauth-client-browser'
import * as app from '../lexicons/app.ts'
import * as site from '../lexicons/site.ts'
import { LIMITS, validateLength } from '../lib/limits.ts'
import { nextTid } from '../lib/tid.ts'
import { safeLink } from '../lib/ways.ts'

const OAUTH_SCOPE =
  'atproto include:app.kleja.authBasic repo:site.standard.publication repo:site.standard.document blob:image/*'

interface WayDraft {
  kind: string
  link: string
  note: string
}

const bodyData = document.body.dataset
const siteUrl = (bodyData.siteUrl ?? location.origin).replace(/\/+$/, '')
const publicApiUrl = (bodyData.publicApiUrl ?? 'https://api.kleja.app').replace(/\/+$/, '')
const handleResolver = (bodyData.handleResolver ?? 'https://outof.coffee').replace(/\/+$/, '')

let oauthClientPromise: Promise<BrowserOAuthClient> | undefined
let oauthSession: OAuthSession | undefined
let lexClient: Client | undefined
let oauthInitPromise: ReturnType<BrowserOAuthClient['init']> | null = null

function initOAuthClient(): ReturnType<BrowserOAuthClient['init']> {
  if (!oauthInitPromise) {
    oauthInitPromise = getOAuthClient().then((oauth) => oauth.init())
  }
  return oauthInitPromise
}

function getOAuthClient(): Promise<BrowserOAuthClient> {
  if (!oauthClientPromise) {
    const isLoopback = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
    if (!isLoopback) {
      oauthClientPromise = BrowserOAuthClient.load({
        clientId: `${siteUrl}/oauth-client-metadata.json`,
        handleResolver,
      })
    } else {
      const redirect = encodeURIComponent(`${location.origin}/`)
      const scope = encodeURIComponent(OAUTH_SCOPE)
      oauthClientPromise = Promise.resolve(
        new BrowserOAuthClient({
          clientMetadata: atprotoLoopbackClientMetadata(
            `http://localhost?redirect_uri=${redirect}&scope=${scope}`,
          ),
          handleResolver,
        }),
      )
    }
  }
  return oauthClientPromise
}

function showError(message: string): void {
  const banner = document.querySelector<HTMLElement>('#auth-error')
  if (!banner) return
  banner.textContent = message
  banner.hidden = !message
}

function reportClientError(context: string, cause: unknown): void {
  const err = cause instanceof Error ? cause : undefined
  const nested = err?.cause instanceof Error ? err.cause : undefined
  const params =
    cause && typeof cause === 'object' && 'params' in cause && cause.params instanceof URLSearchParams
      ? cause.params
      : undefined
  const response =
    cause && typeof cause === 'object' && 'response' in cause && cause.response instanceof Response
      ? cause.response
      : err?.cause && typeof err.cause === 'object' && 'response' in err.cause && err.cause.response instanceof Response
        ? err.cause.response
        : undefined

  const payload = {
    context,
    name: err?.name ?? typeof cause,
    message: err?.message ?? String(cause),
    causeName: nested?.name,
    causeMessage: nested?.message,
    responseUrl: response?.url || undefined,
    responseStatus: response?.status,
    oauthError: params?.get('error') ?? undefined,
    oauthDescription: params?.get('error_description') ?? undefined,
  }

  void fetch('/api/client-error', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  }).catch(() => {})
}

function wireShareButtons(): void {
  const statusEl = document.querySelector<HTMLElement>('#share-status')
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-share-url]')) {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.shareUrl ?? location.href
      try {
        await navigator.clipboard.writeText(url)
        if (statusEl) {
          statusEl.textContent = `Link copied. ${url}`
          statusEl.hidden = false
        }
      } catch (cause) {
        console.error(cause)
        if (statusEl) {
          statusEl.textContent = `Copy this link: ${url}`
          statusEl.hidden = false
        }
      }
    })
  }
}

async function shrinkImage(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 512 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('could not shrink the picture'))),
      file.type,
      0.85,
    )
  })
}

async function waitForIndexed(check: () => Promise<boolean>, timeoutMs = 2500): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 250))
  }
}

function wireProfileEditor(own: Client): void {
  const container = document.querySelector<HTMLElement>('#profile-page')
  if (!container) return
  const pageDid = container.dataset.profileDid ?? ''
  if (pageDid !== own.assertDid) return

  const emptyMsg = document.querySelector<HTMLElement>('#empty-profile-msg')
  if (emptyMsg) emptyMsg.textContent = 'Your profile is empty.'

  const editBtn = document.querySelector<HTMLButtonElement>('#edit-profile-btn')
  const dialog = document.querySelector<HTMLDialogElement>('#profile-dialog')
  const form = document.querySelector<HTMLFormElement>('#profile-form')
  const nameInput = document.querySelector<HTMLInputElement>('#profile-name')
  const descInput = document.querySelector<HTMLTextAreaElement>('#profile-description')
  const avatarInput = document.querySelector<HTMLInputElement>('#profile-avatar')
  const waysContainer = document.querySelector<HTMLElement>('#ways-container')
  const addWayBtn = document.querySelector<HTMLButtonElement>('#add-way-btn')
  const saveBtn = document.querySelector<HTMLButtonElement>('#save-profile-btn')
  const cancelBtn = document.querySelector<HTMLButtonElement>('#cancel-profile-btn')
  const statusEl = document.querySelector<HTMLElement>('#profile-form-status')

  if (!editBtn || !dialog || !form || !nameInput || !descInput || !waysContainer || !addWayBtn || !saveBtn || !cancelBtn || !statusEl) {
    return
  }

  editBtn.hidden = false
  let ways: WayDraft[] = [{ kind: 'donate', link: '', note: '' }]

  const setStatus = (msg: string) => {
    statusEl.textContent = msg
    statusEl.hidden = !msg
  }

  const renderWays = () => {
    waysContainer.replaceChildren()
    ways.forEach((way, index) => {
      const fieldset = document.createElement('fieldset')
      const legend = document.createElement('legend')
      legend.textContent = `Way to help ${index + 1}`
      fieldset.append(legend)

      const typeLabel = document.createElement('label')
      typeLabel.textContent = 'Type '
      const select = document.createElement('select')
      for (const [val, label] of [
        ['donate', 'Donate'],
        ['provide', 'Provide'],
        ['shoppingList', 'Shopping list'],
        ['custom', 'Custom'],
      ] as const) {
        const opt = document.createElement('option')
        opt.value = val
        opt.textContent = label
        opt.selected = way.kind === val
        select.append(opt)
      }
      select.addEventListener('change', () => {
        way.kind = select.value
        renderWays()
      })
      typeLabel.append(select)
      fieldset.append(typeLabel)

      if (way.kind === 'custom') {
        const noteLabel = document.createElement('label')
        noteLabel.textContent = `How to help (max ${LIMITS.wayNote}) `
        const noteInput = document.createElement('input')
        noteInput.required = true
        noteInput.value = way.note
        noteInput.addEventListener('input', () => {
          way.note = noteInput.value
        })
        noteLabel.append(noteInput)
        fieldset.append(noteLabel)
      } else {
        const linkLabel = document.createElement('label')
        linkLabel.textContent = 'Link '
        const linkInput = document.createElement('input')
        linkInput.type = 'url'
        linkInput.required = true
        linkInput.pattern = 'https?://.+'
        linkInput.value = way.link
        linkInput.addEventListener('input', () => {
          way.link = linkInput.value
        })
        linkLabel.append(linkInput)

        const noteLabel = document.createElement('label')
        noteLabel.textContent = `Note (max ${LIMITS.wayNote}) `
        const noteInput = document.createElement('input')
        noteInput.value = way.note
        noteInput.addEventListener('input', () => {
          way.note = noteInput.value
        })
        noteLabel.append(noteInput)
        fieldset.append(linkLabel, noteLabel)
      }

      if (ways.length > 1) {
        const removeBtn = document.createElement('button')
        removeBtn.type = 'button'
        removeBtn.textContent = 'Remove'
        removeBtn.addEventListener('click', () => {
          ways.splice(index, 1)
          renderWays()
        })
        fieldset.append(removeBtn)
      }

      waysContainer.append(fieldset)
    })
  }

  addWayBtn.addEventListener('click', () => {
    ways.push({ kind: 'donate', link: '', note: '' })
    renderWays()
  })

  cancelBtn.addEventListener('click', () => dialog.close())

  editBtn.addEventListener('click', async () => {
    setStatus('')
    const rawInitial = container.dataset.initialProfile
    if (rawInitial) {
      try {
        const parsed = JSON.parse(rawInitial) as { name: string; description: string; ways: WayDraft[] }
        nameInput.value = parsed.name
        descInput.value = parsed.description
        ways = parsed.ways.length > 0 ? parsed.ways : [{ kind: 'donate', link: '', note: '' }]
      } catch {
        ways = [{ kind: 'donate', link: '', note: '' }]
      }
    }
    renderWays()
    saveBtn.disabled = true
    dialog.showModal()

    try {
      const profiles = await own.list(app.kleja.profile, { limit: 1 })
      const latest = profiles.records.filter((r) => r.valid)[0]
      if (latest) {
        nameInput.value = latest.value.name
        descInput.value = latest.value.description
        ways = latest.value.ways.map((w) => ({
          kind: w.kind,
          link: w.kind === 'custom' ? '' : w.link,
          note: w.note ?? '',
        }))
        renderWays()
      }
    } catch (cause) {
      console.error(cause)
      setStatus('Could not load your latest profile.')
    } finally {
      saveBtn.disabled = false
    }
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    setStatus('')

    const name = nameInput.value.trim()
    const description = descInput.value.trim()
    const nameErr = validateLength('Name', name, LIMITS.profileName)
    if (nameErr) return void setStatus(nameErr)
    const descErr = validateLength('About', description, LIMITS.profileDescription)
    if (descErr) return void setStatus(descErr)

    for (let i = 0; i < ways.length; i++) {
      const way = ways[i]!
      if (way.kind !== 'custom' && !safeLink(way.link)) {
        return void setStatus(`Way ${i + 1} link must start with http:// or https://.`)
      }
      if (way.note) {
        const noteErr = validateLength(`Way ${i + 1} note`, way.note, LIMITS.wayNote)
        if (noteErr) return void setStatus(noteErr)
      }
    }

    saveBtn.disabled = true
    try {
      const file = avatarInput?.files?.[0]
      const small = file && (await shrinkImage(file))
      if (small && small.size > 1_000_000) {
        setStatus('The picture must be 1 MB or smaller.')
        return
      }

      const canonicalProfileUrl = `${siteUrl}/profile/${own.assertDid}` as l.UriString
      const profiles = await own.list(app.kleja.profile, { limit: 1 })
      const existingProfile = profiles.records.filter((r) => r.valid)[0]
      const publications = await own.list(site.standard.publication, { limit: 100 })
      const existingPub = publications.records
        .filter((r) => r.valid)
        .find((r) => r.value.url.startsWith(`${siteUrl}/`) && r.value.url.endsWith(`/${own.assertDid}`))

      const avatar = small
        ? (await own.uploadBlob(small, { encoding: small.type as 'image/png' })).body.blob
        : existingProfile?.value.avatar

      const profileRecord = {
        name,
        description,
        ways: ways.map(({ kind, link, note }) => ({
          kind,
          link: (kind === 'custom' ? canonicalProfileUrl : link) as l.UriString,
          ...(note && { note }),
        })),
        createdAt: existingProfile?.value.createdAt ?? l.currentDatetimeString(),
        ...(avatar && { avatar }),
      }

      const publicationRecord = {
        ...existingPub?.value,
        url: canonicalProfileUrl,
        name,
        description,
        ...(avatar && { icon: avatar }),
      }

      await own.applyWrites((op) => [
        existingProfile
          ? op.update(app.kleja.profile, profileRecord)
          : op.create(app.kleja.profile, profileRecord),
        existingPub
          ? op.update(site.standard.publication, publicationRecord, {
              rkey: existingPub.uri.split('/').pop() as l.TidString,
            })
          : op.create(site.standard.publication, publicationRecord),
      ])

      await waitForIndexed(async () => {
        const res = await xrpcSafe(publicApiUrl, app.kleja.getProfile, {
          params: { did: own.assertDid },
        })
        return res.success && res.body.profile.name === name
      })

      dialog.close()
      location.reload()
    } catch (cause) {
      console.error(cause)
      setStatus('Could not save your profile.')
    } finally {
      saveBtn.disabled = false
    }
  })
}

async function wireRequestNew(own: Client | undefined): Promise<void> {
  const page = document.querySelector<HTMLElement>('#request-new-page')
  if (!page) return

  const loadingEl = document.querySelector<HTMLElement>('#request-loading')
  const needsSigninEl = document.querySelector<HTMLElement>('#request-needs-signin')
  const needsProfileEl = document.querySelector<HTMLElement>('#request-needs-profile')
  const profileLinkEl = document.querySelector<HTMLAnchorElement>('#request-profile-link')
  const form = document.querySelector<HTMLFormElement>('#request-form')
  const titleInput = document.querySelector<HTMLInputElement>('#request-title')
  const textInput = document.querySelector<HTMLTextAreaElement>('#request-text')
  const submitBtn = document.querySelector<HTMLButtonElement>('#post-request-btn')
  const statusEl = document.querySelector<HTMLElement>('#request-status')

  const setStatus = (msg: string) => {
    if (!statusEl) return
    statusEl.textContent = msg
    statusEl.hidden = !msg
  }

  if (!own) {
    if (loadingEl) loadingEl.hidden = true
    if (needsSigninEl) needsSigninEl.hidden = false
    return
  }

  try {
    const profiles = await own.list(app.kleja.profile, { limit: 1 })
    const profile = profiles.records.filter((r) => r.valid)[0]
    if (loadingEl) loadingEl.hidden = true

    if (!profile) {
      if (profileLinkEl) profileLinkEl.href = `/profile/${own.assertDid}`
      if (needsProfileEl) needsProfileEl.hidden = false
      return
    }

    if (!form || !titleInput || !textInput || !submitBtn) return
    form.hidden = false

    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      setStatus('')

      const title = titleInput.value.trim()
      const text = textInput.value.trim()
      const titleErr = validateLength('Title', title, LIMITS.requestTitle)
      if (titleErr) return void setStatus(titleErr)
      const textErr = validateLength('Request', text, LIMITS.requestText)
      if (textErr) return void setStatus(textErr)

      submitBtn.disabled = true
      try {
        const canonicalProfileUrl = `${siteUrl}/profile/${own.assertDid}` as l.UriString
        const publications = await own.list(site.standard.publication, { limit: 100 })
        const existingPub = publications.records
          .filter((r) => r.valid)
          .find((r) => r.value.url.startsWith(`${siteUrl}/`) && r.value.url.endsWith(`/${own.assertDid}`))

        const createdAt = l.currentDatetimeString()
        const rkey = nextTid()
        const newPubRkey = existingPub ? undefined : nextTid()
        const pubUri = (
          existingPub
            ? existingPub.uri
            : `at://${own.assertDid}/site.standard.publication/${newPubRkey}`
        ) as l.UriString

        await own.applyWrites((op) => [
          ...(newPubRkey
            ? [
                op.create(
                  site.standard.publication,
                  {
                    url: canonicalProfileUrl,
                    name: profile.value.name,
                    description: profile.value.description,
                    ...(profile.value.avatar && { icon: profile.value.avatar }),
                  },
                  { rkey: newPubRkey },
                ),
              ]
            : []),
          op.create(
            app.kleja.request,
            {
              profile: profile.uri,
              title,
              text,
              open: true,
              createdAt,
            },
            { rkey },
          ),
          op.create(
            site.standard.document,
            {
              site: pubUri,
              path: `/request/${rkey}`,
              title,
              textContent: text,
              publishedAt: createdAt,
            },
            { rkey },
          ),
        ])

        await waitForIndexed(async () => {
          const res = await xrpcSafe(publicApiUrl, app.kleja.getRequest, {
            params: { did: own.assertDid, rkey },
          })
          return res.success
        })

        location.assign(`/profile/${own.assertDid}/request/${rkey}`)
      } catch (cause) {
        console.error(cause)
        setStatus('Could not post your request.')
      } finally {
        submitBtn.disabled = false
      }
    })
  } catch (cause) {
    console.error(cause)
    if (loadingEl) loadingEl.hidden = true
    setStatus('Could not load your profile.')
  }
}

async function boot(): Promise<void> {
  wireShareButtons()

  const signInForm = document.querySelector<HTMLFormElement>('#sign-in-form')
  const handleInput = document.querySelector<HTMLInputElement>('#sign-in-handle')
  const signInBtn = document.querySelector<HTMLButtonElement>('#sign-in-btn')
  const signedInNav = document.querySelector<HTMLElement>('#signed-in-nav')
  const signOutBtn = document.querySelector<HTMLButtonElement>('#sign-out-btn')
  const ownProfileLink = document.querySelector<HTMLAnchorElement>('#own-profile-link')

  let signingIn = false

  signInForm?.addEventListener('submit', async (event) => {
    event.preventDefault()

    if (signingIn) return
    signingIn = true
    showError('')
    const handle = handleInput?.value.trim().replace(/^@/, '') ?? ''
    if (!handle) {
      signingIn = false
      return
    }
    if (signInBtn) signInBtn.disabled = true
    try {
      const oauth = await getOAuthClient()
      await oauth.signIn(handle)
    } catch (cause) {
      signingIn = false
      console.error(cause)
      reportClientError('oauth.signIn', cause)
      showError('Could not sign in with that handle.')
      if (signInBtn) signInBtn.disabled = false
    }
  })

  signOutBtn?.addEventListener('click', async () => {
    await oauthSession?.signOut()
    oauthSession = undefined
    lexClient = undefined
    location.assign('/')
  })

  try {
    const restored = await initOAuthClient()
    
    if (restored) {
      oauthSession = restored.session
      lexClient = new Client(restored.session)
      if (signInForm) signInForm.hidden = true
      if (signedInNav) signedInNav.hidden = false
      if (ownProfileLink) {
        ownProfileLink.href = `/profile/${lexClient.assertDid}`
        ownProfileLink.hidden = false
      }
      wireProfileEditor(lexClient)
    } else {
      if (handleInput) handleInput.disabled = false
      if (signInBtn) signInBtn.disabled = false
    }
  } catch (cause) {
    console.error(cause)
    reportClientError('oauth.init', cause)
    showError('Sign-in is not available right now.')
    if (handleInput) handleInput.disabled = false
    if (signInBtn) signInBtn.disabled = false
  }

  await wireRequestNew(lexClient)
}

void boot()
