export type Env = {
  DB: D1Database;
  MEDIA: R2Bucket;
  BACKUPS: R2Bucket;
  ASSETS: Fetcher;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  ADMIN_EMAILS: string;
  APP_ORIGIN: string;
  MEDIA_BASE_URL: string;
  PRE_RELEASE_NO_INDEX?: string;
};
