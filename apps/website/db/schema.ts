import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const promos = sqliteTable("promos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  location: text("location").notNull(),
  city: text("city").notNull(),
  category: text("category").notNull().default("Wisata"),
  description: text("description").notNull().default(""),
  imageUrl: text("image_url").notNull().default(""),
  oldPrice: integer("old_price").notNull().default(0),
  price: integer("price").notNull().default(0),
  discountLabel: text("discount_label").notNull().default("Promo"),
  active: integer("active").notNull().default(1),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const merchantApplications = sqliteTable("merchant_applications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  businessName: text("business_name").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  whatsapp: text("whatsapp").notNull(),
  city: text("city").notNull(),
  businessType: text("business_type").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("Baru"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const articles = sqliteTable("articles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt").notNull().default(""),
  body: text("body").notNull().default(""),
  category: text("category").notNull().default("Panduan Wisata"),
  keywords: text("keywords").notNull().default(""),
  coverImage: text("cover_image").notNull().default(""),
  metaDescription: text("meta_description").notNull().default(""),
  ctaLabel: text("cta_label").notNull().default("Jelajahi tiket di EasyTicket"),
  ctaUrl: text("cta_url").notNull().default("/explore/"),
  published: integer("published").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  publishedAt: text("published_at"),
});

export const merchants = sqliteTable("merchants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  businessName: text("business_name").notNull(),
  contactName: text("contact_name").notNull().default(""),
  email: text("email").notNull().unique(),
  whatsapp: text("whatsapp").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  status: text("status").notNull().default("active"),
  commissionRate: integer("commission_rate").notNull().default(10),
  salesUserId: integer("sales_user_id"),
  referralCode: text("referral_code").unique(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const merchantStaff = sqliteTable("merchant_staff", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  merchantId: integer("merchant_id").notNull().references(() => merchants.id),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  destinationIds: text("destination_ids").notNull().default("[]"),
  status: text("status").notNull().default("active"),
  mustChangePassword: integer("must_change_password").notNull().default(1),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (table) => [index("merchant_staff_merchant_idx").on(table.merchantId)]);

export const merchantLoginAttempts = sqliteTable("merchant_login_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  keyHash: text("key_hash").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("merchant_login_attempts_key_created_idx").on(table.keyHash, table.createdAt)]);

export const merchantStaffAudit = sqliteTable("merchant_staff_audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  merchantId: integer("merchant_id").notNull(),
  staffId: integer("staff_id").notNull(),
  action: text("action").notNull(),
  createdAt: text("created_at").notNull(),
});

export const merchantSessions = sqliteTable("merchant_sessions", {
  staffId: integer("staff_id").references(() => merchantStaff.id),
  id: integer("id").primaryKey({ autoIncrement: true }),
  merchantId: integer("merchant_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const destinations = sqliteTable("destinations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  merchantId: integer("merchant_id").notNull(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  address: text("address").notNull().default(""),
  category: text("category").notNull().default("Wisata"),
  coverImage: text("cover_image").notNull().default(""),
  description: text("description").notNull().default(""),
  aboutExperience: text("about_experience").notNull().default(""),
  openingInfo: text("opening_info").notNull().default(""),
  status: text("status").notNull().default("draft"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const tickets = sqliteTable("ticket_types", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  destinationId: integer("destination_id").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull(),
  promoPrice: integer("promo_price"),
  promoLabel: text("promo_label").notNull().default(""),
  active: integer("active").notNull().default(1),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const priceChangeRequests = sqliteTable("price_change_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }), merchantId: integer("merchant_id").notNull(), destinationId: integer("destination_id").notNull(), ticketId: integer("ticket_id").notNull(), currentPrice: integer("current_price").notNull(), requestedPrice: integer("requested_price").notNull(), note: text("note").notNull().default(""), status: text("status").notNull().default("pending"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), reviewedAt: text("reviewed_at"), reviewNote: text("review_note").notNull().default("")
});

export const promoChangeRequests = sqliteTable("promo_change_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }), merchantId: integer("merchant_id").notNull(), destinationId: integer("destination_id").notNull(), ticketId: integer("ticket_id").notNull(), requestedPromoPrice: integer("requested_promo_price").notNull(), promoLabel: text("promo_label").notNull().default("Promo"), note: text("note").notNull().default(""), status: text("status").notNull().default("pending"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), reviewedAt: text("reviewed_at"), reviewNote: text("review_note").notNull().default("")
});

export const bookings = sqliteTable("bookings", {
  id: integer("id").primaryKey({ autoIncrement: true }), orderCode: text("order_code").notNull().unique(), destinationId: integer("destination_id").notNull(), merchantId: integer("merchant_id").notNull(), visitDate: text("visit_date").notNull(), buyerName: text("buyer_name").notNull(), buyerEmail: text("buyer_email").notNull(), buyerPhone: text("buyer_phone").notNull().default(""), subtotal: integer("subtotal").notNull(), commissionAmount: integer("commission_amount").notNull(), merchantNet: integer("merchant_net").notNull(), salesUserId: integer("sales_user_id"), referralCode: text("referral_code"), salesCommissionAmount: integer("sales_commission_amount").notNull().default(0), paymentMethod: text("payment_method").notNull().default("QRIS Simulation"), status: text("status").notNull().default("paid"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), paidAt: text("paid_at").notNull().default(sql`CURRENT_TIMESTAMP`)
});

export const bookingVerifications = sqliteTable("booking_verifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  challengeId: text("challenge_id").notNull().unique(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  verificationTokenHash: text("verification_token_hash"),
  expiresAt: text("expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  verifiedAt: text("verified_at"),
  consumedAt: text("consumed_at"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("booking_verifications_email_created_idx").on(table.email, table.createdAt)]);

export const bookingItems = sqliteTable("booking_items", {
  id: integer("id").primaryKey({ autoIncrement: true }), bookingId: integer("booking_id").notNull(), ticketId: integer("ticket_id").notNull(), ticketName: text("ticket_name").notNull(), quantity: integer("quantity").notNull(), unitPrice: integer("unit_price").notNull(), lineTotal: integer("line_total").notNull()
});

export const eTickets = sqliteTable("e_tickets", {
  id: integer("id").primaryKey({ autoIncrement: true }), bookingId: integer("booking_id").notNull(), ticketId: integer("ticket_id").notNull(), code: text("code").notNull().unique(), status: text("status").notNull().default("valid"),
  grossAmount: integer("gross_amount").notNull().default(0), merchantNetAmount: integer("merchant_net_amount").notNull().default(0),
  checkedInAt: text("checked_in_at"), checkedInBy: text("checked_in_by").notNull().default(""),
  checkedInStaffId: integer("checked_in_staff_id").references(() => merchantStaff.id),
});

export const eticketEmailDeliveries = sqliteTable("eticket_email_deliveries", {
  orderCode: text("order_code").primaryKey(),
  status: text("status").notNull().default("not_sent"),
  attemptCount: integer("attempt_count").notNull().default(0),
  lastAttemptAt: text("last_attempt_at"),
  messageId: text("message_id"),
  lastError: text("last_error"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const payoutRequests = sqliteTable("payout_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }), merchantId: integer("merchant_id").notNull(), amount: integer("amount").notNull(), bankName: text("bank_name").notNull(), accountName: text("account_name").notNull(), accountNumber: text("account_number").notNull(), status: text("status").notNull().default("pending"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), reviewedAt: text("reviewed_at"), reviewNote: text("review_note").notNull().default("")
});

export const pressReleases = sqliteTable("press_releases", {
  id: integer("id").primaryKey({ autoIncrement: true }), slug: text("slug").notNull().unique(), title: text("title").notNull(), summary: text("summary").notNull().default(""), content: text("content").notNull().default(""), published: integer("published").notNull().default(0), publishedAt: text("published_at"), createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`), updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const siteContent = sqliteTable("site_content", {
  key: text("key").primaryKey(), title: text("title").notNull().default(""), body: text("body").notNull().default(""), updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const salesUsers = sqliteTable("sales_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const salesSessions = sqliteTable("bd_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  salesUserId: integer("sales_user_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const merchantLeads = sqliteTable("merchant_leads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  salesUserId: integer("sales_user_id").notNull(),
  merchantId: integer("merchant_id"),
  businessName: text("business_name").notNull(),
  contactName: text("contact_name").notNull().default(""),
  email: text("email").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  city: text("city").notNull().default(""),
  category: text("category").notNull().default("Wisata"),
  notes: text("notes").notNull().default(""),
  status: text("status").notNull().default("new"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const salesCommissions = sqliteTable("sales_commissions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  salesUserId: integer("sales_user_id").notNull(),
  merchantId: integer("merchant_id").notNull(),
  bookingId: integer("booking_id"),
  eventKey: text("event_key").notNull().unique(),
  type: text("type").notNull(),
  amount: integer("amount").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  reviewedAt: text("reviewed_at"),
  reviewNote: text("review_note").notNull().default(""),
});

export const salesSettings = sqliteTable("sales_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default("0"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const analyticsEvents = sqliteTable("analytics_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: text("session_id").notNull(),
  eventName: text("event_name").notNull(),
  pagePath: text("page_path").notNull().default("/"),
  destinationSlug: text("destination_slug"),
  queryLength: integer("query_length"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("analytics_events_created_at_idx").on(table.createdAt), index("analytics_events_event_name_idx").on(table.eventName)]);

// Registration-only details; existing merchant/admin schemas remain compatible.
export const merchantRegistrationDetails = sqliteTable("merchant_registration_details", {
  applicationId: integer("application_id").primaryKey().references(() => merchantApplications.id),
  submissionKey: text("submission_key").notNull().unique(),
  verifiedChallengeId: text("verified_challenge_id").unique(),
  accessHash: text("access_hash").notNull(),
  province: text("province").notNull(),
  referral: text("referral").notNull().default(""),
  marketingBd: text("marketing_bd").notNull().default(""),
  documents: text("documents").notNull().default("[]"),
  emailVerifiedAt: text("email_verified_at"),
  codeHash: text("code_hash"),
  codeExpiresAt: text("code_expires_at"),
  sentAt: text("sent_at"),
  sendCount: integer("send_count").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
});

export const merchantEmailVerifications = sqliteTable("merchant_email_verifications", {
  challengeId: text("challenge_id").primaryKey(),
  email: text("email").notNull(),
  codeHash: text("code_hash").notNull(),
  codeExpiresAt: text("code_expires_at").notNull(),
  attempts: integer("attempts").notNull().default(0),
  createdAt: text("created_at").notNull(),
  verifiedAt: text("verified_at"),
  tokenHash: text("token_hash"),
  tokenExpiresAt: text("token_expires_at"),
  consumedAt: text("consumed_at"),
}, (table) => [index("merchant_email_verifications_email_created_idx").on(table.email, table.createdAt)]);

export const merchantApplicationReviews = sqliteTable('merchant_application_reviews', {
 id: text('id').primaryKey(), applicationId: integer('application_id').notNull(),
 action: text('action').notNull(), note: text('note').notNull(), actor: text('actor').notNull(),
 createdAt: text('created_at').notNull(), notification: text('notification').notNull().default('Belum dikirim'),
});

// Ticket sales affiliates are intentionally separate from merchant/BD referrals.
export const affiliates = sqliteTable("affiliates", {
 id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(), passwordHash: text("password_hash").notNull(), code: text("code").notNull().unique(), active: integer("active").notNull().default(1), commissionType: text("commission_type"), commissionValue: integer("commission_value"), agreement: text("agreement").notNull().default(""), createdAt: text("created_at").notNull()
});
export const affiliateSessions = sqliteTable("affiliate_sessions", { tokenHash: text("token_hash").primaryKey(), affiliateId: text("affiliate_id").notNull(), expiresAt: text("expires_at").notNull() });
export const affiliateTouches = sqliteTable("affiliate_touches", { tokenHash: text("token_hash").primaryKey(), affiliateId: text("affiliate_id").notNull(), expiresAt: text("expires_at").notNull() });
export const affiliateOrders = sqliteTable("affiliate_orders", { bookingId: integer("booking_id").primaryKey(), affiliateId: text("affiliate_id").notNull(), code: text("code").notNull(), commissionType: text("commission_type"), commissionValue: integer("commission_value"), agreement: text("agreement").notNull(), createdAt: text("created_at").notNull() });
export const affiliateCommissions = sqliteTable("affiliate_commissions", { bookingId: integer("booking_id").primaryKey(), affiliateId: text("affiliate_id").notNull(), amount: integer("amount").notNull(), paidAmount: integer("paid_amount").notNull().default(0), status: text("status").notNull().default("pending"), refunded: integer("refunded").notNull().default(0), updatedAt: text("updated_at").notNull() });
export const affiliatePayouts = sqliteTable("affiliate_payouts", { id: text("id").primaryKey(), affiliateId: text("affiliate_id").notNull(), amount: integer("amount").notNull(), bank: text("bank").notNull(), account: text("account").notNull(), holder: text("holder").notNull(), status: text("status").notNull().default("requested"), proofKey: text("proof_key"), note: text("note").notNull().default(""), createdAt: text("created_at").notNull(), paidAt: text("paid_at") });
export const affiliatePayoutItems = sqliteTable("affiliate_payout_items", { bookingId: integer("booking_id").primaryKey(), payoutId: text("payout_id").notNull(), amount: integer("amount").notNull() });
export const affiliateAudit = sqliteTable("affiliate_audit", { id: text("id").primaryKey(), actor: text("actor").notNull(), action: text("action").notNull(), entity: text("entity").notNull(), note: text("note").notNull(), createdAt: text("created_at").notNull() });

export const affiliateLoginAttempts = sqliteTable("affiliate_login_attempts", { key: text("key").primaryKey(), attempts: integer("attempts").notNull().default(0), resetAt: text("reset_at").notNull() });

export const affiliateApplications = sqliteTable('affiliate_applications', {
 id:text('id').primaryKey(), name:text('name').notNull(), email:text('email').notNull().unique(), phone:text('phone').notNull(), city:text('city').notNull(), partnerType:text('partner_type').notNull(), organization:text('organization').notNull().default(''), promotion:text('promotion').notNull(), consentAt:text('consent_at').notNull(), accessHash:text('access_hash').notNull(), status:text('status').notNull().default('awaiting_email'), emailVerifiedAt:text('email_verified_at'), reviewNote:text('review_note').notNull().default(''), reviewedAt:text('reviewed_at'), reviewedBy:text('reviewed_by'), affiliateId:text('affiliate_id'), createdAt:text('created_at').notNull()
});
export const affiliateApplicationCodes = sqliteTable('affiliate_application_codes', {
 id:text('id').primaryKey(), applicationId:text('application_id').notNull(), email:text('email').notNull(), codeHash:text('code_hash').notNull(), expiresAt:text('expires_at').notNull(), attempts:integer('attempts').notNull().default(0), usedAt:text('used_at'), createdAt:text('created_at').notNull()
});
