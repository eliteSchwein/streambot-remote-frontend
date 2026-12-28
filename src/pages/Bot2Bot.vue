<template>
  <PageShell :title="t('bot2bot.title')" :subtitle="t('bot2bot.subtitle')">
    <v-card rounded="lg">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon>mdi-robot-outline</v-icon>
        {{ t('bot2bot.bots') }}
      </v-card-title>
      <v-card-text>
        <div v-if="botGroups.length === 0" class="empty-state py-10">
          {{ t('bot2bot.botsEmpty') }}
        </div>
        <template v-for="group in botGroups" :key="group.streamerId">
          <div v-if="botGroups.length > 1" class="text-subtitle-2 font-weight-bold mt-2">
            {{ group.title }}
          </div>
          <v-list bg-color="transparent">
            <v-list-item
              v-for="bot in group.bots"
              :key="bot.id"
              :title="bot.name"
            >
              <template #prepend>
                <v-avatar :color="bot.online ? 'success' : undefined" variant="tonal">
                  <v-icon>{{ bot.online ? 'mdi-lan-connect' : 'mdi-lan-disconnect' }}</v-icon>
                </v-avatar>
              </template>
              <template #append>
                <v-chip size="small" :color="bot.online ? 'success' : undefined" variant="tonal">
                  {{ bot.online ? t('common.online') : t('common.offline') }}
                </v-chip>
              </template>
            </v-list-item>
          </v-list>
          <v-alert v-if="group.bots.length < 2" type="warning" variant="tonal" density="compact" class="mb-2">
            {{ t('bot2bot.needsTwo') }}
          </v-alert>
        </template>
      </v-card-text>
    </v-card>

    <v-card rounded="lg" class="mt-4">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon>mdi-history</v-icon>
        {{ t('bot2bot.recent') }}
      </v-card-title>
      <v-card-text>
        <div v-if="store.bot2botActivity.length === 0" class="empty-state py-10">
          {{ t('bot2bot.recentEmpty') }}
        </div>
        <v-list v-else bg-color="transparent">
          <v-list-item
            v-for="entry in store.bot2botActivity"
            :key="`${entry.id}:${entry.from.instance_id}`"
            class="px-0"
          >
            <div class="d-flex flex-wrap align-center ga-2">
              <span class="text-caption text-medium-emphasis">{{ formatDateTime(entry.at) }}</span>
              <v-chip size="small" color="primary" variant="tonal">{{ kindLabel(entry.kind) }}</v-chip>
              <span v-if="entry.name" class="font-weight-medium">{{ entry.name }}</span>
            </div>
            <div class="d-flex flex-wrap align-center ga-2 mt-1">
              <span>{{ peerName(entry.from) }}</span>
              <v-icon size="small">mdi-arrow-right</v-icon>
              <span v-if="entry.receivers.length === 0" class="text-medium-emphasis">
                {{ t('bot2bot.noReceivers') }}
              </span>
              <v-chip
                v-for="receiver in entry.receivers"
                :key="receiver.instance_id"
                size="small"
                variant="tonal"
                :color="receiver.delivered ? 'success' : 'warning'"
                :prepend-icon="receiver.delivered ? 'mdi-check' : 'mdi-close'"
                :title="deliveryLabel(receiver)"
              >
                {{ peerName(receiver) }}
                <span class="d-sr-only">{{ deliveryLabel(receiver) }}</span>
              </v-chip>
            </div>
          </v-list-item>
        </v-list>
      </v-card-text>
    </v-card>

    <v-alert type="info" variant="tonal" class="mt-4">
      {{ t('bot2bot.info') }}
    </v-alert>
  </PageShell>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import PageShell from '@/components/PageShell.vue'
import { useI18n } from '@/i18n'
import {
  instanceIsOwner,
  instanceKey,
  useAppStore,
  type Bot2BotKind,
  type Bot2BotPeer,
  type Bot2BotReceiver,
} from '@/stores/app'

type Bot = { id: string; name: string; online: boolean }
type BotGroup = { streamerId: string; title: string; bots: Bot[] }

const kindTranslationKeys: Record<Bot2BotKind, string> = {
  alert: 'bot2bot.kindAlert',
  macro: 'bot2bot.kindMacro',
  event: 'bot2bot.kindEvent',
}

const store = useAppStore()
const { t, formatDateTime } = useI18n()

const botGroups = computed<BotGroup[]>(() => {
  const groups = new Map<string, BotGroup>()
  for (const instance of store.instances) {
    if (!instanceIsOwner(instance, store.me)) continue
    const streamerId = String(instance.streamer_id ?? '')
    const group = groups.get(streamerId)
      ?? { streamerId, title: String(instance.streamer_display_name ?? streamerId), bots: [] }
    const id = instanceKey(instance)
    group.bots.push({
      id,
      name: String(instance.name || `${t('common.instance')} ${id}`),
      online: Boolean(instance.online),
    })
    groups.set(streamerId, group)
  }
  return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title))
})

function isKnownKind(kind: string): kind is Bot2BotKind {
  return Object.prototype.hasOwnProperty.call(kindTranslationKeys, kind)
}

function kindLabel(kind: string): string {
  return isKnownKind(kind) ? t(kindTranslationKeys[kind]) : kind
}

function peerName(peer: Bot2BotPeer): string {
  return peer.name || `${t('common.instance')} ${peer.instance_id}`
}

function deliveryLabel(receiver: Bot2BotReceiver): string {
  return receiver.delivered ? t('bot2bot.delivered') : t('bot2bot.notDelivered')
}
</script>
