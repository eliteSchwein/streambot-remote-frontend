<template>
  <div v-if="streams === undefined" class="d-flex justify-center py-12">
    <v-progress-circular indeterminate color="primary" />
  </div>

  <v-card v-else-if="!streams.length" rounded="xl" variant="tonal">
    <v-card-text class="text-center py-10">
      <v-icon size="48" class="mb-3">mdi-webcam-off</v-icon>
      <div class="text-h6 mb-2">{{ t('webcam.emptyTitle') }}</div>
      <div class="text-body-2 text-medium-emphasis">{{ t('webcam.emptyHint') }}</div>
    </v-card-text>
  </v-card>

  <div v-else class="webcam-grid">
    <WebcamCameraCard v-for="stream in streams" :key="stream.camera_id" :stream="stream" />
  </div>

  <div v-if="server && streams !== undefined" class="webcam-server text-caption text-medium-emphasis mt-4">
    <span class="font-weight-medium">{{ t('webcam.serverTitle') }}</span>
    <span>SRT <code>{{ server.srt }}</code></span>
    <span>WHEP <code>{{ server.whep }}</code></span>
    <span>RTSP <code>{{ server.rtsp }}</code></span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import WebcamCameraCard from '@/components/webcam/WebcamCameraCard.vue'
import { useI18n } from '@/i18n'

const props = defineProps<{ instanceId: string }>()
const store = useAppStore()
const { t } = useI18n()

// `undefined` until the instance socket delivered the first notify_webcam_streams.
const streams = computed(() => store.webcamStreams[props.instanceId])
// Endpoints (with ports) the cloud backend hands out.
const server = computed(() => store.webcamServers[props.instanceId] ?? null)
</script>

<style scoped>
.webcam-server {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  word-break: break-all;
}

.webcam-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
  gap: 16px;
}
</style>
