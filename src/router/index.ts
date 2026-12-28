import { defineComponent } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import Dashboard from '@/pages/Dashboard.vue'
import Login from '@/pages/Login.vue'
import Instances from '@/pages/Instances.vue'
import Instance from '@/pages/Instance.vue'
import Settings from '@/pages/Settings.vue'
import Kofi from '@/pages/Kofi.vue'
import Bot2Bot from '@/pages/Bot2Bot.vue'
import LiveViewer from '@/pages/LiveViewer.vue'
import { useAppStore } from '@/stores/app'

// Placeholder for tab child routes; Instance.vue renders the tab content.
const InstanceTab = defineComponent({ name: 'InstanceTab', render: () => null })

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: Login, meta: { public: true } },
    // Anonymous webcam viewer. `standalone` skips the session bootstrap and the
    // app shell entirely, so viewers never need (or open) a cloud session.
    { path: '/live/:key', name: 'live', component: LiveViewer, meta: { public: true, standalone: true } },
    { path: '/', name: 'dashboard', component: Dashboard },
    { path: '/instances', name: 'instances', component: Instances },
    // Instance view with tabs. Instance.vue owns the instance socket and renders
    // the active tab itself; the child records only select the tab, so switching
    // tabs never leaves the parent route (and never closes the socket).
    {
      path: '/instances/:id',
      component: Instance,
      children: [
        { path: '', name: 'instance', component: InstanceTab, meta: { instanceTab: 'dashboard' } },
        { path: 'webcams', name: 'instance-webcams', component: InstanceTab, meta: { instanceTab: 'webcams' } },
      ],
    },
    { path: '/kofi', name: 'kofi', component: Kofi },
    { path: '/bot2bot', name: 'bot2bot', component: Bot2Bot },
    { path: '/settings', name: 'settings', component: Settings },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  if (to.meta.standalone) return
  const store = useAppStore()
  if (!store.bootstrapped) await store.bootstrap()
  if (!to.meta.public && !store.authenticated) return { name: 'login' }
  if (to.name === 'login' && store.authenticated) return { name: 'dashboard' }
})

export default router
