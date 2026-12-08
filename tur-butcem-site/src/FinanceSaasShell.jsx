import React from "react";
import { navigateTo } from "./navigation.js";
import "./styles/finance-saas-shell.css";

const NAV = [
  { group: "ÇALIŞMA ALANI", items: [
    { label: "Genel Bakış", sub: "Muhasebe ve kayıtlar", href: "/muhasebe/", icon: "grid", match: ["/muhasebe"] },
    { label: "Varlıklar", sub: "Fonlar ve nakit", href: "/varliklar/", icon: "wallet", match: ["/varliklar"] },
  ]},
  { group: "OPERASYON", items: [
    { label: "Takvim", sub: "Turlar ve etkinlikler", href: "/takvim/", icon: "calendar", match: ["/takvim"] },
    { label: "Rota Defteri", sub: "Tur içerikleri", href: "/rota/", icon: "route", match: ["/rota"] },
  ]},
  { group: "KAYIT YÖNETİMİ", items: [
    { label: "Sezon Arşivi", sub: "Geçmiş dönemler", href: "/arsiv/", icon: "archive", match: ["/arsiv"] },
  ]},
];
const TITLES = {
  "/muhasebe": ["Genel Bakış", "Finansal durum ve muhasebe kayıtları"],
  "/varliklar": ["Varlıklar", "Fon, mevduat ve nakit pozisyonu"],
  "/takvim": ["Takvim", "Tur planları ve yaklaşan etkinlikler"],
  "/rota": ["Rota Defteri", "Rehberlik rotaları ve anlatım notları"],
  "/arsiv": ["Sezon Arşivi", "Kapanan sezonlar ve geçmiş kayıtlar"],
};
function NavIcon({ name }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2.5"/><path d="M3 9h18M16 14h.01"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/></>,
    route: <><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h3a3 3 0 0 0 3-3V9a3 3 0 0 1 3-3"/></>,
    archive: <><path d="M4 4h16v4H4zM5 8v12h14V8m-9 4h4"/></>,
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}
export default function FinanceSaasShell({ path, children }) {
  const current = (path || "/muhasebe").replace(/\/+$/, "") || "/muhasebe";
  const titlePair = TITLES[current] || TITLES["/muhasebe"];
  const title = titlePair[0], subtitle = titlePair[1];
  const go = href => navigateTo(href);
  const today = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return <div className="finance-saas">
    <aside className="finance-saas-sidebar">
      <a className="finance-saas-brand" href="/muhasebe/" onClick={event => { event.preventDefault(); go("/muhasebe/"); }}>
        <span className="finance-saas-brand-mark">EK</span>
        <span className="finance-saas-brand-copy"><strong>EK Finance</strong><small>FINANCIAL WORKSPACE</small></span>
      </a>
      <div className="finance-saas-workspace"><span className="finance-saas-avatar">EK</span><span className="finance-saas-workspace-copy"><strong>Rehberlik Muhasebe</strong><small>Kişisel çalışma alanı</small></span><span className="finance-saas-workspace-chevron">⌄</span></div>
      <nav className="finance-saas-navigation" aria-label="Ana navigasyon">
        {NAV.map(section => <section className="finance-saas-nav-group" key={section.group}>
          <small className="finance-saas-nav-label">{section.group}</small>
          {section.items.map(item => {
            const active = item.match.includes(current);
            return <a key={item.href} href={item.href} className={"finance-saas-nav-link" + (active ? " active" : "")} aria-current={active ? "page" : undefined}
              onClick={event => { event.preventDefault(); go(item.href); }}>
              <span className="finance-saas-nav-icon"><NavIcon name={item.icon}/></span>
              <span className="finance-saas-nav-copy"><strong>{item.label}</strong><small>{item.sub}</small></span>
              {active && <i className="finance-saas-nav-active"/>}
            </a>;
          })}
        </section>)}
      </nav>
      <div className="finance-saas-sidebar-bottom">
        <div className="finance-saas-security"><span className="finance-saas-security-icon">✓</span><div><strong>Güvenli oturum</strong><small>Veri bağlantısı aktif</small></div><i/></div>
        <div className="finance-saas-profile"><span className="finance-saas-avatar">EK</span><div><strong>Yönetici hesabı</strong><small>EK Finance</small></div><span className="finance-saas-profile-menu">•••</span></div>
      </div>
    </aside>
    <div className="finance-saas-main">
      <div className="finance-saas-topbar">
        <div className="finance-saas-breadcrumb"><span>EK FINANCE</span><b>/</b><strong>{title}</strong></div>
        <div className="finance-saas-topbar-right"><span className="finance-saas-date">{today}</span><span className="finance-saas-live"><i/> Sistem aktif</span><span className="finance-saas-top-avatar">EK</span></div>
      </div>
      <div className="finance-saas-page-heading"><div><span>ÇALIŞMA ALANI <b>/</b> {title.toLocaleUpperCase("tr-TR")}</span><h1>{title}</h1><p>{subtitle}</p></div><div className="finance-saas-heading-status"><i/> Güncel veriler</div></div>
      <div className="finance-saas-content">{children}</div>
    </div>
    <nav className="finance-saas-mobile-nav" aria-label="Mobil navigasyon">
      {NAV.flatMap(section => section.items).map(item => {
        const active = item.match.includes(current);
        return <a key={item.href} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}
          onClick={event => { event.preventDefault(); go(item.href); }}><NavIcon name={item.icon}/><span>{item.label}</span></a>;
      })}
    </nav>
  </div>;
}