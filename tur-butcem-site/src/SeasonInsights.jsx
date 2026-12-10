import React,{useMemo,useState} from 'react';
import {seasonMonths,seasonTotals,agencyStats,speedTone} from './seasonStats.js';

const COLORS={income:'var(--abc-1,#1ea4dc)',expense:'var(--abc-4,#e0457b)'};
const SLICE=['var(--abc-1,#1ea4dc)','var(--abc-2,#e0900b)','var(--abc-3,#7c5cf0)','var(--abc-4,#e0457b)','#9ca3af'];
const compact=n=>new Intl.NumberFormat('tr-TR',{notation:'compact',maximumFractionDigits:1}).format(n||0);
const pct=n=>`${n>0?'+':''}${Math.round(n)}%`;
const days=n=>n===null||n===undefined?'—':`${Math.round(n)} gün`;

function Kpi({emoji,label,value,sub,tone}){return <article className={`ins-kpi ${tone||''}`}><span>{emoji} {label}</span><b>{value}</b>{sub&&<em>{sub}</em>}</article>}

function MonthBars({months,money,currency,active,onPick}){
 const [hover,setHover]=useState(null);
 const w=640,h=220,padL=46,padR=10,padT=14,padB=28;
 const max=Math.max(1,...months.map(m=>Math.max(m.income,m.expense)));
 const innerW=w-padL-padR,innerH=h-padT-padB,slot=innerW/Math.max(1,months.length);
 const bw=Math.max(4,Math.min(22,slot/2-5));
 const y=v=>padT+innerH-(v/max)*innerH;
 const cur=hover??active;
 const m=cur!==null?months[cur]:null;
 return <div className="ins-chart" onMouseLeave={()=>setHover(null)}>
  <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Aylara göre gelir ve masraf">
   {[0,.5,1].map(f=><g key={f}><line x1={padL} x2={w-padR} y1={y(f*max)} y2={y(f*max)} className="ins-grid"/><text x={padL-6} y={y(f*max)+4} textAnchor="end" className="ins-axis">{compact(f*max)}</text></g>)}
   {months.map((mo,i)=>{const cx=padL+slot*i+slot/2;const on=cur===i;return <g key={mo.key} className={`ins-slot ${cur!==null&&!on?'dim':''}`} onMouseEnter={()=>setHover(i)} onClick={()=>onPick?.(i===active?null:i)} onTouchStart={()=>setHover(i)}>
    <rect x={cx-slot/2} y={padT} width={slot} height={innerH} fill="transparent"/>
    {on&&<rect x={cx-slot/2+2} y={padT} width={slot-4} height={innerH} rx="6" className="ins-focus"/>}
    {mo.income>0&&<rect x={cx-bw-2} y={y(mo.income)} width={bw} height={padT+innerH-y(mo.income)} rx="4" fill={COLORS.income}/>}
    {mo.expense>0&&<rect x={cx+2} y={y(mo.expense)} width={bw} height={padT+innerH-y(mo.expense)} rx="4" fill={COLORS.expense}/>}
    <text x={cx} y={h-9} textAnchor="middle" className={`ins-axis ${on?'on':''}`}>{mo.short}</text>
   </g>})}
  </svg>
  {m&&<div className={`ins-tip ${cur>months.length/2?'l':'r'}`} style={{'--x':`${((cur+.5)/months.length)*100}%`}}>
   <strong>{m.label}</strong>
   <span><i style={{background:COLORS.income}}/>Gelir<b>{money(m.income,currency)}</b></span>
   <span><i style={{background:COLORS.expense}}/>Masraf<b>{money(m.expense,currency)}</b></span>
   <span className="net">Net<b>{money(m.net,currency)}</b></span>
   <small>{m.tourCount} tur{m.change!==null?` · önceki aya göre ${pct(m.change)}`:''}</small>
  </div>}
  <div className="ins-legend"><span><i style={{background:COLORS.income}}/>Gelir</span><span><i style={{background:COLORS.expense}}/>Masraf</span><em>Aya dokun: ayrıntı</em></div>
 </div>;
}

export function SeasonView({rows,convert,metricsFor,money,currency,onPdf}){
 const months=useMemo(()=>seasonMonths(rows,metricsFor,convert),[rows,metricsFor,convert]);
 const t=useMemo(()=>seasonTotals(months),[months]);
 const [active,setActive]=useState(null);
 if(!months.length)return <p className="ins-empty">Bu sezonda henüz kayıt yok.</p>;
 const first=months[0],last=months[months.length-1];
 return <div className="ins">
  <div className="ins-head"><div><span>SEZON ÖZETİ</span><h3>{first.label} – {last.label}</h3><p>{t.activeMonths} aktif ay · {t.records} kayıt</p></div>{onPdf&&<button type="button" className="btn primary" onClick={onPdf}>📄 Sezon PDF</button>}</div>
  <div className="ins-kpis">
   <Kpi emoji="💵" label="Sezon geliri" value={money(t.income,currency)}/>
   <Kpi emoji="🧾" label="Masraf" value={money(t.expense,currency)}/>
   <Kpi emoji={t.net>=0?'✅':'⚠️'} label="Net" value={money(t.net,currency)} sub={`Kâr marjı %${t.margin}`} tone="net"/>
   <Kpi emoji="🚌" label="Tur" value={t.tourCount} sub={`Tur başı ${money(t.perTour,currency)}`}/>
   <Kpi emoji="🪙" label="Bahşiş + komisyon" value={money(t.tips+t.commission,currency)}/>
   <Kpi emoji="⏳" label="Bekleyen" value={money(t.pending,currency)} tone={t.pending>0?'warn':''}/>
  </div>
  <div className="ins-card"><h4>Aylara göre gelir ve masraf</h4><MonthBars months={months} money={money} currency={currency} active={active} onPick={setActive}/></div>
  {(t.best||t.worst)&&<div className="ins-highlights">{t.best&&<article><span>🏆 En iyi ay</span><b>{t.best.label}</b><em>{money(t.best.net,currency)} net · {t.best.tourCount} tur</em></article>}{t.worst&&t.worst.key!==t.best?.key&&<article><span>📉 En zayıf ay</span><b>{t.worst.label}</b><em>{money(t.worst.net,currency)} net · {t.worst.tourCount} tur</em></article>}</div>}
  <div className="ins-card ins-table-card"><h4>Ay ay karşılaştırma</h4>
   <div className="ins-table" role="table">
    <div className="ins-tr th" role="row"><span>Ay</span><span>Gelir</span><span>Masraf</span><span>Net</span><span>Tur</span><span>Değişim</span></div>
    {months.map((m,i)=><div role="row" key={m.key} className={`ins-tr ${active===i?'on':''} ${m.records?'':'empty'}`} onClick={()=>setActive(active===i?null:i)}>
     <span>{m.label}</span><span>{money(m.income,currency)}</span><span>{money(m.expense,currency)}</span><span className={m.net<0?'neg':''}>{money(m.net,currency)}</span><span>{m.tourCount}</span>
     <span>{m.change===null?'—':Math.abs(m.change)<0.5?<i>≈ 0%</i>:<i className={m.change>=0?'up':'down'}>{m.change>=0?'▲':'▼'} {pct(Math.abs(m.change)).replace('+','')}</i>}</span>
    </div>)}
   </div>
  </div>
 </div>;
}

function ShareDonut({items,money,currency}){
 const [hover,setHover]=useState(null);
 const top=items.slice(0,4);const rest=items.slice(4);
 const parts=[...top.map(a=>({name:a.name,value:a.total})),...(rest.length?[{name:`Diğer (${rest.length})`,value:rest.reduce((s,a)=>s+a.total,0)}]:[])];
 const total=parts.reduce((s,p)=>s+p.value,0);const r=52,C=2*Math.PI*r;let off=0;
 const cur=hover!==null?parts[hover]:null;
 return <div className="ins-donut" onMouseLeave={()=>setHover(null)}>
  <svg viewBox="0 0 140 140" role="img" aria-label="Acentalara göre gelir payı">
   <circle cx="70" cy="70" r={r} fill="none" className="ins-track" strokeWidth="18"/>
   {parts.map((p,i)=>{const len=total?(p.value/total)*C:0;const el=<circle key={p.name} cx="70" cy="70" r={r} fill="none" stroke={SLICE[i]} strokeWidth={hover===i?24:18} strokeDasharray={`${Math.max(.01,len-2)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" onMouseEnter={()=>setHover(i)} onClick={()=>setHover(hover===i?null:i)} style={{cursor:'pointer',transition:'stroke-width .15s'}} opacity={hover!==null&&hover!==i?.4:1}/>;off+=len;return el})}
   <text x="70" y="64" textAnchor="middle" className="ins-dk">{cur?cur.name.slice(0,14):'Toplam'}</text>
   <text x="70" y="84" textAnchor="middle" className="ins-dv">{cur?`%${total?Math.round(cur.value/total*100):0}`:compact(total)}</text>
  </svg>
  <ul>{parts.map((p,i)=><li key={p.name} className={hover===i?'on':''} onMouseEnter={()=>setHover(i)}><i style={{background:SLICE[i]}}/><span>{p.name}</span><b>{money(p.value,currency)}</b><em>%{total?Math.round(p.value/total*100):0}</em></li>)}</ul>
 </div>;
}

export function AgencyView({rows,convert,money,currency,onPdf}){
 const list=useMemo(()=>agencyStats(rows,convert),[rows,convert]);
 const [sort,setSort]=useState('total');
 if(!list.length)return <p className="ins-empty">Acenta bilgisi olan gelir kaydı yok.</p>;
 const rated=list.filter(a=>a.delays.length>=2);
 const fastest=rated.reduce((b,a)=>!b||a.avgDelay<b.avgDelay?a:b,null);
 const slowest=rated.reduce((b,a)=>!b||a.avgDelay>b.avgDelay?a:b,null);
 const pendingTotal=list.reduce((s,a)=>s+a.pending,0);
 const sorted=[...list].sort(sort==='speed'?(x,y)=>(x.avgDelay??1e9)-(y.avgDelay??1e9):sort==='pending'?(x,y)=>y.pending-x.pending:(x,y)=>y.total-x.total);
 const maxTotal=Math.max(1,...list.map(a=>a.total));
 return <div className="ins">
  <div className="ins-head"><div><span>ACENTA PERFORMANSI</span><h3>{list.length} acenta</h3><p>Gelir, tur sayısı ve ödeme hızı</p></div>{onPdf&&<button type="button" className="btn primary" onClick={onPdf}>📄 PDF</button>}</div>
  <div className="ins-kpis">
   <Kpi emoji="🏆" label="En çok getiren" value={list[0].name} sub={money(list[0].total,currency)}/>
   <Kpi emoji="⚡" label="En hızlı ödeyen" value={fastest?.name||'—'} sub={fastest?`ort. ${days(fastest.avgDelay)}`:'Yeterli veri yok'} tone="good"/>
   <Kpi emoji="🐢" label="En geç ödeyen" value={slowest&&slowest!==fastest?slowest.name:'—'} sub={slowest&&slowest!==fastest?`ort. ${days(slowest.avgDelay)}`:'Yeterli veri yok'} tone="warn"/>
   <Kpi emoji="⏳" label="Bekleyen tahsilat" value={money(pendingTotal,currency)} sub={`${list.filter(a=>a.pending>0).length} acentada`}/>
  </div>
  <div className="ins-grid2">
   <div className="ins-card"><h4>Gelir payı</h4><ShareDonut items={list} money={money} currency={currency}/></div>
   <div className="ins-card"><h4>Ödeme hızı <small>(ort. gün)</small></h4>
    <div className="ins-speed">{list.filter(a=>a.avgDelay!==null).sort((x,y)=>x.avgDelay-y.avgDelay).slice(0,8).map(a=>{const maxD=Math.max(7,...list.map(x=>x.avgDelay||0));return <div key={a.key} className="ins-speed-row" title={`${a.name}: ${a.delays.length} ödemede ortalama ${days(a.avgDelay)}`}><span>{a.name}</span><div><i className={speedTone(a.avgDelay)} style={{width:`${Math.max(4,(a.avgDelay/maxD)*100)}%`}}/></div><b>{days(a.avgDelay)}</b></div>})}{!list.some(a=>a.avgDelay!==null)&&<p className="ins-empty">Henüz ödenmiş kayıt yok.</p>}</div>
   </div>
  </div>
  <div className="ins-card">
   <div className="ins-card-head"><h4>Sıralama</h4><div className="ins-seg" role="tablist">{[['total','Gelir'],['speed','Hız'],['pending','Bekleyen']].map(([k,l])=><button key={k} type="button" role="tab" aria-selected={sort===k} className={sort===k?'on':''} onClick={()=>setSort(k)}>{l}</button>)}</div></div>
   <div className="ins-rank">{sorted.map((a,i)=><article key={a.key}>
    <div className="ins-rank-top"><span className="ins-rank-n">{i+1}</span><strong>{a.name}</strong><b>{money(a.total,currency)}</b></div>
    <div className="ins-rank-bar"><i style={{width:`${(a.total/maxTotal)*100}%`}}/><i className="col" style={{width:`${(a.collected/maxTotal)*100}%`}}/></div>
    <div className="ins-rank-meta"><span>🚌 {a.tours} tur</span>{a.tours>0&&<span>Tur başı {money(a.perTour,currency)}</span>}<span className={`speed ${speedTone(a.avgDelay)}`}>⏱ {a.avgDelay===null?'ödeme yok':`~${days(a.avgDelay)}`}</span>{a.pending>0&&<span className="due">⏳ {money(a.pending,currency)}{a.oldestWait!==null?` · en eski ${a.oldestWait} gün`:''}</span>}<span>%{Math.round(a.share*100)} pay</span></div>
   </article>)}</div>
   <p className="ins-note">Çubuk: koyu kısım tahsil edilen, açık kısım toplam. Ödeme süresi tahminidir; kaydın “Ödendi” yapıldığı zamana göre hesaplanır.</p>
  </div>
 </div>;
}
