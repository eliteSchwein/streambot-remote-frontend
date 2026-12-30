<template>
  <div v-if="!microphones.length" class="text-medium-emphasis">{{ t('microphones.empty') }}</div>
  <div v-else class="d-flex flex-column ga-3">
    <v-card v-for="microphone in microphones" :key="microphone.id" variant="tonal" rounded="lg">
      <v-card-text>
        <div class="d-flex align-center ga-2">
          <v-btn
            :icon="microphone.muted ? 'mdi-microphone-off' : 'mdi-microphone'"
            :color="microphone.muted ? 'error' : 'success'"
            variant="tonal"
            size="small"
            :title="muteLabel(microphone)"
            :aria-label="muteLabel(microphone)"
            @click="send(microphone, { muted: !microphone.muted })"
          />
          <strong class="text-truncate">{{ microphone.name }}</strong>
          <v-chip v-if="!microphone.device_present" size="x-small" variant="tonal" color="warning">{{ t('microphones.missing') }}</v-chip>
          <v-spacer />
          <span>{{ valueOf(microphone, 'volume') }} %</span>
        </div>
        <v-slider
          :model-value="valueOf(microphone, 'volume')"
          :aria-label="`${t('microphones.volume')} ${microphone.name}`"
          :min="0"
          :max="200"
          :step="5"
          hide-details
          @update:model-value="setValue(microphone, 'volume', Number($event))"
        />

        <v-expansion-panels variant="accordion" class="mt-2">
          <v-expansion-panel :title="t('microphones.tuning')" elevation="0" bg-color="transparent">
            <v-expansion-panel-text>
              <v-switch
                :model-value="microphone.noise_reduction"
                :label="t('microphones.noiseReduction')"
                :hint="t('microphones.restartHint')"
                persistent-hint
                color="primary"
                density="compact"
                class="mb-3"
                @update:model-value="send(microphone, { noise_reduction: Boolean($event) })"
              />
              <template v-for="control in TUNING" :key="control.key">
                <div v-if="control.key !== 'noise_strength' || microphone.noise_reduction">
                  <div class="d-flex justify-space-between text-caption">
                    <span>{{ t(`microphones.${control.key}`) }}</span>
                    <span>{{ formatValue(control, valueOf(microphone, control.key)) }}</span>
                  </div>
                  <v-slider
                    :model-value="valueOf(microphone, control.key)"
                    :aria-label="`${t(`microphones.${control.key}`)} ${microphone.name}`"
                    :min="control.min"
                    :max="control.max"
                    :step="control.step"
                    density="compact"
                    hide-details
                    @update:model-value="setValue(microphone, control.key, Number($event))"
                  />
                </div>
              </template>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from '@/i18n'

type NumberKey = 'volume' | 'noise_strength' | 'low_cut' | 'gate' | 'compressor' | 'bass' | 'treble'

/** A microphone the streamer has released (`notify_microphones_update`). */
type Microphone = Record<NumberKey, number> & {
  id: string
  name: string
  muted: boolean
  noise_reduction: boolean
  device_present: boolean
}

type TuningControl = { key: NumberKey; min: number; max: number; step: number; unit: string; off?: number }

defineProps<{ microphones: Microphone[] }>()
const emit = defineEmits<{ method: [method: string, params: Record<string, unknown>] }>()
const { t } = useI18n()

// The ranges of the bot, which clamps every value itself.
const TUNING: TuningControl[] = [
  { key: 'noise_strength', min: 3, max: 40, step: 1, unit: 'dB' },
  { key: 'low_cut', min: 0, max: 300, step: 10, unit: 'Hz', off: 0 },
  { key: 'gate', min: -60, max: -10, step: 1, unit: 'dB', off: -60 },
  { key: 'compressor', min: 0, max: 100, step: 5, unit: '%', off: 0 },
  { key: 'bass', min: -12, max: 12, step: 1, unit: 'dB' },
  { key: 'treble', min: -12, max: 12, step: 1, unit: 'dB' },
]
const SEND_DELAY_MS = 250
/** Then the live value shows again, also when the bot refused the change. */
const DRAFT_MS = 3000

const drafts = ref<Record<string, number>>({})
const timers: Record<string, ReturnType<typeof setTimeout>> = {}

const send = (microphone: Microphone, changes: Partial<Microphone>) => emit('method', 'microphone_remote_update', { id: microphone.id, ...changes })
const valueOf = (microphone: Microphone, key: NumberKey) => drafts.value[`${microphone.id}.${key}`] ?? microphone[key]
const muteLabel = (microphone: Microphone) => t(microphone.muted ? 'microphones.unmute' : 'microphones.mute', { name: microphone.name })

/** Only the last value of a movement is sent, by mouse or by keyboard. */
function setValue(microphone: Microphone, key: NumberKey, value: number) {
  const slider = `${microphone.id}.${key}`
  drafts.value[slider] = value
  clearTimeout(timers[slider])
  timers[slider] = setTimeout(() => {
    send(microphone, { [key]: value })
    timers[slider] = setTimeout(() => { delete drafts.value[slider] }, DRAFT_MS)
  }, SEND_DELAY_MS)
}

function formatValue(control: TuningControl, value: number): string {
  if (value === control.off) return t('microphones.off')
  return `${control.min === -control.max && value > 0 ? '+' : ''}${value} ${control.unit}`
}

onBeforeUnmount(() => Object.values(timers).forEach(clearTimeout))
</script>
