/// <reference types="astro/client" />

declare namespace App {
  // Set by src/middleware.ts for every page; see src/lib/preview.ts.
  interface Locals {
    service: import("@sbi/core").PublicService;
    preview: boolean;
  }
}

declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    /** Public site origin, e.g. https://srikandibatanghari.co.id. Required outside dev. */
    APP_ORIGIN?: string;
    /** Comma-separated admin allowlist. Needed here only to verify the session behind ?preview=1. */
    ADMIN_EMAILS?: string;
  }
}
