<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

interface Item {
  did: string
  uri: string
  handle?: string
  request: { title: string; text: string }
  profile: { name: string; ways: { kind: string; link: string; note?: string }[] }
}

const { did } = defineProps<{ did?: string }>()
const api = import.meta.env.DEV ? '' : 'https://api.kleja.app'
const labels: Record<string, string> = { donate: 'Donate', provide: 'Provide', shoppingList: 'Shopping list' }
const items = ref<Item[]>()
const failed = ref(false)

const safe = (link: string) => (/^https?:\/\//i.test(link) ? link : undefined)

onMounted(async () => {
  try {
    const query = did ? `?did=${encodeURIComponent(did)}` : ''
    const response = await fetch(`${api}/xrpc/app.kleja.listRequests${query}`)
    if (!response.ok) throw new Error(`requests returned ${response.status}`)
    items.value = (await response.json()).requests
  } catch (cause) {
    console.error(cause)
    failed.value = true
  }
})
</script>

<template>
  <div v-if="!did" class="tabs" role="tablist">
    <button type="button" role="tab" aria-selected="true">Feed</button>
  </div>
  <p v-if="failed" role="alert">Could not load requests.</p>
  <p v-else-if="!items">Loading...</p>
  <p v-else-if="items.length === 0">No open requests.</p>
  <article v-for="item in items" :key="item.uri" class="request">
    <RouterLink class="who" :to="{ name: 'person', params: { did: item.did } }">
      {{ item.profile.name }}
      <small v-if="item.handle" class="handle">@{{ item.handle }}</small>
    </RouterLink>
    <h2>{{ item.request.title }}</h2>
    <p>{{ item.request.text }}</p>
    <template v-for="(way, index) in item.profile.ways" :key="index">
      <mark v-if="way.kind === 'custom'" class="custom">{{ way.note }}</mark>
      <a v-else :href="safe(way.link)" target="_blank" rel="noopener noreferrer">
        {{ labels[way.kind] ?? way.kind }}
      </a>
    </template>
  </article>
</template>
