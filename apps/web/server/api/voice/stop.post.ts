import { getVoiceAuthState, stopVoiceSession } from './_backend'

export default defineEventHandler(async (event) => {
  const auth = await getVoiceAuthState(event)
  if (!auth.userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required for voice mode',
    })
  }

  try {
    const { session, transcript } = await stopVoiceSession(auth.userId)

    return {
      success: true,
      sessionId: session.id,
      status: session.status,
      startTime: session.startTime,
      endTime: session.endTime,
      duration: session.startTime && session.endTime
        ? new Date(session.endTime).getTime() - new Date(session.startTime).getTime()
        : 0,
      transcript,
      interimCount: session.transcripts.filter(item => !item.isFinal).length,
      finalCount: session.transcripts.filter(item => item.isFinal).length,
    }
  } catch (error) {
    throw createError({
      statusCode: 404,
      statusMessage: error instanceof Error ? error.message : 'No active voice session',
    })
  }
})
