import { loadEnv } from './config/env.js';
import { createSupabaseClients } from './config/supabase.js';
import { SupabaseAuthRepository } from './services/authService.js';
import { SupabasePlatformRepository } from './services/platformService.js';
import { SupabaseMandalRepository } from './services/mandalService.js';
import { SupabaseKaryakarRepository } from './services/karyakarService.js';
import { createApp } from './app.js';

const env = loadEnv();
const supabase = createSupabaseClients(env);
const authRepo = supabase ? new SupabaseAuthRepository(supabase.admin) : undefined;
const platformRepo = supabase ? new SupabasePlatformRepository(supabase.admin) : undefined;
const mandalRepo = supabase ? new SupabaseMandalRepository(supabase.admin) : undefined;
const karyakarRepo = supabase ? new SupabaseKaryakarRepository(supabase.admin) : undefined;

const app = createApp({
  corsOrigin: env.CORS_ORIGIN,
  authRepo,
  platformRepo,
  mandalRepo,
  karyakarRepo,
});

if (!process.env.VERCEL) {
  app.listen(env.PORT, () => {
    console.log(`BAPS Sabha API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

export default app;
