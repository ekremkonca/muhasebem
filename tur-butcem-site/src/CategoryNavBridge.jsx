import React,{useEffect,useState}from'react';
import{createPortal}from'react-dom';
import{navigateTo,SITE_NAV_EVENT}from'./navigation.js';

const NavIcon=({name})=>{
  if(name==='Muhasebe')return <svg className="nav-icon nav-icon-accounting" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 6.5v11M7.7 10.2l6.7-2M7.7 13.1l6.7-2M9.5 17.5c3.9 0 6.4-1.9 6.8-5.1"/></svg>;
  if(name==='Varlıklar')return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h14.5A1.5 1.5 0 0 1 20 9v9.5A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-11Z"/><path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H17"/><path d="M15.5 12h4.5v4h-4.5a2 2 0 0 1 0-4Z"/><circle cx="16" cy="14" r=".5" fill="currentColor" stroke="none"/></svg>;
  if(name==='Rotalar')return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/><circle cx="15" cy="10" r="1.5"/></svg>;
  if(name==='Vergi')return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h7.5L19 8v12.5H7z"/><path d="M14.5 3.5V8H19"/><path d="M9.8 16.6l5.4-5.4"/><circle cx="10.4" cy="11.8" r="1.1"/><circle cx="14.6" cy="16" r="1.1"/></svg>;
  if(name==='Arşiv')return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16v13H4zM3 4h18v3H3z"/><path d="M9 11h6"/></svg>;
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M7.5 3.5v4M16.5 3.5v4M3.5 9.5h17"/><path d="M7.5 13h2M12 13h2M16.5 13h.1M7.5 17h2M12 17h2"/></svg>;
};

const LINKS=[
  {href:'/muhasebe/',label:'Muhasebe',title:'Muhasebe'},
  {href:'/varliklar/',label:'Varlıklar',title:'Varlıklar'},
  {href:'/takvim/',label:'Takvim',title:'Takvim'},
  {href:'/rota/',label:'Rotalar',title:'Rota Defteri'},
  {href:'/vergi/',label:'Vergi',title:'Vergi ve stopaj'}
];
const TITLES={'Arşiv':'Sezon Arşivi'};
const pageKey=()=>{
  const path=(location.pathname||'/').replace(/^\/+|\/+$/g,'');
  if(path.startsWith('varliklar'))return'Varlıklar';
  if(path.startsWith('takvim'))return'Takvim';
  if(path.startsWith('rota'))return'Rotalar';
  if(path.startsWith('arsiv'))return'Arşiv';
  if(path.startsWith('vergi')||path.startsWith('yakinda'))return'Vergi';
  return'Muhasebe';
};

// Sidebar is used on wide screens; narrower screens keep the established
// header / bottom navigation so mobile behaviour does not change.
const SIDEBAR_QUERY='(min-width:1100px)';

// The sidebar's sign-out simply presses the page's own sign-out button, so the
// exact existing logic (session cleanup, Android PIN clearing, redirect) runs.
const signOut=()=>{
  const button=document.querySelector('.v7-header [aria-label="Çıkış yap"]');
  if(button){button.click();return}
  window.location.replace('/muhasebe/');
};

function LogoutIcon(){return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"/></svg>}

export default function CategoryNavBridge(){
  const[active,setActive]=useState(pageKey);
  const[header,setHeader]=useState(null);
  const[mobile,setMobile]=useState(()=>window.matchMedia('(max-width:760px)').matches);
  const[wide,setWide]=useState(()=>window.matchMedia(SIDEBAR_QUERY).matches);
  const[hasHeader,setHasHeader]=useState(false);
  const[tapped,setTapped]=useState({label:'',n:0});
  useEffect(()=>{if(!tapped.label)return;const t=setTimeout(()=>setTapped({label:'',n:0}),520);return()=>clearTimeout(t)},[tapped]);
  useEffect(()=>{
    const sync=()=>setActive(pageKey());
    window.addEventListener('popstate',sync);
    window.addEventListener(SITE_NAV_EVENT,sync);
    return()=>{window.removeEventListener('popstate',sync);window.removeEventListener(SITE_NAV_EVENT,sync)};
  },[]);
  useEffect(()=>{
    const sync=()=>{const el=document.querySelector('.v7-header');setHeader(el);setHasHeader(Boolean(el))};
    sync();
    const observer=new MutationObserver(sync);
    observer.observe(document.getElementById('root'),{childList:true,subtree:true});
    return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const queries=[[window.matchMedia('(max-width:760px)'),setMobile],[window.matchMedia(SIDEBAR_QUERY),setWide]];
    const handlers=queries.map(([query,set])=>{const h=()=>set(query.matches);h();query.addEventListener('change',h);return[query,h]});
    return()=>handlers.forEach(([query,h])=>query.removeEventListener('change',h));
  },[]);
  // Shell class only while a signed-in page header exists, so the PIN screens stay full width.
  useEffect(()=>{
    const on=wide&&hasHeader;
    document.documentElement.classList.toggle('ab-has-sidebar',on);
    return()=>document.documentElement.classList.remove('ab-has-sidebar');
  },[wide,hasHeader]);
  const go=(event,href,label)=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    // Short tap feedback on the bottom bar: icon pop + soft ring + tiny haptic.
    if(label)setTapped(current=>({label,n:current.n+1}));
    try{navigator.vibrate?.(8)}catch{}
    navigateTo(href);
  };
  const links=LINKS.map(({href,label})=><a key={tapped.label===label?`${label}-${tapped.n}`:label} href={href} className={[active===label?'active':'',tapped.label===label?'nav-tap':''].filter(Boolean).join(' ')||undefined} data-tap={tapped.label===label?tapped.n:undefined} aria-current={active===label?'page':undefined} onClick={event=>go(event,href,label)} title={label}><NavIcon name={label}/><span className="nav-label">{label}</span></a>);
  const current=LINKS.find(link=>link.label===active)||(TITLES[active]?{title:TITLES[active]}:LINKS[0]);

  if(wide){
    if(!hasHeader)return null;
    return <>
      {createPortal(<aside className="ab-sidebar" aria-label="Kenar menüsü">
        <a className="ab-brand" href="/muhasebe/" onClick={event=>go(event,'/muhasebe/')}>
          <span className="ab-brand-mark"><img src="/ek-logo-clean.png" alt="" /></span>
          <span className="ab-brand-name">Rehberlik<small>Muhasebe</small></span>
        </a>
        <nav className="global-category-nav ab-nav" aria-label="Ana sayfalar">{links}</nav>
        <button type="button" className="ab-logout" onClick={signOut}><LogoutIcon/><span className="nav-label">Çıkış</span></button>
      </aside>,document.body)}
      {header&&createPortal(<h1 className="ab-page-title">{current.title}</h1>,header)}
    </>;
  }
  const target=mobile?document.body:header;
  return target?createPortal(<div className="global-category-nav-host"><nav className="global-category-nav" aria-label="Ana sayfalar">{links}</nav></div>,target):null;
}
