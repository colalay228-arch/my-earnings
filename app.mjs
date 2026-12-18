import {dailyEarnings} from './chart.mjs';
import {connectCloud} from './cloud.mjs?v=4';
import {config} from './cloud-config.mjs';
import {cents, shiftMinutes, earnings, totals, dateKey} from './ledger.mjs';
import {menuServices, cardServices, fixedServices, frequentServices, entryCategory, serviceRate, serviceAmount} from './catalog.mjs';
const $ = id => document.getElementById(id);
const storageKey = 'moi-zarabotok.ledger.v1';
const initial = () => ({currency:'', rate:null, entries:[]});
let data, storageBlocked = false;
try {
  const saved = localStorage.getItem(storageKey);
  data = saved ? JSON.parse(saved) : initial();
  if (!data || !Array.isArray(data.entries)) throw Error('Invalid data');
} catch { data = initial(); storageBlocked = true; }
let cursor = new Date();
cursor = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
const month = () => dateKey(cursor).slice(0,7);
const monthName = () => new Intl.DateTimeFormat('ru',{month:'long',year:'numeric'}).format(cursor);
const money = (n,currency=data.currency) => !currency ? '0' : new Intl.NumberFormat('ru',{style:'currency',currency,minimumFractionDigits:n%100 ? 2 : 0,maximumFractionDigits:2}).format(n/100);
const rateLocked = () => data.entries.some(e=>e.kind!=='service');
const duration = n => Math.floor(n/60)+' ч'+(n%60?' '+n%60+' мин':'');
const dialog = $('dialog');
let mode, deletion, fixedSelected=null;
let cloud = null;
async function save(next) {
 if(config.url && config.key) return cloud ? cloud.save(next) : false;
 if (storageBlocked) return false;
 try { localStorage.setItem(storageKey,JSON.stringify(next)); data=next; return true; }
 catch { return false; }
}
function render() {
 const current = month(), t=totals(data.entries,current);
 $('month').textContent=monthName();
 $('hours').textContent=duration(t.minutes);
 const separate = data.currency && data.currency!=='RUB';
 const currency = data.currency || (t.services ? 'RUB' : '');
 const earned = t.earned + (separate ? 0 : t.services);
 const balance = earned-t.paid;
 $('earned').textContent=money(earned,currency);
 $('paid').textContent=money(t.paid,currency);
 $('balance-label').textContent=balance<0?'Сверх начислений':'Осталось получить';
 $('balance').textContent=money(Math.abs(balance),currency);
 $('service-total').hidden = !t.services;
 $('service-total').textContent='Услуги за месяц: '+money(t.services,'RUB')+(separate?' · отдельно от почасового итога':' · включены в итог');
 $('status').textContent=storageBlocked?'Хранилище недоступно. Записи не будут сохраняться.':data.rate?'Ставка: '+money(data.rate)+' / ч':'Сначала задай часовую ставку и валюту.';
 const rows = data.entries.filter(x=>x.month===current).reverse().sort((a,b)=>b.day.localeCompare(a.day));
 renderChart(current,t);
 $('history-month').textContent=monthName();
 $('count').textContent=rows.length ? 'Записей: '+rows.length : '';
 $('empty').hidden=rows.length>0;
 const days = new Map();
 for(const row of rows) {
   if(!days.has(row.day)) days.set(row.day, []);
   days.get(row.day).push(row);
 }
 const prettyDay = day => new Intl.DateTimeFormat('ru',{day:'numeric',month:'long'}).format(new Date(day+'T12:00:00'));
 $('rows').replaceChildren(...Array.from(days, ([day,records])=>{
   const group=document.createElement('li'); group.className='day-group';
   const h=document.createElement('h3'); h.textContent=prettyDay(day);
   const byDay=records.reduce((total,e)=>total+(e.kind==='service'?e.amount:0),0);
   if(byDay){const s=document.createElement('small');s.textContent='Услуги: '+money(byDay,'RUB'); h.append(s);}
   const list=document.createElement('ul');
   list.append(...records.map(e=>{
     const row=document.createElement('li'); row.className='row';
     const details=document.createElement('div'), label=document.createElement('p');
     label.textContent=e.kind==='service'?e.name:e.kind==='work'?duration(e.minutes):'Выплата';
     details.append(label);
     if(e.kind==='service'){
       const hint=document.createElement('small');
       if(e.category===null && fixedServices.some(s=>s.name===e.name)){
         label.classList.add('special-label');
         const tone=fixedServices.find(s=>s.name===e.name)?.tone;
         if(tone) label.classList.add(tone+'-label');
         hint.textContent='Фиксированная оплата · '+e.count+' шт.';
       } else { hint.textContent=e.category+' категория · '+e.count+' шт.'; }
       details.append(hint);
     }
     const sum=document.createElement('b');sum.textContent=money(e.amount,e.kind==='service'?'RUB':data.currency);
     const remove=document.createElement('button');remove.className='icon';remove.setAttribute('aria-label','Удалить запись');
     remove.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7h14m-12 0 1 13h8l1-13M9 7V4h6v3m-5 3v6m4-6v6"/></svg>';
     remove.onclick=()=>openForm('delete',e.id);
     row.append(details,sum,remove);return row;
   }));
   group.append(h,list);return group;
 }));
}
function renderChart(current,t){
 const days=dailyEarnings(data.entries,current);
 const separate=!!data.currency && data.currency!=='RUB';
 $('chart-work').textContent=money(t.earned,data.currency||'RUB');
 $('chart-services').textContent=money(t.services,'RUB');
 $('chart-note').textContent=separate?'Разные валюты: отдельные шкалы, суммы не складываются.':'Начисления за каждый день · без выплат';
 $('chart-detail').textContent=days.some(d=>d.work||d.service)?'Нажми на день, чтобы увидеть сумму.':'Пока нет начислений за этот месяц.';
 const max=Math.max(1,...days.map(d=>d.work+d.service));
 const workMax=Math.max(1,...days.map(d=>d.work));
 const serviceMax=Math.max(1,...days.map(d=>d.service));
 $('chart').replaceChildren(...days.map((d,i)=>{
  const button=document.createElement('button');button.type='button';button.className='chart-day';
  const bars=document.createElement('span');bars.className='chart-bars'+(separate?' separate':'');
  for(const kind of ['work','service']){const bar=document.createElement('span');bar.className='chart-bar '+kind;bar.style.height=(100*d[kind]/(separate?(kind==='work'?workMax:serviceMax):max))+'%';bars.append(bar);}
  const label=document.createElement('span');label.className='chart-label';label.textContent=(i===0||(i+1)%5===0||i===days.length-1)?String(i+1):'';
  const detail=(i+1)+' число · Часы: '+money(d.work,data.currency||'RUB')+' · Услуги: '+money(d.service,'RUB');
  button.setAttribute('aria-label',detail);button.onclick=()=>{$('chart-detail').textContent=detail;};button.append(bars,label);return button;
 }));
}
const currencies = [['RUB','₽ Российский рубль'],['EUR','€ Евро'],['USD','$ Доллар США'],['GBP','£ Фунт стерлингов'],['KZT','₸ Казахстанский тенге'],['THB','฿ Тайский бат'],['KRW','₩ Южнокорейская вона']];
function openForm(kind,id) {
 if (!data.currency && kind==='payment') kind='rate';
 mode=kind;deletion=id;fixedSelected=null;
 const today=dateKey(new Date()), workDay=today.startsWith(month())?today:month()+'-01';
 $('form-error').textContent='';
 $('form-note').textContent='';
 $('submit').classList.toggle('danger',kind==='delete');
 $('submit').textContent=kind==='delete'?'Удалить':'Сохранить';
 $('form-title').textContent={rate:'Ставка и валюта',work:'Добавить часы',service:'Добавить услугу',payment:'Записать выплату',delete:'Удалить запись?'}[kind];
 if (kind==='rate') {
  $('fields').innerHTML='<label>Валюта<select id="currency" required><option value="">Выбери валюту</option></select></label><label>Сумма за час<input id="amount" inputmode="decimal" maxlength="12" placeholder="Например, 500" required></label>';
  for (const [code,label] of currencies) $('currency').add(new Option(label,code));
  $('currency').value=data.currency;
  $('currency').disabled=rateLocked();
  $('amount').value=data.rate?String(data.rate/100).replace('.',','):'';
  $('form-note').textContent='Новая ставка действует только для новых записей. Валюта фиксируется после первой записи часов или выплаты.';
 } else if (kind==='work') {
  $('fields').innerHTML='<label>Дата смены<input id="day" type="date" required></label><div class="pair"><label>Часы<input id="wh" inputmode="numeric" maxlength="2" placeholder="0"></label><label>Минуты<input id="wm" inputmode="numeric" maxlength="2" placeholder="0"></label></div>';
  $('day').value=workDay;
  const note=()=>{const n=shiftMinutes($('wh').value,$('wm').value);$('form-note').textContent=n?'Начислено: '+money(earnings(n,data.rate)):'Укажи оплачиваемое время без неоплачиваемых перерывов.';};
  $('fields').oninput=note; note();
 } else if (kind==='service') {
  $('fields').innerHTML='<label>Дата услуги<input id="day" type="date" required></label><div id="frequent-section" hidden><h3>Частые услуги</h3><div id="frequent-services"></div></div><div id="fixed-services"></div><div id="regular-fields"><label>Услуга<select id="service-name" required><option value="">Выбери услугу</option></select></label></div><label>Количество<input id="quantity" inputmode="numeric" maxlength="2" value="1" required></label>';
  $('day').value=workDay;
  const frequent=frequentServices(data.entries);
  const recent=new Set(frequent);
  const featured=menuServices.filter(item=>recent.has(item.name));
  const select=$('service-name');
  if(featured.length){
    const group=document.createElement('optgroup');group.label='Частые услуги';
    for(const name of frequent) if(featured.some(item=>item.name===name)) group.append(new Option(name,name));
    select.append(group);
  }
  const group=document.createElement('optgroup');group.label=featured.length?'Остальные услуги':'Каталог';
  for(const item of menuServices) if(!recent.has(item.name)) group.append(new Option(item.name,item.name));
  select.append(group);
  const note=()=>{
    const name=fixedSelected?.name??$('service-name').value;
    const cat=entryCategory(name), quantity=Number($('quantity').value);
    const rate=serviceRate(name,cat), total=serviceAmount(name,cat,quantity);
    $('form-note').textContent=rate && total ? money(rate,'RUB')+' за услугу · итого '+money(total,'RUB') : (rate?'Укажи количество от 1 до 99.':'Для услуг из списка применяется тариф 1-й категории.');
  };
  const fixedButtons = cardServices.map(service=>{
    const button=document.createElement('button');
    button.type='button';button.className='fixed-service '+service.tone;
    button.setAttribute('aria-pressed','false');
    const text=document.createElement('span'), name=document.createElement('strong');
    const hint=document.createElement('small'), amount=document.createElement('b');
    name.textContent=service.name;hint.textContent='Фиксированная оплата';
    amount.textContent=money(service.rate,'RUB');
    text.append(name,hint);button.append(text,amount);
    button.onclick=()=>{
      fixedSelected=fixedSelected===service?null:service;
      syncSelection();
    };
    return button;
  });
  $('fixed-services').append(...fixedButtons);
  const quickNames=frequent.filter(name=>cardServices.some(s=>s.name===name)||menuServices.some(s=>s.name===name));
  const quickButtons=quickNames.map(name=>{
    const button=document.createElement('button');
    button.type='button';button.className='quick-service';button.textContent=name;
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
      const fixed=cardServices.find(s=>s.name===name);
      fixedSelected=fixed??null;
      if(!fixed) select.value=name;
      syncSelection();
    };
    return button;
  });
  $('frequent-services').append(...quickButtons);
  $('frequent-section').hidden=quickNames.length===0;
  function syncSelection(clearError=true){
    const selected=fixedSelected?.name??select.value;
    for(const [i,choice] of fixedButtons.entries()) choice.setAttribute('aria-pressed',String(fixedSelected===cardServices[i]));
    for(const [i,choice] of quickButtons.entries()) choice.setAttribute('aria-pressed',String(selected===quickNames[i]));
    $('regular-fields').hidden=!!fixedSelected;
    select.disabled=!!fixedSelected;
    if(clearError) $('form-error').textContent='';
    note();
  }
  $('fields').oninput=()=>syncSelection(false);
  syncSelection();
 } else if (kind==='payment') {
  $('fields').innerHTML='<label>Дата выплаты<input id="day" type="date" required></label><label>Сумма<input id="amount" inputmode="decimal" maxlength="12" placeholder="0" required></label>';
  $('day').value=today;
  $('form-note').textContent='За какой месяц: '+monthName()+'. Можно записать выплату, поступившую позже.';
 } else {
  $('fields').replaceChildren();
  $('form-note').textContent='Итоги месяца изменятся. Это действие нельзя отменить.';
 }
 if(kind!=='work' && kind!=='service') $('fields').oninput=null;
 dialog.showModal();
}
$('open-history').onclick=()=>$('history-dialog').showModal();
$('history-close').onclick=()=>$('history-dialog').close();
$('settings').onclick=()=>openForm('rate');
$('work').onclick=()=>openForm(data.rate?'work':'rate');
$('pay').onclick=()=>openForm('payment');
$('services').onclick=()=>openForm('service');
$('close').onclick=()=>dialog.close();
$('prev').onclick=()=>{cursor.setMonth(cursor.getMonth()-1);render();};
$('next').onclick=()=>{cursor.setMonth(cursor.getMonth()+1);render();};
$('form').onsubmit=async e=>{
 e.preventDefault();
 const error=text=>$('form-error').textContent=text;
 let updated={...data,entries:[...data.entries]}, toMonth;
 if(mode==='rate'){
   const value=cents($('amount').value);
   if(!value) return error('Введи ставку больше нуля, не более двух знаков после запятой.');
   updated.rate=value;updated.currency=$('currency').value;
   if(!updated.currency) return error('Выбери валюту.');
 } else if(mode==='delete'){
   updated.entries=updated.entries.filter(entry=>entry.id!==deletion);
 } else {
   const day=$('day').value;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) return error('Проверь дату.');
   const entry={id:crypto.randomUUID(),kind:mode,day,month:mode==='work' || mode==='service'?day.slice(0,7):month()};
   if(mode==='work'){
     const n=shiftMinutes($('wh').value,$('wm').value);
     if(!n) return error('Введи от 1 минуты до 24 часов. Минуты должны быть от 0 до 59.');
     Object.assign(entry,{minutes:n,rate:data.rate,amount:earnings(n,data.rate)});
     toMonth=entry.month;
   } else if(mode==='service'){
     const name=fixedSelected?.name??$('service-name').value;
     const category=entryCategory(name), rawCount=$('quantity').value.trim();
     const count=Number(rawCount), rate=serviceRate(name,category), amount=serviceAmount(name,category,count);
     if(!rate) return error('Выбери услугу.');
     if(!amount || !/^[0-9]{1,2}$/.test(rawCount)) return error('Укажи количество от 1 до 99.');
     Object.assign(entry,{name,category,count,rate,amount});
     toMonth=entry.month;
   } else {
     const amount=cents($('amount').value);
     if(!amount) return error('Введи сумму больше нуля, не более двух знаков после запятой.');
     entry.amount=amount;
   }
   updated.entries.push(entry);
 }
 $('submit').disabled=true;
 let saved=false;
 try {saved=await save(updated);} finally {$('submit').disabled=false;}
 if(!saved) return error('Не удалось сохранить запись. Проверь статус подключения.');
 if(toMonth) cursor=new Date(toMonth+'-01T12:00:00');
 dialog.close();render();
};
render();

const localSnapshot=data;
if(config.url && config.key){
 data=initial();render();
 cloud=await connectCloud({read:()=>localSnapshot,apply:next=>{data=next;storageBlocked=false;render();},lock:locked=>{for(const id of ['settings','work','pay','services']) $(id).disabled=locked; if(locked){if(dialog.open)dialog.close();if($('history-dialog').open)$('history-dialog').close();data=initial();render();}},status:text=>$('cloud-status').textContent=text});
}else $('cloud-status').textContent='Локальный режим · облако не настроено';
