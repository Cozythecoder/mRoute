import { randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { H3Event } from 'h3'
import { authManager, getAuthFromEvent } from '../../utils/auth/index'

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
  userId: string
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

declare global {
  var __mrouteVoiceListeners:
    | Map<string, Set<(event: VoiceEvent) => void>>
    | undefined
}

const VOICE_ROOT = join(homedir(), '.mroute', 'data', 'voice')
const VOICE_SESSIONS_DIR = join(VOICE_ROOT, 'sessions')
const VOICE_ACTIVE_DIR = join(VOICE_ROOT, 'active')

function getListenerMap(): Map<string, Set<(event: VoiceEvent) => void>> {
  if (!globalThis.__mrouteVoiceListeners) {
    globalThis.__mrouteVoiceListeners = new Map()
  }

  return globalThis.__mrouteVoiceListeners
}

function sanitizeKey(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_')
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function ensureVoiceDirs(): Promise<void> {
  await Promise.all([
    mkdir(VOICE_ROOT, { recursive: true }),
    mkdir(VOICE_SESSIONS_DIR, { recursive: true }),
    mkdir(VOICE_ACTIVE_DIR, { recursive: true }),
  ])
}

async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

async function writeJson(filePath: string, payload: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${randomUUID()}.tmp`
  await writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  await rename(tempPath, filePath)
}

function sessionPath(sessionId: string): string {
  return join(VOICE_SESSIONS_DIR, `${sanitizeKey(sessionId)}.json`)
}

function activePath(userId: string): string {
  return join(VOICE_ACTIVE_DIR, `${sanitizeKey(userId)}.json`)
}

function emitVoiceEvent(userId: string, event: Omit<VoiceEvent, 'timestamp'>): void {
  const listeners = getListenerMap().get(userId)
  if (!listeners || listeners.size === 0) {
    return
  }

  const payload: VoiceEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  }

  for (const listener of listeners) {
    listener(payload)
  }
}

async function saveSession(session: VoiceSession): Promise<void> {
  await writeJson(sessionPath(session.id), session)
}

async function loadSession(sessionId: string): Promise<VoiceSession | null> {
  const filePath = sessionPath(sessionId)
  if (!(await exists(filePath))) {
    return null
  }

  return readJson<VoiceSession | null>(filePath, null)
}

async function setActiveSession(userId: string, sessionId: string): Promise<void> {
  await writeJson(activePath(userId), { sessionId })
}

async function clearActiveSession(userId: string): Promise<void> {
  await rm(activePath(userId), { force: true })
}

export function isVoiceEnabled(): boolean {
  return process.env.MROUTE_VOICE_KILLSWITCH !== 'true'
}

export async function getVoiceAuthState(event: H3Event): Promise<{
  userId?: string
  hasOAuth: boolean
}> {
  const auth = await getAuthFromEvent(event)
  if (!auth.user || !auth.token) {
    return { hasOAuth: false }
  }

  try {
    const accounts = await authManager.listAccounts(auth.token)
    const hasOAuth = accounts.some((account) =>
      account.provider === 'anthropic' && account.isActive,
    )

    return {
      userId: auth.user.id,
      hasOAuth,
    }
  } catch {
    return {
      userId: auth.user.id,
      hasOAuth: false,
    }
  }
}

export async function getActiveVoiceSession(userId: string): Promise<VoiceSession | null> {
  await ensureVoiceDirs()

  const pointerPath = activePath(userId)
  if (!(await exists(pointerPath))) {
    return null
  }

  const pointer = await readJson<{ sessionId?: string }>(pointerPath, {})
  if (!pointer.sessionId) {
    return null
  }

  const session = await loadSession(pointer.sessionId)
  if (!session) {
    await clearActiveSession(userId)
    return null
  }

  return session
}

export async function startVoiceSession(input: {
  userId: string
  mode?: VoiceMode
  vadEnabled?: boolean
  language?: string
}): Promise<VoiceSession> {
  await ensureVoiceDirs()

  const previous = await getActiveVoiceSession(input.userId)
  if (previous && previous.status === 'recording') {
    previous.status = 'idle'
    previous.endTime = new Date().toISOString()
    await saveSession(previous)
  }

  const session: VoiceSession = {
    id: randomUUID(),
    userId: input.userId,
    status: 'recording',
    mode: input.mode || 'push-to-talk',
    vadEnabled: input.vadEnabled !== false,
    language: input.language,
    startTime: new Date().toISOString(),
    transcripts: [],
  }

  await saveSession(session)
  await setActiveSession(input.userId, session.id)

  emitVoiceEvent(input.userId, {
    type: 'status',
    sessionId: session.id,
    data: {
      status: session.status,
      mode: session.mode,
      vadEnabled: session.vadEnabled,
      language: session.language,
    },
  })

  return session
}

export async function appendVoiceTranscript(input: {
  userId: string
  text: string
  isFinal: boolean
  confidence?: number
}): Promise<VoiceTranscript> {
  const session = await getActiveVoiceSession(input.userId)
  if (!session) {
    throw new Error('No active voice session')
  }

  const transcript: VoiceTranscript = {
    text: input.text,
    isFinal: input.isFinal,
    confidence: input.confidence,
    timestamp: new Date().toISOString(),
  }

  session.transcripts.push(transcript)
  await saveSession(session)

  emitVoiceEvent(input.userId, {
    type: 'transcript',
    sessionId: session.id,
    data: transcript,
  })

  return transcript
}

export async function stopVoiceSession(userId: string): Promise<{
  session: VoiceSession
  transcript: string
}> {
  const session = await getActiveVoiceSession(userId)
  if (!session) {
    throw new Error('No active voice session')
  }

  session.status = 'idle'
  session.endTime = new Date().toISOString()
  await saveSession(session)
  await clearActiveSession(userId)

  emitVoiceEvent(userId, {
    type: 'status',
    sessionId: session.id,
    data: {
      status: session.status,
      endTime: session.endTime,
    },
  })

  const transcript = session.transcripts
    .filter((entry) => entry.isFinal)
    .map((entry) => entry.text)
    .join(' ')

  return {
    session,
    transcript,
  }
}

export function subscribeVoiceEvents(
  userId: string,
  listener: (event: VoiceEvent) => void,
): () => void {
  const listeners = getListenerMap()
  if (!listeners.has(userId)) {
    listeners.set(userId, new Set())
  }

  listeners.get(userId)!.add(listener)

  return () => {
    const userListeners = listeners.get(userId)
    userListeners?.delete(listener)

    if (userListeners && userListeners.size === 0) {
      listeners.delete(userId)
    }
  }
}
