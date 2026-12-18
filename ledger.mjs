export function cents(raw) {
 const m = /^(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(String(raw).trim());
 if (!m) return null;
 const n = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
 return n > 0 ? n : null;
}
export function shiftMinutes(hours, minutes) {
 if (!/^\d{0,2}$/.test(hours) || !/^\d{0,2}$/.test(minutes)) return null;
 const h = Number(hours), m = Number(minutes), value = h * 60 + m;
 return m < 60 && value > 0 && value <= 1440 ? value : null;
}
export const earnings = (minutes, rate) => Math.round(minutes * rate / 60);
export function totals(entries, month) {
 let minutes = 0, earned = 0, paid = 0, services = 0;
 for (const e of entries) if(e.month === month) {
  if(e.kind === 'work') { minutes += e.minutes; earned += e.amount; }
  else if(e.kind === 'payment') paid += e.amount;
  else if(e.kind === 'service') services += e.amount;
 }
 return {minutes, earned, paid, services, balance: earned - paid};
}
export function dateKey(d) {
 return [d.getFullYear(), d.getMonth()+1, d.getDate()].map((x,i) => String(x).padStart(i ? 2 : 4, '0')).join('-');
}
