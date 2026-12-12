import { describe, expect, it } from "vitest";
import { createApi } from "./app";

describe("createApi", () => {
  it("GET /api/health returns 200 and {ok:true}", async () => {
    const res = await createApi().request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("unknown path returns JSON 404", async () => {
    const res = await createApi().request("/api/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ error: { code: "not_found" } });
  });
});
