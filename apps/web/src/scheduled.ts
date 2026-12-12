import { exportDatabaseToR2, type BackupEnv } from "@sbi/core/backup";

type Controller = Pick<ScheduledController, "scheduledTime">;

/**
 * Cron entry: export D1 to the BACKUPS bucket. The work is handed to `ctx.waitUntil`, and a
 * failure is logged (error name only, never the message or env) instead of thrown, so one bad
 * run cannot take the Worker's other handlers down. The next weekly run tries again.
 */
export function runScheduledBackup(
  controller: Controller,
  env: BackupEnv,
  ctx: Pick<ExecutionContext, "waitUntil">,
  exportFn: typeof exportDatabaseToR2 = exportDatabaseToR2,
): void {
  ctx.waitUntil(
    exportFn(env, new Date(controller.scheduledTime)).then(
      ({ key, tables }) => console.log(`D1 backup written: ${key} (${tables} tables)`),
      (err: unknown) => console.error("D1 backup failed:", err instanceof Error ? err.name : "unknown error"),
    ),
  );
}
