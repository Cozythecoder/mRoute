import {
  getVoiceAuthState,
  isVoiceEnabled,
  startVoiceSession,
  type VoiceMode,
} from './_backend'

export default defineEventHandler(async (event) => {
  if (!isVoiceEnabled()) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Voice mode is currently disabled',
    })
  }

  const body = await readBody<{
    mode?: VoiceMode
    vadEnabled?: boolean
    language?: string
  }>(event)

  const auth = await getVoiceAuthState(event)
  if (!auth.userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required for voice mode',
    })
  }

  if (!auth.hasOAuth) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Anthropic OAuth is required for voice mode',
    })
  }

  const session = await startVoiceSession({
    userId: auth.userId,
    mode: body?.mode,
    vadEnabled: body?.vadEnabled,
    language: body?.language,
  })

  return {
    success: true,
    sessionId: session.id,
    status: session.status,
    mode: session.mode,
    startTime: session.startTime,
    vadEnabled: session.vadEnabled,
    language: session.language,
  }
})
