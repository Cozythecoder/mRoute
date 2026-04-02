import { randomUUID } from 'node:crypto'

export type VoiceMode = 'push-to-talk' | 'continuous'
export type VoiceStatus = 'idle' | 'recording' | 'processing' | 'error'

export interface VoiceTranscript {
  text: string
  isFinal: boolean
  timestamp: string
  confidence?: number
}

export interface VoiceSession {
  id: string
  status: VoiceStatus
  mode: VoiceMode
  vadEnabled: boolean
  language?: string
  startTime?: string
  endTime?: string
  transcripts: VoiceTranscript[]
  error?: string
}

export interface VoiceEvent {
  type: 'connected' | 'status' | 'transcript'
  timestamp: string
  sessionId?: string
  data?: unknown
}

const voiceState: {
  session: VoiceSession | null
  listeners: Set<(event: VoiceEvent) => void>
} = {
  session: null,
  listeners: new Set(),
}

export function isVoiceEnabled() {
  return process.env.MROUTE_VOICE_KILLSWITCH !== 'true'
}

export function getVoiceSession() {
  return voiceState.session
}

function emitVoiceEvent(event: Omit<VoiceEvent, 'timestamp'>) {
  const payload: VoiceEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  }

  for (const listener of voiceState.listeners) {
    listener(payload)
  }
}

export function startVoiceSession(options: {
  mode?: VoiceMode
  vadEnabled?: boolean
  language?: string
}) {
  const session: VoiceSession = {
    id: randomUUID(),
    status: 'recording',
    mode: options.mode || 'push-to-talk',
    vadEnabled: options.vadEnabled !== false,
    language: options.language,
    startTime: new Date().toISOString(),
    transcripts: [],
  }

  voiceState.session = session
  emitVoiceEvent({
    type: 'status',
    sessionId: session.id,
    data: {
      status: session.status,
      mode: session.mode,
    },
  })

  return session
}

export function appendVoiceTranscript(payload: {
  text: string
  isFinal: boolean
  confidence?: number
}) {
  if (!voiceState.session) {
    throw new Error('No active voice session')
  }

  const transcript: VoiceTranscript = {
    text: payload.text,
    isFinal: payload.isFinal,
    confidence: payload.confidence,
    timestamp: new Date().toISOString(),
  }

  voiceState.session.transcripts.push(transcript)
  emitVoiceEvent({
    type: 'transcript',
    sessionId: voiceState.session.id,
    data: transcript,
  })

  return transcript
}

export function stopVoiceSession() {
  if (!voiceState.session) {
    throw new Error('No active voice session')
  }

  voiceState.session.status = 'idle'
  voiceState.session.endTime = new Date().toISOString()

  emitVoiceEvent({
    type: 'status',
    sessionId: voiceState.session.id,
    data: {
      status: voiceState.session.status,
    },
  })

  const finalTranscript = voiceState.session.transcripts
    .filter(transcript => transcript.isFinal)
    .map(transcript => transcript.text)
    .join(' ')

  return {
    session: voiceState.session,
    transcript: finalTranscript,
  }
}

export function subscribeVoiceEvents(listener: (event: VoiceEvent) => void) {
  voiceState.listeners.add(listener)
  return () => {
    voiceState.listeners.delete(listener)
  }
}
