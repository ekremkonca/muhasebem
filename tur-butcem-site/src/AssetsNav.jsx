import FundEditModal from './FundEditModal.jsx';
import React,{useEffect,useState}from'react';
import {HeaderToolPanel} from './HomePage.jsx';
import{adjustFundDailyMetrics}from'./fundCalendar.js';
import FastCount from './FastCount.jsx';
import { LiveEarningsPanel, SmoothMoney, useLiveEarnings } from './LiveEarnings.jsx';
import { assetForecast, earningsPlan, fundDayRate } from './liveEarnings.js';
import { printAssetReport } from './reportPrint.js';
import { depositNotices, syncEarningsPlan, syncNotice } from './nativeReminders.js';
import { AllocationDonut, CandleChart, InteractiveBars, InteractiveLine } from './AssetCharts.jsx';

const DEFAULT_DEPOSIT={bank:'AKBANK',principal:2000000,annualRate:40.25,startDate:'2026-08-24',days:32,withholdingRate:17.5};
const DEFAULT_FUND={fundCode:'ALE',baseUnits:69442,baseAveragePrice:13.04,manualUnits:null,manualAveragePrice:null,lastManualPrice:0,transactions:[],fallbackPrice:13.584046,fallbackDailyReturn:0.0992};
const tl=value=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0);
const num=(value,digits=2)=>new Intl.NumberFormat('tr-TR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value)||0);
const pct=value=>`${Number(value||0)>=0?'+':''}${num(value,4)}%`;
const dateText=value=>value?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(`${String(value).slice(0,10)}T12:00:00`)):'—';
const timeText=value=>value?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'—';
const addDays=(iso,days)=>{const d=new Date(`${iso}T12:00:00`);d.setDate(d.getDate()+Number(days||0));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const todayIso=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const daysBetween=(from,to)=>Math.floor((new Date(`${to}T12:00:00`)-new Date(`${from}T12:00:00`))/86400000);
const shareWhatsAppText=text=>{if(window.AndroidAuth?.shareText){window.AndroidAuth.shareText(text);return}window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener,noreferrer')};

// Hands the loaded asset settings to the page's helper script so it does not
// fetch /api/assets a second time.
const shareAssets=json=>{try{window.__muhasebeAssets={at:Date.now(),data:json};window.dispatchEvent(new CustomEvent('muhasebe:assets',{detail:json}))}catch{}};
function deriveDeposit(raw){
 const deposit={...DEFAULT_DEPOSIT,...raw};
 const principal=Number(deposit.principal)||0,annualRate=Number(deposit.annualRate)||0,days=Math.max(1,Math.round(Number(deposit.days)||1)),withholdingRate=Math.max(0,Number(deposit.withholdingRate)||0);
 const grossInterest=principal*(annualRate/100)*(days/365),withholding=grossInterest*(withholdingRate/100),netInterest=grossInterest-withholding;
 const grossEnd=principal+grossInterest,netEnd=principal+netInterest,endDate=addDays(deposit.startDate,days),dailyGross=grossInterest/days,dailyNet=netInterest/days;
 const elapsedDays=Math.max(0,Math.min(days,daysBetween(deposit.startDate,todayIso()))),accruedNet=dailyNet*elapsedDays,currentTotal=principal+accruedNet;
 return {...deposit,principal,annualRate,days,withholdingRate,grossInterest,withholding,netInterest,grossEnd,netEnd,endDate,dailyGross,dailyNet,elapsedDays,accruedNet,currentTotal,netDailyRate:principal?dailyNet/principal*100:0,netTermReturn:principal?netInterest/principal*100:0,accruedReturn:principal?accruedNet/principal*100:0};
}

function applyFundTransactions(raw){
 const fund={...DEFAULT_FUND,...raw,transactions:Array.isArray(raw?.transactions)?raw.transactions:[]};
 const hasManualBalance=[fund.manualUnits,fund.manualAveragePrice].every(value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value)));
 if(hasManualBalance)return {...fund,units:Math.max(0,Number(fund.manualUnits)),averagePrice:Math.max(0,Number(fund.manualAveragePrice))};
 let units=Math.max(0,Number(fund.baseUnits)||0),averagePrice=Math.max(0,Number(fund.baseAveragePrice)||0);
 const ordered=fund.transactions.map((row,index)=>({row,index})).sort((a,b)=>String(a.row.date||'').localeCompare(String(b.row.date||''))||a.index-b.index);
 for(const {row} of ordered){
  const q=Math.max(0,Number(row.units)||0),price=Number(row.price)||0;
  if(row.type==='buy'){
   const next=units+q;
   averagePrice=next?((units*averagePrice)+(q*price))/next:0;
   units=next;
  }else if(row.type==='sell'){
   units=Math.max(0,units-q);
   if(!units)averagePrice=0;
  }else if(row.type==='set'){
   units=q;
   if(price>0)averagePrice=price;
   if(!units)averagePrice=0;
  }
 }
 return {...fund,units,averagePrice};
}

const TEFAS_CACHE_KEY='muhasebe-tefas-ALE';
const readTefasCache=()=>{try{const v=JSON.parse(localStorage.getItem(TEFAS_CACHE_KEY)||'null');return v&&Number.isFinite(Number(v.price))&&Number(v.price)>0?v:null}catch{return null}};
const writeTefasCache=v=>{try{if(v&&Number(v.price)>0)localStorage.setItem(TEFAS_CACHE_KEY,JSON.stringify(v))}catch{}};

function RefreshIcon({size=18}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 1 0-2.34 5.66"/><path d="M20 4v7h-7"/></svg>}

function FundChart({history}){
 const[range,setRange]=useState('all');
 if(!history||history.length<2)return <div className="fund-chart-empty">TEFAS fiyat geçmişi bekleniyor. Yenile düğmesiyle tekrar deneyebilirsin.</div>;
 const shown=range==='all'||history.length<=Number(range)?history:history.slice(-Number(range));
 const prices=shown.map(x=>Number(x.price)).filter(Number.isFinite),min=Math.min(...prices),max=Math.max(...prices),last=history.at(-1),first=Number(shown[0].price),change=first?((Number(last.price)/first)-1)*100:0;
 return <div className="fund-chart-wrap"><div className="fund-chart-meta"><div><span>Fon fiyatı</span><strong>{num(last.price,6)} TL</strong><em className={`ab-chart-change ${change>=0?'up':'down'}`}>{change>=0?'▲':'▼'} {pct(change)} dönem</em></div><div className="fund-chart-stats"><span>En düşük <b>{num(min,6)}</b></span><span>En yüksek <b>{num(max,6)}</b></span><div className="ab-seg" role="group" aria-label="Zaman aralığı">{[['7','1H'],['14','2H'],['all','Tümü']].map(([id,label])=><button type="button" key={id} className={range===id?'on':''} aria-pressed={range===id} onClick={()=>setRange(id)}>{label}</button>)}</div></div></div><InteractiveLine points={shown.map(row=>({date:row.date,value:Number(row.price)}))} format={value=>`${num(value,6)} TL`} formatAxis={value=>num(value,3)} ariaLabel="ALE fon fiyat grafiği" deltaLabel="Dönem başına göre" tone="var(--abc-3)"/></div>;
}

function DepositChart({model}){
 const points=Array.from({length:model.days+1},(_,day)=>({date:addDays(model.startDate,day),value:model.principal+model.dailyNet*day}));
 return <div className="fund-chart-wrap"><div className="fund-chart-meta"><div><span>Bugünkü Net Birikim</span><strong>{tl(model.currentTotal)}</strong><em className="ab-chart-change up">▲ {pct(model.accruedReturn)} bugüne kadar</em></div><div className="fund-chart-stats"><span>Bugüne kadar <b>{tl(model.accruedNet)}</b></span><span>Vade sonu <b>{tl(model.netEnd)}</b></span></div></div><InteractiveLine points={points} splitIndex={model.elapsedDays} format={tl} ariaLabel={`${model.bank} mevduat net birikim grafiği. Kesikli çizgi vade sonuna kadarki tahmindir.`} deltaLabel="Ana paraya göre" tone="var(--abc-1)"/><div className="ab-chart-key" aria-hidden="true"><span><i className="solid"/>Gerçekleşen</span><span><i className="dash"/>Vade sonuna kadar tahmin</span></div></div>;
}

function DepositEditModal({deposit,onClose,onSave,saving}){
 const[form,setForm]=useState({...deposit}),[error,setError]=useState('');
 const set=(key,value)=>setForm(current=>({...current,[key]:value}));
 const submit=async e=>{e.preventDefault();setError('');try{await onSave({bank:String(form.bank||'').trim(),principal:Number(form.principal),annualRate:Number(form.annualRate),startDate:form.startDate,days:Number(form.days),withholdingRate:Number(form.withholdingRate)});onClose()}catch(err){setError(err.message||'Kaydedilemedi.')}};
 return <div className="asset-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><form className="asset-editor-modal" onSubmit={submit}><div className="asset-editor-head"><div><span className="eyebrow">MEVDUAT DÜZENLE</span><h3>Yeni vade bilgileri</h3></div><button type="button" className="asset-modal-close" onClick={onClose}>×</button></div><div className="asset-form-grid"><label>Banka<input value={form.bank} onChange={e=>set('bank',e.target.value)} required/></label><label>Ana para (TL)<input type="number" min="0.01" step="0.01" value={form.principal} onChange={e=>set('principal',e.target.value)} required/></label><label>Yıllık brüt faiz (%)<input type="number" min="0" max="200" step="0.01" value={form.annualRate} onChange={e=>set('annualRate',e.target.value)} required/></label><label>Başlangıç tarihi<input type="date" value={form.startDate} onChange={e=>set('startDate',e.target.value)} required/></label><label>Vade (gün)<input type="number" min="1" max="366" step="1" value={form.days} onChange={e=>set('days',e.target.value)} required/></label><label>Stopaj (%)<input type="number" min="0" max="100" step="0.1" value={form.withholdingRate} onChange={e=>set('withholdingRate',e.target.value)} required/></label></div><div className="asset-editor-note">Kaydettiğinde günlük tahakkuk, vade sonu ve net faiz otomatik yeniden hesaplanır.</div>{error&&<p className="asset-editor-error">{error}</p>}<div className="asset-editor-actions"><button type="button" className="asset-edit-btn secondary" onClick={onClose}>Vazgeç</button><button className="asset-edit-btn primary" disabled={saving}>{saving?'Kaydediliyor...':'Kaydet'}</button></div></form></div>;
}

function FundMovementModal({fund,portfolio,onClose,onOpenAccount,onSave,saving}){
 const[movement,setMovement]=useState({type:'buy',date:todayIso(),units:'',amount:'',price:'',note:''}),[error,setError]=useState('');
 const set=(key,value)=>setMovement(current=>({...current,[key]:value}));
 const saveFund=async next=>{setError('');try{await onSave(next)}catch(err){setError(err.message||'Kaydedilemedi.');throw err}};
 const add=async e=>{e.preventDefault();setError('');try{const price=movement.price===''?null:Number(movement.price),amount=Number(movement.amount)||0;let units=Number(movement.units)||0;if(!units&&amount>0&&price>0)units=amount/price;if(movement.type==='set'&&units<0)throw new Error('Yeni adet geçersiz.');if(movement.type!=='set'&&units<=0)throw new Error('Adet veya tutar gir.');if(movement.type==='buy'&&(!price||price<=0))throw new Error('Alım fiyatı gerekli.');if(movement.type==='sell'&&units>portfolio.units)throw new Error('Satış adedi mevcut fondan büyük olamaz.');const tx={id:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`,date:movement.date,type:movement.type,units,price:price&&price>0?price:null,note:movement.note};await saveFund({...fund,transactions:[...(fund.transactions||[]),tx]});setMovement({type:'buy',date:todayIso(),units:'',amount:'',price:'',note:''})}catch(err){setError(err.message||'İşlem eklenemedi.')}};
 const remove=async id=>{if(!confirm('Bu fon hareketi silinsin mi?'))return;try{await saveFund({...fund,transactions:(fund.transactions||[]).filter(row=>row.id!==id)})}catch{}};
 const labels={buy:'Alım',sell:'Satış',set:'Bakiye düzeltme'};
 const recent=[...(fund.transactions||[])].reverse();
 return <div className="asset-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="asset-editor-modal fund-movement-modal"><div className="asset-editor-head"><div><span className="eyebrow">ALE PORTFÖY YÖNETİMİ</span><h3>{num(portfolio.units,3)} adet · ort. {num(portfolio.averagePrice,4)} TL</h3></div><button type="button" className="asset-modal-close" onClick={onClose}>×</button></div><form onSubmit={add}><div className="asset-form-grid"><label>İşlem<select value={movement.type} onChange={e=>set('type',e.target.value)}><option value="buy">Alım / para ekleme</option><option value="sell">Satış / para çıkarma</option><option value="set">Bakiye düzeltme</option></select></label><label>Tarih<input type="date" value={movement.date} onChange={e=>set('date',e.target.value)} required/></label><label>{movement.type==='set'?'Yeni fon adedi':'Adet'}<input type="number" min="0" step="0.000001" value={movement.units} onChange={e=>set('units',e.target.value)} placeholder={movement.type==='set'?'Örn. 75000':'Adet gir veya tutar kullan'}/></label>{movement.type!=='set'&&<label>Tutar (TL) — opsiyonel<input type="number" min="0" step="0.01" value={movement.amount} onChange={e=>set('amount',e.target.value)} placeholder="Adet yerine para girebilirsin"/></label>}<label>{movement.type==='set'?'Yeni ortalama maliyet (opsiyonel)':'Manuel işlem fiyatı (TL)'}<input type="number" min="0" step="0.000001" value={movement.price} onChange={e=>set('price',e.target.value)} placeholder="İşlem fiyatını sen gir"/></label><label>Not<input value={movement.note} onChange={e=>set('note',e.target.value)} placeholder="İsteğe bağlı"/></label></div><div className="asset-editor-note">Bu fiyat otomatik TEFAS fiyatı değildir; bankadaki kendi alım/satış fiyatını girersin. “Bakiye düzeltme” ile adet ve ortalama maliyeti doğrudan değiştirebilirsin.</div>{error&&<p className="asset-editor-error">{error}</p>}<div className="asset-editor-actions"><button type="button" className="asset-edit-btn secondary" onClick={onOpenAccount}>Adet / ortalama maliyet</button><button type="button" className="asset-edit-btn secondary" onClick={onClose}>Kapat</button><button className="asset-edit-btn primary" disabled={saving}>{saving?'Kaydediliyor...':'İşlemi ekle'}</button></div></form>{recent.length>0&&<div className="fund-movement-history"><strong>Son hareketler</strong>{recent.slice(0,12).map(row=><div className="fund-movement-row" key={row.id}><span><b>{labels[row.type]||row.type}</b><small>{dateText(row.date)} · {num(row.units,3)} adet{row.price?` · ${num(row.price,6)} TL`:''}</small></span><button type="button" onClick={()=>remove(row.id)} disabled={saving}>Sil</button></div>)}</div>}</div></div>;
}

function depositBars(model){
 const days=Number(model.days)||0;if(!days||!model.startDate)return [];
 const step=days<=120?7:30,out=[];let prev=0;
 for(let end=Math.min(step,days);;end=Math.min(end+step,days)){
  const date=addDays(model.startDate,end),current=prev<model.elapsedDays&&model.elapsedDays<end,future=prev>=model.elapsedDays;
  out.push({key:String(end),date,title:`${dateText(date)} itibarıyla`,value:model.dailyNet*end,future,current,note:future?'Tahmini birikim':current?`Bu dönem · bugüne kadar +${tl(model.accruedNet)}`:'Gerçekleşti'});
  prev=end;if(end>=days)break;
 }
 return out;
}

function DepositViz({model}){
 const left=Math.max(0,model.days-model.elapsedDays),step=model.days<=120?'haftalık':'aylık';
 const parts=[{key:'earned',label:'Kazanılan',value:Math.max(0,model.accruedNet),color:'var(--abc-1)',note:`${model.elapsedDays} gün · net`},{key:'left',label:'Kalan',value:Math.max(0,model.netInterest-model.accruedNet),color:'var(--abc-3)',note:`${left} gün · net`},{key:'tax',label:'Stopaj',value:Math.max(0,model.withholding),color:'var(--abc-4)',note:`%${num(model.withholdingRate,1)} kesinti`}];
 return <div className="ab-detail-viz"><div className="ab-viz-card"><div className="ab-viz-head"><h4>Faiz dağılımı</h4><small>Brüt faiz {tl(model.grossInterest)}</small></div><AllocationDonut parts={parts} format={tl} focusKey="earned" centerLabel="Faiz"/></div><div className="ab-viz-card ab-viz-main"><div className="ab-viz-head"><h4>Birikim takvimi</h4><small>Kümülatif net faiz · {step}</small></div><InteractiveBars bars={depositBars(model)} format={tl} tone="var(--abc-1)" ariaLabel="Mevduat net faiz birikim takvimi" empty="Vade bilgisi yok."/><div className="ab-chart-key"><span><i className="solid"/>Gerçekleşen</span><span><i className="dash"/>Tahmini</span></div></div></div>;
}

function fundCandles(history,mode){
 const rows=(Array.isArray(history)?history:[]).map(r=>({date:String(r.date||'').slice(0,10),price:Number(r.price)})).filter(r=>r.date&&Number.isFinite(r.price)&&r.price>0);
 if(rows.length<2)return [];
 if(mode==='day')return rows.slice(1).map((r,i)=>{const open=rows[i].price;return {key:r.date,date:r.date,title:dateText(r.date),open,close:r.price,high:Math.max(open,r.price),low:Math.min(open,r.price)}}).slice(-30);
 const groups=[];
 for(const r of rows){const key=addDays(r.date,-((new Date(`${r.date}T12:00:00`).getDay()+6)%7)),last=groups.at(-1);if(last&&last.key===key)last.rows.push(r);else groups.push({key,rows:[r]})}
 return groups.map((g,i)=>{const prices=g.rows.map(r=>r.price),open=i?groups[i-1].rows.at(-1).price:prices[0],close=prices.at(-1),first=g.rows[0].date,lastDate=g.rows.at(-1).date;return {key:g.key,date:first,title:first===lastDate?dateText(first):`${dateText(first)} – ${dateText(lastDate)}`,open,close,high:Math.max(open,...prices),low:Math.min(open,...prices)}}).slice(-20);
}

function FundViz({history,cost,total,totalProfit,units}){
 const[mode,setMode]=useState('day');
 const candles=fundCandles(history,mode);
 const parts=totalProfit>=0?[{key:'cost',label:'Maliyet',value:Math.max(0,cost),color:'var(--abc-1)',note:`${num(units,3)} adet`},{key:'profit',label:'Kâr',value:totalProfit,color:'var(--ab-green)',note:'Maliyetin üstü'}]:[{key:'value',label:'Güncel değer',value:Math.max(0,total),color:'var(--abc-1)',note:'Bugünkü fiyatla'},{key:'loss',label:'Zarar',value:-totalProfit,color:'var(--ab-red)',note:'Maliyetin altı'}];
 return <div className="ab-detail-viz"><div className="ab-viz-card"><div className="ab-viz-head"><h4>Değer bileşimi</h4><small>{totalProfit>=0?'Güncel değer = maliyet + kâr':'Maliyet = güncel değer + zarar'}</small></div><AllocationDonut parts={parts} format={tl} focusKey={totalProfit>=0?'profit':'loss'} centerLabel="Pozisyon"/></div><div className="ab-viz-card ab-viz-main"><div className="ab-viz-head"><h4>Fiyat mumları</h4><div className="ab-seg" role="group" aria-label="Mum aralığı">{[['day','Günlük'],['week','Haftalık']].map(([id,label])=><button type="button" key={id} className={mode===id?'on':''} aria-pressed={mode===id} onClick={()=>setMode(id)}>{label}</button>)}</div></div><CandleChart candles={candles} format={v=>`${num(v,6)} TL`} formatAxis={v=>num(v,4)} ariaLabel="ALE fon fiyatı mum grafiği" empty="TEFAS fiyat geçmişi bekleniyor."/></div></div>;
}

function DepositSide({deposit,onSave,saving,ready}){
 const[editing,setEditing]=useState(false),model=deriveDeposit(deposit);
 return <section className="asset-side deposit-side"><div className="asset-side-head"><div><span className="eyebrow">MEVDUAT FAİZİ</span><h2>{model.bank} · Vadeli Mevduat</h2><p>{dateText(model.startDate)} – {dateText(model.endDate)} · {model.days} gün</p></div><div className="asset-head-actions"><div className="tefas-status live"><i/>{model.bank}<small>%{num(model.annualRate,2)}</small></div><button type="button" className="asset-edit-trigger" onClick={()=>setEditing(true)}>✎ Düzenle</button></div></div><section className="fund-kpis compact-side-kpis"><article className="fund-kpi total"><span>Toplam Para</span><strong><FastCount value={model.currentTotal} format={tl} ready={ready}/></strong><small>{model.elapsedDays}/{model.days} gün net tahakkuk</small></article><article className="fund-kpi positive"><span>Birikmiş Kazanç</span><strong>+{tl(model.accruedNet)}</strong><small>Her gün +{tl(model.dailyNet)}</small></article><article className="fund-kpi positive"><span>Birikmiş Getiri (%)</span><strong>{pct(model.accruedReturn)}</strong><small>Günlük sabit oran {pct(model.netDailyRate)}</small></article><article className="fund-kpi positive"><span>Vade Sonu Faiz</span><strong>+{tl(model.netInterest)}</strong><small>{pct(model.netTermReturn)} net vade getirisi</small></article><article className="fund-kpi"><span>Ana Para</span><strong>{tl(model.principal)}</strong><small>Mevduat tutarı</small></article><article className="fund-kpi"><span>Faiz / Vade</span><strong>%{num(model.annualRate,2)}</strong><small>{model.days} gün · yıllık brüt</small></article></section><article className="fund-chart-card compact-fund-chart deposit-chart-card"><DepositChart model={model}/></article><article className="compact-details-card deposit-details"><div className="fund-card-title"><span className="eyebrow">MEVDUAT DETAYI</span><h3>{model.bank}</h3></div><DepositViz model={model}/><dl className="compact-details-grid"><div><dt>Vade başlangıç</dt><dd>{dateText(model.startDate)}</dd></div><div><dt>Bugün tahakkuk</dt><dd>{model.elapsedDays}/{model.days} gün</dd></div><div><dt>Bugünkü toplam</dt><dd>{tl(model.currentTotal)}</dd></div><div><dt>Birikmiş net faiz</dt><dd className="up">+{tl(model.accruedNet)}</dd></div><div><dt>Günlük net faiz</dt><dd>{tl(model.dailyNet)}</dd></div><div><dt>Günlük net oran</dt><dd>{pct(model.netDailyRate)}</dd></div><div><dt>Brüt vade sonu</dt><dd>{tl(model.grossEnd)}</dd></div><div><dt>Stopaj</dt><dd>{tl(model.withholding)} · %{num(model.withholdingRate,1)}</dd></div><div><dt>Net vade sonu</dt><dd>{tl(model.netEnd)}</dd></div><div><dt>Günlük brüt faiz</dt><dd>{tl(model.dailyGross)}</dd></div><div><dt>Yıllık brüt oran</dt><dd>%{num(model.annualRate,2)}</dd></div><div><dt>Vade sonu</dt><dd>{dateText(model.endDate)}</dd></div></dl></article>{editing&&<DepositEditModal deposit={deposit} onClose={()=>setEditing(false)} onSave={onSave} saving={saving}/>}</section>;
}

function FundSide({fund,onSave,saving,onMetrics,ready}){
 const[data,setData]=useState(readTefasCache),[loading,setLoading]=useState(false),[loadedOnce,setLoadedOnce]=useState(false),[error,setError]=useState(''),[accountEditing,setAccountEditing]=useState(false),[lastAttempt,setLastAttempt]=useState(null),portfolio=applyFundTransactions(fund);
 const refresh=async(fresh=false)=>{if(loading)return;setLoading(true);setError('');setLastAttempt(new Date().toISOString());try{const response=await fetch(`/api/tefas?fund=ALE${fresh===true?'&fresh=1':''}&_=${Date.now()}`,{cache:'no-store'});const json=await response.json();if(!response.ok)throw new Error(json?.detail||json?.error||'TEFAS verisi alınamadı.');setData(json);writeTefasCache(json)}catch(err){setError(err.message||'TEFAS bağlantı hatası.')}finally{setLoading(false);setLoadedOnce(true)}};
 useEffect(()=>{refresh();const timer=setInterval(refresh,30*60*1000);return()=>clearInterval(timer)},[]);
 const price=Number(data?.price??DEFAULT_FUND.fallbackPrice),reportedDailyReturn=Number(data?.dailyReturn??DEFAULT_FUND.fallbackDailyReturn),total=portfolio.units*price,cost=portfolio.units*portfolio.averagePrice,totalProfit=total-cost,totalReturn=cost?totalProfit/cost*100:0;
 const history=Array.isArray(data?.history)?data.history:[],latestHistory=history.at(-1),historyMatchesLatest=latestHistory&&Math.abs(Number(latestHistory.price)-price)<0.0000005,comparisonPrice=historyMatchesLatest?Number(data?.previousPrice||history.at(-2)?.price||0):Number(latestHistory?.price||data?.previousPrice||0),rawDailyProfit=comparisonPrice>0?portfolio.units*(price-comparisonPrice):(reportedDailyReturn>-99?total-total/(1+reportedDailyReturn/100):0),rawDailyReturn=comparisonPrice>0?((price/comparisonPrice)-1)*100:reportedDailyReturn,dailyMetrics=adjustFundDailyMetrics({profit:rawDailyProfit,returnRate:rawDailyReturn,todayIso:todayIso(),publishedDate:data?.publishedDate}),dailyProfit=dailyMetrics.profit,dailyReturn=dailyMetrics.returnRate,dailyNote=dailyMetrics.mode==='weekend'?'Hafta sonu işlem yapılmıyor':dailyMetrics.mode==='monday-pending'?'Pazartesi · hafta sonu toplamı 2 kat':comparisonPrice>0?'Yeni fiyat − önceki işlem fiyatı':'TEFAS günlük oranından',returnNote=dailyMetrics.mode==='weekend'?'Hafta sonu işlem yapılmıyor':dailyMetrics.mode==='monday-pending'?'Pazartesi · hafta sonu getirisi 2 kat':comparisonPrice>0?'Son iki işlem fiyatından hesaplandı':data?.dailyReturnSource||'TEFAS son oran',live=Boolean(data?.price!==null&&data?.price!==undefined),sourceTime=data?.fetchedAt||lastAttempt;
 const priceKnown=live||loadedOnce;
 // Fund gain per calendar day from the last two TEFAS prices (Monday's price covers the weekend).
 const fetchedDay=data?.fetchedAt?(d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)(new Date(data.fetchedAt)):'';
 const rate=fundDayRate({units:portfolio.units,price,history,fetchedDay,reportedDailyReturn:data?.dailyReturn??null});
 useEffect(()=>{onMetrics?.({currentTotal:total,dailyProfit,priceKnown,fundRate:{perDay:rate.perDay,lastGain:rate.lastGain,priceDate:rate.priceDate}})},[total,dailyProfit,priceKnown,rate.perDay,rate.lastGain,rate.priceDate,onMetrics]);
 return <section className="asset-side fund-side"><div className="asset-side-head fund-side-head"><div><span className="eyebrow">PARA PİYASASI FONU</span><h2>ALE · Para Piyasası (TL)</h2><p>TEFAS yalnızca güncel değer için kullanılır; adet, maliyet ve işlem fiyatları tamamen manuel yönetilir.</p></div><div className="fund-head-actions"><div className={`tefas-status ${live?'live':'fallback'}`}><i/>{live?'TEFAS':'SON VERİ'}<small>{timeText(sourceTime)}</small></div><button type="button" className={`fund-refresh icon-only-refresh${loading?' loading':''}`} onClick={()=>refresh(true)} disabled={loading} title="TEFAS verisini yenile" aria-label="TEFAS verisini yenile"><span className="refresh-icon"><RefreshIcon/></span></button><button type="button" className="asset-edit-trigger" onClick={()=>setAccountEditing(true)} disabled={saving}>✎ Fon hesabını yönet</button></div></div>{error&&<div className="fund-warning"><strong>TEFAS bağlantısı kurulamadı.</strong><span>Son bilinen değerler gösteriliyor.</span></div>}<section className="fund-kpis compact-side-kpis"><article className="fund-kpi total"><span>Toplam Para</span><strong><FastCount value={total} format={tl} ready={ready&&loadedOnce}/></strong><small>{num(portfolio.units,3)} adet ALE</small></article><article className={`fund-kpi ${dailyProfit>=0?'positive':'negative'}`}><span>Günlük Kazanç</span><strong>{dailyProfit>=0?'+':''}{tl(dailyProfit)}</strong><small>{dailyNote}</small></article><article className={`fund-kpi ${dailyReturn>=0?'positive':'negative'}`}><span>Günlük Getiri (%)</span><strong>{pct(dailyReturn)}</strong><small>{returnNote}</small></article><article className={`fund-kpi ${totalProfit>=0?'positive':'negative'}`}><span>Toplam Kâr</span><strong>{totalProfit>=0?'+':''}{tl(totalProfit)}</strong><small>{pct(totalReturn)} maliyet getirisi</small></article><article className="fund-kpi"><span>Fon Adedi</span><strong>{num(portfolio.units,3)}</strong><small>{(fund.transactions||[]).length} kayıtlı hareket</small></article><article className="fund-kpi"><span>Anlık Fon Fiyatı</span><strong>{num(price,6)} TL</strong><small>{data?.publishedDate?`${dateText(data.publishedDate)} TEFAS`:'Son bilinen fiyat'}</small></article></section><article className="fund-chart-card compact-fund-chart"><FundChart history={history}/></article><article className="compact-details-card fund-details-card compact-fund-details"><div className="fund-card-title"><span className="eyebrow">POZİSYON DETAYI</span><h3>ALE</h3></div><FundViz history={history} cost={cost} total={total} totalProfit={totalProfit} units={portfolio.units}/><dl className="compact-details-grid"><div><dt>Ortalama maliyet</dt><dd>{num(portfolio.averagePrice,4)} TL</dd></div><div><dt>Son manuel işlem fiyatı</dt><dd>{Number(fund.lastManualPrice)>0?`${num(fund.lastManualPrice,6)} TL`:'—'}</dd></div><div><dt>Toplam maliyet</dt><dd>{tl(cost)}</dd></div><div><dt>Güncel değer</dt><dd>{tl(total)}</dd></div><div><dt>Toplam kâr / zarar</dt><dd className={totalProfit>=0?'up':'down'}>{totalProfit>=0?'+':''}{tl(totalProfit)}</dd></div><div><dt>Önceki işlem fiyatı</dt><dd>{comparisonPrice>0?`${num(comparisonPrice,6)} TL`:'—'}</dd></div><div><dt>Yayın tarihi</dt><dd>{data?.publishedDate?dateText(data.publishedDate):'—'}</dd></div><div><dt>Fon kodu</dt><dd>ALE</dd></div><div><dt>Veri kaynağı</dt><dd><a href="https://www.tefas.gov.tr/tr/fon-detayli-analiz/ALE" target="_blank" rel="noreferrer">TEFAS ↗</a></dd></div></dl></article>{accountEditing&&<FundEditModal fund={fund} portfolio={portfolio} onSave={onSave} saving={saving} onClose={()=>setAccountEditing(false)}/>}</section>;
}


function AssetReportModal({settings,fundTotal,onClose}){
 const[month,setMonth]=useState(todayIso().slice(0,7));
 const deposit=deriveDeposit(settings.deposit),fund=applyFundTransactions(settings.fund);
 const monthlyTransactions=fund.transactions.filter(row=>String(row.date||'').startsWith(month));
 const bought=monthlyTransactions.filter(row=>row.type==='buy').reduce((sum,row)=>sum+(Number(row.units)||0)*(Number(row.price)||0),0);
 const sold=monthlyTransactions.filter(row=>row.type==='sell').reduce((sum,row)=>sum+(Number(row.units)||0)*(Number(row.price)||0),0);
 const fundCost=fund.units*fund.averagePrice;
 const reportText=[`REHBERLİK MUHASEBE — VARLIKLAR ${month}`,'',`Mevduat anapara: ${tl(deposit.principal)}`,`Mevduat net getiri: ${tl(deposit.netInterest)}`,`Fon adedi: ${num(fund.units,3)} ${fund.fundCode}`,`Fon maliyeti: ${tl(fundCost)}`,`Bu ay fon alımı: ${tl(bought)}`,`Bu ay fon satışı: ${tl(sold)}`].join('\n');
 const monthLabel=(()=>{const[y,m]=month.split('-').map(Number);return y&&m?new Date(y,m-1,1).toLocaleDateString('tr-TR',{month:'long',year:'numeric'}):month})();
 const sharePdf=()=>printAssetReport({month,monthLabel,deposit,fund,fundTotal:Number(fundTotal),transactions:monthlyTransactions,bought,sold,money:tl,num,fmtDate:dateText});
 return <div className="asset-report-backdrop" onMouseDown={event=>event.target===event.currentTarget&&onClose()}>
  <section className="asset-report-modal" role="dialog" aria-modal="true" aria-label="Varlıklar aylık raporu">
   <div className="asset-report-head"><div><span className="eyebrow">AYLIK RAPOR</span><h2>Mevduat ve Fon Raporu</h2></div><button type="button" onClick={onClose} aria-label="Kapat">×</button></div>
   <div className="asset-report-toolbar no-print"><input type="month" value={month} onChange={event=>setMonth(event.target.value)}/><button type="button" className="asset-report-print" onClick={sharePdf}>Yazdır / PDF</button><button type="button" className="asset-report-whatsapp" onClick={()=>shareWhatsAppText(reportText)}>WhatsApp'ta paylaş</button></div>
   <div className="asset-report-grid">
    <article><span>Mevduat anapara</span><strong>{tl(deposit.principal)}</strong><small>{deposit.bank} · %{num(deposit.annualRate,2)}</small></article>
    <article><span>Mevduat net getiri</span><strong>{tl(deposit.netInterest)}</strong><small>{dateText(deposit.startDate)} – {dateText(deposit.endDate)}</small></article>
    <article><span>Fon adedi</span><strong>{num(fund.units,3)}</strong><small>{fund.fundCode} · Ort. {num(fund.averagePrice,6)} TL</small></article>
    <article><span>Fon maliyeti</span><strong>{tl(fundCost)}</strong><small>Mevcut portföy maliyeti</small></article>
    <article><span>Bu ay fon alımı</span><strong>{tl(bought)}</strong><small>{monthlyTransactions.filter(row=>row.type==='buy').length} işlem</small></article>
    <article><span>Bu ay fon satışı</span><strong>{tl(sold)}</strong><small>{monthlyTransactions.filter(row=>row.type==='sell').length} işlem</small></article>
   </div>
   <div className="asset-report-table"><h3>{month} fon hareketleri</h3>{monthlyTransactions.length?<table><thead><tr><th>Tarih</th><th>İşlem</th><th>Adet</th><th>Fiyat</th><th>Tutar</th></tr></thead><tbody>{monthlyTransactions.map((row,index)=><tr key={row.id||index}><td>{dateText(row.date)}</td><td>{row.type==='buy'?'Alım':row.type==='sell'?'Satım':'Portföy ayarı'}</td><td>{num(row.units,3)}</td><td>{num(row.price,6)} TL</td><td>{tl((Number(row.units)||0)*(Number(row.price)||0))}</td></tr>)}</tbody></table>:<p>Bu ay fon hareketi yok.</p>}</div>
  </section>
 </div>;
}

function AssetsDashboard(){
 const[settings,setSettings]=useState({deposit:DEFAULT_DEPOSIT,fund:DEFAULT_FUND}),[saving,setSaving]=useState(''),[error,setError]=useState(''),[reportOpen,setReportOpen]=useState(false),[fundMetrics,setFundMetrics]=useState(null),[assetsLoaded,setAssetsLoaded]=useState(false),[activeTool,setActiveTool]=useState('');
 useEffect(()=>{const open=e=>setActiveTool(e.detail||'');window.addEventListener('muhasebe:open-header-tool',open);return()=>window.removeEventListener('muhasebe:open-header-tool',open)},[]);
 useEffect(()=>{let alive=true;fetch('/api/assets',{cache:'no-store'}).then(async response=>{const json=await response.json();if(!response.ok)throw new Error(json?.error||'Varlık ayarları alınamadı.');shareAssets(json);if(alive)setSettings({deposit:{...DEFAULT_DEPOSIT,...json.deposit},fund:{...DEFAULT_FUND,...json.fund,transactions:Array.isArray(json?.fund?.transactions)?json.fund.transactions:[]}})}).catch(err=>{if(alive)setError(err.message||'Varlık ayarları alınamadı.')}).finally(()=>{if(alive)setAssetsLoaded(true)});return()=>{alive=false}},[]);
 const persist=async(kind,value)=>{setSaving(kind);setError('');try{const response=await fetch('/api/assets',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({[kind]:value})}),json=await response.json();if(!response.ok)throw new Error(json?.error||'Kaydedilemedi.');shareAssets(json);setSettings(current=>({deposit:{...DEFAULT_DEPOSIT,...(json.deposit||current.deposit)},fund:{...DEFAULT_FUND,...(json.fund||current.fund),transactions:Array.isArray(json?.fund?.transactions)?json.fund.transactions:current.fund.transactions}}))}catch(err){setError(err.message||'Kaydedilemedi.');throw err}finally{setSaving('')}};
 const depositModel=deriveDeposit(settings.deposit),fundPortfolio=applyFundTransactions(settings.fund),fallbackFundTotal=fundPortfolio.units*Number(settings.fund.fallbackPrice??DEFAULT_FUND.fallbackPrice),fundCurrentTotal=Number(fundMetrics?.currentTotal??fallbackFundTotal),generalTotal=depositModel.currentTotal+fundCurrentTotal;
 const totalReady=assetsLoaded&&Boolean(fundMetrics?.priceKnown);
 const fundRate=fundMetrics?.fundRate||{};
 const live=useLiveEarnings({deposit:depositModel,fund:fundRate},totalReady);
 // Android widget'ı: bugünkü kazanç sayacını uygulama kapalıyken de saniye saniye ilerletir.
 useEffect(()=>{if(totalReady)syncEarningsPlan(earningsPlan({deposit:depositModel,fund:fundRate}))},[totalReady,depositModel.dailyNet,depositModel.elapsedDays,depositModel.days,depositModel.startDate,fundRate?.perDay,fundRate?.priceDate,fundRate?.lastGain]);
 const forecast=assetForecast({deposit:depositModel,fund:fundRate,today:todayIso()});
 // Android: mevduat vadesinden 3 gün önce ve vade günü bildirim.
 useEffect(()=>{if(!assetsLoaded)return;const list=depositNotices({bank:depositModel.bank,endDate:depositModel.endDate,total:depositModel.netEnd});for(const[id,n]of Object.entries(list))syncNotice(id,n)},[assetsLoaded,depositModel.bank,depositModel.endDate,depositModel.netEnd]);
 const liveTotal=generalTotal+live.extraOnTotal;
 return <main className="assets-fund-page"><section className="assets-fund-shell"><section className="ah-hero" aria-label="Genel toplam">
 <header className="ah-head">
  <div className="ah-title">
   {totalReady&&live.running&&<em className="live-dot">CANLI</em>}
   <span className="ah-eyebrow">GENEL TOPLAM</span>
   <strong className="ah-total" aria-label={totalReady?`Genel toplam ${tl(liveTotal)}`:'Toplam hesaplanıyor'}>{totalReady?<SmoothMoney format={tl} running={live.running} getValue={()=>generalTotal+live.at(new Date()).extraOnTotal}/>:<span className="fast-count is-pending">Hesaplanıyor…</span>}</strong>
  </div>
  <button type="button" className="ah-report" onClick={()=>setReportOpen(true)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>Aylık rapor</button>
 </header>
  {(()=>{const sum=depositModel.currentTotal+fundCurrentTotal,dp=sum>0?Math.round(depositModel.currentTotal/sum*100):0,fp=sum>0?100-dp:0;return <div className="ah-split">
  <div className="ah-split-bar" role="img" aria-label={`Dağılım: Mevduat %${dp}, Fon %${fp}`}><i className="dep" style={{width:`${dp}%`}}/><i className="fund" style={{width:`${fp}%`}}/></div>
  <div className="ah-split-legend"><span><em className="dep"/>Mevduat · {depositModel.bank} <b>{tl(depositModel.currentTotal)}</b><small>%{dp}</small></span><span><em className="fund"/>Fon · {fundPortfolio.fundCode||'ALE'} <b>{tl(fundCurrentTotal)}</b><small>%{fp}</small></span></div>
 </div>})()}
 {totalReady&&<LiveEarningsPanel live={live} format={tl}/>}
 <div className="ah-stats">
  <div className="ah-stat"><span>💹 Günlük gelir</span><b className="up">+{tl(forecast.daily)}</b><small>{forecast.depositActive?'Mevduat + fon':'Yalnız fon · vade doldu'}</small></div>
  <div className="ah-stat"><span>📅 30 günlük tahmin</span><b className="up">+{tl(forecast.month)}</b><small>{forecast.depositActive&&forecast.daysLeft<30?`Mevduat ${forecast.daysLeft} gün · fon 30 gün`:'Bugünkü oranlarla'}</small></div>
  <div className="ah-stat"><span>📈 Yıllık tahmin</span><b className="up">+{tl(forecast.year)}</b><small>{forecast.depositActive?`Mevduat vadeye kadar (${forecast.daysLeft} gün)`:'Yalnız fon'}</small></div>
  <div className="ah-stat ah-term"><span>🏦 Mevduat vadesi</span><b>{depositModel.days-depositModel.elapsedDays>0?`${depositModel.days-depositModel.elapsedDays} gün kaldı`:'Vade doldu'}</b><i aria-hidden="true"><em style={{width:`${depositModel.days?Math.min(100,depositModel.elapsedDays/depositModel.days*100):0}%`}}/></i><small>{dateText(depositModel.endDate)}</small></div>
 </div>
</section>{error&&<div className="fund-warning asset-settings-warning"><strong>Kayıt uyarısı.</strong><span>{error}</span></div>}<div className="assets-split"><DepositSide deposit={settings.deposit} onSave={value=>persist('deposit',value)} saving={saving==='deposit'} ready={assetsLoaded}/><FundSide fund={settings.fund} onSave={value=>persist('fund',value)} saving={saving==='fund'} onMetrics={setFundMetrics} ready={assetsLoaded}/></div>{reportOpen&&<AssetReportModal settings={settings} fundTotal={fundCurrentTotal} onClose={()=>setReportOpen(false)}/>}</section>{activeTool&&<HeaderToolPanel tool={activeTool} onClose={()=>setActiveTool('')}/>}</main>;
}

export default function AssetsNav(){
 useEffect(()=>{document.documentElement.dataset.assetsPage='1';const dashboard=document.querySelector('.main-dashboard.v7-dashboard');if(dashboard)dashboard.hidden=true;return()=>{if(dashboard)dashboard.hidden=false;delete document.documentElement.dataset.assetsPage}},[]);
 return <AssetsDashboard/>;
}
