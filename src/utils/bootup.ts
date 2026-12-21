export type StartupStatus = {
  ready: boolean
  dashboard_ready: boolean
  components: { id: string; state: 'pending' | 'loading' | 'ready' | 'failed'; duration_ms?: number }[]
}

const startupComponentByCard: Record<string, string> = {
  music: 'music_player',
  song_requests: 'music_player',
  giveaway: 'schedulers',
  interactions: 'schedulers',
  auto_macros: 'auto_macros',
  macros: 'macros',
  channel_points: 'twitch',
  rotating_scene: 'auto_macros',
  audio: 'audio',
  obs: 'obs',
  yolobox: 'yolobox',
  twitch_users: 'twitch',
}

export function startupCardLoading(status: StartupStatus | null, section: string, legacyBooting: boolean): boolean {
  if (!status) return legacyBooting
  if (!status.ready && status.dashboard_ready === false) return true
  const component = status.components.find(entry => entry.id === startupComponentByCard[section])
  return component ? component.state !== 'ready' : !status.ready
}
