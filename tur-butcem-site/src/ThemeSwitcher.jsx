import React,{useEffect,useId,useRef,useState}from'react';
import'./styles/themes.css';
import'./styles/neon-calendar-fix.css';
import'./styles/privacy.css';
import{FX_EVENT,fxEnabled,motionForced,reducedMotion,setFxEnabled,setMotionForced}from'./fx.js';

const THEMES=[
 ['emerald','Sage Modern','#0f9f72'],
 ['ocean','Buz Mavisi','#2387d9'],
 ['royal','Royal Blue','#4355d9'],
 ['violet','Lavanta','#8759d6'],
 ['fuchsia','Berry','#d44786'],
 ['coral','Terracotta','#e86f50'],
 ['sunset','Sıcak Kum','#d98b26'],
 ['pearl','Kristal Beyaz','#f4f8ff'],
 ['neon','Midnight Neon','#00b8df']
];
const THEME_KEY='muhasebe-theme';
const MODE_KEY='muhasebe-color-mode';
const PRIVACY_KEY='muhasebe-balances-hidden';
const THEME_EVENT='muhasebe:theme-change';
const MODE_EVENT='muhasebe:mode-change';
const MONEY_RE=/-?(?:(?:₺|\$|€|£)\s*\d[\d.\u00a0\u202f ]*(?:,\d{1,6})?|\d[\d.\u00a0\u202f ]*(?:,\d{1,6})?\s*(?:TL|₺|\$|€|£))/gi;
let privacyObserver=null;
const originals=new Map();

const getInitialTheme=()=>{try{const saved=localStorage.getItem(THEME_KEY);return THEMES.some(([id])=>id===saved)?saved:'ocean'}catch{return'ocean'}};
const getInitialMode=()=>{try{return localStorage.getItem(MODE_KEY)==='dark'?'dark':'light'}catch{return'light'}};
const skipped=node=>Boolean(node?.parentElement?.closest('script,style,input,textarea,select,option,.privacy-trigger'));
const hasMoney=text=>{MONEY_RE.lastIndex=0;return MONEY_RE.test(text||'')};
const maskText=node=>{if(!node||node.nodeType!==Node.TEXT_NODE||skipped(node)||!hasMoney(node.data))return;originals.set(node,node.data);MONEY_RE.lastIndex=0;node.data=node.data.replace(MONEY_RE,'••••')};
const maskTree=root=>{if(!root)return;if(root.nodeType===Node.TEXT_NODE){maskText(root);return}const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode()))maskText(node)};
const startPrivacy=()=>{document.documentElement.dataset.balances='hidden';maskTree(document.body);privacyObserver?.disconnect();privacyObserver=new MutationObserver(mutations=>{privacyObserver?.disconnect();for(const mutation of mutations){if(mutation.type==='characterData'){const node=mutation.target;if(hasMoney(node.data)){originals.set(node,node.data);maskText(node)}}else{mutation.addedNodes.forEach(maskTree)}}privacyObserver?.observe(document.body,{subtree:true,childList:true,characterData:true})});privacyObserver.observe(document.body,{subtree:true,childList:true,characterData:true})};
const stopPrivacy=()=>{privacyObserver?.disconnect();privacyObserver=null;document.documentElement.dataset.balances='visible';for(const[node,value]of originals){if(node.isConnected)node.data=value}originals.clear()};

function EyeIcon({hidden}){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{hidden?<><path d="M3 3l18 18"/><path d="M10.6 10.7a2 2 0 0 0 2.7 2.7"/><path d="M9.9 4.2A10.8 10.8 0 0 1 12 4c5.2 0 8.6 4.2 9.5 6-.5 1-1.5 2.5-3 3.8"/><path d="M6.2 6.3C4.4 7.6 3.2 9.4 2.5 11c.9 1.8 4.3 6 9.5 6 1.2 0 2.3-.2 3.3-.6"/></>:<><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></>}</svg>}
function PaletteIcon(){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 1.5-3.3 1.9 1.9 0 0 1 1.4-3.2H18a3 3 0 0 0 3-3A8.5 8.5 0 0 0 12 3z"/><circle cx="7.5" cy="10" r=".8" fill="currentColor" stroke="none"/><circle cx="10" cy="6.8" r=".8" fill="currentColor" stroke="none"/><circle cx="14.2" cy="6.6" r=".8" fill="currentColor" stroke="none"/></svg>}
function ModeIcon({dark}){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{dark?<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.7 6.7 0 0 0 21 12.8z"/>:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>}</svg>}

export default function ThemeSwitcher(){
 const panelId=useId(),triggerRef=useRef(null);
 const[fx,setFx]=useState(fxEnabled),[forced,setForced]=useState(motionForced),osReduced=reducedMotion();
 useEffect(()=>{const sync=e=>{setFx(Boolean(e.detail));setForced(motionForced())};window.addEventListener(FX_EVENT,sync);return()=>window.removeEventListener(FX_EVENT,sync)},[]);
 const[theme,setTheme]=useState(getInitialTheme),[mode,setMode]=useState(getInitialMode),[open,setOpen]=useState(false),[hidden,setHidden]=useState(()=>{try{return localStorage.getItem(PRIVACY_KEY)==='1'}catch{return false}}),ref=useRef();
 useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem(THEME_KEY,theme)}catch{}window.dispatchEvent(new CustomEvent(THEME_EVENT,{detail:theme}))},[theme]);
 const effectiveMode=mode;
 useEffect(()=>{document.documentElement.dataset.mode=effectiveMode;try{localStorage.setItem(MODE_KEY,mode)}catch{}window.dispatchEvent(new CustomEvent(MODE_EVENT,{detail:effectiveMode}))},[mode,effectiveMode]);
 useEffect(()=>{const onTheme=e=>e.detail&&e.detail!==theme&&setTheme(e.detail);const onMode=e=>e.detail&&e.detail!==mode&&setMode(e.detail);window.addEventListener(THEME_EVENT,onTheme);window.addEventListener(MODE_EVENT,onMode);return()=>{window.removeEventListener(THEME_EVENT,onTheme);window.removeEventListener(MODE_EVENT,onMode)}},[theme,mode]);
 useEffect(()=>{const close=e=>!ref.current?.contains(e.target)&&setOpen(false);document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);
 useEffect(()=>{if(!open)return;const escape=e=>{if(e.key==='Escape'){setOpen(false);triggerRef.current?.focus()}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape)},[open]);
 useEffect(()=>{try{localStorage.setItem(PRIVACY_KEY,hidden?'1':'0')}catch{}hidden?startPrivacy():stopPrivacy();return()=>{privacyObserver?.disconnect()}},[hidden]);
 const current=THEMES.find(x=>x[0]===theme)||THEMES[0],dark=effectiveMode==='dark';
 return <div className="theme-menu v8-theme-menu" ref={ref}>
  <button ref={triggerRef} className="theme-trigger theme-icon-trigger" type="button" onClick={()=>setOpen(x=>!x)} title="Tema rengini değiştir" aria-label={`Tema rengini değiştir. Seçili: ${current[1]}`} aria-expanded={open} aria-controls={open?panelId:undefined}><PaletteIcon/><i className="theme-current-dot" style={{'--theme-dot':current[2]}}/><span className="mobile-tool-label">Tema</span></button>
  <button className={`privacy-trigger v8-privacy-trigger${hidden?' active':''}`} type="button" onClick={()=>setHidden(x=>!x)} title={hidden?'Bakiyeleri göster':'Bakiyeleri gizle'} aria-label={hidden?'Bakiyeleri göster':'Bakiyeleri gizle'} aria-pressed={hidden}><EyeIcon hidden={hidden}/><span className="mobile-tool-label">{hidden?'Göster':'Gizle'}</span></button>
  <button className={`mode-trigger v8-mode-trigger${dark?' active':''}`} type="button" onClick={()=>setMode(dark?'light':'dark')} title={dark?'Açık moda geç':'Koyu moda geç'} aria-label={dark?'Açık moda geç':'Koyu moda geç'} aria-pressed={dark}><ModeIcon dark={dark}/><span className="mobile-tool-label">{dark?'Açık mod':'Koyu mod'}</span></button>
  {open&&<div id={panelId} className="theme-panel v8-theme-panel theme-preview-panel" role="group" aria-label="Tema renkleri">{THEMES.map(([id,name,color])=><button key={id} type="button" className={theme===id?'active':''} style={{'--preview-color':color}} aria-pressed={theme===id} onClick={()=>{setTheme(id);setOpen(false);triggerRef.current?.focus()}}><i style={{'--theme-dot':color}}/><span>{name}<small>Önizleme</small></span></button>)}<button type="button" className={`abx-fx-toggle${fx?' active':''}`} aria-pressed={fx} onClick={()=>setFxEnabled(!fx)}><i aria-hidden="true">✦</i><span>Efektler<small>{fx?'Açık · animasyon ve cam görünüm':'Kapalı · sade görünüm'}</small></span><b aria-hidden="true"/></button>{fx&&osReduced&&<button type="button" className={`abx-fx-toggle${forced?' active':''}`} aria-pressed={forced} onClick={()=>setMotionForced(!forced)}><i aria-hidden="true">↻</i><span>Animasyonları göster<small>{forced?'Açık · sistem ayarı yok sayılıyor':'Windows animasyonları kapalı olduğu için durgun'}</small></span><b aria-hidden="true"/></button>}</div>}
 </div>
}

