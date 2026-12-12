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

  it("logs a failure without its message and does not reject", async () => {
    const exportFn = vi.fn(async () => {
      throw new Error("token=SECRET-VALUE");
    });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(Promise.all(run(exportFn))).resolves.toBeDefined();
    expect(JSON.stringify(err.mock.calls)).not.toContain("SECRET-VALUE");
    expect(err).toHaveBeenCalledOnce();
    err.mockRestore();
  });
});
