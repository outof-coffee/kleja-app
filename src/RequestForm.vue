<script setup lang="ts">
import { l } from '@atproto/lex'
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import * as app from './lexicons/app.ts'
import * as site from './lexicons/site.ts'
import { client } from './session.ts'

const router = useRouter()
const own = client.value!

const title = ref('')
const text = ref('')
const profile = ref<l.AtUriString>()
const publication = ref<l.AtUriString>()
const status = ref('')
const ready = ref(false)
const saving = ref(false)

onMounted(async () => {
  try {
    const profiles = await own.list(app.kleja.profile, { limit: 1 })
    profile.value = profiles.records.filter((r) => r.valid)[0]?.uri
    const publications = await own.list(site.standard.publication, { limit: 100 })
    publication.value = publications.records.filter((r) => r.valid).find((r) => r.value.url === `https://kleja.app/s/${own.assertDid}`)?.uri
    ready.value = true
  } catch (cause) {
    console.error(cause)
    status.value = 'Could not load your profile.'
  }
})

async function post() {
  status.value = ''
  saving.value = true
  try {
    const createdAt = l.currentDatetimeString()
    await own.applyWrites((op) => [
      op.create(app.kleja.request, {
        profile: profile.value!,
        title: title.value,
        text: text.value,
        open: true,
        createdAt,
      }),
      op.create(site.standard.document, {
        site: publication.value!,
        title: title.value,
        textContent: text.value,
        publishedAt: createdAt,
      }),
    ])
    await router.push({ name: 'requests' })
  } catch (cause) {
    console.error(cause)
    status.value = 'Could not post your request.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <h1>Post a request</h1>
  <form v-if="ready && profile && publication" class="profile" @submit.prevent="post">
    <label>Title <input v-model="title" required></label>
    <label>Request <textarea v-model="text" required rows="5"></textarea></label>
    <button :disabled="saving">Post request</button>
  </form>
  <template v-else-if="ready">
    <p>Save your profile before posting a request.</p>
    <div class="actions">
      <RouterLink class="button" :to="{ name: 'person', params: { did: own.assertDid } }">Your profile</RouterLink>
    </div>
  </template>
  <p v-else-if="!status">Loading...</p>
  <p v-if="status" role="status">{{ status }}</p>
</template>
