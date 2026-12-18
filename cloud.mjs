import {config} from './cloud-config.mjs';
export async function connectCloud({read,apply,lock,status}) {
 const $=id=>document.getElementById(id);
 if(!config.url || !config.key){status('Облако не настроено. Записи локальные.');return null;}
 lock(true);
 let client, user, revision, busy=false;
 const passwordKnown=()=>!!user?.user_metadata?.earnings_password_set || !!user?.amr?.some(a=>a.method==='password');
 function passwordButton(){ $('cloud-password').hidden=!user || passwordKnown(); }
 async function markPassword(){const {data,error}=await client.auth.updateUser({data:{earnings_password_set:true}});if(!error)user=data.user; passwordButton();}
 const message=t=>status(t);
 try { const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.49.4'); const storage={getItem:k=>sessionStorage.getItem(k) ?? localStorage.getItem(k),setItem:(k,v)=>{const remember=localStorage.getItem('earnings-remember')!=='no';const target=remember?localStorage:sessionStorage;const other=remember?sessionStorage:localStorage;target.setItem(k,v);other.removeItem(k);},removeItem:k=>{localStorage.removeItem(k);sessionStorage.removeItem(k);}}; client=createClient(config.url,config.key,{auth:{storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}); }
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
  if(user && !passwordKnown()){try{const part=data.session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');const claims=JSON.parse(atob(part));if(claims.amr?.some(a=>a.method==='password'))await markPassword();}catch{}}
  $('cloud-login').hidden=!!user;$('cloud-logout').hidden=!user;
  passwordButton(); if(user) await load(); else {lock(true);message('Войди, чтобы открыть личные записи.');}
 }
 $('cloud-login').hidden=false;
 const authDialog=$('auth-dialog'), authForm=$('auth-form');
 let mode='login';
 function openAuth(next){mode=next;authForm.reset();$('auth-email').hidden=next==='password';$('auth-email-input').required=next!=='password';$('auth-password').hidden=false;$('auth-pass-input').required=true;$('auth-pass-input').minLength=next==='password'?8:1;$('auth-pass-input').autocomplete=next==='password'?'new-password':'current-password';$('auth-remember').hidden=next==='password';$('auth-title').textContent=next==='password'?'Установить пароль':'Вход в аккаунт';$('auth-submit').textContent=next==='password'?'Сохранить пароль':'Войти';$('auth-link').hidden=next==='password';$('auth-error').textContent='';authDialog.showModal();}
 $('cloud-login').onclick=()=>openAuth('login');
 $('cloud-password').onclick=()=>openAuth('password');
 $('auth-close').onclick=()=>authDialog.close();
 function remember(){localStorage.setItem('earnings-remember',$('auth-remember-input').checked?'yes':'no');}
 authForm.onsubmit=async e=>{e.preventDefault();$('auth-submit').disabled=true;$('auth-link').disabled=true;try{
 const password=$('auth-pass-input').value;
 if(mode==='password'){const {data,error}=await client.auth.updateUser({password,data:{earnings_password_set:true}});if(error)throw error;user=data.user;passwordButton();authDialog.close();message('Пароль сохранён. Теперь можно входить по почте и паролю.');}
 else {remember();const {data,error}=await client.auth.signInWithPassword({email:$('auth-email-input').value.trim(),password});if(error)throw error;user=data.user;await markPassword();authDialog.close();await start();}
 }catch(e){$('auth-error').textContent=e.message;message('Ошибка авторизации: '+e.message);}finally{$('auth-pass-input').value='';$('auth-submit').disabled=false;$('auth-link').disabled=false;}};
 $('auth-link').onclick=async()=>{if(!$('auth-email-input').reportValidity())return;remember();$('auth-link').disabled=true;$('auth-submit').disabled=true;try{const {error}=await client.auth.signInWithOtp({email:$('auth-email-input').value.trim(),options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});if(error)throw error;authDialog.close();message('Ссылка отправлена. После входа нажми «Установить пароль».');}catch(e){$('auth-error').textContent=e.message;}finally{$('auth-link').disabled=false;$('auth-submit').disabled=false;}};
 $('cloud-logout').onclick=async()=>{if(busy)return;lock(true);const {error}=await client.auth.signOut({scope:"local"});if(error){message(error.message);try{await load();}catch(e){message(e.message);}return;}location.reload();};
 async function refresh(force=false){
  if(!user || revision===undefined || busy || (!force && (document.hidden || document.querySelector('dialog[open]'))))return;
  busy=true;
  try{const {data,error}=await client.from('earnings_ledgers').select('payload,revision').eq('user_id',user.id).single();if(error)throw error;if(data.revision!==revision){apply(data.payload);revision=data.revision;message('Данные синхронизированы: '+user.email);}}catch(e){message('Ошибка синхронизации: '+e.message);}finally{busy=false;}
 }
 window.addEventListener('focus',()=>refresh());window.addEventListener('online',()=>refresh());document.addEventListener('visibilitychange',()=>refresh());setInterval(()=>refresh(),30000);

 try{await start();}catch(e){message('Ошибка подключения: '+e.message);}
 return {async save(payload){
  if(!user || revision===undefined || busy)return false;
  busy=true;
  try{
   const {data,error}=await client.from('earnings_ledgers').update({payload,revision:revision+1}).eq('user_id',user.id).eq('revision',revision).select('revision').maybeSingle();
   if(error)throw error;
   if(!data){const latest=await client.from('earnings_ledgers').select('payload,revision').eq('user_id',user.id).single();if(latest.error)throw latest.error;apply(latest.data.payload);revision=latest.data.revision;document.querySelector('#dialog[open]')?.close();message('Данные изменились на другом устройстве и синхронизированы. Повтори действие.');return false;}
   revision=data.revision;apply(payload);message('Сохранено в облаке: '+user.email);return true;
  }catch(e){message('Не сохранено в облаке: '+e.message);return false;}finally{busy=false;}
 }};
}
