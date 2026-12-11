// Project "taurusly" (ap-south-1). The anon key is public by design; Row Level Security protects the data.
window.TAURUSLY_CONFIG = {
  SUPABASE_URL: "https://kjzphekpdjnimoxzdosc.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtqenBoZWtwZGpuaW1veHpkb3NjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5OTM5MjAsImV4cCI6MjExMjU2OTkyMH0.lWUrgyvxhKg8yTIDbWaHOPX08ap4coVTOpHWh4Ol2Ys",
  WHATSAPP: "923497152899",
};
// The chat widget posts to this URL when it is set (falls back to built-in answers if the call fails).
if (!/YOUR-PROJECT-REF/.test(window.TAURUSLY_CONFIG.SUPABASE_URL)) {
  window.LUNA_ENDPOINT = window.TAURUSLY_CONFIG.SUPABASE_URL + "/functions/v1/chat";
}
