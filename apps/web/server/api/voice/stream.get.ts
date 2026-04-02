import { getVoiceAuthState, subscribeVoiceEvents } from './_backend'

export default defineEventHandler(async (event) => {
  const auth = await getVoiceAuthState(event)
  if (!auth.userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication required for voice mode',
    })
  }

  setHeader(event, 'Content-Type', 'text/event-stream')
  setHeader(event, 'Cache-Control', 'no-cache')
  setHeader(event, 'Connection', 'keep-alive')

  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | null = null
  let heartbeat: ReturnType<typeof setInterval> | null = null

  const stream = new ReadableStream({
    start(controller) {
      const writeEvent = (payload: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
      }

      writeEvent({
        type: 'connected',
        timestamp: new Date().toISOString(),
      })

      unsubscribe = subscribeVoiceEvents(auth.userId!, (payload) => {
        writeEvent(payload)
      })

      heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': heartbeat\n\n'))
      }, 15000)

      event.node.req.on('close', () => {
        if (heartbeat) clearInterval(heartbeat)
        unsubscribe?.()
        controller.close()
      })
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat)
      unsubscribe?.()
    },
  })

  return sendStream(event, stream)
})
