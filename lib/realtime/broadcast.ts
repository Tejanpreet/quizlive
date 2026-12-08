import type { SupabaseClient } from "@supabase/supabase-js";
import { sessionChannel, type GameBroadcast } from "@/lib/game";

// Sends one game message to everyone listening on the session's channel.
// Returns false if it could not be delivered. The caller has already saved the
// new state in the database, so a failed broadcast is not fatal: players read
// the current state from the database when they connect or reconnect.
export const broadcastToSession = async(
  admin: SupabaseClient,
  sessionId: string,
  message: GameBroadcast,
): Promise<boolean> => {
  const channel = admin.channel(sessionChannel(sessionId));
  try {
    // httpSend posts over plain HTTP, so the server never needs to open and
    // keep a WebSocket (serverless functions cannot hold one open).
    const result = await channel.httpSend(message.event, message.payload);
    if (!result.success) {
      console.error(`Broadcast "${message.event}" failed:`, result.status, result.error);
    }
    return result.success;
  } catch (error) {
    console.error(`Broadcast "${message.event}" threw:`, error);
    return false;
  } finally {
    await admin.removeChannel(channel);
  }
}