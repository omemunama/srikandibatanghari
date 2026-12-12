/// <reference types="astro/client" />

declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    /** Public site origin, e.g. https://srikandibatanghari.co.id. Required outside dev. */
    APP_ORIGIN?: string;
  }
}
