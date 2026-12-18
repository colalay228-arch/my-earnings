// Ставки по категориям из таблицы, в копейках. Повторяющиеся строки объединены.
const rows = [
 ['Массаж общий',96000,84000,72000],
 ['Массаж спины',36000,31500,27000],
 ['Парение VIP',54000,47250,40500],
 ['Парение в 4 руки VIP',53000,46375,39750],
 ['Мойка VIP',44000,38500,33000],
 ['Мойка оздоровительная VIP',88000,77000,66000],
 ['Детское парение VIP',36000,31500,27000],
 ['Парение М',54000,47250,40500],
 ['Парение в 4 руки М',53000,46375,39750],
 ['Мойка М',44000,38500,33000],
 ['Мойка оздоровительная М',88000,77000,66000],
 ['Детское парение М',36000,31500,27000],
 ['Парение в 4 руки на сене',66000,57750,49500],
 ['Парение на сене',66000,57750,49500],
 ['Цитрусовое парение VIP',96000,84000,72000],
 ['Цитрусовое парение М',96000,84000,72000],
 ['Скрабирование всего тела',40000,35000,30000]
];
export const catalog = rows.map(([name,...rates])=>({name,rates}));
export const fixedServices = [
 {name:"Санитарка",rate:150000,tone:"sanitary"},
 {name:"Общий пар · B",rate:25000,tone:"steam"},
 {name:"Богатырское парение",rate:115000,tone:"bogatyr",menu:true}
];
export const menuServices = [...catalog,...fixedServices.filter(s=>s.menu)];
export const cardServices = fixedServices.filter(s=>!s.menu);
export function frequentServices(entries,limit=4) {
 const known=new Set([...catalog,...fixedServices].map(s=>s.name));
 const counts=new Map();
 entries.forEach((entry,index)=>{
  if(entry.kind!=='service'||!known.has(entry.name)) return;
  const previous=counts.get(entry.name);
  counts.set(entry.name,{count:(previous?.count??0)+1,last:index});
 });
 return [...counts].sort((a,b)=>b[1].count-a[1].count||b[1].last-a[1].last)
  .slice(0,limit).map(([name])=>name);
}
export const entryCategory = name => fixedServices.some(s=>s.name===name) ? null : 1;
export function serviceRate(name,cat) {
 const fixed=fixedServices.find(s=>s.name===name);
 if (fixed) return cat===null ? fixed.rate : null;
 if (![1,2,3].includes(cat)) return null;
 return catalog.find(s=>s.name===name)?.rates[cat-1]??null;
}
export function serviceAmount(name,cat,count) {
 const rate=serviceRate(name,cat);
 return rate && Number.isInteger(count) && count>0 && count<=99 ? rate*count : null;
}
