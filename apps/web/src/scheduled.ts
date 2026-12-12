import { exportDatabaseToR2, type BackupEnv } from "@sbi/core/backup";

type Controller = Pick<ScheduledController, "scheduledTime">;

/**
 * Cron entry: export D1 to the BACKUPS bucket inside `ctx.waitUntil`. A failure is logged (error
 * name and message: D1/R2 errors describe the failed operation and carry no secrets or env values,
 * and the message is what makes a failed backup diagnosable) and then rethrown, so the cron
 * invocation is recorded as FAILED instead of a silent success. The next weekly run tries again.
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
      (err: unknown) => {
        if (err instanceof Error) console.error("D1 backup failed:", err.name, err.message);
        else console.error("D1 backup failed:", "unknown error");
        throw err;
      },
    ),
  );
}
