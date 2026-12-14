<script setup lang="ts">
import { l } from '@atproto/lex'
import { onMounted, ref } from 'vue'
import * as app from './lexicons/app.ts'
import * as site from './lexicons/site.ts'
import { client, saved } from './session.ts'

const emit = defineEmits<{ close: [] }>()
const own = client.value!

const name = ref('')
const description = ref('')
const ways = ref([{ kind: 'donate', link: '', note: '' }])
const avatarFile = ref<File>()
const status = ref('')
const ready = ref(false)
const saving = ref(false)

async function existing() {
  const url = `https://kleja.app/s/${own.assertDid}` as const
  const profiles = await own.list(app.kleja.profile, { limit: 1 })
  const publications = await own.list(site.standard.publication, { limit: 100 })
  const publication = publications.records.filter((r) => r.valid).find((r) => r.value.url.startsWith('https://kleja.app/') && r.value.url.endsWith(`/${own.assertDid}`))
  return { url, profile: profiles.records.filter((r) => r.valid)[0], publication }
}

onMounted(async () => {
  try {
    const { profile } = await existing()
    if (profile) {
      name.value = profile.value.name
      description.value = profile.value.description
      ways.value = profile.value.ways.map((way) => ({ kind: way.kind, link: way.kind === 'custom' ? '' : way.link, note: way.note ?? '' }))
    }
    ready.value = true
  } catch (cause) {
    console.error(cause)
    status.value = 'Could not load your profile.'
  }
})

function pickAvatar(event: Event) {
  avatarFile.value = (event.target as HTMLInputElement).files?.[0]
}

async function shrink(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 512 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) => {
    const done = (blob: Blob | null) => (blob ? resolve(blob) : reject(new Error('could not shrink the picture')))
    canvas.toBlob(done, file.type, 0.85)
  })
}

async function save() {
  status.value = ''
  saving.value = true
  try {
    const small = avatarFile.value && (await shrink(avatarFile.value))
    if (small && small.size > 1_000_000) {
      status.value = 'The picture must be 1 MB or smaller.'
      return
    }
    const { url, profile, publication } = await existing()
    const avatar = small
      ? (await own.uploadBlob(small, { encoding: small.type as 'image/png' })).body.blob
      : profile?.value.avatar
    const profileRecord = {
      name: name.value,
      description: description.value,
      ways: ways.value.map(({ kind, link, note }) => ({
        kind,
        link: (kind === 'custom' ? `https://kleja.app/profile/${own.assertDid}` : link) as l.UriString,
        ...(note && { note }),
      })),
      createdAt: profile?.value.createdAt ?? l.currentDatetimeString(),
      ...(avatar && { avatar }),
    }
    const publicationRecord = {
      ...publication?.value,
      url,
      name: name.value,
      description: description.value,
      ...(avatar && { icon: avatar }),
    }
    await own.applyWrites((op) => [
      profile ? op.update(app.kleja.profile, profileRecord) : op.create(app.kleja.profile, profileRecord),
      publication
        ? op.update(site.standard.publication, publicationRecord, { rkey: publication.uri.split('/').pop()! })
        : op.create(site.standard.publication, publicationRecord),
    ])
    saved.value = {
      profile: profileRecord,
      picture: small ? URL.createObjectURL(small) : saved.value?.picture,
    }
    emit('close')
  } catch (cause) {
    console.error(cause)
    status.value = 'Could not save your profile.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <h2>Edit profile</h2>
  <form v-if="ready" class="profile" @submit.prevent="save">
    <label>Name <input v-model="name" required></label>
    <label>About <textarea v-model="description" required rows="5"></textarea></label>
    <label>Picture (PNG or JPEG) <input type="file" accept="image/png,image/jpeg" @change="pickAvatar"></label>
    <fieldset v-for="(way, index) in ways" :key="index">
      <legend>Way to help {{ index + 1 }}</legend>
      <label>Type
        <select v-model="way.kind">
          <option value="donate">Donate</option>
          <option value="provide">Provide</option>
          <option value="shoppingList">Shopping list</option>
          <option value="custom">Custom</option>
        </select>
      </label>
      <label v-if="way.kind === 'custom'">How to help <input v-model="way.note" required></label>
      <template v-else>
        <label>Link <input v-model="way.link" type="url" required pattern="https?://.+"></label>
        <label>Note <input v-model="way.note"></label>
      </template>
      <button v-if="ways.length > 1" type="button" @click="ways.splice(index, 1)">Remove</button>
    </fieldset>
    <button type="button" @click="ways.push({ kind: 'donate', link: '', note: '' })">Add another way</button>
    <button :disabled="saving">Save profile</button>
  </form>
  <p v-else-if="!status">Loading...</p>
  <p v-if="status" role="status">{{ status }}</p>
  <div class="profile cancel">
    <button type="button" @click="emit('close')">Cancel</button>
  </div>
</template>
