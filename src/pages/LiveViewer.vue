<template>
  <div ref="stage" class="live-stage" @dblclick="toggleFullscreen">
    <video
      ref="video"
      class="live-video"
      :class="{ 'live-video--hidden': phase !== 'playing' }"
      autoplay
      muted
      playsinline
    />

    <div v-if="cameraName" class="live-title">
      <v-icon icon="mdi-webcam" size="18" />
      <span>{{ cameraName }}</span>
    </div>

    <div v-if="phase !== 'playing'" class="live-overlay">
      <template v-if="phase === 'connecting'">
        <v-progress-circular indeterminate size="40" width="3" color="white" />
        <div class="live-overlay__text">{{ t('live.connecting') }}</div>
      </template>
      <template v-else>
        <v-icon icon="mdi-video-off-outline" size="48" color="grey-lighten-1" />
        <div class="live-overlay__text">{{ t('live.offline') }}</div>
        <div class="live-overlay__hint">{{ t('live.offlineHint') }}</div>
      </template>
    </div>

    <div v-if="phase === 'playing'" class="live-controls">
      <v-btn
        :prepend-icon="muted ? 'mdi-volume-off' : 'mdi-volume-high'"
        :variant="muted ? 'flat' : 'tonal'"
        :color="muted ? 'white' : undefined"
        size="small"
        @click="toggleMute"
      >
        {{ muted ? t('live.unmute') : t('live.mute') }}
      </v-btn>
      <v-btn
        :icon="isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
        :title="isFullscreen ? t('live.exitFullscreen') : t('live.fullscreen')"
        variant="tonal"
        size="small"
        @click="toggleFullscreen"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { backendUrl } from '@/utils/backend'
import { WhepClient } from '@/utils/whep'
import { useI18n } from '@/i18n'

type Phase = 'offline' | 'connecting' | 'playing'

const POLL_INTERVAL_MS = 5_000

const route = useRoute()
const { t } = useI18n()
const key = computed(() => String(route.params.key ?? ''))

const stage = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
const phase = ref<Phase>('offline')
const muted = ref(true)
const isFullscreen = ref(false)
const cameraName = ref('')

let client: WhepClient | null = null
let pollTimer: ReturnType<typeof setTimeout> | null = null
let disposed = false

type LiveStatus = { available: false } | { available: true; online: boolean; whepUrl: string; name: string }

async function fetchStatus(): Promise<LiveStatus | null> {
  try {
    const response = await fetch(backendUrl(`/api/v1/live/${encodeURIComponent(key.value)}`), { cache: 'no-store' })
    if (response.status === 404) return { available: false }
    if (!response.ok) return null
    const body = await response.json()
    const whepUrl = typeof body?.whep_url === 'string' ? body.whep_url : ''
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    return { available: true, online: Boolean(body?.online) && Boolean(whepUrl), whepUrl, name }
  } catch {
    return null
  }
}

function schedulePoll(delay = POLL_INTERVAL_MS) {
  if (disposed) return
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = setTimeout(poll, delay)
}

async function poll() {
  pollTimer = null
  const status = await fetchStatus()
  if (disposed) return

  if (status?.available) cameraName.value = status.name

  if (status && (!status.available || !status.online)) {
    // The bot stopped streaming (or the key is unknown): drop any running player.
    if (client) teardown()
    phase.value = 'offline'
  } else if (status && status.available && status.online && !client) {
    void connect(status.whepUrl)
  } else if (!status && !client) {
    // Backend unreachable: keep showing offline and retry.
    phase.value = 'offline'
  }
  schedulePoll()
}

async function connect(whepUrl: string) {
  teardown()
  phase.value = 'connecting'

  const current = new WhepClient(whepUrl, {
    onTrack: (stream) => {
      if (client !== current) return
      if (video.value && video.value.srcObject !== stream) video.value.srcObject = stream
      void startPlayback()
    },
    onConnected: () => {
      if (client === current) phase.value = 'playing'
    },
    onLost: () => {
      if (client === current) reconnectSoon()
    },
  })
  client = current
  try {
    await current.start()
  } catch {
    if (client === current) reconnectSoon()
  }
}

function reconnectSoon() {
  teardown()
  phase.value = 'connecting'
  // Re-check status first: if the stream ended this shows "offline" instead
  // of hammering the WHEP endpoint.
  schedulePoll(1_000)
}

function teardown() {
  client?.close()
  client = null
  if (video.value) video.value.srcObject = null
}

async function startPlayback() {
  const el = video.value
  if (!el) return
  el.muted = muted.value
  try {
    await el.play()
  } catch {
    // Autoplay with sound was blocked: fall back to muted playback.
    el.muted = true
    muted.value = true
    try { await el.play() } catch { /* user interaction required */ }
  }
}

function toggleMute() {
  muted.value = !muted.value
  if (video.value) {
    video.value.muted = muted.value
    if (!muted.value) void video.value.play().catch(() => {})
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await stage.value?.requestFullscreen()
  } catch { /* fullscreen not available */ }
}

function onFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

watch(key, () => {
  teardown()
  phase.value = 'offline'
  cameraName.value = ''
  schedulePoll(0)
})

watch(cameraName, (name) => {
  document.title = name ? `${name} · ${t('live.title')}` : t('live.title')
})

onMounted(() => {
  document.title = t('live.title')
  document.addEventListener('fullscreenchange', onFullscreenChange)
  schedulePoll(0)
})

onBeforeUnmount(() => {
  disposed = true
  if (pollTimer) clearTimeout(pollTimer)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
  teardown()
})
</script>

<style scoped>
.live-stage {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #000;
  color: #fff;
  overflow: hidden;
}

.live-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
}

.live-video--hidden {
  visibility: hidden;
}

.live-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 16px;
  text-align: center;
}

.live-overlay__text {
  font-size: 1.15rem;
  font-weight: 500;
}

.live-overlay__hint {
  font-size: 0.85rem;
  opacity: 0.6;
}

.live-title {
  position: absolute;
  top: 16px;
  left: 16px;
  max-width: calc(100% - 32px);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  font-size: 0.95rem;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  z-index: 1;
}

.live-controls {
  position: absolute;
  right: 16px;
  bottom: 16px;
  display: flex;
  gap: 8px;
  opacity: 0.85;
}
</style>
