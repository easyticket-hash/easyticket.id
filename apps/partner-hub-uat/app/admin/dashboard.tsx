"use client";
import { PartnerHub } from "../partner-hub/workspace";
import "../partner-hub/partner-hub.css";

import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { CheckoutPromos } from "./checkout-promos";
import { MerchantApproval } from "./merchant-approval";
import { ManagementDashboard } from "./management";
import AffiliatePortal from "../affiliate/portal";
import { ArticleEditor } from "./article-editor";
import {MerchantSummary} from "./merchant-summary";

import { NotificationBadge, NotificationBell, useAdminNotifications, type NotificationSection } from "./notifications";

type Promo = {
  id: number;
  title: string;
  location: string;
  city: string;
  category: string;
  description: string;
  imageUrl: string;
  oldPrice: number;
  price: number;
  discountLabel: string;
  active: number;
};

type Application = {
  id: number;
  businessName: string;
  contactName: string;
  email: string;
  whatsapp: string;
  city: string;
  businessType: string;
  status: string;
  createdAt: string;
};

type Article = {
  id: number; slug: string; title: string; excerpt: string; body: string; category: string;
  keywords: string; coverImage: string; metaDescription: string; ctaLabel: string; ctaUrl: string;
  published: number; updatedAt: string; publishedAt: string | null;
};

const emptyForm = {
  title: "", location: "", city: "", category: "Wisata", description: "",
  imageUrl: "", oldPrice: "", price: "", discountLabel: "Promo", active: true,
};
const emptyArticle = {
  title: "", slug: "", excerpt: "", body: "", category: "Panduan Wisata", keywords: "",
  coverImage: "", metaDescription: "", ctaLabel: "Jelajahi tiket di EasyTicket", ctaUrl: "/explore/", published: false,
};
const makeSlug = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const rupiah = (value: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);

export function AdminDashboard({ adminName }: { adminName: string }) {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [tab, setTab] = useState<"promos" | "applications" | "articles" | "management" | "overview" | "bd" | "validation" | "affiliate">("overview");
  const notifications = useAdminNotifications();
  const notificationCount = (...sections: NotificationSection[]) =>
    notifications.unread.filter(item => sections.includes(item.section)).length;
  function openNotification(section: NotificationSection) {
    if (section === "listingRequests" || section === "applications" || section === "approvals" || section === "tickets") {
      setMerchantSection(section);
      chooseTab("applications");
    } else if (section === "promoRequests") {
      setPromoSection(section);
      chooseTab("promos");
    } else if (section === "affiliate") {
      chooseTab("affiliate");
    } else {
      setOperationsSection(section);
      chooseTab("management");
    }
    setContentRevision(value => value + 1);
  }
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  function chooseTab(next: typeof tab) { setTab(next); setMenuOpen(false); if(window.matchMedia('(max-width:760px)').matches)menuButton.current?.focus(); }
  useEffect(()=>{if(!menuOpen)return;const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenuOpen(false);menuButton.current?.focus()}};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close)},[menuOpen]);
  const [overviewSection,setOverviewSection]=useState("overview");
  const [operationsSection,setOperationsSection]=useState("transactions");
  const [promoSection,setPromoSection]=useState("promos");
  const [contentRevision,setContentRevision]=useState(0);
  const merchantMenus=[["applications","Pendaftaran Merchant"],["merchants","Daftar Merchant"],["destinations","Destinasi"],["listingRequests","Listing Requests"],["tickets","Tiket & Harga"],["approvals","Pengajuan Perubahan"]];
  const overviewMenus=[["overview","Ringkasan"],["journey","Alur Kerja"],["funnel","Funnel Website"]];
  const operationsMenus=[["transactions","Pesanan & Pembayaran"],["payouts","Pencairan"],["reports","Laporan"],["headers","Header Image"],["regions","Wilayah Homepage"],["content","Konten Publik"]];
  const promoMenus=[["promos","Banner Halaman Promo"],["promoRequests","Pengajuan Promo"],["checkoutPromos","Kode Promo Checkout"]];
  function subMenu(items: string[][], current: string, select: (value: string) => void) {
    return <div className="admin-subnav">{items.map(([key, label]) => (
      <button type="button" key={key} className={current === key ? "active" : ""} aria-current={current === key ? "page" : undefined}
        onClick={() => {
          select(key);
          setMenuOpen(false);
          if (window.matchMedia("(max-width:760px)").matches) menuButton.current?.focus();
        }}>
        <span className="admin-subnav-label">{label}</span>
        <NotificationBadge count={notificationCount(key as NotificationSection)}/>
      </button>
    ))}</div>;
  }
  const [articleSection, setArticleSection] = useState("articles");
  const [merchantSection, setMerchantSection] = useState("applications");
  const [sectionRestored,setSectionRestored]=useState(false);
  useEffect(()=>{
    try {
      const saved=JSON.parse(sessionStorage.getItem("easyticket.admin.sections")||"{}");
      if(["overview","applications","promos","management","affiliate","validation","articles","bd"].includes(saved.tab))setTab(saved.tab);
      if(merchantMenus.some(([key])=>key===saved.merchantSection))setMerchantSection(saved.merchantSection);
      if(typeof saved.operationsSection==="string")setOperationsSection(saved.operationsSection);
      if(typeof saved.promoSection==="string")setPromoSection(saved.promoSection);
      if(typeof saved.overviewSection==="string")setOverviewSection(saved.overviewSection);
    } catch {}
    setSectionRestored(true);
  },[]);
  useEffect(()=>{
    if(sectionRestored)sessionStorage.setItem("easyticket.admin.sections",JSON.stringify({tab,merchantSection,operationsSection,promoSection,overviewSection}));
  },[sectionRestored,tab,merchantSection,operationsSection,promoSection,overviewSection]);

  const [form, setForm] = useState(emptyForm);
  const [articleForm, setArticleForm] = useState(emptyArticle);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingArticleId, setEditingArticleId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [promoResponse, applicationResponse, articleResponse] = await Promise.all([
        fetch("/api/admin/promos", { cache: "no-store" }),
        fetch("/api/admin/merchants", { cache: "no-store" }),
        fetch("/api/admin/articles", { cache: "no-store" }),
      ]);
      if (!promoResponse.ok || !applicationResponse.ok || !articleResponse.ok) throw new Error("Data belum dapat dimuat. Pastikan Anda masuk dengan akun pemilik Site.");
      const promoData = await promoResponse.json() as { promos: Promo[] };
      const applicationData = await applicationResponse.json() as { applications: Application[] };
      const articleData = await articleResponse.json() as { articles: Article[] };
      setPromos(promoData.promos);
      setApplications(applicationData.applications);
      setArticles(articleData.articles);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Terjadi kendala saat memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const locationCount = useMemo(() => new Set(promos.map((promo) => `${promo.location}|${promo.city}`.toLowerCase())).size, [promos]);
  const setField = (key: keyof typeof emptyForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));

  function startEdit(promo: Promo) {
    setEditingId(promo.id);
    setForm({
      title: promo.title, location: promo.location, city: promo.city, category: promo.category,
      description: promo.description, imageUrl: promo.imageUrl, oldPrice: String(promo.oldPrice),
      price: String(promo.price), discountLabel: promo.discountLabel, active: promo.active === 1,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() { setForm(emptyForm); setEditingId(null); }
  function resetArticleForm() { setArticleForm(emptyArticle); setEditingArticleId(null); }

  async function savePromo(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setNotice("");
    const payload = { ...form, oldPrice: Number(form.oldPrice), price: Number(form.price) };
    try {
      const response = await fetch(editingId ? `/api/admin/promos?id=${editingId}` : "/api/admin/promos", {
        method: editingId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Promo belum berhasil disimpan.");
      resetForm(); await loadData(); setNotice("Promo tersimpan. Landing page akan memuat data terbaru.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Promo belum berhasil disimpan.");
    } finally { setBusy(false); }
  }

  async function deletePromo(id: number) {
    if (!window.confirm("Hapus promo ini dari landing page?")) return;
    const response = await fetch(`/api/admin/promos?id=${id}`, { method: "DELETE" });
    if (!response.ok) { setNotice("Promo belum berhasil dihapus."); return; }
    await loadData(); setNotice("Promo dihapus dari landing page.");
  }

  async function togglePromo(promo: Promo) {
    const response = await fetch(`/api/admin/promos?id=${promo.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...promo, active: promo.active !== 1 }),
    });
    if (!response.ok) { setNotice("Status promo belum berhasil diubah."); return; }
    await loadData(); setNotice("Status promo diperbarui.");
  }

  function startEditArticle(article: Article) {
    setEditingArticleId(article.id);
    setArticleForm({ title: article.title, slug: article.slug, excerpt: article.excerpt, body: article.body, category: article.category, keywords: article.keywords, coverImage: article.coverImage, metaDescription: article.metaDescription ?? "", ctaLabel: article.ctaLabel, ctaUrl: article.ctaUrl, published: article.published === 1 });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveArticle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    const payload = { ...articleForm, slug: articleForm.slug || makeSlug(articleForm.title) };
    try {
      const response = await fetch(editingArticleId ? `/api/admin/articles?id=${editingArticleId}` : "/api/admin/articles", {
        method: editingArticleId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Artikel belum berhasil disimpan.");
      resetArticleForm(); await loadData(); setNotice(payload.published ? "Artikel diterbitkan. Halaman blog dan sitemap SEO sudah diperbarui." : "Draft artikel tersimpan di dashboard.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Artikel belum berhasil disimpan."); }
    finally { setBusy(false); }
  }

  async function deleteArticle(id: number) {
    if (!window.confirm("Hapus artikel ini dari blog?")) return;
    const response = await fetch(`/api/admin/articles?id=${id}`, { method: "DELETE" });
    if (!response.ok) { setNotice("Artikel belum berhasil dihapus."); return; }
    await loadData(); setNotice("Artikel dihapus dari blog dan sitemap.");
  }

  async function toggleArticle(article: Article) {
    const response = await fetch(`/api/admin/articles?id=${article.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...article, published: article.published !== 1 }) });
    if (!response.ok) { setNotice("Status artikel belum berhasil diubah."); return; }
    await loadData(); setNotice("Status publikasi artikel diperbarui.");
  }

  if(!sectionRestored)return null;
  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <div className="admin-mobile-bar">
      <div className="admin-brand"><img src="/brand/easyticket-wordmark.png" alt="EasyTicket"/><span>SUPER ADMIN</span></div>
      <button ref={menuButton} className="admin-menu-toggle" type="button" aria-label={menuOpen?"Tutup menu Super Admin":"Buka menu Super Admin"} aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={()=>setMenuOpen(open=>!open)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{menuOpen?<><path d="M6 6l12 12M18 6 6 18"/></>:<><path d="M4 6h16M4 12h16M4 18h16"/></>}</svg></button>
      </div>
      {menuOpen&&<button className="admin-menu-scrim" aria-label="Tutup navigasi" onClick={()=>setMenuOpen(false)}/>}
      <nav id="admin-navigation" aria-label="Menu utama Super Admin" className={"admin-navigation"+(menuOpen?" is-open":"")}>
      <a className="admin-nav" href="/uat/">Ganti role / login UAT</a><div className="admin-menu-label">UMUM</div>
      <button className={tab === "overview" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("overview")} aria-current={tab==="overview"?"page":undefined}>◈ <span>Dashboard</span></button>
      {tab==="overview"&&subMenu(overviewMenus,overviewSection,setOverviewSection)}
      <div className="admin-menu-label">PENGELOLAAN PLATFORM</div>
      <button className={tab === "applications" ? "admin-nav active" : "admin-nav"} onClick={() => { chooseTab("applications"); void notifications.refresh(); }} aria-expanded={tab==="applications"}>▣ <span>Merchant</span>{tab !== "applications" && <NotificationBadge count={notificationCount("applications","approvals","tickets","listingRequests")}/>}</button>
      {tab==="applications"&&subMenu(merchantMenus,merchantSection,setMerchantSection)}
      <button className={tab === "promos" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("promos")} aria-expanded={tab==="promos"}>✦ <span>Promo Tiket</span>{tab !== "promos" && <NotificationBadge count={notificationCount("promoRequests")}/>}</button>
      {tab==="promos"&&subMenu(promoMenus,promoSection,setPromoSection)}
      <button className={tab === "management" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("management")} aria-expanded={tab==="management"}>⌘ <span>Operasional</span>{tab !== "management" && <NotificationBadge count={notificationCount("transactions","payouts")}/>}</button>
      {tab==="management"&&subMenu(operationsMenus,operationsSection,setOperationsSection)}
      <button className={tab === "affiliate" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("affiliate")}>↗ <span>Affiliate / Agent</span><NotificationBadge count={notificationCount("affiliate")}/></button>
      <button className={tab === "validation" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("validation")}>▣ <span>Validasi Tiket</span></button>
      <button className={tab === "articles" ? "admin-nav active" : "admin-nav"} onClick={() => chooseTab("articles")} aria-expanded={tab==="articles"}>✎ <span>Blog & Artikel</span></button>
      {tab==="articles"&&subMenu([["articles","Blog & Artikel"],["press","Press Release & Konten"]],articleSection,setArticleSection)}
      <div className="admin-menu-label">TIM INTERNAL</div><a className="admin-nav" href="/partner-hub/">Partner Hub</a>
      <button className={tab === "bd" ? "admin-nav active" : "admin-nav"} aria-current={tab==="bd"?"page":undefined} onClick={()=>chooseTab("bd")}>↗ <span>Performa BD & Pipeline</span></button>
      <div className="sidebar-bottom"><a href="/" target="_blank" rel="noopener" className="admin-public-link">↗ <span>Lihat Website</span></a><div className="admin-user"><span className="admin-avatar" aria-hidden="true">{adminName.charAt(0).toUpperCase()}</span><div><b>Super Admin</b><small>{adminName}</small></div></div></div>
      </nav>
    </aside>
    <section className="admin-main">
      <header className={tab === "overview" ? "admin-topbar dashboard-travel-banner" : "admin-topbar"}><div><span className="admin-eyebrow">EasyTicket / {({overview:"Dashboard",applications:"Merchant",promos:"Promo Tiket",management:"Operasional",affiliate:"Affiliate / Agent",validation:"Validasi Tiket",articles:"Blog & Artikel",bd:"Performa BD & Pipeline"})[tab]}</span><h1>{tab==="overview"?"Ringkasan EasyTicket":({applications:"Merchant",promos:"Promo Tiket",management:"Operasional",affiliate:"Affiliate / Agent",validation:"Validasi Tiket",articles:"Blog & Artikel",bd:"Performa BD & Pipeline"})[tab]}</h1><p>{tab==="overview"?"Pantau kondisi EasyTicket dan buka ringkasan untuk melihat detail.":"Ringkasan dan pengelolaan " + ({applications:"merchant",promos:"promo tiket",management:"operasional",affiliate:"affiliate dan agent",validation:"validasi tiket",articles:"blog dan artikel",bd:"tim Business Development"})[tab]}</p></div><div className="admin-top-actions"><NotificationBell feed={notifications} onOpen={openNotification}/><button className="refresh-button" onClick={() => {void loadData();void notifications.refresh();setContentRevision(n=>n+1)}}>↻ Segarkan data</button></div></header>
      {notice && <div className="admin-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Tutup pemberitahuan">×</button></div>}
      <div key={contentRevision} className="admin-content">
      {tab === "affiliate" ? <AffiliatePortal admin embedded />
       : tab === "overview" ? <ManagementDashboard key={"overview-"+overviewSection} section="dashboard" initialTab={overviewSection} hideNavigation />
       : tab === "bd" ? <ManagementDashboard key="bd" section="bd" initialTab="performance" hideNavigation />
       : tab === "validation" ? <ManagementDashboard key="validation" section="validation" initialTab="checkin" hideNavigation />
       : tab === "promos" ? promoSection === "checkoutPromos" ? <CheckoutPromos /> : <ManagementDashboard key={"promo-"+promoSection} section="promo" initialTab={promoSection} hideNavigation />
       : tab === "articles" ? articleSection==="press" ? <ManagementDashboard key="editorial" section="editorial" initialTab="content" hideNavigation /> : <ArticleEditor />
       : tab === "applications" ? <><MerchantSummary/>{merchantSection==="listingRequests" ? <PartnerHub embedded /> : merchantSection==="applications" ? <MerchantApproval /> : merchantSection==="bd" ? <ManagementDashboard key="merchant-bd" section="bd" initialTab="performance" hideNavigation /> : <ManagementDashboard key={merchantSection} section="merchant" initialTab={merchantSection} hideNavigation />}</>
       : <ManagementDashboard key={"operations-"+operationsSection} section="operations" initialTab={operationsSection} hideNavigation />}
      </div>
      <footer className="admin-footer">Promo dan artikel yang diterbitkan diperbarui otomatis di situs publik. Admin dibatasi ke akun pemilik Site.</footer>
    </section>
  </main>;
}
