import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertPublicClientKey } from "./public-config";
import {
  entities,
  documentSchemas,
  type Data,
  type Document,
  type Operation,
  type Repository,
} from "@timoza/types";
export interface CloudTransport {
  push(op: Operation): Promise<{ conflict: boolean; record: Document }>;
  pull(): Promise<Data>;
}
export class SupabaseTransport implements CloudTransport {
  constructor(readonly client: SupabaseClient) {}
  async push(op: Operation) {
    const { data, error } = await this.client.rpc("apply_sync_operation", {
      p_operation_id: op.id,
      p_entity: op.entity,
      p_record_id: op.recordId,
      p_base_version: op.baseVersion,
      p_payload: op.record,
    });
    if (error) throw error;
    if (!data?.record) throw Error("Invalid cloud response");
    return {
      conflict: !!data.conflict,
      record: documentSchemas[op.entity].parse(data.record) as Document,
    };
  }
  async pull() {
    const result = {} as Data;
    for (const entity of entities) {
      const rows: Document[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await this.client
          .from(entity)
          .select("payload")
          .order("id")
          .range(offset, offset + 499);
        if (error) throw error;
        rows.push(
          ...data.map(
            (r) => documentSchemas[entity].parse(r.payload) as Document,
          ),
        );
        if (data.length < 500) break;
      }
      (result[entity] as Document[]) = rows;
    }
    return result;
  }
}
export class SyncEngine {
  private running = false;
  private stopped = false;
  constructor(
    readonly repository: Repository,
    readonly transport: CloudTransport,
  ) {}
  stop() {
    this.stopped = true;
  }
  async sync() {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      let state = await this.repository.read();
      if (this.stopped) return;
      const blocked = new Set(
        state.conflicts.map((c) => `${c.entity}:${c.recordId}`),
      );
      for (const op of state.operations) {
        if (this.stopped) return;
        if (blocked.has(`${op.entity}:${op.recordId}`)) continue;
        try {
          const result = await this.transport.push(op);
          if (this.stopped) return;
          if (result.record.userId !== state.userId)
            throw Error("Cloud ownership check failed");
          if (result.conflict) {
            if (
              op.baseVersion === 0 &&
              op.record.version === 1 &&
              (op.entity === "categories" || op.entity === "user_settings")
            ) {
              await this.repository.execute({
                type: "syncAck",
                operationId: op.id,
                remote: result.record,
              });
            } else {
              await this.repository.execute({
                type: "conflict",
                operationId: op.id,
                remote: result.record,
              });
              blocked.add(`${op.entity}:${op.recordId}`);
            }
          } else
            await this.repository.execute({
              type: "syncAck",
              operationId: op.id,
              remote: result.record,
            });
        } catch (error) {
          if (this.stopped) return;
          await this.repository.execute({
            type: "syncError",
            operationId: op.id,
            error: error instanceof Error ? error.message : String(error),
          });
          throw error;
        }
      }
      if (this.stopped) return;
      const data = await this.transport.pull();
      if (this.stopped) return;
      await this.repository.execute({
        type: "pull",
        data,
      });
    } finally {
      this.running = false;
    }
  }
}
export function configuredClient(url?: string, key?: string) {
  url = url?.trim();
  key = key?.trim();
  if (key) assertPublicClientKey(key);
  return url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          // Client-only email/password app. Default Supabase emails must also
          // work when opened outside the requesting Electron/browser profile.
          // The SDK consumes/clears fragment tokens; no server receives them.
          flowType: "implicit",
        },
      })
    : null;
}
