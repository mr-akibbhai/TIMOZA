// Deploy only in the dedicated TIMOZA project. Invoke once/minute with a secret bearer.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
// @deno-types="npm:@types/web-push@3.6.4"
import webpush from "npm:web-push@3.6.7";
import { timingSafeEqual } from "node:crypto";
const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw Error(`Missing ${name}`);
  return value;
};
function validEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443") &&
      (/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/.test(
        url.hostname,
      ) ||
        url.hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}
Deno.serve(async (req) => {
  const auth = req.headers.get("authorization") ?? "";
  const expected = "Bearer " + required("SCHEDULER_SECRET");
  const actualBytes = new TextEncoder().encode(auth),
    expectedBytes = new TextEncoder().encode(expected);
  if (
    actualBytes.length !== expectedBytes.length ||
    !timingSafeEqual(actualBytes, expectedBytes)
  )
    return new Response("Unauthorized", { status: 401 });
  try {
    const client = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
    );
    webpush.setVapidDetails(
      required("VAPID_SUBJECT"),
      required("VAPID_PUBLIC_KEY"),
      required("VAPID_PRIVATE_KEY"),
    );
    const { data, error } = await client.rpc("claim_due_push");
    if (error) throw error;
    let sent = 0;
    for (const row of data) {
      try {
        if (!validEndpoint(row.subscription.endpoint)) {
          await client
            .from("push_subscriptions")
            .delete()
            .eq("id", row.subscription_id);
          continue;
        }
        await webpush.sendNotification(
          row.subscription,
          JSON.stringify({
            title:
              row.kind === "overdue"
                ? "TIMOZA · Deadline passed"
                : "TIMOZA · Coming up",
            body: row.title,
            tag: row.reminder_id + ":" + row.delivery_key,
          }),
        );
        const { error: ackError } = await client.rpc("ack_push_delivery", {
          p_reminder_id: row.reminder_id,
          p_subscription_id: row.subscription_id,
          p_delivery_key: row.delivery_key,
          p_version: row.reminder_version,
        });
        if (ackError) throw ackError;
        sent++;
      } catch (e) {
        if ([404, 410].includes((e as { statusCode: number }).statusCode))
          await client
            .from("push_subscriptions")
            .delete()
            .eq("id", row.subscription_id);
      }
    }
    return Response.json({ claimed: data.length, sent });
  } catch (e) {
    console.error(
      "Push delivery failed",
      e instanceof Error ? e.message : String(e),
    );
    return new Response("Delivery failed", { status: 500 });
  }
});
