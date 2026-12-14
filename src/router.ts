import { createRouter, createWebHistory } from 'vue-router'
import ProfileView from './ProfileView.vue'
import RequestForm from './RequestForm.vue'
import RequestList from './RequestList.vue'
import { client } from './session.ts'

export function createAppRouter() {
  const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
      { path: '/', name: 'requests', component: RequestList },
      { path: '/profile/:did(did:.*)', name: 'person', component: ProfileView },
      { path: '/request/new', name: 'post', component: RequestForm, meta: { signedIn: true } },
      { path: '/:rest(.*)*', redirect: '/' },
    ],
  })
  router.beforeEach((to) => (to.meta.signedIn && !client.value ? '/' : true))
  return router
}
