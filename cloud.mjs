import {config} from './cloud-config.mjs';
export async function connectCloud({read,apply,lock,status}) {
 const $=id=>document.getElementById(id);
 if(!config.url || !config.key){status('Облако не настроено. Записи локальные.');return null;}
 lock(true);
 let client, user, revision, busy=false;
 const message=t=>status(t);
 try { const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.49.4'); client=createClient(config.url,config.key); }
 catch {message('Не удалось загрузить облако. Обнови страницу.');return null;}
 async function load(){
  lock(true); revision=undefined;
  const {data,error}=await client.from('earnings_ledgers').select('payload,revision').eq('user_id',user.id).maybeSingle();
  if(error) throw error;
  if(data){revision=data.revision;apply(data.payload);}
  else {
   const local=read();
   const payload=local.entries.length || local.rate ? (confirm('Перенести локальные записи этого браузера в новый облачный аккаунт?')?local:{currency:'',rate:null,entries:[]}) : local;
   const result=await client.from('earnings_ledgers').insert({user_id:user.id,payload}).select('revision').single();
   if(result.error) throw result.error;
   revision=result.data.revision;apply(payload);
  }
  lock(false);message('Облако подключено: '+user.email);
 }
 async function start(){
  const {data,error}=await client.auth.getSession();if(error)throw error;
  user=data.session?.user;
  $('cloud-login').hidden=!!user;$('cloud-logout').hidden=!user;$('cloud-refresh').hidden=!user;
  if(user) await load(); else {lock(true);message('Войди, чтобы открыть личные записи.');}
 }
 $('cloud-login').hidden=false;
 $('cloud-login').onclick=async()=>{
  const email=prompt('Электронная почта');if(!email)return;
  const {error}=await client.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:location.origin+location.pathname}});
  message(error?'Не удалось отправить ссылку: '+error.message:'Ссылка для входа отправлена на почту.');
 };
 $('cloud-logout').onclick=async()=>{if(busy)return;lock(true);const {error}=await client.auth.signOut();if(error){message(error.message);return;}location.reload();};
 $('cloud-refresh').onclick=async()=>{if(busy)return;try{await load();}catch(e){message('Ошибка загрузки: '+e.message);}};
 try{await start();}catch(e){message('Ошибка подключения: '+e.message);}
 return {async save(payload){
  if(!user || revision===undefined || busy)return false;
  busy=true;
  try{
   const {data,error}=await client.from('earnings_ledgers').update({payload,revision:revision+1}).eq('user_id',user.id).eq('revision',revision).select('revision').maybeSingle();
   if(error)throw error;
   if(!data){message('Записи изменились на другом устройстве. Нажми «Обновить» и повтори действие.');return false;}
   revision=data.revision;apply(payload);message('Сохранено в облаке: '+user.email);return true;
  }catch(e){message('Не сохранено в облаке: '+e.message);return false;}finally{busy=false;}
 }};
}
