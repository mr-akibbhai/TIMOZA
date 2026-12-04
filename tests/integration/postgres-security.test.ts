import { beforeAll, afterAll, beforeEach, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import { v4 } from "uuid";
import { emptySnapshot, applyCommand } from "@timoza/core";
import type { Operation, TaskInput } from "@timoza/types";
const A = "71663ba0-b201-469f-8be1-8addb30bc32e",
  B = "9bab1919-28c0-4c81-8fe9-d148922b9abb";
const pg = new PGlite();
const input: TaskInput = {
  title: "Private task",
  description: "",
  categoryId: null,
  priority: "high",
  deadline: "2026-12-01T00:00:00Z",
  timezone: "Asia/Dhaka",
  labels: [],
  reminderMinutes: [],
};
const a = applyCommand(emptySnapshot(A), { type: "createTask", input });
const b = applyCommand(emptySnapshot(B), {
  type: "createTask",
  input: { ...input, title: "Other account" },
});
async function as(uid: string) {
  await pg.exec("reset role; set role authenticated");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
}
async function push(op: Operation) {
  const result = await pg.query<{
    result: { conflict: boolean; record: Record<string, unknown> };
  }>(
    "select public.apply_sync_operation($1::uuid,$2::text,$3::uuid,$4::integer,$5::jsonb) as result",
    [op.id, op.entity, op.recordId, op.baseVersion, JSON.stringify(op.record)],
  );
  return result.rows[0].result;
}
beforeAll(async () => {
  await pg.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz default now());create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon,service_role;grant execute on function auth.uid() to public;",
  );
  await pg.query("insert into auth.users(id) values ($1),($2)", [A, B]);
  for (const migration of (await readdir("supabase/migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort())
    await pg.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
  await as(A);
  for (const op of a.operations) await push(op);
  await as(B);
  for (const op of b.operations) await push(op);
}, 30000);
beforeEach(async () => {
  await as(A);
});
afterAll(async () => {
  await pg.close();
});
describe("actual PostgreSQL migration and authorization", () => {
  it("persists custom note colors and both syllabus formats through the existing RPC", async () => {
    await pg.exec("begin");
    try {
      let state = applyCommand(a, {type: "workspace", name: "Notes", customColor: "#2c0d47"});
      const workspaceId = state.data.workspaces[0].id;
      const item = {id: v4(), text: "Functions", done: false};
      state = applyCommand(state, {type: "createTask", workspaceId, input: {
        ...input, shortDescription: "Learn Python", description: "An existing syllabus\nAnother line", syllabusMode: "topics", checklist: [item],
      }});
      const task = state.data.tasks.at(-1)!;
      state = applyCommand(state, {type: "checkItem", taskId: task.id, itemId: item.id, done: true});
      for (const op of state.operations) expect((await push(op)).conflict).toBe(false);
      const rows = await pg.query<{payload: Record<string, unknown>}>("select payload from tasks where id=$1", [task.id]);
      expect(rows.rows[0].payload).toMatchObject({status: "open", shortDescription: "Learn Python",
        description: "An existing syllabus\nAnother line", syllabusMode: "topics", checklist: [{...item, done: true}]});
      const notes = await pg.query<{payload: Record<string, unknown>}>("select payload from workspaces where id=$1", [workspaceId]);
      expect(notes.rows[0].payload).toMatchObject({color: "mint", customColor: "#2c0d47"});
      await as(B);
      expect((await pg.query("select payload from workspaces where id=$1", [workspaceId])).rows).toHaveLength(0);
    } finally { await pg.exec("rollback"); }
  });
  it("accepts syllabus/restore documents through the unchanged protected RPC and preserves owner isolation", async () => {
    await pg.exec("begin");
    try {
      let state = applyCommand(a, { type: "workspace", name: "1.3 paper fixture" });
      const workspaceId = state.data.workspaces.at(-1)!.id;
      state = applyCommand(state, { type: "createTask", workspaceId, input });
      const task = state.data.tasks.at(-1)!;
      state = applyCommand(state, { type: "syllabus", id: task.id, text: "Syllabus\nMultiline preserved", expectedVersion: task.version });
      state = applyCommand(state, { type: "taskAction", id: task.id, action: "complete" });
      state = applyCommand(state, { type: "taskAction", id: task.id, action: "archive" });
      state = applyCommand(state, { type: "restoreTask", id: task.id });
      for (const op of state.operations) expect((await push(op)).conflict).toBe(false);
      const rows = await pg.query<{ payload: Record<string, unknown> }>("select payload from tasks where id=$1", [task.id]);
      expect(rows.rows[0].payload).toMatchObject({ id: task.id, description: "Syllabus\nMultiline preserved", deadline: task.deadline, status: "open", archived: false });
      expect((await pg.query<{ payload: { workspaceId: string } }>("select payload from task_cards where id=$1", [task.id])).rows[0].payload.workspaceId).toBe(workspaceId);
      await as(B); expect((await pg.query("select id from tasks where id=$1", [task.id])).rows).toHaveLength(0);
    } finally { await pg.exec("rollback"); }
  });
  it("accepts optional immutable history snapshots using the existing JSONB schema", async () => {
    await pg.exec("begin");
    try {
    let state = applyCommand(emptySnapshot(A), { type: "workspace", name: "History context fixture" });
    const workspaceId = state.data.workspaces[0].id;
    state = applyCommand(state, { type: "createTask", workspaceId, input: { ...input, description: "Original retained description" } });
    for (const op of state.operations) await push(op);
    const op = state.operations.find((o) => o.entity === "task_events")!;
    const row = await pg.query<{ payload: { context: { workspaceId: string; description: string } } }>("select payload from task_events where id=$1", [op.recordId]);
    expect(row.rows[0].payload.context).toMatchObject({ workspaceId, description: "Original retained description" });
    const changed = structuredClone(op); changed.id = v4(); changed.baseVersion = 1;
    expect((await push(changed)).conflict).toBe(true);
    expect((await pg.query("select count(*)::int as n from task_events where id=$1", [op.recordId])).rows[0]).toEqual({ n: 1 });
    } finally { await pg.exec("rollback"); }
  });
  it("isolates sticky workspaces, denies direct writes and rejects cross-owner assignments", async () => {
    let state = applyCommand(a, {
      type: "workspace",
      name: "Private research",
    });
    const workspaceId = state.data.workspaces[0].id;
    state = applyCommand(state, {
      type: "taskCard",
      taskId: a.data.tasks[0].id,
      workspaceId,
    });
    for (const op of state.operations) await push(op);
    expect(
      (await pg.query("select id from workspaces where id=$1", [workspaceId]))
        .rows,
    ).toHaveLength(1);
    await expect(
      pg.query(
        "insert into workspaces(id,user_id,version,payload) values($1,$2,1,'{}')",
        [v4(), A],
      ),
    ).rejects.toThrow();
    await as(B);
    expect(
      (await pg.query("select id from workspaces where id=$1", [workspaceId]))
        .rows,
    ).toHaveLength(0);
    const spoof = applyCommand(b, {
      type: "taskCard",
      taskId: b.data.tasks[0].id,
      layout: { width: 400 },
    }).operations.at(-1)!;
    (spoof.record as unknown as { workspaceId: string }).workspaceId =
      workspaceId;
    await expect(push(spoof)).rejects.toThrow();
  });
  it("validates sticky geometry and checklist payloads on the server", async () => {
    const state = applyCommand(emptySnapshot(A), {
      type: "workspace",
      name: "Valid name",
    });
    const workspaceOp = state.operations.at(-1)!;
    const malformed = structuredClone(workspaceOp);
    (
      malformed.record as unknown as { layout: { width: number } }
    ).layout.width = 1;
    await expect(push(malformed)).rejects.toThrow();
    const taskOp = structuredClone(
      a.operations.find((o) => o.entity === "tasks")!,
    );
    taskOp.id = v4();
    taskOp.baseVersion = 1;
    (taskOp.record as unknown as { checklist: unknown[] }).checklist = [
      { id: v4(), text: "", done: false },
    ];
    await expect(push(taskOp)).rejects.toThrow();
  });
  it("replays sticky layout receipts and returns concurrent workspace drafts", async () => {
    const state = applyCommand(emptySnapshot(A), {
      type: "workspace",
      name: "Concurrent workspace",
    });
    const initial = state.operations.at(-1)!;
    const first = await push(initial);
    expect(await push(initial)).toEqual(first);
    const updated = applyCommand(state, {
      type: "workspace",
      id: state.data.workspaces[0].id,
      name: "Cloud rename",
    }).operations.at(-1)!;
    await push(updated);
    const stale = structuredClone(updated);
    stale.id = v4();
    (stale.record as unknown as { name: string }).name = "Offline rename";
    const conflict = await push(stale);
    expect(conflict.conflict).toBe(true);
    expect(conflict.record.name).toBe("Cloud rename");
  });
  it("passes the same rollback-only security acceptance script used on the hosted project", async () => {
    await pg.exec("reset role");
    await pg.exec(await readFile("supabase/tests/live-security.sql", "utf8"));
  });
  it("covers every public foreign key with a leading-column index", async () => {
    await pg.exec("reset role");
    const result = await pg.query<{ conname: string }>(
      "select con.conname from pg_constraint con where con.contype='f' and con.connamespace='public'::regnamespace and not exists(select 1 from pg_index i where i.indrelid=con.conrelid and i.indisvalid and (i.indkey::smallint[])[0:array_length(con.conkey,1)-1] @> con.conkey)",
    );
    expect(result.rows).toEqual([]);
  });
  it("creates isolated profiles for existing and newly registered Auth users", async () => {
    expect((await pg.query("select id from profiles")).rows).toEqual([
      { id: A },
    ]);
    await pg.exec("reset role");
    const id = v4();
    await pg.query("insert into auth.users(id) values($1)", [id]);
    await as(id);
    expect((await pg.query("select id from profiles")).rows).toEqual([{ id }]);
  });
  it("denies cloud reads and synchronization until email is verified", async () => {
    await pg.exec("reset role");
    const id = v4();
    await pg.query(
      "insert into auth.users(id,email_confirmed_at) values($1,null)",
      [id],
    );
    await as(id);
    expect((await pg.query("select * from profiles")).rows).toHaveLength(0);
    await expect(push(emptySnapshot(id).operations[0])).rejects.toThrow(
      "Email verification required",
    );
  });
  it.each([
    [
      "missing title",
      (p: Record<string, unknown>) => {
        delete p.title;
      },
    ],
    [
      "null status",
      (p: Record<string, unknown>) => {
        p.status = null;
      },
    ],
    [
      "invalid labels",
      (p: Record<string, unknown>) => {
        p.labels = [42];
      },
    ],
    [
      "invalid reminder",
      (p: Record<string, unknown>) => {
        p.reminderMinutes = [-1];
      },
    ],
    [
      "missing completion time",
      (p: Record<string, unknown>) => {
        p.status = "completed";
      },
    ],
    [
      "wrong boolean type",
      (p: Record<string, unknown>) => {
        p.archived = "false";
      },
    ],
  ])("rejects malformed task payload: %s", async (_name, mutate) => {
    const op = applyCommand(emptySnapshot(A), {
      type: "createTask",
      input,
    }).operations.find((o) => o.entity === "tasks")!;
    const record = structuredClone(op.record) as unknown as Record<
      string,
      unknown
    >;
    mutate(record);
    await expect(
      push({ ...op, record: record as unknown as typeof op.record }),
    ).rejects.toThrow(/Invalid tasks document/);
  });
  it("enables RLS on every public application table", async () => {
    await pg.exec("reset role");
    const result = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'",
    );
    expect(result.rows).toHaveLength(16);
    expect(result.rows.every((r) => r.relrowsecurity)).toBe(true);
  });
  it("only selects the signed-in owner’s tasks", async () => {
    expect(
      (await pg.query<{ user_id: string }>("select user_id from tasks")).rows,
    ).toEqual([{ user_id: A }]);
    await as(B);
    expect(
      (await pg.query<{ user_id: string }>("select user_id from tasks")).rows,
    ).toEqual([{ user_id: B }]);
  });
  it("rejects anonymous reads", async () => {
    await pg.exec("reset role; set role anon");
    await expect(pg.query("select * from tasks")).rejects.toThrow(
      /permission denied/,
    );
  });
  it("rejects a forged userId inside a sync document", async () => {
    await expect(
      push({ ...b.operations.find((o) => o.entity === "tasks")!, id: v4() }),
    ).rejects.toThrow(/Ownership mismatch/);
  });
  it("prevents direct REST-style writes bypassing compare-and-swap", async () => {
    await expect(
      pg.query("update tasks set version=99 where user_id=$1", [A]),
    ).rejects.toThrow(/permission denied/);
    await expect(pg.query("delete from task_events")).rejects.toThrow(
      /permission denied/,
    );
  });
  it("rejects UUID collisions with another account instead of acknowledging an unsaved record", async () => {
    await as(B);
    const op = a.operations.find((o) => o.entity === "tasks")!;
    await expect(
      push({ ...op, id: v4(), record: { ...op.record, userId: B } }),
    ).rejects.toThrow(/Record unavailable/);
  });
  it("replays operation IDs idempotently without bumping versions", async () => {
    const op = a.operations.find((o) => o.entity === "tasks")!;
    const first = await push(op),
      second = await push(op);
    expect(first).toEqual(second);
    expect(second.record.version).toBe(1);
  });
  it("rejects operation-ID reuse with altered payload", async () => {
    const op = a.operations.find((o) => o.entity === "tasks")!;
    await expect(
      push({
        ...op,
        record: { ...op.record, title: "forged" } as typeof op.record,
      }),
    ).rejects.toThrow(/reused/);
  });
  it("returns a concurrent-edit conflict and leaves the cloud record intact", async () => {
    const op = a.operations.find((o) => o.entity === "tasks")!;
    const result = await push({
      ...op,
      id: v4(),
      record: { ...op.record, title: "Stale edit" } as typeof op.record,
    });
    expect(result.conflict).toBe(true);
    expect(result.record.title).toBe("Private task");
  });
  it("checks category ownership through a composite foreign key", async () => {
    const op = a.operations.find((o) => o.entity === "tasks")!;
    await expect(
      push({
        ...op,
        id: v4(),
        baseVersion: 1,
        record: {
          ...op.record,
          categoryId: b.data.categories[0].id,
          version: 2,
        } as typeof op.record,
      }),
    ).rejects.toThrow(/foreign key/);
  });
  it("preserves immutable task events", async () => {
    const op = a.operations.find((o) => o.entity === "task_events")!;
    const result = await push({
      ...op,
      id: v4(),
      baseVersion: 1,
      record: { ...op.record, detail: "rewrite past" } as typeof op.record,
    });
    expect(result.conflict).toBe(true);
    expect(result.record.detail).toBe("Task created");
  });
  it("restores custom categories and recurring tasks in foreign-key dependency order", async () => {
    let source = applyCommand(emptySnapshot(A), {
      type: "category",
      name: "Imported category",
      color: "#a5edcf",
    });
    source = applyCommand(source, {
      type: "createTask",
      input: { ...input, categoryId: source.data.categories.at(-1)!.id },
      recurrence: {
        frequency: "daily",
        interval: 1,
        start: input.deadline,
        end: input.deadline,
        timezone: "Asia/Dhaka",
        weekdays: [],
        monthDay: 1,
        exceptions: [],
      },
    });
    const restored = applyCommand(emptySnapshot(A), {
      type: "restore",
      data: source.data,
    });
    for (const op of restored.operations) await push(op);
    const result = await pg.query<{ id: string }>(
      "select id from tasks where id=$1",
      [source.data.tasks[0].id],
    );
    expect(result.rows).toHaveLength(1);
  });
  it("blocks client invocation of the server-only push scheduler", async () => {
    await expect(pg.query("select * from claim_due_push()")).rejects.toThrow(
      /permission denied/,
    );
  });
  it("claims push once and acknowledges delivery using a protected server function", async () => {
    // This scheduler fixture has its own owner, so other tests' deadlines cannot
    // become accidental notification candidates when the calendar advances.
    await pg.exec("begin; reset role");
    const owner = v4();
    try {
    await pg.query("insert into auth.users(id) values ($1)", [owner]);
    await as(owner);
    const next = applyCommand(
      applyCommand(emptySnapshot(owner), {
        type: "createTask",
        input: {
          ...input,
          title: "Due notification",
          deadline: "2020-01-01T00:00:00Z",
        },
      }),
      { type: "settings", patch: { notifications: true } },
    );
    for (const op of next.operations) await push(op);
    const endpoint = "https://fcm.googleapis.com/fcm/send/timoza-test";
    await pg.query(
      "insert into push_subscriptions(user_id,endpoint,subscription) values($1,$2,$3::jsonb)",
      [
        owner,
        endpoint,
        JSON.stringify({ endpoint, keys: { auth: "test", p256dh: "test" } }),
      ],
    );
    await pg.exec("reset role;set role service_role");
    const first = await pg.query<{
      reminder_id: string;
      subscription_id: string;
      delivery_key: string;
      reminder_version: number;
    }>("select * from claim_due_push()");
    expect(first.rows).toHaveLength(1);
    expect(
      (await pg.query("select * from claim_due_push()")).rows,
    ).toHaveLength(0);
    const row = first.rows[0];
    await pg.query("select ack_push_delivery($1::uuid,$2::uuid,$3,$4)", [
      row.reminder_id,
      row.subscription_id,
      row.delivery_key,
      row.reminder_version,
    ]);
    await as(owner);
    const reminder = await pg.query<{
      payload: { deliveredAt: string };
      version: number;
    }>("select payload,version from reminders where id=$1", [row.reminder_id]);
    expect(reminder.rows[0].payload.deliveredAt).toBeTruthy();
    expect(reminder.rows[0].version).toBe(row.reminder_version + 1);
    } finally { await pg.exec("rollback"); }
  });
});
