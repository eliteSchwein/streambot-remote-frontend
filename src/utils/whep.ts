// Minimal receive-only WHEP (WebRTC-HTTP Egress Protocol) client for
// MediaMTX webcam streams. One instance = one playback attempt: create it,
// `start()` it, and `close()` it when done. On `onLost` the caller decides
// whether to retry with a new client.

const ICE_GATHERING_TIMEOUT_MS = 2_000
const DISCONNECT_GRACE_MS = 4_000

export type WhepHandlers = {
  /** A track arrived; `stream` is the same object for the whole session. */
  onTrack?: (stream: MediaStream) => void
  /** The peer connection is connected (media is flowing). */
  onConnected?: () => void
  /** The connection failed or stayed disconnected past the grace period. */
  onLost?: () => void
}

export class WhepError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'WhepError'
  }
}

function waitForIceGathering(conn: RTCPeerConnection): Promise<void> {
  if (conn.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(done, ICE_GATHERING_TIMEOUT_MS)
    function done() {
      clearTimeout(timer)
      conn.removeEventListener('icegatheringstatechange', onChange)
      resolve()
    }
    function onChange() {
      if (conn.iceGatheringState === 'complete') done()
    }
    conn.addEventListener('icegatheringstatechange', onChange)
  })
}

function deleteSession(url: string) {
  fetch(url, { method: 'DELETE', keepalive: true }).catch(() => {})
}

export class WhepClient {
  readonly stream = new MediaStream()
  private pc: RTCPeerConnection | null = null
  private sessionUrl: string | null = null
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private lostReported = false

  constructor(private readonly whepUrl: string, private readonly handlers: WhepHandlers = {}) {}

  get isClosed() {
    return this.closed
  }

  /**
   * Negotiates the session. Rejects when negotiation fails (e.g. 404 while the
   * publisher is not connected yet). Resolves silently if `close()` was called
   * in the meantime.
   */
  async start(): Promise<void> {
    if (this.pc || this.closed) throw new WhepError('WHEP client already started or closed')
    const conn = new RTCPeerConnection()
    this.pc = conn
    conn.addTransceiver('video', { direction: 'recvonly' })
    conn.addTransceiver('audio', { direction: 'recvonly' })

    conn.ontrack = (event) => {
      if (this.closed) return
      this.stream.addTrack(event.track)
      this.handlers.onTrack?.(this.stream)
    }

    conn.onconnectionstatechange = () => {
      if (this.closed) return
      const state = conn.connectionState
      if (state === 'connected') {
        this.clearDisconnectTimer()
        this.handlers.onConnected?.()
      } else if (state === 'disconnected') {
        // Transient network loss can recover on its own; give it a moment.
        if (!this.disconnectTimer) {
          this.disconnectTimer = setTimeout(() => {
            this.disconnectTimer = null
            if (!this.closed && conn.connectionState !== 'connected') this.reportLost()
          }, DISCONNECT_GRACE_MS)
        }
      } else if (state === 'failed' || state === 'closed') {
        this.reportLost()
      }
    }

    const offer = await conn.createOffer()
    await conn.setLocalDescription(offer)
    await waitForIceGathering(conn)
    if (this.closed) return

    const response = await fetch(this.whepUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/sdp' },
      body: conn.localDescription?.sdp ?? offer.sdp ?? '',
    })
    const location = response.ok ? response.headers.get('Location') : null
    const sessionUrl = location ? new URL(location, this.whepUrl).toString() : null
    if (this.closed) {
      // Closed while the request was in flight: release the server session.
      if (sessionUrl) deleteSession(sessionUrl)
      return
    }
    if (!response.ok) throw new WhepError(`WHEP request failed with ${response.status}`, response.status)
    this.sessionUrl = sessionUrl

    const answer = await response.text()
    if (this.closed) return
    await conn.setRemoteDescription({ type: 'answer', sdp: answer })
  }

  /** Releases the server session and the peer connection. Idempotent. */
  close() {
    if (this.closed) return
    this.closed = true
    this.clearDisconnectTimer()
    if (this.sessionUrl) {
      deleteSession(this.sessionUrl)
      this.sessionUrl = null
    }
    if (this.pc) {
      this.pc.ontrack = null
      this.pc.onconnectionstatechange = null
      this.pc.close()
      this.pc = null
    }
    for (const track of this.stream.getTracks()) {
      track.stop()
      this.stream.removeTrack(track)
    }
  }

  private reportLost() {
    if (this.lostReported || this.closed) return
    this.lostReported = true
    this.handlers.onLost?.()
  }

  private clearDisconnectTimer() {
    if (this.disconnectTimer) {
      clearTimeout(this.disconnectTimer)
      this.disconnectTimer = null
    }
  }
}
