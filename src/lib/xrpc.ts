import { getBlobCidString, l, XrpcResponseError, xrpcSafe } from '@atproto/lex'
import * as app from '../lexicons/app.js'
import type { ProfileView } from '../lexicons/app/kleja/getProfile.defs.js'
import type { RequestView } from '../lexicons/app/kleja/listRequests.defs.js'
import type * as KlejaProfile from '../lexicons/app/kleja/profile.defs.js'

export type { ProfileView, RequestView }
export type Profile = KlejaProfile.Main

export type ProfileResult =
  | { status: 'ok'; view: ProfileView }
  | { status: 'not_found' }
  | { status: 'error' }

export type RequestResult =
  | { status: 'ok'; view: RequestView }
  | { status: 'not_found' }
  | { status: 'error' }

export type RequestsResult =
  | { status: 'ok'; requests: RequestView[] }
  | { status: 'error' }

export async function loadProfile(apiUrl: string, did: l.DidString): Promise<ProfileResult> {
  const result = await xrpcSafe(apiUrl, app.kleja.getProfile, {
    params: { did },
    validateResponse: true,
  })
  if (result.success) return { status: 'ok', view: result.body }
  if (result instanceof XrpcResponseError && result.error === 'ProfileNotFound') {
    return { status: 'not_found' }
  }
  console.error(result)
  return { status: 'error' }
}

export async function loadRequest(
  apiUrl: string,
  did: l.DidString,
  rkey: l.RecordKeyString,
): Promise<RequestResult> {
  const result = await xrpcSafe(apiUrl, app.kleja.getRequest, {
    params: { did, rkey },
    validateResponse: true,
  })
  if (result.success) return { status: 'ok', view: result.body }
  if (result instanceof XrpcResponseError && result.error === 'RequestNotFound') {
    return { status: 'not_found' }
  }
  console.error(result)
  return { status: 'error' }
}

export async function loadRequests(apiUrl: string, did?: l.DidString): Promise<RequestsResult> {
  const result = await xrpcSafe(apiUrl, app.kleja.listRequests, {
    params: did ? { did } : {},
    validateResponse: true,
  })
  if (result.success) return { status: 'ok', requests: result.body.requests }
  console.error(result)
  return { status: 'error' }
}

export function avatarImageUrl(
  publicApiUrl: string,
  siteUrl: string,
  did: string,
  profile?: Profile,
): string {
  const cid = getBlobCidString(profile?.avatar)
  return cid ? `${publicApiUrl}/image/${did}?v=${cid}` : `${siteUrl}/kleja-flat-pfp.png`
}

export function rkeyFromAtUri(uri: string): string {
  return uri.split('/').pop() ?? ''
}
