import { type SupabaseClient } from "@supabase/supabase-js";

export async function findConversation(
  supabase: SupabaseClient,
  a: string,
  b: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("conversations")
    .select("id")
    .or(`and(client_id.eq.${a},artist_id.eq.${b}),and(client_id.eq.${b},artist_id.eq.${a})`)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export async function openConversation(
  supabase: SupabaseClient,
  userId: string,
  artistId: string,
): Promise<string> {
  const existing = await findConversation(supabase, userId, artistId);
  if (existing) return existing;

  const { data, error: insertError } = await supabase
    .from("conversations")
    .insert({ artist_id: artistId })
    .select("id")
    .single();
  if (insertError) throw insertError;
  return data.id;
}

export function isUnread(
  last: { id: number; sender_id: string } | null | undefined,
  lastReadId: number,
  userId: string,
) {
  return !!last && last.sender_id !== userId && last.id > lastReadId;
}

export async function navCounts(supabase: SupabaseClient, userId: string) {
  const [threads, requests, orders] = await Promise.all([
    supabase
      .from("conversations")
      .select("messages(id, sender_id), conversation_reads(last_read_id)")
      .eq("conversation_reads.user_id", userId)
      .order("id", { referencedTable: "messages", ascending: false })
      .limit(1, { referencedTable: "messages" }),
    supabase
      .from("requests")
      .select("id", { count: "exact", head: true })
      .or(`and(artist_id.eq.${userId},status.eq.pending),and(client_id.eq.${userId},status.eq.delivered)`),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("artist_id", userId)
      .eq("status", "pending"),
  ]);
  const unread = (threads.data ?? []).filter((c) =>
    isUnread(
      (c.messages as { id: number; sender_id: string }[])[0],
      (c.conversation_reads as { last_read_id: number }[])[0]?.last_read_id ?? 0,
      userId,
    ),
  ).length;
  return { unread, requests: requests.count ?? 0, orders: orders.count ?? 0 };
}
