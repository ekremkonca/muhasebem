// Calendar projections are display-only: never create another financial entry.
// Only tours from the start of the current year onward are projected, so old
// seasons do not crowd the calendar (the year moves on by itself).
export function withTourPlans(events = [], rows = [], fromYear = new Date().getFullYear()) {
  const firstDay = `${fromYear}-01-01`;
  const dayKey = value => String(value || '').trim().slice(0, 10);
  const occupiedDates = new Set(events.map(event => dayKey(event.date)).filter(Boolean));
  const linked = new Set(events.map(e => String(e.linked_record_id || '')).filter(Boolean));
  const toursByDate = new Map();
  const agenciesByDate = new Map();
  const tourCountsByDate = new Map();

  for (const row of rows) {
    const date = dayKey(row.date);
    const agency = String(row.agency || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < firstDay || !agency) continue;
    const agencies = agenciesByDate.get(date) || new Set();
    agencies.add(agency);
    agenciesByDate.set(date, agencies);
  }

  for (const row of rows) {
    const date = dayKey(row.date);
    if (row.type !== 'Tur Geliri' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < firstDay) continue;
    tourCountsByDate.set(date, (tourCountsByDate.get(date) || 0) + 1);
    if (linked.has(String(row.id)) || occupiedDates.has(date)) continue;

    const day = toursByDate.get(date) || { rowId: row.id, companies: new Set(), tourCount: 0 };
    day.tourCount += 1;
    const directAgency = String(row.agency || '').trim();
    const sameDayAgencies = agenciesByDate.get(date);
    if (directAgency) day.companies.add(directAgency);
    else if (sameDayAgencies?.size) sameDayAgencies.forEach(agency => day.companies.add(agency));
    else {
      const legacyLabel = [row.ship, row.guest, row.tour]
        .map(value => String(value || '').trim())
        .find(Boolean);
      day.companies.add(legacyLabel || 'Tur planı');
    }
    toursByDate.set(date, day);
  }

  const plans = [];
  for (const [date, day] of toursByDate) {
    const title = [...day.companies].join(' · ');
    plans.push({id: `tour-record-${day.rowId}`, date, title,
      company: '', time: '', status: 'Kesinleşti', category: 'Tur Geliri',
      recurrence: 'Yok', fromTourRecord: true, tourCount: day.tourCount});
  }
  const countedDates = new Set();
  const enrichedEvents = events.map(event => {
    const date = dayKey(event.date);
    const count = tourCountsByDate.get(date);
    if (!count) return event;
    if (countedDates.has(date)) {
      return event.category === 'Tur Geliri' ? {...event, tourCount: 0} : event;
    }
    countedDates.add(date);
    return {...event, category: event.category || 'Tur Geliri', tourCount: count};
  });
  return [...enrichedEvents, ...plans];
}
