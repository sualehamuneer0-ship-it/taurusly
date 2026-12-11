// Public (browser-safe) settings. The anon key is designed to be public; Row Level Security protects the data.
// Replace with your project's values (Supabase dashboard → Project Settings → API).
window.TAURUSLY_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-KEY",
  WHATSAPP: "923497152899",
};
// The chat widget posts to this URL when it is set (falls back to built-in answers if the call fails).
if (!/YOUR-PROJECT-REF/.test(window.TAURUSLY_CONFIG.SUPABASE_URL)) {
  window.LUNA_ENDPOINT = window.TAURUSLY_CONFIG.SUPABASE_URL + "/functions/v1/chat";
}
