import { createApp } from 'vue'
import App from './App.vue'
import { createAppRouter } from './router.ts'
import { restore } from './session.ts'
import './style.css'

await restore()
createApp(App).use(createAppRouter()).mount('#app')
