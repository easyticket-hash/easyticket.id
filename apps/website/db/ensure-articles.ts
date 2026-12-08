import { env } from "cloudflare:workers";
import { legacyArticles } from "../lib/legacy-articles";

let ready: Promise<void> | undefined;

/** The Site's D1 binding may predate the blog feature. Create the fixed schema lazily once. */
export function ensureArticlesTable() {
  if (!ready) {
    const database = env.DB;
    if (!database) return Promise.reject(new Error("Cloudflare D1 binding `DB` is unavailable."));
    ready = database.prepare(`CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Panduan Wisata',
      keywords TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT 'Jelajahi tiket di EasyTicket',
      cta_url TEXT NOT NULL DEFAULT '/explore/',
      published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      published_at TEXT
    )`).run().then(async () => {
      // The old public site had no CMS export endpoint. Seed its 24 published
      // editorial posts once into the new Blog table so the existing CMS can
      // manage them after import. Existing editorial content is never replaced.
      const count = await database.prepare("SELECT COUNT(*) AS total FROM articles").first<{ total: number }>();
      if (!count?.total) {
        const inserts = legacyArticles.map((article) => database.prepare(`
          INSERT OR IGNORE INTO articles
          (slug, title, excerpt, body, category, keywords, cover_image, meta_description, cta_label, cta_url, published, published_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `).bind(
          article.slug,
          article.title,
          article.excerpt,
          article.body,
          article.category,
          article.keywords,
          article.coverImage,
          article.excerpt,
          "Jelajahi destinasi di EasyTicket",
          "/explore/",
          article.publishedAt,
        ));
        await database.batch(inserts);
      }

      // Replace the placeholder covers from the initial import with the
      // original article assets from the legacy EasyTicket website once.
      // A migration marker keeps later edits made through the CMS intact.
      await database.prepare(`CREATE TABLE IF NOT EXISTS article_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`).run();
      const coverMigration = "legacy-article-original-covers-2026-10";
      const applied = await database.prepare("SELECT id FROM article_migrations WHERE id = ?")
        .bind(coverMigration).first<{ id: string }>();
      if (!applied) {
        const updates = legacyArticles.map((article) => database.prepare(
          "UPDATE articles SET cover_image = ?, updated_at = CURRENT_TIMESTAMP WHERE slug = ?",
        ).bind(article.coverImage, article.slug));
        updates.push(database.prepare("INSERT OR IGNORE INTO article_migrations (id) VALUES (?)").bind(coverMigration));
        await database.batch(updates);
      }
    }).catch((error) => { ready = undefined; throw error; });
  }
  return ready;
}
