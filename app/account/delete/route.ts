import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";
import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ATTACHMENT_BUCKET } from "@/lib/chat";

async function listFiles(admin: SupabaseClient, bucket: string, prefix: string): Promise<string[]> {
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw error;
  const nested = await Promise.all(
    data.map((f) =>
      f.id ? [`${prefix}/${f.name}`] : listFiles(admin, bucket, `${prefix}/${f.name}`),
    ),
  );
  return nested.flat();
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) return new Response("Unauthorized", { status: 401 });

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data: conversations, error } = await supabase.from("conversations").select("id");
  if (error) return new Response(error.message, { status: 500 });
  const [images, shopFiles, attachments] = await Promise.all([
    listFiles(admin, "profile-images", uid),
    listFiles(admin, "shop-files", uid),
    Promise.all(conversations.map((c) => listFiles(admin, ATTACHMENT_BUCKET, c.id))),
  ]);

  const { error: deleteError } = await admin.auth.admin.deleteUser(uid);
  if (deleteError) return new Response(deleteError.message, { status: 500 });

  for (const [bucket, paths] of [
    ["profile-images", images],
    ["shop-files", shopFiles],
    [ATTACHMENT_BUCKET, attachments.flat()],
  ] as const) {
    if (paths.length === 0) continue;
    const { error } = await admin.storage.from(bucket).remove(paths);
    if (error) console.error(`account delete: ${bucket} cleanup failed for ${uid}`, error, paths);
  }

  await supabase.auth.signOut({ scope: "local" });
  return new Response(null, { status: 204 });
}
