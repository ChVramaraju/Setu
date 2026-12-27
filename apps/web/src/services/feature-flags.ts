/**
 * Capability flags controlling frontend exposure of provider-dependent features.
 * Credentials are never read into client bundles; only safe public booleans or
 * explicit server-reported flags may enable live channels.
 */
export interface SetuFeatureFlags {
  liveBackendEnabled: boolean;
  emailInvitesEnabled: boolean;
  sarvamProxyAvailable: boolean;
  whatsappNotificationsEnabled: false;
  voiceCallingEnabled: false;
  locationRemindersEnabled: false;
  voiceCloningEnabled: false;
  emergencyDispatchEnabled: false;
}

export function getPublicFeatureFlags(): SetuFeatureFlags {
  const hasPublicBackendUrl = Boolean(process.env.NEXT_PUBLIC_API_BASE_URL?.trim());
  return {
    liveBackendEnabled: hasPublicBackendUrl && process.env.NEXT_PUBLIC_ENABLE_LIVE_API === "true",
    emailInvitesEnabled: false,
    sarvamProxyAvailable: true, // Server routes check SARVAM_API_KEY safely and report configured:false when unset
    whatsappNotificationsEnabled: false,
    voiceCallingEnabled: false,
    locationRemindersEnabled: false,
    voiceCloningEnabled: false,
    emergencyDispatchEnabled: false,
  };
}
