<template>
  <div class="webcam-preview">
    <video
      ref="video"
      class="webcam-preview__video"
      :class="{ 'webcam-preview__video--hidden': phase !== 'playing' }"
      autoplay
      muted
      playsinline
    />
    <div v-if="phase !== 'playing'" class="webcam-preview__overlay">
      <template v-if="phase === 'connecting'">
        <v-progress-circular indeterminate size="32" width="3" />
        <span class="text-caption">{{ t('live.connecting') }}</span>
      </template>
      <template v-else>
        <v-icon icon="mdi-video-off-outline" size="36" />
        <span class="text-caption">{{ t('webcam.offlinePreview') }}</span>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { WhepClient } from '@/utils/whep'
import { useI18n } from '@/i18n'

type Phase = 'offline' | 'connecting' | 'playing'

// The publisher may need a moment after the session starts (WHEP answers 404
// until it is connected), so retry with a short, growing delay.
const RETRY_MIN_MS = 2_000
const RETRY_MAX_MS = 10_000

const props = defineProps<{ whepUrl: string; active: boolean }>()
const { t } = useI18n()

const video = ref<HTMLVideoElement | null>(null)
const phase = ref<Phase>('offline')

let client: WhepClient | null = null
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = RETRY_MIN_MS
let disposed = false

function shouldPlay() {
  return !disposed && props.active && Boolean(props.whepUrl)
}

function stop() {
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null }
  client?.close()
  client = null
  if (video.value) video.value.srcObject = null
}

function retryLater() {
  client?.close()
  client = null
  if (video.value) video.value.srcObject = null
  if (!shouldPlay()) { phase.value = 'offline'; return }
  phase.value = 'connecting'
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => { retryTimer = null; void start() }, retryDelay)
  retryDelay = Math.min(RETRY_MAX_MS, retryDelay * 2)
}

async function start() {
  stop()
  if (!shouldPlay()) { phase.value = 'offline'; return }
  phase.value = 'connecting'

  const current = new WhepClient(props.whepUrl, {
    onTrack: (stream) => {
      if (client !== current || !video.value) return
      if (video.value.srcObject !== stream) video.value.srcObject = stream
      video.value.muted = true
      void video.value.play().catch(() => {})
    },
    onConnected: () => {
      if (client !== current) return
      retryDelay = RETRY_MIN_MS
      phase.value = 'playing'
    },
    onLost: () => {
      if (client === current) retryLater()
    },
  })
  client = current
  try {
    await current.start()
  } catch {
    if (client === current) retryLater()
  }
}

watch(() => [props.active, props.whepUrl] as const, () => {
  retryDelay = RETRY_MIN_MS
  if (shouldPlay()) void start()
  else { stop(); phase.value = 'offline' }
}, { immediate: true })

onBeforeUnmount(() => {
  disposed = true
  stop()
})
</script>

<style scoped>
.webcam-preview {
  position: relative;
  aspect-ratio: 16 / 9;
  width: 100%;
  overflow: hidden;
  border-radius: 12px;
  background: #000;
}

.webcam-preview__video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.webcam-preview__video--hidden {
  visibility: hidden;
}

.webcam-preview__overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.7);
  text-align: center;
  padding: 12px;
}
</style>
