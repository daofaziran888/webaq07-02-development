import { createRouter, createWebHistory } from 'vue-router'

import AttributionBoard from '@/views/AttributionBoard.vue'
import PrintProofs from '@/views/PrintProofs.vue'
import Overview from '@/views/Overview.vue'
import SchoolPickup from '@/views/SchoolPickup.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/print-proofs', name: 'print-proofs', component: PrintProofs },
    { path: '/source-attribution', name: 'source-attribution', component: AttributionBoard },
    { path: '/school-pickup', name: 'school-pickup', component: SchoolPickup },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
