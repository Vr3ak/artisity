import { createBrowserClient } from "@supabase/ssr";

const realtimeKey = process.env.NEXT_PUBLIC_SUPABASE_REALTIME_KEY;

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    realtimeKey ? { realtime: { params: { apikey: realtimeKey } } } : undefined,
  );
}
