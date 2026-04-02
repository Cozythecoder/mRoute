import { getActiveVoiceSession, getVoiceAuthState, isVoiceEnabled } from './_backend'

export default defineEventHandler(async (event) => {
  const voiceEnabled = isVoiceEnabled()
  const auth = await getVoiceAuthState(event)
  const session = auth.userId ? await getActiveVoiceSession(auth.userId) : null
  const enabled = voiceEnabled && auth.hasOAuth
  const message = !voiceEnabled
    ? 'Voice mode is disabled by server kill switch'
    : auth.hasOAuth
      ? 'Voice mode ready'
      : 'Anthropic OAuth is required for voice mode'

  return {
    enabled,
    hasOAuth: auth.hasOAuth,
    killSwitchActive: !voiceEnabled,
    message,
    session: session
      ? {
          id: session.id,
          status: session.status,
          mode: session.mode,
          vadEnabled: session.vadEnabled,
          language: session.language,
        }
      : null,
  }
})
