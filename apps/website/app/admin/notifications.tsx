"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./notifications.css";

export type NotificationSection = "listingRequests" | "applications" | "promoRequests" | "approvals" | "tickets" | "affiliate" | "payouts" | "transactions";
type Notification = { id: string; section: NotificationSection; title: string; detail: string; createdAt: string; read: number };

export function useAdminNotifications() {
  const [items, setItems] = useState<Notification[]>([]);
  const [error, setError] = useState("");
  const revision = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++revision.current;
    try {
      const response = await fetch("/api/admin/notifications/", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json() as { notifications: Notification[]; unavailable?: number };
      if (current === revision.current) { setItems(data.notifications); setError(data.unavailable ? "Sebagian notifikasi belum dapat dimuat." : ""); }
    } catch {
      if (current === revision.current) setError("Notifikasi belum dapat dimuat.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("easyticket:merchant-change", refresh);
    return () => {
      ++revision.current;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("easyticket:merchant-change", refresh);
    };
  }, [refresh]);

  async function markRead(id?: string) {
    try {
      const response = await fetch("/api/admin/notifications/", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : { all: true }),
      });
      if (!response.ok) throw new Error();
      ++revision.current;
      setItems(current => current.map(item => !id || item.id === id ? { ...item, read: 1 } : item));
      setError("");
      void refresh();
      return true;
    } catch {
      setError("Status baca belum tersimpan. Coba lagi.");
      return false;
    }
  }

  const unread = items.filter(item => !item.read);
  return { items, error, refresh, markRead, unread };
}

export function NotificationBadge({ count }: { count: number }) {
  return count > 0 ? <span className="admin-notification-badge" aria-label={`${count} belum dibaca`}>{count > 99 ? "99+" : count}</span> : null;
}

export function NotificationBell({ feed, onOpen }: {
  feed: ReturnType<typeof useAdminNotifications>;
  onOpen: (section: NotificationSection) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function read(item?: Notification) {
    setSaving(true);
    const saved = item?.read || await feed.markRead(item?.id);
    setSaving(false);
    if (saved && item) { setOpen(false); onOpen(item.section); }
  }

  return <div ref={root} className="admin-notification">
    <button ref={trigger} type="button" className="admin-notification-trigger" aria-label={`Notifikasi, ${feed.unread.length} belum dibaca`} aria-expanded={open} aria-controls="admin-notification-panel" onClick={() => { if (!open) void feed.refresh(); setOpen(!open); }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
      <NotificationBadge count={feed.unread.length}/>
    </button>
    {open && <section id="admin-notification-panel" className="admin-notification-panel" aria-label="Notifikasi Super Admin">
      <header><strong>Notifikasi</strong><button type="button" disabled={saving || !feed.unread.length} onClick={() => void read()}>Tandai semua dibaca</button></header>
      {feed.error && <p role="status">{feed.error}</p>}
      {!feed.items.length && !feed.error && <p>Belum ada pengajuan untuk ditinjau.</p>}
      <ul>{feed.items.map(item => <li key={item.id}>
        <button type="button" disabled={saving} className={item.read ? "" : "is-unread"} onClick={() => void read(item)}>
          <strong>{item.title}</strong><span>{item.detail}</span><small>{item.read ? "Dibaca" : "Belum dibaca"}</small>
        </button>
      </li>)}</ul>
    </section>}
  </div>;
}
