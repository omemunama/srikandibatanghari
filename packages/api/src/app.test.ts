import { describe, expect, it } from "vitest";
import { createApi } from "./app";

describe("createApi", () => {
  it("GET /api/health returns 200 and {ok:true}", async () => {
    const res = await createApi().request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
