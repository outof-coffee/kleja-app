<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { client, error, signIn, signOut } from './session.ts'

const router = useRouter()
const handle = ref('')

async function leave() {
  await router.push({ name: 'requests' })
  await signOut()
}
</script>

<template>
  <header>
    <img src="/logo.svg" alt="Kleja logo">
    <nav v-if="client">
      <RouterLink :to="{ name: 'post' }" aria-label="Post a request" title="Post a request">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
        </svg>
      </RouterLink>
      <button type="button" @click="leave">Sign out</button>
    </nav>
    <form v-else class="sign-in" @submit.prevent="signIn(handle)">
      <input v-model="handle" required aria-label="Your handle" placeholder="user.outof.coffee">
      <button>Sign in</button>
    </form>
  </header>
  <p v-if="error" role="alert">{{ error }}</p>
  <div class="layout">
    <nav class="side">
      <RouterLink :to="{ name: 'requests' }" aria-label="Home" title="Home">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
        </svg>
        <span class="label">Home</span>
      </RouterLink>
      <RouterLink v-if="client" :to="{ name: 'person', params: { did: client.assertDid } }" aria-label="Profile" title="Profile">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
        </svg>
        <span class="label">Profile</span>
      </RouterLink>
    </nav>
    <main>
      <RouterView :key="$route.path" />
    </main>
  </div>
</template>
