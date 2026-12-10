import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

// Phone-first "Hızlı kayıt" bottom sheet: tour, amount, currency, status.
// Recent tours and agencies are offered as one-tap chips; picking a tour
// pre-fills the agency and currency it was last used with.
const TYPES=[['Tur Geliri','💵 Tur'],['Bahşiş','🪙 Bahşiş'],['Komisyon','🤝 Komisyon'],['Tur Masrafı','🧾 Masraf']];
const CURRENCIES=[['TRY','₺'],['EUR','€'],['USD','$'],['GBP','£']];
const fold=v=>String(v??'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i').trim();
const isoToday=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};

function recent(rows,key,limit=6){
 const seen=new Map();
 for(const r of [...rows].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.created_at||'').localeCompare(String(a.created_at||'')))){
  const v=String(r[key]||'').trim();const k=fold(v);
  if(v&&!seen.has(k))seen.set(k,{value:v,row:r});
 }
 return [...seen.values()].slice(0,limit===Infinity?undefined:limit);
}

export default function QuickEntry({rows,currency,onSave,onOpenFull}){
 const [open,setOpen]=useState(false);
 const blank=()=>({tour:'',agency:'',amount:'',currency:recent(rows,'currency',1)[0]?.value||currency||'TRY',status:'Ödendi',type:'Tur Geliri',date:isoToday()});
 const [form,setForm]=useState(blank),[busy,setBusy]=useState(false),[error,setError]=useState(''),[hint,setHint]=useState('');
 const amountRef=useRef(null);
 const set=(k,v)=>setForm(f=>({...f,[k]:v}));
 const allTours=useMemo(()=>recent(rows.filter(r=>r.tour),'tour',Infinity),[rows]);
 const recentAgencies=useMemo(()=>recent(rows,'agency',6),[rows]);
 const tourChips=useMemo(()=>{const q=fold(form.tour);const list=q?allTours.filter(t=>fold(t.value).includes(q)&&fold(t.value)!==q):allTours;return list.slice(0,6)},[allTours,form.tour]);

 useEffect(()=>{
  if(!open)return;
  const onKey=e=>{if(e.key==='Escape'&&!busy)setOpen(false)};
  document.addEventListener('keydown',onKey);document.body.classList.add('qe-open');
  return()=>{document.removeEventListener('keydown',onKey);document.body.classList.remove('qe-open')};
 },[open,busy]);

 const start=()=>{setForm(blank());setError('');setHint('');setOpen(true)};
 const pickTour=item=>{
  const last=item.row;
  setForm(f=>({...f,tour:item.value,agency:f.agency||last.agency||'',currency:last.currency||f.currency,type:last.type&&TYPES.some(([t])=>t===last.type)?last.type:f.type}));
  setHint(Number(last.amount)?`Son tutar: ${Number(last.amount).toLocaleString('tr-TR')} ${last.currency||''}`:'');
  setTimeout(()=>amountRef.current?.focus(),30);
 };
 const submit=async e=>{
  e.preventDefault();
  const amount=Number(String(form.amount).replace(',','.'));
  if(!(amount>0)){setError('Tutar gir.');amountRef.current?.focus();return}
  setBusy(true);setError('');
  try{
   await onSave({id:'',date:form.date||isoToday(),tour:form.tour.trim()||form.agency.trim()||(form.type==='Tur Geliri'?'Tur planı':form.type),guest:'',agency:form.agency.trim(),ship:'',type:form.type,amount,currency:form.currency,status:form.status,due_date:'',paid_amount:'',tags:'',note:''});
   setOpen(false);
  }catch(err){setError(err?.message||'Kayıt eklenemedi.')}finally{setBusy(false)}
 };
 const symbol=CURRENCIES.find(([c])=>c===form.currency)?.[1]||form.currency;

 return <>
  <button type="button" className="qe-fab" onClick={start} aria-label="Hızlı kayıt ekle" title="Hızlı kayıt">
   <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
  </button>
  {open&&createPortal(<div className="qe-backdrop" role="dialog" aria-modal="true" aria-labelledby="qe-title" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setOpen(false)}}>
   <form className="qe-sheet" onSubmit={submit} noValidate>
    <header className="qe-head"><h2 id="qe-title">Hızlı kayıt</h2><label className="qe-date"><span className="sr-only">Tarih</span><input type="date" value={form.date} onChange={e=>set('date',e.target.value)} disabled={busy}/></label><button type="button" className="qe-x" aria-label="Kapat" onClick={()=>setOpen(false)} disabled={busy}>×</button></header>

    <div className="qe-types" role="radiogroup" aria-label="Kayıt türü">{TYPES.map(([t,label])=><button type="button" role="radio" aria-checked={form.type===t} key={t} className={form.type===t?'on':''} onClick={()=>set('type',t)} disabled={busy}>{label}</button>)}</div>

    <label className="qe-field"><span>Tur</span><input value={form.tour} onChange={e=>{set('tour',e.target.value);setHint('')}} placeholder="Örn. Efes Antik Kent" maxLength={80} autoComplete="off" enterKeyHint="next" disabled={busy}/></label>
    {tourChips.length>0&&<div className="qe-chips" aria-label="Son turlar">{tourChips.map(t=><button type="button" key={t.value} onClick={()=>pickTour(t)} disabled={busy}>{t.value}</button>)}</div>}

    <label className="qe-field"><span>Acenta</span><input value={form.agency} onChange={e=>set('agency',e.target.value)} placeholder="Acenta adı" maxLength={60} autoComplete="off" disabled={busy}/></label>
    {recentAgencies.length>0&&<div className="qe-chips" aria-label="Son acentalar">{recentAgencies.map(a=><button type="button" key={a.value} className={fold(form.agency)===fold(a.value)?'on':''} onClick={()=>set('agency',a.value)} disabled={busy}>{a.value}</button>)}</div>}

    <div className="qe-amount">
     <label className="qe-field"><span>Tutar</span><div className="qe-amount-box"><i aria-hidden="true">{symbol}</i><input ref={amountRef} type="text" inputMode="decimal" value={form.amount} onChange={e=>set('amount',e.target.value.replace(/[^0-9.,]/g,''))} placeholder="0" aria-label="Tutar" enterKeyHint="done" disabled={busy}/></div></label>
     <div className="qe-cur" role="radiogroup" aria-label="Para birimi">{CURRENCIES.map(([c,s])=><button type="button" role="radio" aria-checked={form.currency===c} key={c} className={form.currency===c?'on':''} onClick={()=>set('currency',c)} disabled={busy}>{s}<em>{c}</em></button>)}</div>
    </div>
    {hint&&<p className="qe-hint">{hint}</p>}

    <div className="qe-status" role="radiogroup" aria-label="Durum">
     <button type="button" role="radio" aria-checked={form.status==='Ödendi'} className={form.status==='Ödendi'?'on paid':''} onClick={()=>set('status','Ödendi')} disabled={busy}>✓ Ödendi</button>
     <button type="button" role="radio" aria-checked={form.status==='Ödenmedi'} className={form.status==='Ödenmedi'?'on due':''} onClick={()=>set('status','Ödenmedi')} disabled={busy}>⏳ Bekliyor</button>
    </div>

    {error&&<p className="qe-error" role="alert">{error}</p>}
    <footer className="qe-foot">
     {onOpenFull&&<button type="button" className="qe-more" onClick={()=>{setOpen(false);onOpenFull()}} disabled={busy}>Detaylı form</button>}
     <button className="qe-save" disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button>
    </footer>
   </form>
  </div>,document.body)}
 </>;
}
