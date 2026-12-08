declare namespace Cloudflare {
  interface Env {
    UAT_MODE?: string;
    UAT_EXPECTED_ORIGIN?: string;
    UAT_SESSION_KEY?: string;
    UAT_MANAGER_PASSWORD?: string;
    UAT_BD_PASSWORD?: string;
    UAT_ADMIN_PASSWORD?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ADMIN_USER_ID?: string;
    ADMIN_EMAIL?: string;
    ADDITIONAL_ADMIN_EMAIL?: string;
  }
}
