import React from "react";
import { navigateTo } from "./navigation.js";
import "./styles/finance-saas-shell.css";

const NAV = [
  { group: "GENEL", items: [
    { label: "Genel Bakış", href: "/muhasebe/", icon: "◫", match: ["/muhasebe"] },
    { label: "Muhasebe Girdileri", href: "/muhasebe/", icon: "↗", match: ["/muhasebe"] },
    { label: "Varlıklar ve Fonlar", href: "/varliklar/", icon: "▤", match: ["/varliklar"] },
  ]},
  { group: "PLANLAMA", items: [
    { label: "Takvim", href: "/takvim/", icon: "▦", match: ["/takvim"] },
    { label: "Rota Defteri", href: "/rota/", icon: "⌁", match: ["/rota"] },
    { label: "Sezon Arşivi", href: "/arsiv/", icon: "▣", match: ["/arsiv"] },
  ]},
];

const pageTitle = path => ({
  "/muhasebe": "Finansal Genel Bakış",
  "/varliklar": "Varlıklar ve Fonlar",
  "/takvim": "Takvim ve Planlama",
  "/rota": "Rota Defteri",
  "/arsiv": "Sezon Arşivi",
}[path] || "Finans Yönetimi");

export default function FinanceSaasShell({ path, children }) {
  const current = (path || "/muhasebe").replace(/\/+$/, "") || "/muhasebe";
  const title = pageTitle(current);
  const go = href => navigateTo(href);
  return <div className="finance-saas">
    <aside className="finance-saas-sidebar">
      <a className="finance-saas-brand" href="/muhasebe/" onClick={e => {e.preventDefault();go("/muhasebe/")}}>
        <span className="finance-saas-brand-mark">EK</span>
        <span><strong>EK Finance</strong><small>FINANCE WORKSPACE</small></span>
      </a>
      <div className="finance-saas-workspace"><span className="finance-saas-avatar">EK</span><span><strong>Çalışma Alanı</strong><small>Kişisel finans</small></span><b>⌄</b></div>
      <nav aria-label="Ana navigasyon">
        {NAV.map(section => <section className="finance-saas-nav-group" key={section.group}>
          <small>{section.group}</small>
          {section.items.map(item => {
            const active = item.match.includes(current);
            return <a key={item.href + item.label} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}
              onClick={e => {e.preventDefault();go(item.href)}}><i>{item.icon}</i><span>{item.label}</span>{active && <b/>}</a>;
          })}
        </section>)}
      </nav>
      <div className="finance-saas-sidebar-bottom">
        <div className="finance-saas-security"><span>●</span><div><strong>Veriler güvende</strong><small>Güvenli oturum aktif</small></div></div>
        <div className="finance-saas-profile"><span className="finance-saas-avatar">EK</span><div><strong>Hesabım</strong><small>Yönetici</small></div><span>•••</span></div>
      </div>
    </aside>
    <div className="finance-saas-main">
      <div className="finance-saas-topbar">
        <div><span>WORKSPACE</span><b>/</b><strong>{title}</strong></div>
        <div className="finance-saas-topbar-right"><span className="finance-saas-live"><i/> Sistem aktif</span><span className="finance-saas-top-avatar">EK</span></div>
      </div>
      <div className="finance-saas-content">{children}</div>
    </div>
  </div>;
}
