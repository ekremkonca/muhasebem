import React,{useEffect,useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import {saveHomeCash} from './api';

const CURRENCIES=[
 {code:'TRY',symbol:'₺',name:'Türk lirası'},
 {code:'USD',symbol:'$',name:'Dolar'},
 {code:'EUR',symbol:'€',name:'Euro'},
 {code:'GBP',symbol:'£',name:'Sterlin'},
];
const symbolOf=code=>CURRENCIES.find(c=>c.code===code)?.symbol||code;
const fmt=(value,digits=2)=>Number(value||0).toLocaleString('tr-TR',{minimumFractionDigits:digits,maximumFractionDigits:digits});

export default function HomeCashEditor({balances,onSave,rates}) {
 const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const change=(i,key,value)=>setDraft(xs=>xs.map((x,j)=>j===i?{...x,[key]:value}:x));
 const rate=code=>Number(rates?.[code])||(code==='TRY'?1:0);
 const total=useMemo(()=>(draft||[]).reduce((sum,x)=>sum+(Number(x.amount)||0)*rate(x.code),0),[draft,rates]);
 const byCode=useMemo(()=>CURRENCIES.map(c=>({...c,sum:(draft||[]).filter(x=>x.code===c.code).reduce((s,x)=>s+(Number(x.amount)||0),0)})).filter(c=>c.sum>0),[draft]);

 useEffect(()=>{
  if(!draft)return;
  const onKey=e=>{if(e.key==='Escape'&&!busy)setDraft(null)};
  document.addEventListener('keydown',onKey);
  document.body.classList.add('hce-open');
  return()=>{document.removeEventListener('keydown',onKey);document.body.classList.remove('hce-open')};
 },[draft,busy]);

 async function save(e){e.preventDefault();setBusy(true);setError('');try{const result=await saveHomeCash(draft.map(x=>({...x,amount:Number(x.amount)})));onSave(result.balances);setDraft(null);}catch(e){setError(e.message);}finally{setBusy(false);}}

 return <><button type="button" className="hce-trigger" aria-label="EV KASA düzenle" title="EV KASA düzenle" onClick={()=>{setDraft(balances.map(x=>({...x})));setError('');}}>
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
 </button>
 {draft&&createPortal(<div className="hce-backdrop" role="dialog" aria-modal="true" aria-labelledby="hce-title" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDraft(null)}}>
  <form className="hce-sheet" onSubmit={save}>
   <header className="hce-head">
    <span className="hce-badge" aria-hidden="true">🏠</span>
    <div><h2 id="hce-title">EV KASA</h2><p>Evdeki nakit bakiyeler · güncel kurla toplanır</p></div>
    <button type="button" className="hce-close" aria-label="Kapat" disabled={busy} onClick={()=>setDraft(null)}>×</button>
   </header>

   <section className="hce-total" aria-live="polite">
    <small>Toplam (TL karşılığı)</small>
    <strong>₺{fmt(total)}</strong>
    <div className="hce-chips">{byCode.length?byCode.map(c=><span key={c.code}><b>{c.symbol}</b>{fmt(c.sum)}</span>):<span>Henüz bakiye yok</span>}</div>
   </section>

   <div className="hce-list">
    {draft.map((x,i)=><article className="hce-row" key={i}>
     <div className="hce-row-top">
      <div className="hce-seg" role="radiogroup" aria-label={`Para birimi ${i+1}`}>
       {CURRENCIES.map(c=><button type="button" key={c.code} role="radio" aria-checked={x.code===c.code} title={c.name} className={x.code===c.code?'on':''} disabled={busy} onClick={()=>change(i,'code',c.code)}>{c.symbol}<em>{c.code}</em></button>)}
      </div>
      <button type="button" className="hce-del" aria-label={`Bakiyeyi sil ${i+1}`} title="Sil" disabled={busy} onClick={()=>setDraft(xs=>xs.filter((_,j)=>j!==i))}>
       <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>
      </button>
     </div>
     <div className="hce-fields">
      <label className="hce-field"><span>Etiket</span><input aria-label={`Etiket ${i+1}`} placeholder="Örn. Kasa, Cüzdan" maxLength={24} value={x.label||''} disabled={busy} onChange={e=>change(i,'label',e.target.value)}/></label>
      <label className="hce-field hce-amount"><span>Tutar</span><div><i aria-hidden="true">{symbolOf(x.code)}</i><input aria-label={`Tutar ${i+1}`} type="number" inputMode="decimal" min="0" max="1000000000000" step="0.01" required value={x.amount} disabled={busy} onChange={e=>change(i,'amount',e.target.value)}/></div></label>
     </div>
     {x.code!=='TRY'&&rate(x.code)>0&&<p className="hce-eq">≈ ₺{fmt((Number(x.amount)||0)*rate(x.code))} <span>· 1 {x.code} = ₺{fmt(rate(x.code),2)}</span></p>}
    </article>)}
    <button className="hce-add" type="button" disabled={busy||draft.length>=20} onClick={()=>setDraft(xs=>[...xs,{code:'TRY',amount:0,label:''}])}>+ Bakiye ekle</button>
   </div>

   {error&&<p className="hce-error" role="alert">{error}</p>}
   <footer className="hce-foot">
    <button className="hce-btn ghost" type="button" disabled={busy} onClick={()=>setDraft(null)}>Vazgeç</button>
    <button className="hce-btn primary" disabled={busy}>{busy?'Kaydediliyor…':'Kaydet'}</button>
   </footer>
  </form>
 </div>,document.body)}</>;
}
