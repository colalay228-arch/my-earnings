export function dailyEarnings(entries,month){
 const [year,m]=month.split('-').map(Number);
 const days=Array.from({length:new Date(year,m,0).getDate()},()=>({work:0,service:0}));
 for(const e of entries){if(e.month!==month||!e.day.startsWith(month+'-')||!['work','service'].includes(e.kind))continue;const d=days[Number(e.day.slice(-2))-1];if(d)d[e.kind]+=e.amount;}
 return days;
}
