(() => {
 const screens=[...document.querySelectorAll('[data-screen]')];
 const names=new Set(screens.map(s=>s.dataset.screen));
 const brand=document.getElementById('brand-mark');
 const logScreen=document.getElementById('screen-log');

 // Dashboard shortcut exists on every screen except Dashboard and Log.
 screens.filter(s=>!['dashboard','log'].includes(s.dataset.screen)).forEach(screen=>{
  if(!screen.querySelector('.dashboard-key')){
   const key=document.createElement('button');
   key.type='button'; key.className='dashboard-key'; key.dataset.go='dashboard';
   key.setAttribute('aria-label','Dashboard');
   key.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 15 16 5l12 10M8 13v14h16V13M13 27v-9h6v9"/></svg>';
   screen.appendChild(key);
  }
 });

 // Put the same editable logo above the Root Ai wordmark on Log.
 if(brand && logScreen && !logScreen.querySelector('.log-logo')){
  const logo=document.createElement('div');
  logo.className='log-logo'; logo.dataset.go='dashboard';
  logo.setAttribute('role','button'); logo.setAttribute('tabindex','0');
  logo.setAttribute('aria-label','Root Ai logo — Dashboard');
  logo.innerHTML=brand.innerHTML;
  const svg=logo.querySelector('svg');
  if(svg){
   svg.querySelectorAll('[id]').forEach(el=>el.id='log-'+el.id);
   svg.querySelectorAll('[fill^="url("], [stroke^="url("]').forEach(el=>{
    ['fill','stroke'].forEach(attr=>{
     const val=el.getAttribute(attr);
     if(val) el.setAttribute(attr,val.replace(/#(orb|orbit)/g,'#log-$1'));
    });
   });
  }
  logScreen.insertBefore(logo,logScreen.firstChild);
 }

 screens.forEach(screen=>{
  const slug=screen.dataset.screen; let index=0;
  screen.querySelectorAll('*').forEach(el=>{
   if(!el.id) el.id=slug+'-element-'+String(++index).padStart(3,'0');
   el.dataset.editable='true'; el.dataset.screenOwner=slug;
  });
  const nav=screen.querySelector('.side-nav');
  if(nav){
   const slot={chat:0,model:1,server:2,api:3,setting:4};
   nav.querySelectorAll('.nav-pill[data-go]').forEach(btn=>{
    btn.style.setProperty('--slot',slot[btn.dataset.go]);
   });
  }
 });

 function show(name){
  if(!names.has(name)) return;
  screens.forEach(s=>s.hidden=s.dataset.screen!==name);
  if(brand) brand.hidden=name==='log';
  history.replaceState(null,'','#'+name);
  document.dispatchEvent(new CustomEvent('rootai:screenchange',{detail:{screen:name}}));
 }
 document.addEventListener('click',e=>{
  const target=e.target.closest('[data-go]');
  if(target){show(target===brand?'log':target.dataset.go);return}
  const sw=e.target.closest('.switch');
  if(sw){
   sw.classList.toggle('on');
   const field=sw.closest('.field-row')?.querySelector('input');
   if(field) field.type=field.type==='password'?'text':'password';
  }
 });
 document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ') && e.target.matches('.brand-mark,.log-logo,.log-wordmark')){
   e.preventDefault();
   show(e.target.classList.contains('brand-mark')?'log':'dashboard');
  }
 });
 window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
 window.RootAiUI={
  show, element(id){return document.getElementById(id)},
  setText(id,value){const el=document.getElementById(id);if(el)el.textContent=value},
  setColor(name,value){document.documentElement.style.setProperty(name,value)},
  setGlass({blur,opacity,color,buttonOpacity,buttonColor}={}){
   if(blur!==undefined)document.documentElement.style.setProperty('--glass-blur',blur);
   if(opacity!==undefined)document.documentElement.style.setProperty('--glass-opacity',opacity);
   if(color!==undefined)document.documentElement.style.setProperty('--glass-rgb',color);
   if(buttonOpacity!==undefined)document.documentElement.style.setProperty('--button-glass-opacity',buttonOpacity);
   if(buttonColor!==undefined)document.documentElement.style.setProperty('--button-glass-rgb',buttonColor);
  }
 };
 show(location.hash.slice(1)||'dashboard');
})();