import { randomUUID } from "node:crypto";
import * as fs from "node:fs";

const delays = [20, 40, 80, 120, 160, 200, 240];
const transient = new Set(["EPERM", "EACCES", "EBUSY"]);
type FileOperations = Pick<typeof fs,
  "openSync" | "writeFileSync" | "fsyncSync" | "closeSync" | "renameSync" | "unlinkSync">;
const pause = (milliseconds: number) =>
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);

// Keep the old file intact until a fully written sibling can replace it.
// Windows scanners/sync clients can briefly deny replacement. Retry only those
// sharing/permission failures, for at most 860ms; never delete the destination.
export function atomicReplace(
  file: string,
  bytes: Uint8Array,
  operations: FileOperations = fs,
  wait: (milliseconds: number) => unknown = pause,
) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  let descriptor: number | undefined;
  let created = false;
  let replaced = false;
  try {
    descriptor = operations.openSync(temporary, "wx", 0o600);
    created = true;
    operations.writeFileSync(descriptor, bytes);
    operations.fsyncSync(descriptor);
    operations.closeSync(descriptor);
    descriptor = undefined;
    for (let attempt = 0; ; attempt++) {
      try {
        operations.renameSync(temporary, file);
        replaced = true;
        return;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (!code || !transient.has(code) || attempt >= delays.length) throw error;
        wait(delays[attempt]);
      }
    }
  } finally {
    try {
      if (descriptor !== undefined) operations.closeSync(descriptor);
    } finally {
      if (created && !replaced) {
        try { operations.unlinkSync(temporary); }
        catch { /* A failed cleanup never removes/replaces the user's original file. */ }
      }
    }
  }
}
