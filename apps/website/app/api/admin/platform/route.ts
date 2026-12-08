import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings, destinations, eTickets, merchantLeads, merchants, merchantSessions, payoutRequests, priceChangeRequests, promoChangeRequests, pressReleases, salesCommissions, salesSettings, salesUsers, siteContent, tickets } from "../../../../db/schema";
import { digest, hashPassword } from "../../../../lib/merchant-auth";
import { isAdminRequest } from "../../../../lib/admin-auth";
import { destinationTimeZone, localDateInZone } from "../../../../lib/indonesia-date";
import { isSimulatedTicket, simulationRevenueByTicket } from "../../../../lib/simulation-ticket-revenue";
import { additionalPartnerDestinations } from "../../../../lib/partner-catalog";

const str = (v: unknown, max = 500) => typeof v === "string" ? v.trim().slice(0, max) : "";
const slug = (v: string) => v.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
const safeImage = (value: unknown) => { const raw = str(value, 800); if (!raw) return ""; if (/^\/media\/[a-f0-9-]+\.(?:jpe?g|png|webp|avif)$/i.test(raw)) return raw; try { const url = new URL(raw); return url.protocol === "https:" ? url.toString() : ""; } catch { return ""; } };

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const db = getDb();
  const [merchantRows, destinationRows, ticketRows, priceRows, promoRows, bookingRows, payoutRows, releaseRows, contentRows, salesRows, leadRows, salesCommissionRows, salesSettingRows, ticketRowsWithBookings] = await Promise.all([
    db.select({ id: merchants.id, businessName: merchants.businessName, contactName: merchants.contactName, email: merchants.email, whatsapp: merchants.whatsapp, status: merchants.status, accountReady: sql<number>`CASE WHEN ${merchants.passwordHash} LIKE 'pbkdf2$%' THEN 1 ELSE 0 END`, commissionRate: merchants.commissionRate, salesUserId: merchants.salesUserId, referralCode: merchants.referralCode, createdAt: merchants.createdAt }).from(merchants).orderBy(desc(merchants.createdAt)),
    db.select().from(destinations).orderBy(desc(destinations.updatedAt)), db.select().from(tickets).orderBy(desc(tickets.createdAt)),
    db.select().from(priceChangeRequests).orderBy(desc(priceChangeRequests.createdAt)), db.select().from(promoChangeRequests).orderBy(desc(promoChangeRequests.createdAt)),
    db.select().from(bookings).orderBy(desc(bookings.createdAt)), db.select().from(payoutRequests).orderBy(desc(payoutRequests.createdAt)),
    db.select().from(pressReleases).orderBy(desc(pressReleases.updatedAt)), db.select().from(siteContent),
    db.select({id:salesUsers.id,fullName:salesUsers.fullName,email:salesUsers.email,status:salesUsers.status,createdAt:salesUsers.createdAt}).from(salesUsers).orderBy(desc(salesUsers.createdAt)),
    db.select().from(merchantLeads).orderBy(desc(merchantLeads.updatedAt)),
    db.select().from(salesCommissions).orderBy(desc(salesCommissions.createdAt)), db.select().from(salesSettings),
    db.select({ ticket: eTickets, booking: bookings, destination: destinations, merchant: merchants, ticketType: tickets }).from(eTickets)
      .innerJoin(bookings, eq(eTickets.bookingId, bookings.id)).innerJoin(destinations, eq(bookings.destinationId, destinations.id))
      .innerJoin(merchants, eq(bookings.merchantId, merchants.id)).leftJoin(tickets, eq(eTickets.ticketId, tickets.id))
      .orderBy(desc(bookings.createdAt)),
  ]);
  const simulationAmounts = simulationRevenueByTicket(ticketRowsWithBookings);
  const ticketLedger = ticketRowsWithBookings.map(({ ticket, booking, destination, merchant, ticketType }) => {
    const today = localDateInZone(destinationTimeZone(destination.city));
    const status = ticket.status === "checked_in" ? "checked_in" : ticket.status === "expired" || booking.visitDate < today ? "expired" : "valid";
    return { id: ticket.id, bookingId: booking.id, orderCode: booking.orderCode, merchantName: merchant.businessName, destinationName: destination.name, buyerName: booking.buyerName, buyerEmail: booking.buyerEmail, visitDate: booking.visitDate, ticketName: ticketType?.name || "Tiket wisata", code: ticket.code, status, paymentStatus: booking.status, checkedInAt: ticket.checkedInAt, checkedInBy: ticket.checkedInBy, grossAmount: ticket.grossAmount, merchantNetAmount: ticket.merchantNetAmount, simulated: isSimulatedTicket(booking), simulationRevenue: status === "checked_in" ? simulationAmounts.get(ticket.id) ?? 0 : 0 };
  });
  const ticketRevenue = {
    merchantEarned: ticketLedger.filter((ticket) => !ticket.simulated && ticket.paymentStatus === "paid" && ticket.status === "checked_in").reduce((sum, ticket) => sum + ticket.merchantNetAmount, 0),
    bssNoShow: ticketLedger.filter((ticket) => !ticket.simulated && ticket.paymentStatus === "paid" && ticket.status === "expired").reduce((sum, ticket) => sum + ticket.grossAmount, 0),
    simulationRevenue: ticketLedger.reduce((sum, ticket) => sum + ticket.simulationRevenue, 0),
    simulationCheckIns: ticketLedger.filter((ticket) => ticket.simulated && ticket.status === "checked_in").length,
  };
  const visitMap = new Map<string, { visitDate: string; merchantName: string; destinationName: string; totalTickets: number; checkedIn: number; noShow: number; awaitingVisit: number; merchantRevenue: number; simulationCheckIns: number; simulationRevenue: number; bssNoShowRevenue: number }>();
  for (const ticket of ticketLedger) {
    const key = `${ticket.visitDate}|${ticket.merchantName}|${ticket.destinationName}`;
    const row = visitMap.get(key) || { visitDate: ticket.visitDate, merchantName: ticket.merchantName, destinationName: ticket.destinationName, totalTickets: 0, checkedIn: 0, noShow: 0, awaitingVisit: 0, merchantRevenue: 0, simulationCheckIns: 0, simulationRevenue: 0, bssNoShowRevenue: 0 };
    row.totalTickets += 1;
    if (ticket.status === "checked_in") {
      row.checkedIn += 1;
      if (ticket.simulated) {
        row.simulationCheckIns += 1;
        row.simulationRevenue += ticket.simulationRevenue;
      } else {
        row.merchantRevenue += ticket.merchantNetAmount;
      }
    } else if (ticket.status === "expired") {
      row.noShow += 1;
      if (!ticket.simulated) row.bssNoShowRevenue += ticket.grossAmount;
    }
    else row.awaitingVisit += 1;
    visitMap.set(key, row);
  }
  const dailyVisitSummary = [...visitMap.values()].sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  return Response.json({ merchants: merchantRows, destinations: destinationRows, tickets: ticketRows, priceRequests: priceRows, promoRequests: promoRows, bookings: bookingRows, payouts: payoutRows, pressReleases: releaseRows, siteContent: contentRows.filter((row) => !row.key.startsWith("__migration__")), salesUsers:salesRows, merchantLeads:leadRows, salesCommissions:salesCommissionRows, salesSettings:salesSettingRows, ticketLedger, ticketRevenue, dailyVisitSummary });
}

export async function POST(request: Request) {
  const body = await request.json() as Record<string, unknown>;
  if (!isAdminRequest(request)) return Response.json({ error: "Akses Super Admin diperlukan." }, { status: 401 });
  const db = getDb();
  const now = new Date().toISOString();
  try {
    switch (body.action) {
      case "createMerchant": {
        const businessName = str(body.businessName, 140), email = str(body.email, 180).toLowerCase(), password = str(body.password, 200);
        if (!businessName || !email.includes("@") || password.length < 8) return Response.json({ error: "Lengkapi nama bisnis, email, dan kata sandi awal minimal 8 karakter." }, { status: 400 });
        const salesUserId=Number(body.salesUserId)||null;const referralCode=salesUserId?Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase():null;
        const [merchant] = await db.insert(merchants).values({ businessName, contactName: str(body.contactName, 120), email, whatsapp: str(body.whatsapp, 30), passwordHash: await hashPassword(password), commissionRate: Math.max(0, Math.min(50, Math.floor(Number(body.commissionRate) || 10))), salesUserId, referralCode }).onConflictDoNothing({ target: merchants.email }).returning({ id: merchants.id, businessName: merchants.businessName, email: merchants.email });
        if (!merchant) return Response.json({ error: "Email ini sudah terdaftar. Cari akunnya di Daftar Akun Merchant, lalu pilih Atur kata sandi." }, { status: 409 });
        return Response.json({ merchant }, { status: 201 });
      }
      case "setMerchantPassword": {
        const id = Number(body.id);
        const password = typeof body.password === "string" ? body.password : "";
        if (!Number.isSafeInteger(id) || id < 1 || password.trim().length < 8 || password.length > 200) {
          return Response.json({ error: "Pilih akun merchant dan isi kata sandi 8–200 karakter." }, { status: 400 });
        }

        const passwordHash = await hashPassword(password);
        const [[merchant]] = await db.batch([
          db.update(merchants).set({ passwordHash, updatedAt: now }).where(eq(merchants.id, id)).returning({ id: merchants.id }),
          db.delete(merchantSessions).where(and(eq(merchantSessions.merchantId, id), isNull(merchantSessions.staffId))),
        ]);
        if (!merchant) return Response.json({ error: "Akun merchant tidak ditemukan." }, { status: 404 });
        return Response.json({ ok: true });
      }
      case "seedPartnerDestinations": {
        const partners: Array<{ name: string; slug: string; city: string; address: string; category: string; image: string; description: string; about: string; opening?: string }> = [
          { name: "CitraHarmony Waterpark", slug: "citraharmony-waterpark", city: "Sidoarjo", address: "Jl. Raya Trosobo KM 20, Taman, Sidoarjo", category: "Waterpark", image: "https://apiv2.easyticket.id/storage/destination/7a012d90-1b01-4d95-a5be-9c928f631b4f.png", description: "Waterpark keluarga dengan kolam dan area bermain di Sidoarjo.", about: "CitraHarmoni Waterpark menawarkan kolam renang dan area bermain untuk keluarga di kawasan Sidoarjo. Informasi pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Joglo Waterpark", slug: "joglo-waterpark", city: "Mojokerto", address: "Jl. Raya Pacet Km 3, Mojokerto", category: "Waterpark", image: "https://apiv2.easyticket.id/storage/destination/af6b2495-a8c5-401c-bc38-27795f793a90.webp", description: "Wisata keluarga dengan wahana air di kawasan Pacet, Mojokerto.", about: "Nikmati waktu bersama keluarga di Joglo Waterpark, dengan pilihan wahana air dan area rekreasi. Informasi pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Bali Swing", slug: "bali-swing", city: "Gianyar, Bali", address: "Kabupaten Gianyar, Bali", category: "Atraksi & aktivitas", image: "https://s-light.tiket.photos/t/01E25EBZS3W0FY9GTG6C42E1SE/rsfit19201280gsm/events/2023/12/19/6a042337-ff4a-4363-ae54-0ffec510b4bf-1702969860887-bc6e2fdebd9f2684dc9d6dd23b0f8cb4.jpg", description: "Nikmati pengalaman ayunan dengan panorama alam Bali.", about: "Bali Swing mengajak pengunjung menikmati pengalaman berayun dengan panorama alam Bali. Detail aktivitas, pilihan tiket, dan harga akan dilengkapi oleh tim EasyTicket." },
          { name: "Hamaka Bali Adventure", slug: "hamaka-bali-adventure", city: "Sukawati, Gianyar", address: "Sukawati, Kabupaten Gianyar, Bali", category: "Petualangan", image: "https://image.kkday.com/v2/image/get/h_650%2Cc_fit/s1.kkday.com/product_134244/20221011040011_ZBXHb/jpg", description: "Aktivitas petualangan outdoor di kawasan Sukawati, Bali.", about: "Temukan pengalaman petualangan outdoor bersama Hamaka Bali Adventure di kawasan Sukawati, Gianyar. Detail aktivitas, pilihan tiket, dan harga akan dilengkapi oleh tim EasyTicket." },
          { name: "Kiddoland Pallangga", slug: "kiddoland-pallangga", city: "Gowa, Sulawesi Selatan", address: "Pallangga, Kabupaten Gowa, Sulawesi Selatan", category: "Atraksi keluarga", image: "https://apiv2.easyticket.id/storage/destination/1485400a-f5fd-4f02-bfaa-bc97180942fa.jpeg", description: "Pilihan aktivitas bermain keluarga di kawasan Pallangga, Gowa.", about: "Kiddoland Pallangga menghadirkan aktivitas bermain untuk anak dan keluarga. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Kiddoland Perintis", slug: "kiddoland-perintis", city: "Makassar, Sulawesi Selatan", address: "Kawasan Perintis, Makassar", category: "Atraksi keluarga", image: "https://apiv2.easyticket.id/storage/destination/2e99463e-ebc6-4f4a-ad2d-58efe4e14a8e.png", description: "Tempat bermain anak dan keluarga di kawasan Perintis, Makassar.", about: "Kiddoland Perintis menjadi pilihan aktivitas bermain anak dan keluarga di Makassar. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Kampoeng Eropa", slug: "kampoeng-eropa", city: "Malino, Gowa", address: "Malino, Kabupaten Gowa, Sulawesi Selatan", category: "Wisata keluarga", image: "https://assets.pikiran-rakyat.com/crop/0x0%3A0x0/1200x675/photo/2024/11/11/3241423084.jpeg", description: "Jelajahi suasana wisata bertema Eropa di kawasan Malino.", about: "Kampoeng Eropa menghadirkan suasana wisata bertema Eropa di kawasan Malino, Gowa. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Nohan Adventure", slug: "nohan-adventure", city: "Lokasi menyusul", address: "", category: "Petualangan", image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=85", description: "Halaman Nohan Adventure sedang disiapkan.", about: "Informasi pengalaman, lokasi, foto resmi, dan pilihan tiket Nohan Adventure masih menunggu konfirmasi merchant. Harga tiket akan ditambahkan setelah data destinasi dilengkapi.", opening: "Lokasi dan foto resmi perlu dilengkapi sebelum pemesanan dibuka." },
          { name: "Sejuta Wisata Pangalengan", slug: "sejuta-wisata-pangalengan", city: "Pangalengan, Kabupaten Bandung", address: "Pangalengan, Kabupaten Bandung, Jawa Barat", category: "Wisata alam", image: "https://travelingpangalengan.com/storage/slider/GRN1KlKO48uE9xydD3cysBN5f6I1laFKde3E5eSm.jpg", description: "Jelajahi pilihan wisata alam dan aktivitas di Pangalengan.", about: "Sejuta Wisata Pangalengan menawarkan pengalaman wisata alam di kawasan Pangalengan, Kabupaten Bandung. Detail aktivitas, pilihan tiket, dan harga akan dilengkapi oleh tim EasyTicket." },
          { name: "Dieng Jeep Explorer", slug: "dieng-jeep-explorer", city: "Dieng, Wonosobo", address: "Kawasan wisata Dieng, Wonosobo, Jawa Tengah", category: "Tur & aktivitas", image: "https://jeepdieng.id/_nuxt/image/66a84a.jpg", description: "Jelajahi kawasan Dieng dengan pengalaman tur jeep.", about: "Dieng Jeep Explorer mengajak pengunjung menjelajahi kawasan Dieng dengan kendaraan jeep. Rute, pilihan tiket, dan harga akan dilengkapi oleh tim EasyTicket." },
          { name: "Motion Studio Asia", slug: "motion-studio-asia", city: "Pondok Indah, Jakarta Selatan", address: "Jl. Metro Pondok Indah, Jakarta Selatan", category: "Aktivitas kreatif", image: "https://apiv2.easyticket.id/storage/destination/og_image/umeG6OIuE8AbP7cR5GFAjRVrf7lasbIhR2Locg6r.jpg", description: "Aktivitas kreatif art jamming untuk keluarga dan teman.", about: "Coba aktivitas kreatif seperti motion art, splat art, dan bear brick painting di Motion Studio Asia. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Motion Studio Asia PIK", slug: "motion-studio-asia-pik", city: "PIK, Jakarta Utara", address: "Golf Island, PIK, Jakarta Utara", category: "Aktivitas kreatif", image: "https://apiv2.easyticket.id/storage/destination/og_image/umeG6OIuE8AbP7cR5GFAjRVrf7lasbIhR2Locg6r.jpg", description: "Aktivitas art jamming dan seni interaktif di kawasan PIK.", about: "Motion Studio Asia PIK menawarkan pengalaman seni interaktif untuk dicoba bersama keluarga, teman, atau rekan. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Parimas Waterpark", slug: "parimas-waterpark", city: "Pacet, Mojokerto", address: "Pacet, Kabupaten Mojokerto, Jawa Timur", category: "Waterpark", image: "https://asset.kompas.com/crops/-VTvbEE2QbBMCwFOAwQ9W92oa88%3D/0x459%3A1440x1419/1200x800/data/photo/2024/06/27/667cfcd35ee32.jpg", description: "Wisata air dan kolam renang di kawasan Pacet, Mojokerto.", about: "Nikmati berbagai wahana air di Parimas Waterpark, kawasan Pacet, Mojokerto. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Columbus Waterpark", slug: "columbus-waterpark", city: "Bekasi", address: "Bekasi, Jawa Barat", category: "Waterpark", image: "https://apiv2.easyticket.id/storage/destination/dc76e6e2-81e4-4399-95ae-7736202762ea.jpeg", description: "Pilihan aktivitas wahana air untuk keluarga di Bekasi.", about: "Columbus Waterpark menghadirkan beragam kolam dan wahana air untuk rekreasi keluarga. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          { name: "Agrowisata Waterpark Palopo", slug: "agrowisata-waterpark-palopo", city: "Palopo, Sulawesi Selatan", address: "Kota Palopo, Sulawesi Selatan", category: "Wisata alam & air", image: "https://apiv2.easyticket.id/storage/destination/501f3c53-f15a-4d1d-a0af-6880c0b5fe1e.jpg", description: "Wisata keluarga dengan konsep agrowisata dan waterpark di Palopo.", about: "Agrowisata Waterpark Palopo memadukan rekreasi air dan suasana wisata keluarga di Kota Palopo. Pilihan tiket dan harga akan ditambahkan oleh tim EasyTicket." },
          ...additionalPartnerDestinations,
        ];
        let createdDestinations = 0;
        let createdMerchants = 0;
        for (const partner of partners) {
          let [destination] = await db.select({ id: destinations.id }).from(destinations).where(eq(destinations.slug, partner.slug)).limit(1);
          if (destination) continue;
          const email = `setup-${partner.slug}@merchant.easyticket.test`;
          let [merchant] = await db.select({ id: merchants.id }).from(merchants).where(eq(merchants.email, email)).limit(1);
          if (!merchant) {
            [merchant] = await db.insert(merchants).values({ businessName: partner.name, contactName: "Lengkapi data merchant", email, passwordHash: "partner-setup-pending", status: "pending", commissionRate: 10 }).returning({ id: merchants.id });
            createdMerchants += 1;
          }
          await db.insert(destinations).values({ merchantId: merchant.id, slug: partner.slug, name: partner.name, city: partner.city, address: partner.address, category: partner.category, coverImage: partner.image, description: partner.description, aboutExperience: partner.about, openingInfo: partner.opening || "Harga tiket akan ditampilkan setelah diatur oleh tim EasyTicket.", status: "published", updatedAt: now });
          createdDestinations += 1;
        }
        return Response.json({ ok: true, createdDestinations, createdMerchants, message: "Halaman destinasi sudah disiapkan tanpa harga tiket." });
      }
      case "createSalesUser": {
        const fullName=str(body.fullName,120),email=str(body.email,180).toLowerCase(),password=str(body.password,200);
        if(!fullName||!email.includes("@")||password.length<8)return Response.json({error:"Lengkapi nama, email kerja, dan kata sandi awal minimal 8 karakter."},{status:400});
        const [existing]=await db.select({id:salesUsers.id}).from(salesUsers).where(eq(salesUsers.email,email)).limit(1);
        if(existing)return Response.json({error:"Email ini sudah terdaftar untuk akun BD. Gunakan email kerja yang berbeda."},{status:409});
        const passwordHash=await hashPassword(password);
        await db.insert(salesUsers).values({fullName,email,passwordHash});
        const [user]=await db.select({id:salesUsers.id,fullName:salesUsers.fullName,email:salesUsers.email,status:salesUsers.status}).from(salesUsers).where(eq(salesUsers.email,email)).limit(1);
        if(!user)throw new Error("Akun BD belum muncul setelah proses penyimpanan.");
        return Response.json({salesUser:user},{status:201});
      }
      case "updateSalesUser":
        await db.update(salesUsers).set({status:body.status==="paused"?"paused":"active",updatedAt:now}).where(eq(salesUsers.id,Number(body.id)));
        return Response.json({ok:true});
      case "saveSalesSettings": {
        const merchantBonus=Math.max(0,Math.floor(Number(body.merchantBonus)||0));const ratePercent=Math.max(0,Math.min(100,Number(body.transactionRatePercent)||0));const rows=[["merchant_bonus",String(merchantBonus)],["transaction_rate_basis_points",String(Math.round(ratePercent*100))]] as const;
        for(const[key,value]of rows)await db.insert(salesSettings).values({key,value,updatedAt:now}).onConflictDoUpdate({target:salesSettings.key,set:{value,updatedAt:now}});return Response.json({ok:true});
      }
      case "convertLead": {
        const leadId=Number(body.id);const[lead]=await db.select().from(merchantLeads).where(eq(merchantLeads.id,leadId)).limit(1);if(!lead||lead.status==="won")return Response.json({error:"Lead tidak ditemukan atau sudah dikonversi."},{status:404});
        if(!lead.email||!lead.email.includes("@"))return Response.json({error:"Tambahkan email merchant ke data lead sebelum membuat akun."},{status:400});
        const password=str(body.password,200);if(password.length<8)return Response.json({error:"Kata sandi awal minimal 8 karakter."},{status:400});
        const referralCode=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase();
        const[merchant]=await db.insert(merchants).values({businessName:lead.businessName,contactName:lead.contactName,email:lead.email,whatsapp:lead.whatsapp,passwordHash:await hashPassword(password),commissionRate:10,salesUserId:lead.salesUserId,referralCode}).returning({id:merchants.id});
        const[bonusRow]=await db.select().from(salesSettings).where(eq(salesSettings.key,"merchant_bonus")).limit(1);const bonus=Math.max(0,Number(bonusRow?.value)||0);
        await db.insert(salesCommissions).values({salesUserId:lead.salesUserId,merchantId:merchant.id,eventKey:`merchant-${merchant.id}`,type:"merchant",amount:bonus,status:"pending"});
        await db.update(merchantLeads).set({status:"won",merchantId:merchant.id,updatedAt:now}).where(eq(merchantLeads.id,leadId));return Response.json({ok:true,referralCode,message:"Merchant berhasil dikonversi. Akun dan referral sudah dibuat."},{status:201});
      }
      case "assignMerchantSales": {
        const merchantId=Number(body.id);const salesUserId=Number(body.salesUserId)||null;const referralCode=salesUserId?Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase():null;
        await db.update(merchants).set({salesUserId,referralCode,updatedAt:now}).where(eq(merchants.id,merchantId));return Response.json({ok:true});
      }
      case "reviewSalesCommission": {
        const id=Number(body.id);const status=["approved","rejected","paid"].includes(String(body.status))?String(body.status):"rejected";
        const[commission]=await db.select().from(salesCommissions).where(eq(salesCommissions.id,id)).limit(1);if(!commission||!((commission.status==="pending"&&["approved","rejected"].includes(status))||(commission.status==="approved"&&status==="paid")))return Response.json({error:"Status komisi hanya dapat diubah melalui alur approval yang berlaku."},{status:409});
        await db.update(salesCommissions).set({status,reviewedAt:now,reviewNote:str(body.note,300)}).where(eq(salesCommissions.id,id));return Response.json({ok:true});
      }
      case "saveDestination": {
        const name = str(body.name, 140), requestedSlug = slug(str(body.slug, 100) || name), id = Number(body.id) || 0, merchantId = Number(body.merchantId);
        if (!name || !requestedSlug || !Number.isInteger(merchantId) || merchantId < 1) return Response.json({ error: "Nama destinasi dan merchant wajib diisi." }, { status: 400 });
        const values = { merchantId, slug: requestedSlug, name, city: str(body.city, 100), address: str(body.address, 240), category: str(body.category, 80) || "Wisata", coverImage: safeImage(body.coverImage), description: str(body.description, 700), aboutExperience: str(body.aboutExperience, 5000), openingInfo: str(body.openingInfo, 300), status: body.status === "published" ? "published" : "draft", updatedAt: now };
        if (id) await db.update(destinations).set(values).where(eq(destinations.id, id)); else await db.insert(destinations).values(values);
        return Response.json({ ok: true });
      }
      case "saveTicket": {
        const destinationId = Number(body.destinationId), id = Number(body.id) || 0, name = str(body.name, 120), price = Math.floor(Number(body.price));
        const promoCandidate = Number(body.promoPrice);
        const promoPrice = Number.isFinite(promoCandidate) && promoCandidate > 0 ? Math.floor(promoCandidate) : null;
        if (!name || price < 1) return Response.json({ error: "Nama tiket dan harga yang valid wajib diisi." }, { status: 400 });
        if (!Number.isInteger(destinationId) || destinationId < 1) return Response.json({ error: "Pilih destinasi yang valid." }, { status: 400 });
        if (promoPrice !== null && promoPrice >= price) return Response.json({ error: "Harga promo harus lebih rendah dari harga reguler." }, { status: 400 });
        const values = { name, description: str(body.description, 400), price, promoPrice, promoLabel: promoPrice ? str(body.promoLabel, 60) || "Promo" : "", active: body.active === false ? 0 : 1, updatedAt: now };
        if (id) await db.update(tickets).set(values).where(and(eq(tickets.id, id), eq(tickets.destinationId, destinationId)));
        else await db.insert(tickets).values({ destinationId, ...values });
        return Response.json({ ok: true });
      }
      case "setDestinationStatus":
        await db.update(destinations).set({ status: body.status === "published" ? "published" : "draft", updatedAt: now }).where(eq(destinations.id, Number(body.id)));
        return Response.json({ ok: true });
      case "reviewPrice": {
        const id = Number(body.id), [change] = await db.select().from(priceChangeRequests).where(eq(priceChangeRequests.id, id)).limit(1);
        if (!change || change.status !== "pending") return Response.json({ error: "Permintaan sudah diproses atau tidak ditemukan." }, { status: 404 });
        const status = body.approve === true ? "approved" : "rejected";
        const [liveTicket] = await db.select().from(tickets).where(eq(tickets.id, change.ticketId)).limit(1);
        if (status === "approved" && liveTicket?.price !== change.currentPrice) return Response.json({ error: "Harga tiket sudah berubah sejak pengajuan. Tolak pengajuan ini dan minta merchant mengajukan kembali." }, { status: 409 });
        const clearPromo = Boolean(liveTicket?.promoPrice && liveTicket.promoPrice >= change.requestedPrice);
        if (status === "approved") await db.update(tickets).set({ price: change.requestedPrice, ...(clearPromo ? { promoPrice: null, promoLabel: "" } : {}), updatedAt: now }).where(eq(tickets.id, change.ticketId));
        await db.update(priceChangeRequests).set({ status, reviewedAt: now, reviewNote: str(body.note, 300) }).where(eq(priceChangeRequests.id, id));
        return Response.json({ ok: true });
      }
      case "reviewPromo": {
        const id = Number(body.id), [change] = await db.select().from(promoChangeRequests).where(eq(promoChangeRequests.id, id)).limit(1);
        if (!change || change.status !== "pending") return Response.json({ error: "Permintaan sudah diproses atau tidak ditemukan." }, { status: 404 });
        const status = body.approve === true ? "approved" : "rejected";
        const [liveTicket] = await db.select().from(tickets).where(eq(tickets.id, change.ticketId)).limit(1);
        if (status === "approved" && (!liveTicket || change.requestedPromoPrice >= liveTicket.price)) return Response.json({ error: "Harga tiket berubah sejak request dibuat. Promo harus diajukan ulang di bawah harga tiket aktif." }, { status: 409 });
        if (status === "approved") await db.update(tickets).set({ promoPrice: change.requestedPromoPrice, promoLabel: change.promoLabel, updatedAt: now }).where(eq(tickets.id, change.ticketId));
        await db.update(promoChangeRequests).set({ status, reviewedAt: now, reviewNote: str(body.note, 300) }).where(eq(promoChangeRequests.id, id));
        return Response.json({ ok: true });
      }
      case "reviewPayout":
        await db.update(payoutRequests).set({ status: ["approved", "rejected", "paid"].includes(String(body.status)) ? String(body.status) : "rejected", reviewedAt: now, reviewNote: str(body.note, 300) }).where(eq(payoutRequests.id, Number(body.id)));
        return Response.json({ ok: true });
      case "updateMerchant":
        await db.update(merchants).set({ commissionRate: Math.max(0, Math.min(50, Math.floor(Number(body.commissionRate) || 0))), status: body.status === "paused" ? "paused" : "active", updatedAt: now }).where(eq(merchants.id, Number(body.id)));
        return Response.json({ ok: true });
      case "savePressRelease": {
        const id = Number(body.id) || 0, title = str(body.title, 180), releaseSlug = slug(str(body.slug, 100) || title), published = body.published === true ? 1 : 0;
        if (!title || !releaseSlug) return Response.json({ error: "Judul dan slug wajib diisi." }, { status: 400 });
        const values = { slug: releaseSlug, title, summary: str(body.summary, 500), content: str(body.content, 12000), published, publishedAt: published ? now : null, updatedAt: now };
        if (id) await db.update(pressReleases).set(values).where(eq(pressReleases.id, id)); else await db.insert(pressReleases).values(values);
        return Response.json({ ok: true });
      }
      case "saveSiteContent": {
        const key = str(body.key, 80);
        if (!key || !/^[a-z0-9._-]+$/i.test(key)) return Response.json({ error: "Kunci konten tidak valid." }, { status: 400 });
        await db.insert(siteContent).values({ key, title: str(body.title, 180), body: str(body.body, 12000), updatedAt: now }).onConflictDoUpdate({ target: siteContent.key, set: { title: str(body.title, 180), body: str(body.body, 12000), updatedAt: now } });
        return Response.json({ ok: true });
      }
      default: return Response.json({ error: "Aksi tidak dikenal." }, { status: 400 });
    }
  } catch (error) {
    const detail=error instanceof Error?error.message:String(error),action=String(body.action||"unknown"),reference=crypto.randomUUID();
    console.error("EasyTicket admin mutation failed", {
      action, reference, ...(!["createMerchant", "setMerchantPassword"].includes(action) && { detail }),
    });
    if(action==="createSalesUser"&&/unique|constraint/i.test(detail))return Response.json({error:"Email ini sudah terdaftar untuk akun BD. Gunakan email kerja yang berbeda."},{status:409});
    const message=action==="createSalesUser"?`Akun BD belum berhasil dibuat. Coba lagi; jika masih gagal, kirim kode ${reference} ke admin teknis.`:error instanceof Error&&/unique|constraint/i.test(detail)?"Slug atau email sudah digunakan.":"Perubahan belum berhasil disimpan.";
    return Response.json({error:message},{status:500});
  }
}
