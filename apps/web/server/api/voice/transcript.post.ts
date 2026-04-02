import { appendVoiceTranscript, getVoiceAuthState } from './_backend'

export default defineEventHandler(async (event) => {
  const body = await readBody<{
    text?: string
    isFinal?: boolean
    confidence?: number
  }>(event)

  if (!body?.text?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Transcript text is required',
    })
  }

  const auth = await getVoiceAuthState(event)
  if (!auth.userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required for voice mode',
    })
  }

  try {
    const transcript = await appendVoiceTranscript({
      userId: auth.userId,
      text: body.text,
      isFinal: body.isFinal === true,
      confidence: body.confidence,
    })

    return {
      success: true,
      transcript,
    }
  } catch (error) {
    throw createError({
      statusCode: 404,
      statusMessage: error instanceof Error ? error.message : 'No active voice session',
    })
  }
})
