import { Client } from '@atproto/lex'
import type { OAuthSession } from '@atproto/oauth-client-browser'
import { ref, shallowRef } from 'vue'
import { oauth } from './auth.ts'

export interface Profile {
  name: string
  description: string
  ways: { kind: string; link: string; note?: string }[]
  avatar?: unknown
}

export const client = shallowRef<Client>()
export const saved = shallowRef<{ profile: Profile; picture?: string }>()
export const error = ref('')

let session: OAuthSession | undefined

export async function restore() {
  try {
    const result = await (await oauth).init()
    if (!result) return
    session = result.session
    client.value = new Client(result.session)
  } catch (cause) {
    console.error(cause)
    error.value = 'Sign-in is not available right now.'
  }
}

export async function signIn(handle: string) {
  error.value = ''
  try {
    await (await oauth).signIn(handle.trim().replace(/^@/, ''))
  } catch (cause) {
    console.error(cause)
    error.value = 'Could not sign in with that handle.'
  }
}

export async function signOut() {
  await session?.signOut()
  session = undefined
  client.value = undefined
  saved.value = undefined
}
