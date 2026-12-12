import { Hono } from "hono";
import type { Env } from "./env";

export function createApi(): Hono<{ Bindings: Env }> {
  const app = new Hono<{ Bindings: Env }>();
  app.get("/api/health", (c) => c.json({ ok: true }));
  app.notFound((c) => c.json({ error: { code: "not_found" } }, 404));
  return app;
}
