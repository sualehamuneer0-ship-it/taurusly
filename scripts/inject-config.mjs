// Vercel/CI build step: writes public/config.js from environment variables (if provided).
import { readFileSync, writeFileSync } from "node:fs";
const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.log("SUPABASE_URL / SUPABASE_ANON_KEY not set: keeping public/config.js as committed.");
  process.exit(0);
}
let js = readFileSync("public/config.js", "utf8");
js = js.replace(/SUPABASE_URL: "[^"]*"/, `SUPABASE_URL: ${JSON.stringify(SUPABASE_URL)}`)
       .replace(/SUPABASE_ANON_KEY: "[^"]*"/, `SUPABASE_ANON_KEY: ${JSON.stringify(SUPABASE_ANON_KEY)}`);
writeFileSync("public/config.js", js);
console.log("public/config.js updated from environment.");
