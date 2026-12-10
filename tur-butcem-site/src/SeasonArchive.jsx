import React,{useEffect,useMemo,useState}from'react';
import HomePage from'./HomePage.jsx';
import{archiveSeason,deleteSeasonArchive,getAuthStateWithRetry,loadEvents,loadRecords,loadSeasonArchives,loadSeasonArchivesTrash,login,permanentlyDeleteSeasonArchive,restoreSeason,restoreSeasonArchive}from'./api.js';
import'./styles/season-archive.css';

const isoToday=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
const nextDay=value=>{const d=new Date(`${value}T12:00:00`);d.setDate(d.getDate()+1);return d.toISOString().slice(0,10)};
const money=value=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:2}).format(Number(value)||0);
const date=value=>value?new Intl.DateTimeFormat('tr-TR',{day:'2-digit',month:'long',year:'numeric'}).format(new Date(`${String(value).slice(0,10)}T12:00:00`)):'—';

const fold=value=>String(value??'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
export const recordMatches=(row,query)=>{const words=fold(query).split(/\s+/).filter(Boolean);if(!words.length)return true;const amount=Number(row.amount||0);const hay=fold([...Object.entries(row).filter(([k])=>!['id','created_at','updated_at','deleted_at'].includes(k)).map(([,v])=>typeof v==='object'?'':v),date(row.date),amount.toLocaleString('tr-TR'),amount.toLocaleString('tr-TR',{minimumFractionDigits:2})].join(' '));return words.every(w=>hay.includes(w))};

function ArchiveSearch({value,onChange,count,scope,busy}){return <div className="archive-search" role="search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" value={value} onChange={e=>onChange(e.target.value)} placeholder="Geçmiş sezonlarda ara: tur, acenta, tutar, tarih…" aria-label="Arşivde ara" enterKeyHint="search"/>{value&&<span className="archive-search-count" aria-live="polite">{busy?'Aranıyor…':`${count} sonuç · ${scope}`}</span>}{value&&<button type="button" onClick={()=>onChange('')} aria-label="Aramayı temizle">×</button>}</div>}

function ArchiveSearchResults({query,archives,details,busy,onPick}){
 const groups=archives.map(item=>({item,rows:(details[item.id]?.data?.records||[]).filter(r=>recordMatches(r,query)).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))})).filter(g=>g.rows.length||fold(g.item.title).includes(fold(query)));
 if(busy&&!groups.length)return <div className="season-detail-empty"><h2>Aranıyor…</h2></div>;
 if(!groups.length)return <div className="season-detail-empty"><div>🔍</div><h2>Sonuç bulunamadı</h2><p>“{query}” hiçbir geçmiş sezonda geçmiyor. Farklı bir tur adı, acenta ya da tutar dene.</p></div>;
 return <div className="archive-search-results">{groups.map(({item,rows})=><section key={item.id}><header><button type="button" onClick={()=>onPick(item)}><strong>{item.title}</strong><small>{date(item.start_date)} – {date(item.end_date)}</small></button><b>{rows.length} kayıt</b></header>{rows.slice(0,6).map(row=><article key={row.id} onClick={()=>onPick(item)} role="button" tabIndex={0} onKeyDown={e=>e.key==='Enter'&&onPick(item)}><time>{date(row.date)}</time><span><strong>{row.tour||row.agency||row.type}</strong><small>{row.agency||row.type} · {row.status}</small></span><b>{Number(row.amount||0).toLocaleString('tr-TR')} {row.currency}</b></article>)}{rows.length>6&&<button type="button" className="archive-search-more" onClick={()=>onPick(item)}>+{rows.length-6} kayıt daha · sezonu aç</button>}</section>)}</div>;
}

function ArchiveLogin({onDone}){const[pin,setPin]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);const submit=async e=>{e.preventDefault();setBusy(true);setError('');try{await login(pin);onDone()}catch(err){setError(err.message||'Giriş yapılamadı.')}finally{setBusy(false)}};return <div className="auth-shell"><form className="auth-card" onSubmit={submit}><span className="eyebrow">SEZON ARŞİVİ</span><h1>Giriş</h1><p>Arşiv verilerini görmek için PIN gir.</p><label>PIN<input type="password" inputMode="numeric" maxLength="8" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,''))} autoFocus/></label>{error&&<p className="auth-error">{error}</p>}<button className="btn primary auth-submit" disabled={busy||pin.length<4}>{busy?'Kontrol ediliyor…':'Giriş yap'}</button></form></div>}

function ArchiveModal({active,records,onClose,onDone}){
 const today=isoToday(),activeStart=active.startDate||'2026-04-01';
 const earliestHistorical=records.map(r=>r.date).filter(d=>d&&d<activeStart).sort()[0];
 const [form,setForm]=useState({title:`${new Date().getFullYear()} Sezonu`,startDate:activeStart<=today?activeStart:(earliestHistorical||today),endDate:today,newTitle:`${new Date().getFullYear()+1} Sezonu`,newStart:nextDay(today),carryReceivables:true}),[confirmText,setConfirmText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const historical=form.endDate<activeStart,overlapsActive=form.startDate<activeStart&&!historical;
 const included=useMemo(()=>records.filter(r=>r.date>=form.startDate&&r.date<=form.endDate),[records,form.startDate,form.endDate]);
 const tours=included.filter(r=>r.type==='Tur Geliri'&&r.status!=='İade edildi'&&Number(r.amount)>0).length;
 const open=included.filter(r=>r.status==='Ödenmedi'&&['Tur Geliri','Bahşiş','Komisyon'].includes(r.type)&&Number(r.amount)>Number(r.paid_amount||0)).length;
 const submit=async e=>{e.preventDefault();if(confirmText!=='ARŞİVLE'||overlapsActive)return;setBusy(true);setError('');try{await archiveSeason(form);onDone()}catch(err){setError(err.message||'Sezon arşivlenemedi.')}finally{setBusy(false)}};
 return <div className="season-modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form className="season-modal" onSubmit={submit}>
  <header><div><span>{historical?'GEÇMİŞ SEZON':'SEZON KAPANIŞI'}</span><h2>{historical?'Geçmiş kayıtları arşivle':'Sezonu arşivle'}</h2><p>{historical?'Geri yüklediğin eski kayıtlar arşive taşınır. Aktif sezon ve yeni sezon ayarları değişmez.':'Önce otomatik yedek alınır. Aktif sezon arşivlenir ve yeni sezon başlatılır.'}</p></div><button type="button" onClick={onClose}>×</button></header>
  {error&&<p className="season-error">{error}</p>}
  <div className="season-form-grid">
   <label className="wide">Arşiv adı<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required/></label>
   <label>Başlangıç<input type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})} required/></label>
   <label>Bitiş<input type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value,newStart:nextDay(e.target.value)})} required/></label>
   {!historical&&<><label className="wide">Yeni sezon adı<input value={form.newTitle} onChange={e=>setForm({...form,newTitle:e.target.value})} required/></label>
   <label className="wide">Yeni sezon başlangıcı<input type="date" value={form.newStart} min={nextDay(form.endDate)} onChange={e=>setForm({...form,newStart:e.target.value})} required/></label></>}
  </div>
  {overlapsActive&&<p className="season-error">Seçilen tarih aralığı aktif sezonla kesişiyor. Geçmiş sezonu arşivlemek için bitiş tarihini aktif sezon başlangıcından önce seç.</p>}
  {!historical&&<label className="season-carry"><input type="checkbox" checked={form.carryReceivables} onChange={e=>setForm({...form,carryReceivables:e.target.checked})}/><span><strong>Ödenmemiş alacakları yeni sezona devret</strong><small>Eski kayıt arşivde kalır; kalan tutar yeni sezonda “Devreden alacak” olarak açılır.</small></span></label>}
  <div className="season-preview"><article><strong>{included.length}</strong><span>Kayıt</span></article><article><strong>{tours}</strong><span>Tur</span></article><article><strong>{open}</strong><span>Devreden alacak</span></article></div>
  <div className="season-confirm"><p>{historical?'Seçilen geçmiş tarih aralığındaki kayıtlar arşivlenecek. Mevcut arşiv varsa güncel kayıtlarla yenilenecek. 2027 aktif sezonu değişmeyecek.':'Bu işlem aktif sezon kayıtlarını arşive taşıyacak. Onaylamak için'} {historical&&'Onaylamak için'} <b>ARŞİVLE</b> yaz.</p><input value={confirmText} onChange={e=>setConfirmText(e.target.value.toLocaleUpperCase('tr-TR'))} placeholder="ARŞİVLE"/></div>
  <footer><button type="button" className="season-secondary" onClick={onClose}>Vazgeç</button><button className="season-primary" disabled={busy||confirmText!=='ARŞİVLE'||!included.length||overlapsActive}>{busy?'Arşivleniyor…':historical?'Geçmiş kayıtları arşivle':'Sezonu kapat ve yenisini başlat'}</button></footer>
 </form></div>;
}


function ArchiveLedger({archive,query=''}){
 const PAGE_SIZE=10;
 const records=useMemo(()=>[...(archive?.data?.records||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.created_at||'').localeCompare(String(a.created_at||''))),[archive]);
 const events=useMemo(()=>archive?.data?.events||[],[archive]);
 const [page,setPage]=useState(1),[filterDate,setFilterDate]=useState(''),[month,setMonth]=useState(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`});
 useEffect(()=>{setPage(1);setFilterDate('');if(archive?.start_date)setMonth(archive.start_date.slice(0,7)+'-01')},[archive?.id]);
 useEffect(()=>setPage(1),[query]);
 const searched=useMemo(()=>query?records.filter(row=>recordMatches(row,query)):records,[records,query]);
 const dayCounts=useMemo(()=>{const map={};for(const row of records){if(row.date)map[row.date]=(map[row.date]||0)+1}for(const event of events){if(event.date)map[event.date]=(map[event.date]||0)+1}return map},[records,events]);
 const filtered=filterDate?searched.filter(row=>row.date===filterDate):searched;
 const totalPages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
 const currentPage=Math.min(page,totalPages);
 const visible=filtered.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE);
 const monthDate=new Date(month+'T12:00:00');
 const year=monthDate.getFullYear(),monthIndex=monthDate.getMonth();
 const firstWeekday=new Date(year,monthIndex,1).getDay();
 const daysInMonth=new Date(year,monthIndex+1,0).getDate();
 const monthLabel=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(monthDate);
 const shiftMonth=delta=>{const d=new Date(year,monthIndex+delta,1);setMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`)};
 const selectedRecords=filterDate?records.filter(row=>row.date===filterDate):[];
 const selectedEvents=filterDate?events.filter(event=>event.date===filterDate):[];
 const pages=Array.from({length:totalPages},(_,i)=>i+1);
 return <div className="archive-explorer">
  <div className="archive-ledger">
   <div className="archive-ledger-heading"><h3>Arşiv kayıtları</h3><span>{query?`“${query}” · `:''}{filterDate?date(filterDate)+' · ':''}{filtered.length} kayıt</span></div>
   {filterDate&&<button type="button" className="archive-clear-filter" onClick={()=>{setFilterDate('');setPage(1)}}>Tüm arşiv kayıtlarını göster ×</button>}
   {visible.length?visible.map(row=><article key={row.id}><time>{date(row.date)}</time><span><strong>{row.tour||row.agency||row.type}</strong><small>{row.agency||row.type} · {row.status}</small></span><b>{Number(row.amount||0).toLocaleString('tr-TR')} {row.currency}</b></article>):<p className="season-empty">{query?'Bu sezonda aramaya uyan kayıt yok.':filterDate?'Bu tarihte muhasebe kaydı yok.':'Bu arşivde muhasebe kaydı bulunmuyor.'}</p>}
   {totalPages>1&&<nav className="archive-pagination" aria-label="Arşiv kayıt sayfaları"><button type="button" disabled={currentPage===1} onClick={()=>setPage(p=>Math.max(1,p-1))}>‹</button>{pages.map(number=><button type="button" key={number} className={number===currentPage?'active':''} onClick={()=>setPage(number)}>{number}</button>)}<button type="button" disabled={currentPage===totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))}>›</button></nav>}
  </div>
  <aside className="archive-calendar">
   <div className="archive-calendar-head"><button type="button" onClick={()=>shiftMonth(-1)} aria-label="Önceki ay">‹</button><strong>{monthLabel}</strong><button type="button" onClick={()=>shiftMonth(1)} aria-label="Sonraki ay">›</button></div>
   <div className="archive-calendar-grid">{['P','S','Ç','P','C','C','P'].map((day,i)=><span className="weekday" key={i}>{day}</span>)}{Array.from({length:(firstWeekday+6)%7},(_,i)=><span className="empty-day" key={'e'+i}/>)}{Array.from({length:daysInMonth},(_,i)=>{const day=i+1,key=`${year}-${String(monthIndex+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`,count=dayCounts[key]||0;return <button type="button" key={key} className={`calendar-day ${count?'has-entry':''} ${filterDate===key?'selected':''}`} disabled={!count} onClick={()=>{setFilterDate(key);setPage(1)}} title={count?`${count} arşiv girdisi`:'Bu tarihte arşiv girdisi yok'}>{day}{count>0&&<i/>}</button>})}</div>
   <div className="archive-calendar-legend"><i/> Arşiv girdisi bulunan gün</div>
   {filterDate&&<div className="archive-calendar-results"><strong>{date(filterDate)}</strong><span>{selectedRecords.length} muhasebe kaydı · {selectedEvents.length} takvim etkinliği</span>{selectedEvents.map(event=><p key={event.id}><b>{event.title||event.company||'Takvim etkinliği'}</b><small>{event.time||'Saat belirtilmemiş'} · {event.status||event.category}</small></p>)}</div>}
  </aside>
 </div>;
}

export default function SeasonArchive(){
 const[restoring,setRestoring]=useState(false),[trashArchives,setTrashArchives]=useState([]),[showTrash,setShowTrash]=useState(false),[auth,setAuth]=useState({loading:true,authenticated:false}),[archives,setArchives]=useState([]),[active,setActive]=useState({title:'Aktif Sezon',startDate:'2026-04-01'}),[records,setRecords]=useState([]),[events,setEvents]=useState([]),[selected,setSelected]=useState(null),[showArchive,setShowArchive]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[query,setQuery]=useState(''),[details,setDetails]=useState({}),[searching,setSearching]=useState(false);
 const q=query.trim();
 useEffect(()=>{if(q.length<2||showTrash)return;const missing=archives.filter(a=>!details[a.id]);if(!missing.length)return;let off=false;setSearching(true);Promise.all(missing.map(a=>loadSeasonArchives(a.id).then(d=>[a.id,d.archive]).catch(()=>[a.id,null]))).then(list=>{if(off)return;setDetails(cur=>({...cur,...Object.fromEntries(list.filter(([,v])=>v))}))}).finally(()=>{if(!off)setSearching(false)});return()=>{off=true}},[q,archives,showTrash]);
 const matchCount=id=>(details[id]?.data?.records||[]).filter(r=>recordMatches(r,q)).length;
 const visibleArchives=q.length<2?archives:archives.filter(a=>fold(a.title).includes(fold(q))||matchCount(a.id)>0);
 const resultCount=selected?(selected.data?.records||[]).filter(r=>recordMatches(r,q)).length:visibleArchives.reduce((s,a)=>s+matchCount(a.id),0);
 const load=async()=>{setLoading(true);setError('');try{const[data,trashData,rows,plans]=await Promise.all([loadSeasonArchives(),loadSeasonArchivesTrash(),loadRecords(),loadEvents()]);setArchives(data.archives||[]);setTrashArchives(trashData.archives||[]);setActive(data.active||active);setRecords(rows);setEvents(plans)}catch(err){setError(err.message||'Arşiv bilgileri yüklenemedi.')}finally{setLoading(false)}};
 useEffect(()=>{getAuthStateWithRetry().then(state=>setAuth({loading:false,authenticated:Boolean(state.authenticated)})).catch(err=>{setAuth({loading:false,authenticated:false});setError(err.message||'Sunucuya bağlanılamadı.')})},[]);
 useEffect(()=>{if(auth.authenticated)load()},[auth.authenticated]);
 const open=async item=>{setError('');if(details[item.id]){setSelected(details[item.id]);return}try{const data=await loadSeasonArchives(item.id);setSelected(data.archive);setDetails(cur=>({...cur,[item.id]:data.archive}))}catch(err){setError(err.message||'Arşiv açılamadı.')}};
 const restore=async item=>{if(!item||!window.confirm(`“${item.title}” arşivindeki muhasebe kayıtları Girdiler bölümüne geri yüklensin mi? Mevcut kayıtlar silinmeyecek.`))return;setRestoring(true);setError('');try{const result=await restoreSeason(item.id);window.alert(`${result.restored} kayıt Girdiler bölümüne geri yüklendi.`);window.location.replace('/muhasebe/')}catch(err){setError(err.message||'Arşiv geri yüklenemedi.')}finally{setRestoring(false)}};
 const deleteArchive=async item=>{if(!item||!window.confirm('“'+item.title+'” arşivi Çöp Kutusu’na taşınsın mı? İçindeki kayıtlar korunacak ve daha sonra geri yüklenebilecek.'))return;try{await deleteSeasonArchive(item.id);setSelected(null);await load()}catch(err){setError(err.message||'Arşiv silinemedi.')}};
 const restoreTrashedArchive=async item=>{if(!item||!window.confirm('“'+item.title+'” arşivi geri yüklensin mi?'))return;try{await restoreSeasonArchive(item.id);await load()}catch(err){setError(err.message||'Arşiv geri yüklenemedi.')}};
 const permanentlyDeleteArchive=async item=>{if(!item||!window.confirm('“'+item.title+'” arşivi ve içindeki TÜM kayıtlar kalıcı olarak silinecek. Bu işlem geri alınamaz. Devam edilsin mi?'))return;try{await permanentlyDeleteSeasonArchive(item.id);if(selected?.id===item.id)setSelected(null);await load()}catch(err){setError(err.message||'Arşiv kalıcı olarak silinemedi.')}};
 const currentTours=records.filter(r=>r.type==='Tur Geliri'&&r.status!=='İade edildi'&&Number(r.amount)>0).length;
 const currentOpen=records.filter(r=>r.status==='Ödenmedi'&&['Tur Geliri','Bahşiş','Komisyon'].includes(r.type)).length;
 if(auth.loading)return <div className="auth-shell"><div className="auth-card"><h2>Arşiv hazırlanıyor…</h2></div></div>;
 if(!auth.authenticated)return <ArchiveLogin onDone={()=>setAuth({loading:false,authenticated:true})}/>;
 return <HomePage contentClassName="season-page">
  <section className="season-hero"><div><span>SEZON YÖNETİMİ</span><h1>Arşiv</h1><p>Geçmiş sezonları güvenle kilitle, istediğin zaman incele ve yeni sezona temiz bir ekranla başla.</p></div><button onClick={()=>setShowArchive(true)} disabled={loading||!records.length}>Sezonu arşivle</button></section>
  {error&&<p className="season-error">{error}</p>}
  <section className="active-season-card"><div><span>AKTİF SEZON</span><h2>{active.title}</h2><p>{date(active.startDate)} tarihinden beri devam ediyor</p></div><div className="active-season-stats"><article><strong>{records.length}</strong><span>Kayıt</span></article><article><strong>{currentTours}</strong><span>Muhasebe turu</span></article><article><strong>{events.length}</strong><span>Takvim planı</span></article><article><strong>{currentOpen}</strong><span>Açık alacak</span></article></div></section>
  {!showTrash&&archives.length>0&&<ArchiveSearch value={query} onChange={setQuery} busy={searching} count={resultCount} scope={selected?selected.title:'tüm sezonlar'}/>}
  <div className="season-layout"><aside><div className="season-list-title"><span>{showTrash?'ÇÖP KUTUSU':'GEÇMİŞ SEZONLAR'}</span><strong>{showTrash?trashArchives.length:archives.length}</strong></div><button type="button" className="season-secondary" onClick={()=>{setShowTrash(!showTrash);setSelected(null)}}>{showTrash?'Arşivlere dön':'Çöp Kutusu ('+trashArchives.length+')'}</button>{loading?<p className="season-empty">Yükleniyor…</p>:showTrash?(trashArchives.length?trashArchives.map(item=><article className="archive-trash-item" key={item.id}><span><strong>{item.title}</strong><small>{date(item.start_date)} – {date(item.end_date)}</small></span><div className="archive-trash-actions"><button type="button" className="season-primary" onClick={()=>restoreTrashedArchive(item)}>Geri yükle</button><button type="button" className="season-secondary archive-permanent-delete" onClick={()=>permanentlyDeleteArchive(item)}>Kalıcı sil</button></div></article>):<p className="season-empty">Çöp kutusu boş.</p>):(archives.length?(visibleArchives.length?visibleArchives.map(item=><button key={item.id} className={selected?.id===item.id?'active':''} onClick={()=>open(item)}><span><strong>{item.title}</strong><small>{date(item.start_date)} – {date(item.end_date)}</small></span><b>{q.length>=2&&details[item.id]?`${matchCount(item.id)} sonuç`:`${item.summary?.tourCount||0} tur`}</b></button>):<p className="season-empty">Aramaya uyan sezon yok.</p>):<p className="season-empty">Henüz arşivlenmiş sezon yok.</p>)}</aside>
   <section className="season-detail">{selected?<><header><div><span>ARŞİVLENMİŞ SEZON</span><h2>{selected.title}</h2><p>{date(selected.start_date)} – {date(selected.end_date)}</p></div><div className="season-detail-actions"><i>KİLİTLİ</i><button type="button" className="season-secondary" onClick={()=>deleteArchive(selected)}>Arşivi sil</button><button type="button" className="season-primary" disabled={restoring} onClick={()=>restore(selected)}>{restoring?'Geri yükleniyor…':'Girdilere geri yükle'}</button></div></header><div className="archive-kpis"><article><span>Net sonuç</span><strong>{money(selected.summary.net)}</strong></article><article><span>Tur geliri</span><strong>{money(selected.summary.tourIncome)}</strong></article><article><span>Masraf</span><strong>{money(selected.summary.expense)}</strong></article><article><span>Alacak</span><strong>{money(selected.summary.receivable)}</strong></article><article><span>Muhasebe turu</span><strong>{selected.summary.tourCount||0}</strong></article><article><span>Takvim planı</span><strong>{selected.summary.eventCount||0}</strong></article><article><span>Kayıt</span><strong>{selected.summary.recordCount||0}</strong></article></div>{q&&<button type="button" className="archive-search-all" onClick={()=>setSelected(null)}>← Tüm sezonlarda “{q}” sonuçları</button>}<ArchiveLedger archive={selected} query={q}/></>:q.length>=2&&!showTrash?<ArchiveSearchResults query={q} archives={archives} details={details} busy={searching} onPick={open}/>:<div className="season-detail-empty"><div>▣</div><h2>Sezon geçmişin burada oluşacak</h2><p>Bir sezonu arşivlediğinde hesap özeti, tur sayıları ve bütün kayıtları değiştirilemeden burada saklanır.</p></div>}</section>
  </div>
  {showArchive&&<ArchiveModal active={active} records={records} onClose={()=>setShowArchive(false)} onDone={()=>{setShowArchive(false);setSelected(null);load()}}/>}
 </HomePage>;
}
