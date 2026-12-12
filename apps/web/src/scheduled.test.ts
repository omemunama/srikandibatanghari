import { describe, expect, it, vi } from "vitest";
import type { BackupEnv } from "@sbi/core/backup";
import { runScheduledBackup } from "./scheduled";

const env = {} as BackupEnv;

function run(exportFn: Parameters<typeof runScheduledBackup>[3]) {
  const waited: Promise<unknown>[] = [];
  runScheduledBackup({ scheduledTime: Date.parse("2026-12-14T19:00:00Z") }, env, { waitUntil: (p) => void waited.push(p) }, exportFn);
  return waited;
}

describe("runScheduledBackup", () => {
  it("exports with the scheduled time inside waitUntil", async () => {
    const exportFn = vi.fn(async () => ({ key: "backups/2026-12-14.json", tables: 16 }));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const waited = run(exportFn);
    expect(waited).toHaveLength(1);
    await Promise.all(waited);
    expect(exportFn).toHaveBeenCalledWith(env, new Date("2026-12-14T19:00:00Z"));
    log.mockRestore();
  });

  it("logs the error name and message, then rejects so the cron run is recorded as failed", async () => {
    const failure = new TypeError("D1_ERROR: no such table: audit_log");
    const exportFn = vi.fn(async () => {
      throw failure;
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const waited = run(exportFn);
    expect(waited).toHaveLength(1);
    // Rethrown (same error), not swallowed: ctx.waitUntil sees the rejection.
    await expect(waited[0]).rejects.toBe(failure);
    expect(err).toHaveBeenCalledOnce();
    expect(err.mock.calls[0]).toEqual(["D1 backup failed:", "TypeError", "D1_ERROR: no such table: audit_log"]);
    err.mockRestore();
  });

  it("logs a placeholder for a non-Error rejection and still rejects", async () => {
    const exportFn = vi.fn(async () => {
      throw "boom";
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(run(exportFn)[0]).rejects.toBe("boom");
    expect(err.mock.calls[0]).toEqual(["D1 backup failed:", "unknown error"]);
    err.mockRestore();
  });
});
