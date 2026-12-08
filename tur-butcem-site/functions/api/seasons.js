import { audit, errorResponse, getDb, json, requireSession, snapshotRecords } from '../_lib.js';

const dateOk=value=>{const text=String(value||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return false;const[y,m,d]=text.split('-').map(Number),date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d};
const number=value=>Number.isFinite(Number(value))?Number(value):0;
const parse=value=>{try{return JSON.parse(value||'{}')}catch{return{}}};
const archiveFields='id,title,start_date,end_date,summary,created_at';

const ratesFrom=async db=>{
  const result=await db.prepare("SELECT key,value FROM settings WHERE key LIKE 'rate_%'").all();
  const rates={TRY:1,USD:46.3,EUR:53,GBP:62.3};
  for(const row of result.results||[]){const code=String(row.key).replace('rate_','');const value=Number(row.value);if(code in rates&&value>0)rates[code]=value}
  rates.TRY=1;return rates;
};

const LEGACY_REALIZED_FX_TRY=610*46.44+320*62.34+545*53.07;
export const summarizeSeason=(records,rates,startDate='9999-12-31',events=[])=>{
  const value=row=>number(row.amount)*(number(rates[row.currency||'TRY'])||1);
  const outstanding=row=>Math.max(0,number(row.amount)-number(row.paid_amount))*(number(rates[row.currency||'TRY'])||1);
  const paid=records.filter(row=>row.status==='Ödendi');
  const tourIncome=paid.filter(row=>row.type==='Tur Geliri').reduce((sum,row)=>sum+value(row),0);
  const tips=paid.filter(row=>row.type==='Bahşiş').reduce((sum,row)=>sum+value(row),0);
  const commission=paid.filter(row=>row.type==='Komisyon').reduce((sum,row)=>sum+value(row),0);
  const realizedTipCommission=paid.filter(row=>row.date>='2026-04-16'&&(row.currency||'TRY')==='TRY'&&['Bahşiş','Komisyon'].includes(row.type)).reduce((sum,row)=>sum+value(row),0);
  const expense=paid.filter(row=>row.type==='Tur Masrafı').reduce((sum,row)=>sum+value(row),0);
  const receivable=records.filter(row=>row.status==='Ödenmedi'&&['Tur Geliri','Bahşiş','Komisyon'].includes(row.type)).reduce((sum,row)=>sum+outstanding(row),0);
  const tourCount=records.filter(row=>row.type==='Tur Geliri'&&row.status!=='İade edildi'&&number(row.amount)>0).length;
  const legacyAdjustments=startDate<='2026-07-10'?LEGACY_REALIZED_FX_TRY+134*(number(rates.EUR)||0):0;
  return {tourIncome,tips,commission,expense,net:tourIncome+realizedTipCommission+legacyAdjustments-expense,recordedNet:tourIncome+tips+commission-expense,receivable,tourCount,eventCount:events.length,recordCount:records.length,rates};
};

export async function onRequestGet(context){
  try{
    const db=await getDb(context);await requireSession(context,db);
    const url=new URL(context.request.url),id=String(url.searchParams.get('id')||''),trash=url.searchParams.get('trash')==='1';
    if(id){const row=await db.prepare(`SELECT ${archiveFields},data FROM season_archives WHERE id=? AND deleted_at IS NULL`).bind(id).first();if(!row)return json({error:'Sezon arşivi bulunamadı.'},404);return json({archive:{...row,summary:parse(row.summary),data:parse(row.data)}})}
    const result=await db.prepare(`SELECT ${archiveFields} FROM season_archives WHERE deleted_at IS ${trash?'NOT NULL':'NULL'} ORDER BY end_date DESC,created_at DESC`).all();
    const settings=await db.prepare("SELECT key,value FROM settings WHERE key IN ('active_season_title','active_season_start')").all();
    const active=Object.fromEntries((settings.results||[]).map(row=>[row.key,row.value]));
    return json({archives:(result.results||[]).map(row=>({...row,summary:parse(row.summary)})),active:{title:active.active_season_title||'Aktif Sezon',startDate:active.active_season_start||'2026-04-01'}});
  }catch(error){return errorResponse(error,'Sezon arşivleri okunamadı.')}
}

export async function onRequestPost(context){
  try{
    const db=await getDb(context);await requireSession(context,db);
    const body=await context.request.json().catch(()=>({}));
    if(body.action==='restore-archive'){
      const id=String(body.id||'');
      if(!id)return json({error:'Arşiv kimliği gerekli.'},400);
      const archived=await db.prepare('SELECT id,title FROM season_archives WHERE id=? AND deleted_at IS NOT NULL').bind(id).first();
      if(!archived)return json({error:'Çöp kutusunda arşiv bulunamadı.'},404);
      await snapshotRecords(db,'Arşiv geri yükleme öncesi — '+archived.title,'pre-season-archive-restore');
      await db.prepare('UPDATE season_archives SET deleted_at=NULL WHERE id=?').bind(id).run();
      await audit(db,id,'season_archive_restore',{title:archived.title});
      return json({ok:true,id,title:archived.title});
    }
    if(body.action==='restore'){
      const id=String(body.id||'');
      if(!id)return json({error:'Sezon kimliği gerekli.'},400);
      const archived=await db.prepare('SELECT id,title,data FROM season_archives WHERE id=?').bind(id).first();
      if(!archived)return json({error:'Sezon arşivi bulunamadı.'},404);
      const data=parse(archived.data),records=Array.isArray(data.records)?data.records:[];
      if(!records.length)return json({error:'Bu arşivde geri yüklenecek muhasebe kaydı yok.'},400);
      const statements=records.map(row=>db.prepare(`
        INSERT OR IGNORE INTO records
        (id,date,tour,guest,agency,ship,type,amount,currency,status,due_date,paid_amount,tags,source_event_id,note,deleted_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,COALESCE(?,CURRENT_TIMESTAMP),COALESCE(?,CURRENT_TIMESTAMP))
        ON CONFLICT(id) DO UPDATE SET
          date=excluded.date,tour=excluded.tour,guest=excluded.guest,agency=excluded.agency,ship=excluded.ship,
          type=excluded.type,amount=excluded.amount,currency=excluded.currency,status=excluded.status,
          due_date=excluded.due_date,paid_amount=excluded.paid_amount,tags=excluded.tags,
          source_event_id=excluded.source_event_id,note=excluded.note,deleted_at=NULL,updated_at=CURRENT_TIMESTAMP
        WHERE records.deleted_at IS NOT NULL
      `).bind(row.id,row.date,row.tour||'',row.guest||'',row.agency||'',row.ship||'',row.type,row.amount,row.currency,row.status,row.due_date||'',row.paid_amount||0,row.tags||'',row.source_event_id||'',row.note||'',row.created_at||null,row.updated_at||null));
      await snapshotRecords(db,`Arşiv geri yükleme öncesi — ${archived.title}`,'pre-season-restore');
      const results=await db.batch(statements);
      const restored=results.reduce((sum,result)=>sum+Number(result.meta?.changes||0),0);
      await audit(db,id,'season_restore',{title:archived.title,restored,total:records.length});
      return json({ok:true,restored,total:records.length});
    }
    if(body.action!=='archive')return json({error:'Geçersiz sezon işlemi.'},400);
    const title=String(body.title||'').trim().slice(0,80),startDate=String(body.startDate||''),endDate=String(body.endDate||''),newTitle=String(body.newTitle||'Yeni Sezon').trim().slice(0,80),newStart=String(body.newStart||'');
    const carryReceivables=body.carryReceivables!==false;
    if(!title)return json({error:'Sezon adı gerekli.'},400);
    if(!dateOk(startDate)||!dateOk(endDate)||startDate>endDate)return json({error:'Geçerli sezon tarih aralığı gerekli.'},400);
    const activeSetting=await db.prepare("SELECT value FROM settings WHERE key='active_season_start'").first();
    const activeStart=activeSetting?.value||'2026-04-01';
    const historical=endDate<activeStart;
    if(startDate<activeStart&&!historical)return json({error:'Arşiv tarih aralığı aktif sezonla kesişemez. Geçmiş sezonu tamamen kapsayan tarihleri seçin.'},400);
    if(!historical&&(!dateOk(newStart)||newStart<=endDate))return json({error:'Yeni sezon başlangıcı, kapanan sezonun bitişinden sonra olmalı.'},400);
    const existingArchive=historical?await db.prepare('SELECT id,title,data FROM season_archives WHERE start_date=? AND end_date=? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1').bind(startDate,endDate).first():null;
    const duplicate=await db.prepare('SELECT id FROM season_archives WHERE title=? AND deleted_at IS NULL AND id<>?').bind(title,existingArchive?.id||'').first();
    if(duplicate)return json({error:'Bu adla başka bir sezon arşivi zaten var.'},409);
    if(!historical){
      const sameRange=await db.prepare('SELECT id FROM season_archives WHERE start_date=? AND end_date=? AND deleted_at IS NULL').bind(startDate,endDate).first();
      if(sameRange)return json({error:'Bu tarih aralığı zaten arşivlenmiş.'},409);
    }
    const closingQuery=historical
      ?'SELECT * FROM month_closings WHERE month BETWEEN ? AND ? AND month < ? ORDER BY month'
      :'SELECT * FROM month_closings WHERE month BETWEEN ? AND ? ORDER BY month';
    const closingStatement=historical
      ?db.prepare(closingQuery).bind(startDate.slice(0,7),endDate.slice(0,7),activeStart.slice(0,7))
      :db.prepare(closingQuery).bind(startDate.slice(0,7),endDate.slice(0,7));
    const [recordsResult,eventsResult,movementsResult,closingsResult,rates]=await Promise.all([
      db.prepare('SELECT * FROM records WHERE deleted_at IS NULL AND date BETWEEN ? AND ? ORDER BY date,created_at').bind(startDate,endDate).all(),
      db.prepare('SELECT * FROM calendar_events WHERE date BETWEEN ? AND ? ORDER BY date,time,created_at').bind(startDate,endDate).all(),
      db.prepare('SELECT * FROM cash_movements WHERE date BETWEEN ? AND ? ORDER BY date,created_at').bind(startDate,endDate).all(),
      closingStatement.all(),
      ratesFrom(db),
    ]);
    const records=recordsResult.results||[],events=eventsResult.results||[],movements=movementsResult.results||[],closings=closingsResult.results||[];
    if(!records.length&&!events.length)return json({error:'Bu tarih aralığında arşivlenecek kayıt bulunamadı.'},400);
    const previousData=historical?parse(existingArchive?.data):{};
    const mergeById=(previous,current)=>{
      const merged=new Map((Array.isArray(previous)?previous:[]).map(row=>[row.id,row]));
      for(const row of current)merged.set(row.id,row);
      return [...merged.values()].sort((a,b)=>String(a.date||a.month||'').localeCompare(String(b.date||b.month||'')));
    };
    const archivedRecords=historical?mergeById(previousData.records,records):records;
    const archivedEvents=historical?mergeById(previousData.events,events):events;
    const archivedMovements=historical?mergeById(previousData.movements,movements):movements;
    const archivedClosings=historical?mergeById(previousData.closings,closings):closings;
    const archivedRates=historical?(previousData.archivedRates||rates):rates;
    const summary=summarizeSeason(archivedRecords,archivedRates,startDate,archivedEvents),id=existingArchive?.id||crypto.randomUUID();
    const data={version:1,records:archivedRecords,events:archivedEvents,movements:archivedMovements,closings:archivedClosings,archivedRates};
    await snapshotRecords(db,`Sezon arşivi öncesi — ${title}`,'pre-season-archive');
    const statements=[
      historical&&existingArchive
        ?db.prepare('UPDATE season_archives SET title=?,start_date=?,end_date=?,summary=?,data=? WHERE id=?').bind(title,startDate,endDate,JSON.stringify(summary),JSON.stringify(data),id)
        :db.prepare('INSERT INTO season_archives (id,title,start_date,end_date,summary,data) VALUES (?,?,?,?,?,?)').bind(id,title,startDate,endDate,JSON.stringify(summary),JSON.stringify(data)),
      db.prepare('DELETE FROM calendar_events WHERE date BETWEEN ? AND ?').bind(startDate,endDate),
      db.prepare('DELETE FROM records WHERE deleted_at IS NULL AND date BETWEEN ? AND ?').bind(startDate,endDate),
      db.prepare('DELETE FROM cash_movements WHERE date BETWEEN ? AND ?').bind(startDate,endDate),
      historical
        ?db.prepare('DELETE FROM month_closings WHERE month BETWEEN ? AND ? AND month < ?').bind(startDate.slice(0,7),endDate.slice(0,7),activeStart.slice(0,7))
        :db.prepare('DELETE FROM month_closings WHERE month BETWEEN ? AND ?').bind(startDate.slice(0,7),endDate.slice(0,7)),
    ];
    if(!historical){
      statements.push(
        db.prepare("INSERT INTO settings(key,value,updated_at) VALUES('active_season_title',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(newTitle||'Yeni Sezon'),
        db.prepare("INSERT INTO settings(key,value,updated_at) VALUES('active_season_start',?,CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=CURRENT_TIMESTAMP").bind(newStart),
      );
    }
    if(carryReceivables&&!historical){
      for(const row of records.filter(row=>row.status==='Ödenmedi'&&['Tur Geliri','Bahşiş','Komisyon'].includes(row.type)&&number(row.amount)>number(row.paid_amount))){
        const remaining=Math.max(0,number(row.amount)-number(row.paid_amount));
        statements.push(db.prepare(`INSERT INTO records (id,date,tour,guest,agency,ship,type,amount,currency,status,due_date,paid_amount,tags,source_event_id,note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,'Ödenmedi',?,0,?,'',?,NULL,CURRENT_TIMESTAMP)`).bind(crypto.randomUUID(),newStart,row.tour,row.guest,row.agency,row.ship,row.type,remaining,row.currency,row.due_date&&row.due_date>=newStart?row.due_date:newStart,row.tags,`Devreden alacak — ${title}${row.note?` · ${row.note}`:''}`));
      }
    }
    await db.batch(statements);
    await audit(db,id,historical?'season_rearchive':'season_archive',{title,startDate,endDate,newTitle:historical?null:newTitle,newStart:historical?null:newStart,carryReceivables:historical?false:carryReceivables,summary});
    return json({ok:true,id,summary,historical,archivedRecords:archivedRecords.length,carriedReceivables:!historical&&carryReceivables?records.filter(row=>row.status==='Ödenmedi'&&['Tur Geliri','Bahşiş','Komisyon'].includes(row.type)&&number(row.amount)>number(row.paid_amount)).length:0},historical&&existingArchive?200:201);
  }catch(error){return errorResponse(error,'Sezon arşivlenemedi.')}
}
export async function onRequestDelete(context){
  try{
    const db=await getDb(context);await requireSession(context,db);
    const url=new URL(context.request.url),id=String(url.searchParams.get('id')||''),permanent=url.searchParams.get('permanent')==='1';
    if(!id)return json({error:'Arşiv kimliği gerekli.'},400);
    if(permanent){
      const archived=await db.prepare('SELECT id,title,start_date,end_date,summary,data FROM season_archives WHERE id=? AND deleted_at IS NOT NULL').bind(id).first();
      if(!archived)return json({error:'Kalıcı silme yalnızca arşiv çöp kutusundaki kayıtlar için kullanılabilir.'},409);
      await audit(db,id,'season_archive_purge',{title:archived.title,startDate:archived.start_date,endDate:archived.end_date,summary:parse(archived.summary),data:parse(archived.data)});
      const result=await db.prepare('DELETE FROM season_archives WHERE id=? AND deleted_at IS NOT NULL').bind(id).run();
      if(!result.meta?.changes)return json({error:'Arşiv bulunamadı veya zaten silinmiş.'},404);
      return json({ok:true,id,permanent:true});
    }
    const archived=await db.prepare('SELECT id,title FROM season_archives WHERE id=? AND deleted_at IS NULL').bind(id).first();
    if(!archived)return json({error:'Arşiv bulunamadı veya zaten silinmiş.'},404);
    await snapshotRecords(db,'Arşiv silme öncesi — '+archived.title,'pre-season-archive-delete');
    await db.prepare("UPDATE season_archives SET deleted_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL").bind(id).run();
    await audit(db,id,'season_archive_delete',{title:archived.title});
    return json({ok:true,id,deleted:true});
  }catch(error){return errorResponse(error,'Arşiv silinemedi.')}
}
