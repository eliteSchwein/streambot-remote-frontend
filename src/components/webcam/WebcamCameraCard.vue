<template>
  <v-card rounded="xl" class="webcam-camera-card h-100 d-flex flex-column">
    <v-card-title class="d-flex align-center ga-2">
      <v-icon>mdi-webcam</v-icon>
      <span class="text-truncate" :title="displayName">{{ displayName }}</span>
      <v-spacer />
      <v-chip
        size="small"
        variant="tonal"
        :color="stream.active ? 'error' : undefined"
        :prepend-icon="stream.active ? 'mdi-record-circle' : 'mdi-video-off-outline'"
      >
        {{ stream.active ? t('webcam.live') : t('webcam.offline') }}
      </v-chip>
    </v-card-title>
    <v-card-text class="d-flex flex-column ga-3 flex-grow-1">
      <WebcamPreview :whep-url="stream.whep_url" :active="stream.active" />
      <v-text-field
        v-if="stream.viewer_url"
        :model-value="stream.viewer_url"
        :label="t('webcam.viewerUrl')"
        variant="outlined"
        density="comfortable"
        readonly
        hide-details
        prepend-inner-icon="mdi-link-variant"
      >
        <template #append-inner>
          <v-btn
            :icon="copied === 'viewer' ? 'mdi-check' : 'mdi-content-copy'"
            :color="copied === 'viewer' ? 'success' : undefined"
            :title="copied === 'viewer' ? t('webcam.copied') : t('webcam.copy')"
            :aria-label="t('webcam.copy')"
            size="small"
            variant="text"
            @click="copyText('viewer', stream.viewer_url)"
          />
          <v-btn
            icon="mdi-open-in-new"
            :title="t('webcam.open')"
            :aria-label="t('webcam.open')"
            :href="stream.viewer_url"
            target="_blank"
            rel="noopener"
            size="small"
            variant="text"
          />
        </template>
      </v-text-field>
      <v-text-field
        v-if="stream.rtsp_url"
        :model-value="stream.rtsp_url"
        :label="t('webcam.rtspUrl')"
        :hint="t('webcam.rtspHint')"
        persistent-hint
        variant="outlined"
        density="comfortable"
        readonly
        prepend-inner-icon="mdi-video-input-antenna"
      >
        <template #append-inner>
          <v-btn
            :icon="copied === 'rtsp' ? 'mdi-check' : 'mdi-content-copy'"
            :color="copied === 'rtsp' ? 'success' : undefined"
            :title="copied === 'rtsp' ? t('webcam.copied') : t('webcam.copy')"
            :aria-label="t('webcam.copy')"
            size="small"
            variant="text"
            @click="copyText('rtsp', stream.rtsp_url)"
          />
        </template>
      </v-text-field>
      <div v-if="copyError" class="text-caption text-error">{{ copyError }}</div>
    </v-card-text>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { WebcamStream } from '@/stores/app'
import WebcamPreview from '@/components/webcam/WebcamPreview.vue'
import { useI18n } from '@/i18n'

const props = defineProps<{ stream: WebcamStream }>()
const { t } = useI18n()

const displayName = computed(() => props.stream.name.trim() || props.stream.camera_id)
// Which field was just copied ("viewer" / "rtsp"), for the check icon.
const copied = ref<'' | 'viewer' | 'rtsp'>('')
const copyError = ref('')
let copyResetTimer: ReturnType<typeof setTimeout> | null = null

async function copyText(field: 'viewer' | 'rtsp', url: string) {
  if (!url) return
  copyError.value = ''
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = url
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      textarea.remove()
    }
    copied.value = field
    if (copyResetTimer) clearTimeout(copyResetTimer)
    copyResetTimer = setTimeout(() => { copied.value = '' }, 1800)
  } catch {
    copyError.value = t('webcam.copyError')
  }
}

onBeforeUnmount(() => {
  if (copyResetTimer) clearTimeout(copyResetTimer)
})
</script>
