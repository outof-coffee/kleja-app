<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ProfileForm from './ProfileForm.vue'
import RequestList from './RequestList.vue'
import { client, type Profile, saved } from './session.ts'

const route = useRoute()
const ownDid = client.value?.assertDid
const did = (route.params.did as string | undefined) ?? ownDid!
const mine = did === ownDid
const cached = mine ? saved.value : undefined
const api = import.meta.env.DEV ? '' : 'https://api.kleja.app'
const labels: Record<string, string> = { donate: 'Donate', provide: 'Provide', shoppingList: 'Shopping list' }
const profile = ref<Profile | undefined>(cached?.profile)
const loading = ref(!cached)
const failed = ref(false)
const preview = ref(cached?.picture)
const picture = computed(() => {
  const avatar = profile.value?.avatar as { ref: { $link?: string } } | undefined
  const cid = avatar?.ref.$link ?? String(avatar?.ref)
  return preview.value ?? `${api}/image/${did}?v=${cid}`
})
const editing = ref(false)
const dialog = ref<HTMLDialogElement>()

function edit() {
  editing.value = true
  dialog.value!.showModal()
}

watch(saved, (value) => {
  if (!mine || !value) return
  profile.value = value.profile
  preview.value = value.picture ?? preview.value
})

const safe = (link: string) => (/^https?:\/\//i.test(link) ? link : undefined)

const shareUrl = `https://kleja.app/s/${did}`
const shared = ref('')

async function share() {
  try {
    await navigator.clipboard.writeText(shareUrl)
    shared.value = 'Link copied.'
  } catch (cause) {
    console.error(cause)
    shared.value = 'Copy this link:'
  }
}

onMounted(async () => {
  if (cached) return
  try {
    const response = await fetch(`${api}/xrpc/app.kleja.getProfile?did=${encodeURIComponent(did)}`)
    const body = await response.json()
    if (response.ok) profile.value = body
    else if (body.error !== 'ProfileNotFound') throw new Error(`getProfile returned ${response.status}`)
  } catch (cause) {
    console.error(cause)
    failed.value = true
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <p v-if="loading">Loading...</p>
  <p v-else-if="failed" role="alert">Could not load this profile.</p>
  <template v-else>
    <article v-if="profile" class="person">
      <img v-if="profile.avatar" class="picture" :src="picture" alt="">
      <h2>{{ profile.name }}</h2>
      <p class="about">{{ profile.description }}</p>
      <p v-for="(way, index) in profile.ways" :key="index">
        <mark v-if="way.kind === 'custom'" class="custom">{{ way.note }}</mark>
        <template v-else>
          <a class="pill" :href="safe(way.link)" target="_blank" rel="noopener noreferrer">{{ labels[way.kind] ?? way.kind }}</a>
          {{ way.note }}
        </template>
      </p>
    </article>
    <p v-else>{{ mine ? 'Your profile is empty.' : 'This profile is empty.' }}</p>
    <div class="actions">
      <button v-if="mine" class="pill" type="button" @click="edit">Edit profile</button>
      <button v-if="profile" class="pill" type="button" @click="share">Share</button>
    </div>
    <p v-if="shared" role="status">{{ shared }} {{ shareUrl }}</p>
    <RequestList v-if="profile" :did="did" />
  </template>
  <dialog v-if="mine" ref="dialog" @close="editing = false">
    <ProfileForm v-if="editing" @close="dialog?.close()" />
  </dialog>
</template>
