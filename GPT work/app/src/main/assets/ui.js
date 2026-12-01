(() => {
 const screens=[...document.querySelectorAll('[data-screen]')];
 const names=new Set(screens.map(s=>s.dataset.screen));
 const brand=document.getElementById('brand-mark');
 const stage=document.getElementById('stage');
 const logScreen=document.getElementById('screen-log');
 // Replay icon micro-interactions on touch as well as hover.
 const playButtonIcon=(target)=>{
  const button=target?.closest?.('.nav-pill,.dashboard-key,.chat-top button,.chat-composer>button');
  const icon=button?.querySelector('svg');
  if(!icon)return;
  const motion=icon.classList.contains('icon-settings')?'icon-play-gear':icon.classList.contains('icon-model')?'icon-play-cube':icon.classList.contains('icon-chat')?'icon-play-chat':'icon-play';
  icon.classList.remove('icon-play','icon-play-gear','icon-play-cube','icon-play-chat');
  void icon.getBoundingClientRect();
  icon.classList.add(motion);
 };
 document.addEventListener('pointerdown',event=>playButtonIcon(event.target),{passive:true});
 document.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')playButtonIcon(event.target);});
 document.addEventListener('animationend',event=>{
  const icon=event.target;
  if(icon?.classList)icon.classList.remove('icon-play','icon-play-gear','icon-play-cube','icon-play-chat');
 });


 // Dashboard shortcut exists on every screen except Dashboard and Log.
 screens.filter(s=>!['dashboard','log'].includes(s.dataset.screen)).forEach(screen=>{
  if(!screen.querySelector('.dashboard-key')){
   const key=document.createElement('button');
   key.type='button'; key.className='dashboard-key'; key.dataset.go='dashboard';
   key.setAttribute('aria-label','Dashboard');
   key.innerHTML='<svg class="dashboard-shortcut-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7M5 9v11h14V9M9 20v-6h6v6"/></svg>';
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

 let activeScreenName='dashboard';
 let navigationBusy=false;
 const animatedMainScreens=new Set(['dashboard','chat','model','server','api','setting']);
 function show(name){
  if(!names.has(name)) return;
  screens.forEach(s=>s.hidden=s.dataset.screen!==name);
  if(brand) brand.hidden=name==='log';
  activeScreenName=name;
  history.replaceState(null,'','#'+name);
  document.dispatchEvent(new CustomEvent('rootai:screenchange',{detail:{screen:name}}));
 }
 function navigationMotionEnabled(){
  if(document.documentElement.classList.contains('reduce-motion'))return false;
  try{
   const prefs=JSON.parse(localStorage.getItem('rootai-settings')||'{}');
   return prefs.animationOn!==false&&prefs.flyKeyAnimation!==false;
  }catch(_){return true}
 }
 function transitionRect(el){
  const r=el.getBoundingClientRect();
  return {left:r.left,top:r.top,width:r.width,height:r.height,right:r.right,bottom:r.bottom};
 }
 function makeTransitionClone(source,layer,className,rect){
  const clone=source.cloneNode(true);
  clone.removeAttribute('id');
  clone.removeAttribute('data-go');
  clone.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  clone.classList.add('nav-transition-clone',className);
  Object.assign(clone.style,{
   position:'fixed',left:rect.left+'px',top:rect.top+'px',
   width:rect.width+'px',height:rect.height+'px',margin:'0',
   zIndex:'10002',pointerEvents:'none',transform:'none',
   transition:'none',opacity:'1',visibility:'visible',
   willChange:'left,top,width,height,opacity'
  });
  layer.appendChild(clone);
  return clone;
 }
 function navigateWithTransition(name){
  if(!names.has(name)||name===activeScreenName||navigationBusy)return;
  if(!animatedMainScreens.has(name)||!animatedMainScreens.has(activeScreenName)||!navigationMotionEnabled()){
   show(name);return;
  }
  const current=activeScreenName;
  const sourceScreen=document.querySelector('[data-screen="'+current+'"]');
  const targetScreen=document.querySelector('[data-screen="'+name+'"]');
  const sourceHeader=sourceScreen?.querySelector('.page-head');
  const targetSlot=sourceScreen?.querySelector(name==='dashboard'?'.dashboard-key':'.nav-pill[data-go="'+name+'"]');
  if(!sourceScreen||!targetScreen||!sourceHeader||!targetSlot){show(name);return}
  const wasHidden=targetScreen.hidden;
  const oldVisibility=targetScreen.style.visibility;
  targetScreen.hidden=false;
  targetScreen.style.visibility='hidden';
  const targetHeader=targetScreen.querySelector('.page-head');
  const targetIcon=targetHeader?.querySelector('.head-icon');
  const oldSlot=targetScreen.querySelector(current==='dashboard'?'.dashboard-key':'.nav-pill[data-go="'+current+'"]');
  if(!targetHeader||!targetIcon||!oldSlot){
   targetScreen.hidden=wasHidden;targetScreen.style.visibility=oldVisibility;show(name);return;
  }
  const headerRect=transitionRect(sourceHeader);
  const targetSlotRect=transitionRect(targetSlot);
  const targetHeaderRect=transitionRect(targetHeader);
  const targetIconRect=transitionRect(targetIcon);
  const oldSlotRect=transitionRect(oldSlot);
  targetScreen.hidden=wasHidden;
  targetScreen.style.visibility=oldVisibility;

  const layer=document.createElement('div');
  layer.className='nav-transition-layer';
  document.body.appendChild(layer);
  const headerClone=makeTransitionClone(sourceHeader,layer,'nav-transition-header-clone',headerRect);
  const keyClone=makeTransitionClone(targetSlot,layer,'nav-transition-key-clone',targetSlotRect);
  const titleClone=headerClone.querySelector('.head-title');
  if(titleClone){titleClone.style.transition='opacity 150ms ease';titleClone.style.opacity='1'}
  navigationBusy=true;
  const oldSlotStyle=getComputedStyle(oldSlot);
  setTimeout(()=>{
   headerClone.style.transition='width 240ms cubic-bezier(.2,.8,.2,1),height 240ms cubic-bezier(.2,.8,.2,1),border-radius 240ms ease';
   if(titleClone)titleClone.style.opacity='0';
   headerClone.style.width=oldSlotRect.width+'px';
   headerClone.style.height=oldSlotRect.height+'px';
   headerClone.style.borderRadius=oldSlotStyle.borderRadius;
   const compactHeaderIcon=headerClone.querySelector('.head-icon');
   if(compactHeaderIcon){
    compactHeaderIcon.style.transition='left 240ms ease,transform 240ms ease';
    compactHeaderIcon.style.left='50%';
    compactHeaderIcon.style.transform='translate(-50%,-50%)';
   }
  },20);
  setTimeout(()=>{
   headerClone.style.transition='left 520ms cubic-bezier(.2,.78,.2,1),top 520ms cubic-bezier(.2,.78,.2,1),background 220ms ease,border-radius 220ms ease';
   headerClone.style.left=oldSlotRect.left+'px';
   headerClone.style.top=oldSlotRect.top+'px';
   headerClone.style.background=oldSlotStyle.background;
   headerClone.style.border=oldSlotStyle.border;
   headerClone.style.boxShadow=oldSlotStyle.boxShadow;
   headerClone.style.borderRadius=oldSlotStyle.borderRadius;
   const iconCenterX=targetIconRect.left+targetIconRect.width/2;
   const iconCenterY=targetIconRect.top+targetIconRect.height/2;
   keyClone.style.transition='left 520ms cubic-bezier(.2,.78,.2,1),top 520ms cubic-bezier(.2,.78,.2,1),width 520ms cubic-bezier(.2,.78,.2,1),height 520ms cubic-bezier(.2,.78,.2,1),border-radius 300ms ease';
   keyClone.style.left=(iconCenterX-18)+'px';
   keyClone.style.top=(iconCenterY-18)+'px';
   keyClone.style.width='36px';
   keyClone.style.height='36px';
   keyClone.style.borderRadius='50%';
   keyClone.style.border='0';
   keyClone.style.background='transparent';
   keyClone.style.boxShadow='none';
   keyClone.style.backdropFilter='none';
   keyClone.style.webkitBackdropFilter='none';
  },290);
  setTimeout(()=>{
   show(name);
   const liveHeader=targetScreen.querySelector('.page-head');
   const liveTitle=liveHeader?.querySelector('.head-title');
   const liveIcon=liveHeader?.querySelector('.head-icon');
   const liveOldSlot=targetScreen.querySelector(current==='dashboard'?'.dashboard-key':'.nav-pill[data-go="'+current+'"]');
   if(!liveHeader||!liveOldSlot){layer.remove();navigationBusy=false;return}
   const saved={
    width:liveHeader.style.width,height:liveHeader.style.height,overflow:liveHeader.style.overflow,
    transition:liveHeader.style.transition,titleOpacity:liveTitle?.style.opacity||'',
    titleTransition:liveTitle?.style.transition||'',iconOpacity:liveIcon?.style.opacity||'',
    iconTransition:liveIcon?.style.transition||'',slotVisibility:liveOldSlot.style.visibility,
    slotOpacity:liveOldSlot.style.opacity,slotTransition:liveOldSlot.style.transition
   };
   liveOldSlot.style.visibility='hidden';
   liveHeader.style.transition='none';
   liveHeader.style.overflow='hidden';
   liveHeader.style.width=oldSlotRect.width+'px';
   if(liveTitle){liveTitle.style.transition='opacity 220ms ease 120ms';liveTitle.style.opacity='0'}
   if(liveIcon){liveIcon.style.transition='opacity 160ms ease';liveIcon.style.opacity='0'}
   void liveHeader.offsetWidth;
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    liveHeader.style.transition='width 480ms cubic-bezier(.18,.78,.22,1)';
    liveHeader.style.width=targetHeaderRect.width+'px';
    if(liveTitle)liveTitle.style.opacity='1';
    setTimeout(()=>{
     if(liveIcon)liveIcon.style.opacity='1';
     keyClone.style.transition='opacity 180ms ease';
     keyClone.style.opacity='0';
     liveOldSlot.style.visibility='visible';
     liveOldSlot.style.opacity='0';
     liveOldSlot.style.transition='opacity 180ms ease';
     requestAnimationFrame(()=>{liveOldSlot.style.opacity='1';headerClone.style.transition='opacity 180ms ease';headerClone.style.opacity='0'});
    },170);
    setTimeout(()=>{
     liveHeader.style.width=saved.width;
     liveHeader.style.height=saved.height;
     liveHeader.style.overflow=saved.overflow;
     liveHeader.style.transition=saved.transition;
     if(liveTitle){liveTitle.style.opacity=saved.titleOpacity;liveTitle.style.transition=saved.titleTransition}
     if(liveIcon){liveIcon.style.opacity=saved.iconOpacity;liveIcon.style.transition=saved.iconTransition}
     liveOldSlot.style.visibility=saved.slotVisibility;
     liveOldSlot.style.opacity=saved.slotOpacity;
     liveOldSlot.style.transition=saved.slotTransition;
     layer.remove();
     navigationBusy=false;
    },720);
   }));
  },850);
 }
 document.addEventListener('click',e=>{
  const target=e.target.closest('[data-go]');
  if(target){
   if(navigationBusy)return;
   if(target===brand){show('log');return}
   navigateWithTransition(target.dataset.go);return;
  }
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
// Dashboard swipe pager and snapshot readout
const dp=[...document.querySelectorAll('[data-dash-page]')];let di=0,dx0=0,dy0=0;function dshow(i){di=(i+dp.length)%dp.length;dp.forEach((p,n)=>p.classList.toggle('active',n===di));document.querySelectorAll('.dash-dot').forEach((dot,n)=>{dot.classList.toggle('active',n===di);dot.setAttribute('aria-current',n===di?'page':'false')});let l=document.getElementById('dash-page-label');if(l)l.textContent=['About','Hint','Dashboard'][di]}document.querySelectorAll('.dash-dot').forEach((dot,n)=>dot.addEventListener('click',()=>dshow(n)));const dc=document.getElementById('dashboard-pages');dc?.addEventListener('touchstart',e=>{dx0=e.touches[0].clientX;dy0=e.touches[0].clientY},{passive:true});dc?.addEventListener('touchend',e=>{let x=e.changedTouches[0].clientX-dx0,y=e.changedTouches[0].clientY-dy0;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y))dshow(x>0?di-1:di+1)},{passive:true});dshow(0);let dashboardInitialOpen=false;document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard')dshow(2)});function dbfmt(v){if(!Number.isFinite(v)||v<0)return'—';let u=['B','KB','MB','GB','TB'],n=v,i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}function dashboardRefresh(){try{if(!window.RootAI?.getResourceInfo)return;const r=JSON.parse(window.RootAI.getResourceInfo());let s={};try{s=JSON.parse(window.RootAI.getSnapshot?.()||'{}')}catch(_){}document.getElementById('dash-ram').textContent=dbfmt(r.ramAppBytes);document.getElementById('dash-ram-sub').textContent='Root AI memory';document.getElementById('dash-cpu').textContent=Number.isFinite(r.cpuAppPercent)?r.cpuAppPercent.toFixed(1)+'%':'Unavailable';document.getElementById('dash-cpu-sub').textContent='Root AI process';document.getElementById('dash-gpu').textContent='Unavailable';document.getElementById('dash-gpu-sub').textContent='Per-app usage not exposed';document.getElementById('dash-storage').textContent=dbfmt(r.storageAppBytes);document.getElementById('dash-storage-sub').textContent='Root AI data';document.getElementById('dash-battery').textContent='Unavailable';document.getElementById('dash-battery-sub').textContent='Per-app drain not exposed';document.getElementById('dash-temp').textContent=Number.isFinite(r.temperatureC)?r.temperatureC.toFixed(1)+' °C':'Unavailable';document.getElementById('dash-net').textContent='Traffic data unavailable';let g=r.ramFreeBytes/1024/1024/1024;document.getElementById('dash-model-advice').textContent=g>=8?'Comfortable memory for several compact/medium quantized models; keep RAM headroom.':g>=4?'Prefer compact quantized models and shorter context; avoid heavy background apps.':'Very limited free memory. Prefer a small quantized model and short context.';const modelName=s.activeModelName||r.activeModelName||'Not loaded',modelId=s.activeModelId||r.activeModelId||'';const nameEl=document.getElementById('dash-model-name'),idEl=document.getElementById('dash-model-id'),copyEl=document.getElementById('dash-model-id-copy'),statusEl=document.getElementById('dash-model-copy-status');if(nameEl)nameEl.textContent=modelName;if(idEl)idEl.textContent=modelId||'—';if(copyEl)copyEl.disabled=!modelId;if(statusEl&&!modelId)statusEl.textContent='Load a model to view its ID';document.getElementById('dash-status').textContent=modelId?'Loaded model: '+modelName:'No local model loaded'}catch(e){console.warn('Dashboard data',e)}}document.getElementById('dash-model-id-copy')?.addEventListener('click',()=>{const id=document.getElementById('dash-model-id')?.textContent||'';if(!id||id==='—')return;if(window.RootAI?.copyText){window.RootAI.copyText(id);const status=document.getElementById('dash-model-copy-status');if(status)status.textContent='Model ID copied'}else{const status=document.getElementById('dash-model-copy-status');if(status)status.textContent='Clipboard is unavailable'}});dashboardRefresh();document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard')dashboardRefresh()});document.addEventListener('rootai:deviceupdate',dashboardRefresh);
function resourceFormatBytes(v){return Number.isFinite(v)&&v>=0?dbfmt(v):'Unavailable'}
function refreshResources(){try{if(!window.RootAI?.getResourceInfo)return;const r=JSON.parse(window.RootAI.getResourceInfo());const put=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value??'Unavailable'};put('resource-ram-total',resourceFormatBytes(r.ramTotalBytes));put('resource-ram-free',resourceFormatBytes(r.ramFreeBytes));put('resource-ram-app',resourceFormatBytes(r.ramAppBytes));put('resource-cpu-total',Number.isFinite(r.cpuCores)?r.cpuCores+' cores':'Unavailable');put('resource-cpu-free','Unavailable');put('resource-cpu-app',Number.isFinite(r.cpuAppPercent)?r.cpuAppPercent.toFixed(1)+'%':'Unavailable');put('resource-storage-total',resourceFormatBytes(r.storageTotalBytes));put('resource-storage-free',resourceFormatBytes(r.storageFreeBytes));put('resource-storage-app',resourceFormatBytes(r.storageAppBytes));put('resource-battery-level',Number.isFinite(r.batteryLevel)?r.batteryLevel+'%':'Unavailable');put('resource-battery-status',r.batteryStatus||'Unavailable');put('resource-battery-app','Unavailable');put('resource-temperature-value',Number.isFinite(r.temperatureC)?r.temperatureC.toFixed(1)+' °C':'Unavailable');put('resource-temperature-source',r.temperatureSource||'Unavailable');put('resource-background-status',r.backgroundAllowed?'Background activity allowed':'Battery optimization is active');put('resource-background-action',r.backgroundAllowed?'Manage settings':'Allow background');put('resource-updated','Updated '+new Date().toLocaleTimeString());const awake=document.getElementById('setting-awake');if(awake)awake.setAttribute('aria-checked',String(!!settingValues.awake));}catch(e){console.warn('Resource readings',e)}}
document.getElementById('resource-refresh')?.addEventListener('click',refreshResources);
document.getElementById('resource-ram-clean')?.addEventListener('click',()=>window.RootAI?.openMemoryManagement?.());
document.getElementById('resource-background-action')?.addEventListener('click',()=>window.RootAI?.openBackgroundSettings?.());
document.getElementById('settings-home')?.addEventListener('click',e=>{const b=e.target.closest('[data-settings-section="resources"]');if(b)setTimeout(refreshResources,0)});
const awakeResourceToggle=document.getElementById('setting-awake');if(awakeResourceToggle){awakeResourceToggle.setAttribute('aria-checked',String(!!settingValues.awake));awakeResourceToggle.addEventListener('click',e=>{settingValues.awake=!settingValues.awake;e.currentTarget.setAttribute('aria-checked',String(settingValues.awake));settingSave()})}
function openResourceTarget(target){window.RootAiUI?.show?.('setting');setTimeout(()=>{document.querySelector('[data-settings-section="resources"]')?.click();setTimeout(()=>{const el=document.getElementById('resource-section-'+target)||document.getElementById('resource-'+target+'-title')||document.getElementById('resource-section-'+target);if(el)el.scrollIntoView({behavior:document.documentElement.classList.contains('reduce-motion')?'auto':'smooth',block:'start'});refreshResources()},80)},0)}
document.querySelectorAll('[data-resource-target]').forEach(card=>card.addEventListener('click',()=>openResourceTarget(card.dataset.resourceTarget)));


 // Chat UI: conversation archive, streaming responses, and native controls
 const chatMsgs=document.getElementById('chat-messages'), chatInput=document.getElementById('chat-input');
 const chatStatus=document.getElementById('chat-status'), chatDrawer=document.getElementById('chat-history-drawer');
 const chatModelLabel=document.getElementById('chat-model-label');
 function updateChatModelLabel(source){
  let active='';
  let snap=source&&typeof source==='object'?(source.snapshot&&typeof source.snapshot==='object'?source.snapshot:source):null;
  if(typeof source==='string')active=source;
  else if(snap){active=typeof snap.activeModelName==='string'&&snap.activeModelName?snap.activeModelName:(typeof snap.activeModel==='string'?snap.activeModel:'');if(!active&&typeof source.name==='string')active=source.name;}
  if(chatModelLabel)chatModelLabel.textContent=active.trim()||'Chat With Model';
  refreshAssistantNameField(snap||source);
  if(snap)refreshChatToolAvailability(snap);
 }
 function refreshChatToolAvailability(snap){
  const menu=document.getElementById('chat-attachment-menu');if(!menu)return;
  const probe=snap?.multimodalProbe||{};
  const sameProbe=((!!snap?.activeModelId&&snap.activeModelId===(snap.multimodalProbeModelId||''))||(!snap?.multimodalProbeModelId&&!!snap?.activeModel&&snap.activeModel===snap.multimodalProbeModel))&&!!snap?.projectorName&&snap.projectorName===snap.multimodalProbeProjector;
  const probeOK=probe.ok===true||probe.success===true||probe.supported===true||probe.compatible===true||String(probe.status||'').toLowerCase()==='success';
  const availability={image:!!(sameProbe&&probeOK),video:false,file:false,mcp:!!snap?.mcpConnected,agent:!!snap?.agentConnected};
  menu.querySelectorAll('[data-chat-tool]').forEach(button=>{
   const enabled=!!availability[button.dataset.chatTool];
   button.disabled=!enabled;button.classList.toggle('enabled',enabled);
   button.setAttribute('aria-disabled',String(!enabled));
  });
 }
 const chatHistoryList=document.getElementById('chat-history-list'), chatAttach=document.getElementById('chat-attachment');
 let chatConversations=[],chatCurrent=null,chatPendingImage=null,chatStreaming=null,chatProbeRequested=false;
 const privateConversationOn=()=>!!settingValues.privateConversation;
 function activeModelRef(){try{const s=JSON.parse(window.RootAI?.getSnapshot?.()||'{}');return{id:s.activeModelId||'',name:s.activeModelName||s.activeModel||''}}catch(_){return{id:'',name:''}}}
 function pruneConversations(rows){const cutoff=Date.now()-3*24*60*60*1000;return (Array.isArray(rows)?rows:[]).filter(c=>settingValues.savechats||Number(c.id)>=cutoff)}
 try{const savedPrefs=JSON.parse(localStorage.getItem('rootai-settings')||'{}');chatConversations=savedPrefs.privateConversation?[]:JSON.parse(localStorage.getItem('rootai-chat-history')||'[]')}catch(_){chatConversations=[]}
 function persistChats(){if(privateConversationOn())return;chatConversations=pruneConversations(chatConversations);try{localStorage.setItem('rootai-chat-history',JSON.stringify(chatConversations))}catch(_){chatStatus.textContent='Conversation storage unavailable'}}
 function updatePrivateChatUI(){const privateOn=privateConversationOn();['chat-open-conversations','chat-log-shortcut'].forEach(id=>{const el=document.getElementById(id);if(el)el.hidden=privateOn});const drawer=document.getElementById('chat-history-drawer');if(privateOn&&drawer)drawer.hidden=true;const memoryButton=document.getElementById('chat-option-memory');if(memoryButton){memoryButton.disabled=privateOn;memoryButton.setAttribute('aria-checked',String(!privateOn&&!!chatOptionState.memory))}['setting-savechats','setting-memory'].forEach(id=>{const control=document.getElementById(id);if(control){control.disabled=privateOn;control.closest('.setting-row')?.classList.toggle('setting-disabled',privateOn)}})}
 function newConversation(resetNative=true){if(chatStreaming){chatStatus.textContent='Wait for the current response to finish before starting a new conversation.';return}if(settingValues.confirm&&chatCurrent?.messages?.length&&!confirm('Start a new conversation?'))return;const previous=chatCurrent;const transcript=previous?.messages?.length?JSON.stringify(previous.messages):'[]';chatCurrent={id:Date.now().toString(),title:privateConversationOn()?'Private conversation':'New conversation',modelId:activeModelRef().id,messages:[]};if(!privateConversationOn())chatConversations.unshift(chatCurrent);else chatConversations=[chatCurrent];persistChats();renderChat();if(resetNative&&window.RootAI){if(window.RootAI.archiveConversation)window.RootAI.archiveConversation(transcript);else window.RootAI.resetConversation?.()}chatInput?.focus()}
 function renderChat(){if(!chatMsgs)return;chatMsgs.innerHTML='';if(!chatCurrent){chatCurrent=chatConversations[0]||null}if(chatCurrent){chatCurrent.messages.forEach(m=>{const b=document.createElement('div');b.className='chat-bubble '+m.role;b.textContent=m.content;chatMsgs.appendChild(b)})}chatMsgs.scrollTop=chatMsgs.scrollHeight;renderChatHistory()}
 function renderChatHistory(){if(!chatHistoryList)return;chatHistoryList.innerHTML='';chatConversations.forEach(c=>{const b=document.createElement('button');b.className='chat-history-item'+(c.id===chatCurrent?.id?' active':'');b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatDrawer.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};chatHistoryList.appendChild(b)})}
 function addChatMessage(role,content){if(!chatCurrent)newConversation(false);const modelRef=activeModelRef();if(!chatCurrent.modelId&&modelRef.id)chatCurrent.modelId=modelRef.id;chatCurrent.messages.push({role,content,modelId:modelRef.id||chatCurrent.modelId||''});if(chatCurrent.messages.length===1&&role==='user')chatCurrent.title=content.slice(0,36)||'Conversation';persistChats();renderChat()}
 function setChatBusy(v){document.getElementById('chat-send').disabled=v;document.getElementById('chat-input').disabled=v;chatStatus.textContent=v?'Generating…':''}
 document.getElementById('chat-send')?.addEventListener('click',sendChat);
 const chatOptions=document.getElementById('chat-options-panel');let chatOptionState={mic:false,think:false,memory:false,tools:false};try{chatOptionState={...chatOptionState,...JSON.parse(localStorage.getItem('rootai-chat-options')||'{}')}}catch(_){}function updateChatOption(id,on){const b=document.getElementById(id);if(b){b.setAttribute('aria-checked',String(!!on));b.classList.toggle('on',!!on)}}function saveChatOptions(){try{localStorage.setItem('rootai-chat-options',JSON.stringify(chatOptionState))}catch(_){}Object.entries({mic:'chat-option-mic',think:'chat-option-think',memory:'chat-option-memory',tools:'chat-option-tools'}).forEach(([k,id])=>updateChatOption(id,chatOptionState[k]));document.getElementById('chat-voice').disabled=!chatOptionState.mic;document.getElementById('chat-voice').title=chatOptionState.mic?'Voice input enabled':'Enable Microphone in chat options'}function renderChatRecent(){const list=document.getElementById('chat-recent-list');if(!list)return;list.innerHTML='';const cutoff=Date.now()-14*24*60*60*1000;const recent=chatConversations.filter(c=>{const t=Number(c.id);return Number.isFinite(t)&&t>=cutoff}).slice(0,60);if(!recent.length){list.innerHTML='<div class="chat-recent-empty">No conversations from the last 14 days.</div>';return}recent.forEach(c=>{const b=document.createElement('button');b.className='chat-recent-item';b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatOptions.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};list.appendChild(b)})}saveChatOptions();document.getElementById('chat-log-shortcut')?.addEventListener('click',()=>{chatOptions.hidden=!chatOptions.hidden;if(!chatOptions.hidden)renderChatRecent()});document.getElementById('chat-option-mic')?.addEventListener('click',()=>{if(!chatOptionState.mic){if(window.RootAI?.hasMicrophonePermission?.()){chatOptionState.mic=true;saveChatOptions()}else if(window.RootAI?.requestMicrophonePermission)window.RootAI.requestMicrophonePermission();else chatStatus.textContent='Microphone permission is only available in the Android app'}else{chatOptionState.mic=false;saveChatOptions();chatStatus.textContent='Microphone use disabled inside Root AI'}});['think','memory','tools'].forEach(k=>document.getElementById('chat-option-'+k)?.addEventListener('click',()=>{chatOptionState[k]=!chatOptionState[k];saveChatOptions()}));
 chatInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&settingValues.enter){e.preventDefault();sendChat()}});
function buildRecentMemorySummary(){const cutoff=Date.now()-3*24*60*60*1000;const past=chatConversations.filter(c=>Number(c.id)>=cutoff&&c.id!==chatCurrent?.id).flatMap(c=>c.messages||[]).slice(-80);return past.map(m=>(m.role==='user'?'User: ':'Assistant: ')+m.content).join('\\n').slice(-6000)} function sendChat(){const text=chatInput?.value.trim()||'';if(!text&&!chatPendingImage)return;if(chatStreaming)return;if(!chatCurrent)newConversation(false);if(chatPendingImage&&!text){addChatMessage('user','[Image]');}else addChatMessage('user',text+(chatPendingImage?'\n[Image attached]':''));chatInput.value='';chatStreaming={role:'assistant',content:'',modelId:activeModelRef().id};const b=document.createElement('div');b.className='chat-bubble assistant';b.textContent='';b.dataset.stream='true';chatMsgs.appendChild(b);chatMsgs.scrollTop=chatMsgs.scrollHeight;setChatBusy(true);if(chatPendingImage&&window.RootAI?.sendMessageWithMedia){try{const snap=JSON.parse(window.RootAI.getSnapshot());if(snap?.settings?.chatMode==='remote'){finishChatError('Image chat is currently available only with a loaded local multimodal model.');return}}catch(_){}window.RootAI.sendMessageWithMedia(text);chatPendingImage=null;chatAttach.hidden=true;}else if(window.RootAI?.sendMessage){const history=chatCurrent.messages.filter(m=>m.role==='user'||m.role==='assistant').slice(0,-1);window.RootAI.sendMessage(JSON.stringify({text:text,messages:history,think:chatOptionState.think,tools:chatOptionState.tools,memory:chatOptionState.memory,memorySummary:chatOptionState.memory?buildRecentMemorySummary():''}))}else{finishChatError('Native chat bridge is unavailable.')}
 }
 function finishChatError(msg){setChatBusy(false);const pending=chatMsgs?.querySelector('[data-stream=true]');if(pending)pending.remove();chatStreaming=null;const b=document.createElement('div');b.className='chat-bubble error';b.textContent=msg;chatMsgs.appendChild(b);chatMsgs.scrollTop=chatMsgs.scrollHeight}
 document.getElementById('chat-new')?.addEventListener('click',()=>newConversation());
 document.getElementById('chat-add-conversation')?.addEventListener('click',()=>newConversation());
 document.getElementById('chat-open-conversations')?.addEventListener('click',()=>{renderChatHistory();chatDrawer.hidden=false});
 document.getElementById('chat-history-close')?.addEventListener('click',()=>chatDrawer.hidden=true);
 const chatAttachmentMenu=document.getElementById('chat-attachment-menu');
 document.getElementById('chat-attach-toggle')?.addEventListener('click',()=>{
  if(!chatAttachmentMenu)return;
  chatAttachmentMenu.hidden=!chatAttachmentMenu.hidden;
  if(!chatAttachmentMenu.hidden&&!chatProbeRequested&&window.RootAI?.getSnapshot&&window.RootAI?.probeMultimodal){
   try{const snap=JSON.parse(window.RootAI.getSnapshot()||'{}');const probe=snap.multimodalProbe||{};const ready=!!snap.activeModel&&!!snap.projectorName;const checked=snap.activeModel===snap.multimodalProbeModel&&snap.projectorName===snap.multimodalProbeProjector&&(probe.ok===true||probe.success===true||probe.supported===true||probe.compatible===true||String(probe.status||'').toLowerCase()==='success');if(ready&&!checked){chatProbeRequested=true;chatStatus.textContent='Checking image support…';window.RootAI.probeMultimodal()}}catch(_){}
  }
 });
 document.addEventListener('click',e=>{if(chatAttachmentMenu&&!chatAttachmentMenu.hidden&&!e.target.closest('#chat-attachment-menu')&&!e.target.closest('#chat-attach-toggle'))chatAttachmentMenu.hidden=true});
 chatAttachmentMenu?.querySelectorAll('[data-chat-tool]').forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled)return;
  const tool=button.dataset.chatTool;
  if(tool==='image'){chatAttachmentMenu.hidden=true;if(window.RootAI?.pickChatImage)window.RootAI.pickChatImage();else chatStatus.textContent='Image attachment requires the Android app'}
  else if(tool==='mcp'||tool==='agent'){chatStatus.textContent='Connected tool list is not available yet.'}
 }));

 document.getElementById('chat-clear-image')?.addEventListener('click',()=>{chatPendingImage=null;chatAttach.hidden=true;window.RootAI?.clearChatImage?.()});
 document.getElementById('chat-voice')?.addEventListener('click',()=>{if(!chatOptionState.mic){chatStatus.textContent='Enable Microphone in chat options first';return}if(window.RootAI?.startVoiceInput)window.RootAI.startVoiceInput();else chatStatus.textContent='Voice input requires the Android app'});
 window.RootApp={onNativeEvent(name,data){if(name==='token'){if(!chatStreaming)chatStreaming={role:'assistant',content:''};chatStreaming.content+=data.token||'';if(settingValues.stream){const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}}else if(name==='messageComplete'){if(chatStreaming){chatCurrent?.messages.push({role:'assistant',content:chatStreaming.content,modelId:chatStreaming.modelId||chatCurrent.modelId||''});persistChats();const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.removeAttribute('data-stream');bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}chatStreaming=null;setChatBusy(false)}else if(name==='messageStart'){setChatBusy(true)}else if(name==='error'){finishChatError(data.message||'An error occurred')}else if(name==='chatMediaSelected'){chatPendingImage=data.name||'Image';chatAttach.hidden=false;document.getElementById('chat-attachment-name').textContent=chatPendingImage;chatStatus.textContent='Image ready to send'}else if(name==='speechResult'){chatInput.value=(chatInput.value+' '+(data.text||'')).trim();chatInput.focus()}else if(name==='microphonePermission'){chatStatus.textContent=data.granted?'Microphone permission granted':'Microphone permission denied';if(data.granted&& !chatOptionState.mic){chatOptionState.mic=true;saveChatOptions()}else if(!data.granted){chatOptionState.mic=false;saveChatOptions()}}else if(name==='conversationReset'){chatStatus.textContent='Conversation context reset'}else if(name==='archiveComplete'){setChatBusy(false);chatStatus.textContent=data?.memorySaved?'Conversation memory updated':'Conversation context reset'}else if(['snapshot','modelImported','modelLoaded','modelUnloaded','modelDeleted','multimodalProbe'].includes(name)){renderModels(data?.snapshot||data);if(name==='modelLoaded'||name==='modelUnloaded'||name==='snapshot'||name==='multimodalProbe'){updateChatModelLabel(data?.snapshot||data);if(name==='modelLoaded'||name==='modelUnloaded')chatProbeRequested=false;if(name==='multimodalProbe'){chatProbeRequested=false;if(chatStatus)chatStatus.textContent='Image capability check completed'}}document.dispatchEvent(new CustomEvent('rootai:deviceupdate'));if(modelStatus)modelStatus.textContent=name==='modelImported'?'Model imported':name==='modelLoaded'?'Model loaded':name==='modelUnloaded'?'Model unloaded':name==='modelDeleted'?'Model deleted from Root AI':''}else if(name==='hfSearchResults'){if(hfFind)hfFind.disabled=false;if(hfStatus)hfStatus.textContent=data?.message||'Recommended models from Hugging Face';renderHfResults(data?.models||[])}else if(name==='hfSearchError'){if(hfFind)hfFind.disabled=false;if(hfStatus)hfStatus.textContent=data?.message||'Hugging Face search failed'}else if(['hfDownloadStarted','hfDownloadProgress','hfDownloadComplete','hfDownloadFailed','hfModelLoaded'].includes(name)){if(name==='hfDownloadComplete'&&hfStatus)hfStatus.textContent='Download complete. You can open the saved file or load a copy into Root AI.';if(name==='hfDownloadFailed'&&hfStatus)hfStatus.textContent=data?.message||'Download failed';if(name==='hfModelLoaded'&&hfStatus)hfStatus.textContent='Model copied into Root AI and loaded. The Downloads original was preserved.';refreshHfDownloads()}else if(name==='logsCleared'){renderLog()}else if(name==='modelStatus'){if(modelStatus)modelStatus.textContent=data?.status==='loading'?'Loading '+(data.name||'model')+'…':''}} ,back(){if(chatDrawer&&!chatDrawer.hidden){chatDrawer.hidden=true;return}window.RootAiUI?.show('dashboard')}};
 try{updateChatModelLabel(JSON.parse(window.RootAI?.getSnapshot?.()||'{}'))}catch(_){updateChatModelLabel('')}
 if(!chatCurrent&&chatConversations.length)chatCurrent=chatConversations[0];renderChat();


 // Models library view with compact cards and expandable settings.
 const modelList=document.getElementById('models-list'),modelStatus=document.getElementById('models-status');
 function modelSize(n){if(!Number.isFinite(n)||n<0)return '—';let u=['B','KB','MB','GB','TB'],i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}
 function renderModels(data){
  if(!modelList)return;
  let snap=data;
  try{if(!snap&&window.RootAI?.getSnapshot)snap=JSON.parse(window.RootAI.getSnapshot())}catch(_){snap=null}
  const rows=snap?.models||[],active=snap?.activeModel||'',settings=snap?.modelSettings||{};
  modelList.innerHTML='';
  if(!rows.length){modelList.innerHTML='<div class="models-empty">No models imported yet.<br>Tap Import Models to add a GGUF file.</div>';return}
  rows.forEach(r=>{
   const modelId=r.id||r.name,modelName=r.displayName||r.name||r.fileName||'Model';
   const cfg=settings[modelId]||{},card=document.createElement('article');
   card.className='model-card'+(r.active||modelId===snap?.activeModelId?' loaded':'');
   const head=document.createElement('div');head.className='model-card-head';
   const nm=document.createElement('div');nm.className='model-card-name';nm.textContent=modelName;
   head.append(nm);card.append(head);
   const size=document.createElement('div');size.className='model-card-size';size.textContent=modelSize(Number(r.size));card.append(size);
   const actions=document.createElement('div');actions.className='model-card-actions';
   const isActive=!!(r.active||modelId===snap?.activeModelId);
   const load=document.createElement('button');load.className='primary';load.textContent=isActive?'Unload':'Load';
   load.onclick=()=>{
    if(!window.RootAI){modelStatus.textContent='Native bridge unavailable';return}
    modelStatus.textContent=isActive?'Unloading model…':'Loading '+modelName+'…';
    if(isActive)window.RootAI.unloadModel?.();else window.RootAI.loadModel?.(modelId)
   };
   const toggle=document.createElement('button');toggle.className='settings';toggle.textContent='Settings';
   toggle.onclick=()=>{
    const open=card.querySelector('.model-settings-panel');
    if(open){open.remove();toggle.textContent='Settings';return}
    document.querySelectorAll('.model-settings-panel').forEach(x=>x.remove());
    document.querySelectorAll('.model-card-actions .settings').forEach(x=>x.textContent='Settings');
    const panel=document.createElement('section');panel.className='model-settings-panel';
    const title=document.createElement('h3');title.textContent=modelName;panel.append(title);
    const form=document.createElement('div');form.className='model-config';
    function field(label,key,value,opts){
     const l=document.createElement('label');l.textContent=label;
     const input=document.createElement('input');input.type='number';input.min=opts.min;input.max=opts.max;input.step=opts.step;input.value=value??opts.def;input.dataset.setting=key;l.append(input);form.append(l)
    }
    field('Context size','contextSize',cfg.contextSize,{min:512,max:32768,step:512,def:8192});
    field('Temperature','temperature',cfg.temperature,{min:0,max:2,step:0.05,def:0.3});
    field('Top K','topK',cfg.topK,{min:0,max:200,step:1,def:40});
    field('Top P','topP',cfg.topP,{min:0.01,max:1,step:0.01,def:0.95});
    field('Repeat penalty','repeatPenalty',cfg.repeatPenalty,{min:1,max:2,step:0.01,def:1.05});
    field('Seed (-1 random)','seed',cfg.seed,{min:-1,max:2147483647,step:1,def:-1});
    field('Max output tokens','maxTokens',cfg.maxTokens,{min:16,max:8192,step:16,def:512});
    const pl=document.createElement('label');pl.textContent='System prompt';
    const prompt=document.createElement('textarea');prompt.dataset.setting='systemPrompt';prompt.value=cfg.systemPrompt||'';prompt.placeholder='Optional instructions for this model';pl.append(prompt);form.append(pl);
    const save=document.createElement('button');save.className='model-save';save.textContent='Save settings';
    save.onclick=()=>{
     const v={};form.querySelectorAll('[data-setting]').forEach(x=>v[x.dataset.setting]=x.tagName==='TEXTAREA'?x.value:Number(x.value));
     if(window.RootAI?.saveModelSettings){
      v.contextSize=Math.max(512,Math.min(32768,Math.round(Number(v.contextSize)/512)*512));
      v.temperature=Math.max(0,Math.min(2,Number(v.temperature)));
      v.topK=Math.max(0,Math.min(200,Math.round(Number(v.topK))));
      v.topP=Math.max(0.01,Math.min(1,Number(v.topP)));
      v.repeatPenalty=Math.max(1,Math.min(2,Number(v.repeatPenalty)));
      v.maxTokens=Math.max(16,Math.min(8192,Math.round(Number(v.maxTokens))));
      v.seed=Math.max(-1,Math.min(2147483647,Math.round(Number(v.seed))));
      window.RootAI.saveModelSettings(modelId,JSON.stringify(v));modelStatus.textContent='Settings saved for '+modelName
     }else modelStatus.textContent='Native bridge unavailable'
    };
    form.append(save);panel.append(form);card.append(panel);toggle.textContent='Close settings'
   };
   const remove=document.createElement('button');remove.className='danger';remove.textContent='Delete';
   remove.onclick=()=>{
    const confirmed=window.confirm('Delete '+modelName+' from Root AI? Only the app\'s internal copy will be removed. The original file in Downloads or another folder will remain untouched.');
    if(!confirmed)return;
    if(!window.RootAI?.deleteModel){modelStatus.textContent='Delete is unavailable in this app build';return}
    remove.disabled=true;modelStatus.textContent='Deleting '+modelName+'…';window.RootAI.deleteModel(modelId)
   };
   actions.append(load,toggle,remove);card.append(actions);modelList.append(card)
  })
 }
 document.getElementById('models-import')?.addEventListener('click',()=>window.RootAI?.pickModel());
 document.getElementById('models-unload')?.addEventListener('click',()=>window.RootAI?.unloadModel());
 document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='model')renderModels()});
 renderModels();

 // Hugging Face GGUF discovery and in-app download progress.
 const hfResults=document.getElementById('hf-model-results'),hfDownloads=document.getElementById('hf-downloads-list'),hfStatus=document.getElementById('hf-search-status'),hfFind=document.getElementById('hf-find-models');
 function hfBytes(value){if(!Number.isFinite(Number(value))||Number(value)<0)return 'Size unavailable';let n=Number(value),u=['B','KB','MB','GB','TB'],i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}
 function hfButton(text,cls,fn){const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',fn);return b}
 function renderHfResults(rows){
  if(!hfResults)return;hfResults.innerHTML='';
  if(!Array.isArray(rows)||!rows.length){const empty=document.createElement('div');empty.className='hf-empty';empty.textContent='No compatible public GGUF model was found for the selected capabilities and available memory. Try fewer capabilities or refresh your device memory.';hfResults.append(empty);return}
  rows.forEach(model=>{
   const card=document.createElement('article');card.className='hf-model-card';
   const title=document.createElement('div');title.className='hf-model-title';title.textContent=model.repoId||'Hugging Face model';card.append(title);
   const meta=document.createElement('div');meta.className='hf-model-meta';meta.textContent=(model.fileName||'GGUF file')+' · '+hfBytes(model.sizeBytes)+' · '+Number(model.downloads||0).toLocaleString()+' downloads';card.append(meta);
   const reason=document.createElement('div');reason.className='hf-model-reason';reason.textContent=model.reason||'Recommended from Hugging Face based on your selected capabilities.';card.append(reason);
   const actions=document.createElement('div');actions.className='hf-model-actions';
   actions.append(hfButton('Download','hf-download-action',()=>{if(window.RootAI?.downloadHfModel){hfStatus.textContent='Starting download…';window.RootAI.downloadHfModel(model.repoId,model.fileName,String(model.sizeBytes),model.downloadUrl,model.browserUrl)}else hfStatus.textContent='Download is unavailable in this app build'}));
   actions.append(hfButton('Browser','',()=>window.RootAI?.openHfBrowser?.(model.browserUrl)));
   card.append(actions);hfResults.append(card)
  })
 }
 function renderHfDownloads(rows){
  if(!hfDownloads)return;hfDownloads.innerHTML='';
  if(!Array.isArray(rows)||!rows.length){const empty=document.createElement('div');empty.className='hf-empty';empty.textContent='Downloaded models will appear here.';hfDownloads.append(empty);return}
  rows.forEach(item=>{
   const card=document.createElement('article');card.className='hf-download-card';
   const title=document.createElement('div');title.className='hf-download-title';title.textContent=item.fileName||'Model download';card.append(title);
   const meta=document.createElement('div');meta.className='hf-download-meta';meta.textContent=(item.repoId||'Hugging Face')+' · '+hfBytes(item.sizeBytes);card.append(meta);
   if(item.status==='complete'){
    const state=document.createElement('div');state.className='hf-progress-label';state.textContent='Download complete · Original file is in Downloads/Root AI';card.append(state);
    const actions=document.createElement('div');actions.className='hf-download-actions';
    actions.append(hfButton('Open','hf-open-action',()=>window.RootAI?.openDownloadedModel?.(String(item.downloadId))));
    actions.append(hfButton(item.loaded?'Loaded':'Load','hf-load-action',()=>{if(!item.loaded){hfStatus.textContent='Copying model into Root AI and loading…';window.RootAI?.loadDownloadedModel?.(String(item.downloadId))}}));
    card.append(actions)
   }else if(item.status==='failed'){
    const state=document.createElement('div');state.className='hf-progress-label';state.textContent='Download failed · '+(item.reason||'Please try again');card.append(state)
   }else{
    const percent=Math.max(0,Math.min(100,Number(item.percent)||0));
    const progress=document.createElement('progress');progress.className='hf-progress';progress.max=100;progress.value=percent;card.append(progress);
    const label=document.createElement('div');label.className='hf-progress-label';label.textContent=(item.status==='paused'?'Paused':item.status==='queued'?'Waiting to start':'Downloading')+' · '+percent.toFixed(1)+'% · '+hfBytes(item.downloadedBytes)+' / '+hfBytes(item.totalBytes);card.append(label)
   }
   hfDownloads.append(card)
  })
 }
 function refreshHfDownloads(){try{if(window.RootAI?.getHfDownloads)renderHfDownloads(JSON.parse(window.RootAI.getHfDownloads()||'[]'))}catch(e){console.warn('Hugging Face downloads',e)}}
 hfFind?.addEventListener('click',()=>{
  const selected=[...document.querySelectorAll('input[name="hf-capability"]:checked')].map(x=>x.value);
  if(!selected.length){hfStatus.textContent='Choose at least one model capability first.';return}
  if(!window.RootAI?.searchHuggingFaceModels){hfStatus.textContent='Hugging Face search is unavailable in this app build';return}
  hfFind.disabled=true;hfStatus.textContent='Searching Hugging Face and checking your available RAM…';hfResults.innerHTML='';window.RootAI.searchHuggingFaceModels(JSON.stringify(selected))
 });
 document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='model')refreshHfDownloads()});
 refreshHfDownloads();

 // Grow chat input to five lines, then scroll inside.
 const chatScreen=document.getElementById('screen-chat');
 const chatComposer=document.getElementById('conversation-bar');
 function resizeChatInput(){
  if(!chatInput)return;
  chatInput.style.height='auto';
  const lh=parseFloat(getComputedStyle(chatInput).lineHeight)||18;
  const cap=lh*5+10;
  chatInput.style.height=Math.min(chatInput.scrollHeight,cap)+'px';
  chatInput.classList.toggle('chat-input-scroll',chatInput.scrollHeight>cap+1);
  if(chatScreen&&chatComposer)chatScreen.style.setProperty('--chat-composer-height',(chatComposer.offsetHeight||58)+'px');
 }
 chatInput?.addEventListener('input',resizeChatInput);
 window.addEventListener('resize',resizeChatInput);
 resizeChatInput();
 // Position the existing composer immediately above the keyboard.
 // The lift is measured from the Chat panel's bottom edge to the keyboard's top edge,
 // not from the screen bottom (the panel does not fill the screen).
 function syncChatViewport(){
  if(!chatScreen)return;
  const vv=window.visualViewport;
  const viewportTop=vv?vv.offsetTop:0;
  const viewportHeight=vv?vv.height:window.innerHeight;
  const obscured=Math.max(0,window.innerHeight-viewportHeight-viewportTop);
  const keyboardOpen=obscured>100;
  let lift=0;
  if(keyboardOpen){
   const panel=chatScreen.querySelector('.chat-panel');
   if(panel){
    const panelBottom=panel.getBoundingClientRect().bottom;
    const keyboardTop=viewportTop+viewportHeight;
    lift=Math.max(0,panelBottom-keyboardTop+4);
   }
  }
  chatScreen.style.setProperty('--keyboard-chat-bottom',lift+'px');
  chatScreen.classList.toggle('keyboard-open',keyboardOpen);
  resizeChatInput();
 }
 if(window.visualViewport){window.visualViewport.addEventListener('resize',syncChatViewport);window.visualViewport.addEventListener('scroll',syncChatViewport)}window.addEventListener('resize',syncChatViewport);syncChatViewport();

 // Keep the application layout fixed when the Android keyboard opens.
 // Scroll only the focused field's nearest scrollable content area; if none exists,
 // move only that field wrapper enough to keep it visible.
 const keyboardFocusTargets=new Set();
 function clearKeyboardFocusLift(){
  keyboardFocusTargets.forEach(el=>{el.style.removeProperty('transform');el.style.removeProperty('z-index');});
  keyboardFocusTargets.clear();
 }
 function keepFocusedFieldVisible(field){
  if(!(field instanceof HTMLElement)||field.id==='chat-input'||!field.matches('input,textarea,[contenteditable="true"]'))return;
  const vv=window.visualViewport;
  if(!vv)return;
  const keyboardTop=vv.offsetTop+vv.height;
  const gap=12;
  const target=field.closest('.field-row,.setting-row,label')||field;
  const rect=target.getBoundingClientRect();
  const overflow=rect.bottom-(keyboardTop-gap);
  if(overflow<=0)return;
  let parent=field.parentElement,scrollHost=null;
  while(parent&&parent!==document.body){
   const style=getComputedStyle(parent);
   if(/auto|scroll/.test(style.overflowY)&&parent.scrollHeight>parent.clientHeight+2){scrollHost=parent;break;}
   parent=parent.parentElement;
  }
  if(scrollHost){
   scrollHost.scrollBy({top:overflow+8,behavior:document.documentElement.classList.contains('reduce-motion')?'auto':'smooth'});
  }else{
   clearKeyboardFocusLift();
   target.style.transform='translateY(-'+Math.ceil(overflow+8)+'px)';
   target.style.zIndex='20';
   keyboardFocusTargets.add(target);
  }
 }
 document.addEventListener('focusin',event=>{
  const field=event.target;
  if(!(field instanceof HTMLElement)||field.id==='chat-input'||!field.matches('input,textarea,[contenteditable="true"]'))return;
  window.setTimeout(()=>keepFocusedFieldVisible(field),140);
 });
 document.addEventListener('focusout',event=>{
  if(event.target?.matches?.('input,textarea,[contenteditable="true"]')){
   window.setTimeout(()=>{if(!document.activeElement?.matches?.('input,textarea,[contenteditable="true"]'))clearKeyboardFocusLift()},120);
  }
 });
 if(window.visualViewport){
  window.visualViewport.addEventListener('resize',()=>{
   const active=document.activeElement;
   if(active?.matches?.('input,textarea,[contenteditable="true"]'))window.setTimeout(()=>keepFocusedFieldVisible(active),80);
   else clearKeyboardFocusLift();
  });
 }

 // Complete diagnostics viewer and selection popup.
 const logBox=document.getElementById('log-entries'),logCount=document.getElementById('log-count'),logPopup=document.getElementById('log-selection-tools');
 function logTime(ms){try{return new Date(ms).toLocaleString(undefined,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}catch(_){return String(ms)}}
 function renderLog(){if(!logBox||!window.RootAI?.getLogs)return;let rows=[];try{rows=JSON.parse(window.RootAI.getLogs()||'[]')}catch(_){}logBox.innerHTML='';rows.forEach(row=>{const line=document.createElement('div');line.className='log-line '+String(row.level||'info').toLowerCase();line.textContent='['+logTime(row.time)+'] ['+(row.level||'INFO')+'] '+(row.message||'');logBox.appendChild(line)});if(logCount)logCount.textContent=rows.length+' entries';logBox.scrollTop=logBox.scrollHeight}
 function logAllText(){return [...(logBox?.querySelectorAll('.log-line')||[])].map(x=>x.textContent).join('\n')}
 document.getElementById('log-refresh')?.addEventListener('click',renderLog);document.getElementById('log-select-all')?.addEventListener('click',()=>{if(!logBox)return;const r=document.createRange();r.selectNodeContents(logBox);const s=getSelection();s.removeAllRanges();s.addRange(r);logPopup.hidden=false});document.getElementById('log-copy')?.addEventListener('click',()=>window.RootAI?.copyText?.(logAllText()));document.getElementById('log-selection-all')?.addEventListener('click',()=>{if(!logBox)return;const r=document.createRange();r.selectNodeContents(logBox);getSelection().removeAllRanges();getSelection().addRange(r)});document.getElementById('log-selection-copy')?.addEventListener('click',()=>{const s=getSelection()?.toString();if(s)window.RootAI?.copyText?.(s)});document.getElementById('log-selection-copyall')?.addEventListener('click',()=>window.RootAI?.copyText?.(logAllText()));document.getElementById('log-clear')?.addEventListener('click',()=>{if(confirm('Clear saved log entries?'))window.RootAI?.clearLogs?.()});document.addEventListener('selectionchange',()=>{if(!logPopup)return;const s=getSelection();if(s&&!s.isCollapsed&&logBox?.contains(s.anchorNode)&&logBox.contains(s.focusNode))logPopup.hidden=false;else if(s?.isCollapsed)logPopup.hidden=true});document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='log')renderLog()});renderLog();



// Server profiles: build a compact functional form inside the existing empty Server panel.
const serverScreen=document.getElementById('screen-server'),serverPanel=serverScreen?.querySelector('.main-panel');
if(serverPanel&&!serverPanel.querySelector('#server-manager')){
 const box=document.createElement('div');box.id='server-manager';box.style.cssText='position:absolute;inset:0;overflow:auto;padding:14px;color:#eaf8ff;font:13px var(--ui-font)';
 box.innerHTML='<h2 style="color:#8ee8ff">Remote server profiles</h2><p style="color:#b8d8f4;font-size:11px">Configure a compatible OpenAI-style server. Test connectivity before selecting it for remote chat.</p><div id="server-profile-list"></div><div style="border:1px solid rgba(180,220,255,.3);border-radius:12px;padding:10px;margin-top:10px"><label style="display:block;margin:7px 0">Name<input id="server-name" style="display:block;width:100%;padding:8px;margin-top:5px"></label><label style="display:block;margin:7px 0">URL<input id="server-url" placeholder="http://192.168.1.10:8080/v1" style="display:block;width:100%;padding:8px;margin-top:5px"></label><label style="display:block;margin:7px 0">API key (optional)<input id="server-key" type="password" style="display:block;width:100%;padding:8px;margin-top:5px"></label><button id="server-save" style="padding:9px;margin:5px">Save profile</button><button id="server-test" style="padding:9px;margin:5px">Test connection</button><button id="server-new" style="padding:9px;margin:5px">New / clear form</button></div><p id="server-status" style="color:#8ee8ff;overflow-wrap:anywhere"></p>';
 serverPanel.append(box);
 const list=box.querySelector('#server-profile-list'),status=box.querySelector('#server-status'),nameEl=box.querySelector('#server-name'),urlEl=box.querySelector('#server-url'),keyEl=box.querySelector('#server-key');let profiles=[],activeId='',editingId='';
 function loadServerSnapshot(){try{let s=JSON.parse(window.RootAI?.getSnapshot?.()||'{}');profiles=Array.from(s.serverProfiles||[]);activeId=s.activeServerId||''}catch(_){profiles=[];activeId=''}}
 function renderServer(){list.innerHTML='';profiles.forEach(p=>{const row=document.createElement('div');row.style.cssText='border:1px solid rgba(180,220,255,.25);border-radius:10px;padding:9px;margin:7px 0';const title=document.createElement('strong');title.textContent=p.name||'Server';const url=document.createElement('div');url.textContent=p.url||'';url.style.cssText='font-size:10px;color:#b8d8f4;overflow-wrap:anywhere;margin:5px 0';const actions=document.createElement('div');const choose=document.createElement('button');choose.textContent=p.id===activeId?'Selected':'Select';choose.onclick=()=>{activeId=p.id;saveServerProfiles()};const edit=document.createElement('button');edit.textContent='Edit';edit.onclick=()=>{editingId=p.id;nameEl.value=p.name||'';urlEl.value=p.url||'';keyEl.value=p.apiKey||'';status.textContent='Editing '+p.name};const remove=document.createElement('button');remove.textContent='Delete';remove.onclick=()=>{if(confirm('Delete server profile '+(p.name||'')+'?')){profiles=profiles.filter(x=>x.id!==p.id);if(activeId===p.id)activeId='';saveServerProfiles()}};actions.append(choose,edit,remove);row.append(title,url,actions);list.append(row)})}
 function saveServerProfiles(){if(window.RootAI?.saveServerProfiles){window.RootAI.saveServerProfiles(JSON.stringify(profiles),activeId);status.textContent='Profiles saved'}else status.textContent='Native bridge unavailable';renderServer()}
 box.querySelector('#server-save').onclick=()=>{const name=nameEl.value.trim(),url=urlEl.value.trim();if(!name||!url){status.textContent='Enter a name and URL first';return}const p={id:editingId||('srv-'+Date.now()),name,url,apiKey:keyEl.value.trim()};if(editingId){profiles=profiles.map(x=>x.id===editingId?p:x)}else{profiles.push(p);activeId=p.id}editingId='';saveServerProfiles()};
 box.querySelector('#server-test').onclick=()=>{const url=urlEl.value.trim(),key=keyEl.value.trim();if(!url){status.textContent='Enter URL first';return}status.textContent='Testing…';window.RootAI?.testServer?.(url,key)};
 box.querySelector('#server-new').onclick=()=>{editingId='';nameEl.value='';urlEl.value='';keyEl.value='';status.textContent='Form cleared'};
 window.RootApp.onNativeEvent=(function(prev){return function(n,d){if(prev)prev(n,d);if(n==='serverTest')status.textContent=(d?.ok?'Success: ':'Failed: ')+(d?.message||'');if(n==='snapshot'){loadServerSnapshot();renderServer()}}})(window.RootApp.onNativeEvent);
 loadServerSnapshot();renderServer();
}



// API key controls: generated key is local-only; this build does not expose an API endpoint.
const apiKeyInput=document.getElementById('api-key'),apiGen=document.querySelector('#screen-api .action-generate'),apiMcp=document.querySelector('#screen-api .mcp-row .switch'),apiTools=document.querySelector('#screen-api .api-secondary');
const apiReveal=document.querySelector('#screen-api .field-row .switch');apiReveal?.addEventListener('click',()=>{if(apiKeyInput){apiKeyInput.type=apiKeyInput.type==='password'?'text':'password';apiReveal.setAttribute('aria-label',apiKeyInput.type==='text'?'Hide API key':'Show API key')}});
if(apiTools){apiTools.innerHTML='<div style="padding:12px;color:#d5eaff;font:12px var(--ui-font);line-height:1.6"><strong style="color:#8ee8ff">MCP runtime</strong><p>Tool execution and MCP server connections are not implemented in this build. This switch is a UI preference only.</p><p id="api-capability-status">Local API endpoint is not exposed.</p><button id="api-copy-key" style="padding:8px">Copy key</button><button id="api-save-key" style="padding:8px">Save key</button></div>'}
function apiRefresh(){try{const s=JSON.parse(window.RootAI?.getSnapshot?.()||'{}');if(apiKeyInput&&s.generatedApiKey&&!apiKeyInput.value)apiKeyInput.value=s.generatedApiKey}catch(_){}}
apiGen?.addEventListener('click',()=>{const key=window.RootAI?.generateApiKey?.();if(apiKeyInput&&key){apiKeyInput.value=key;const st=document.getElementById('api-capability-status');if(st)st.textContent='Key generated and stored locally. Endpoint not exposed in this build.'}});
document.getElementById('api-copy-key')?.addEventListener('click',()=>{if(apiKeyInput?.value)window.RootAI?.copyText?.(apiKeyInput.value);else{const st=document.getElementById('api-capability-status');if(st)st.textContent='Generate or enter a key first'}});
document.getElementById('api-save-key')?.addEventListener('click',()=>{const st=document.getElementById('api-capability-status');if(st)st.textContent='Generated key storage is handled by the Native Generate action; manually entered keys are not persisted.'});
apiMcp?.addEventListener('click',()=>{apiMcp.classList.toggle('on');const st=document.getElementById('api-capability-status');if(st)st.textContent='MCP execution is not implemented. Toggle state is visual only.'});
apiRefresh();

// Basic localization and text-direction controls.
const localeDict={"de":{"Setting":"Einstellungen","Settings":"Einstellungen","General":"Allgemein","Language":"Sprache","Text direction":"Textrichtung","Keep screen awake":"Bildschirm eingeschaltet lassen","Startup page":"Startseite","Chat & AI":"Chat & KI","Stream responses":"Antworten streamen","Enter to send":"Enter zum Senden","Save conversations":"Gespräche speichern","Confirm new chat":"Neuen Chat bestätigen","Default context size":"Standard-Kontextgröße","Default temperature":"Standard-Temperatur","Appearance":"Darstellung","Reduce animations":"Animationen reduzieren","Glass transparency":"Glas-Transparenz","Privacy & Storage":"Datenschutz & Speicher","Clear chat history":"Chatverlauf löschen","Reset preferences":"Einstellungen zurücksetzen","Clear":"Löschen","Reset":"Zurücksetzen","Automatic (language)":"Automatisch (Sprache)","Left to right (LTR)":"Links nach rechts (LTR)","Right to left (RTL)":"Rechts nach links (RTL)"},"fr":{"Setting":"Paramètres","Settings":"Paramètres","General":"Général","Language":"Langue","Text direction":"Direction du texte","Keep screen awake":"Garder l'écran allumé","Startup page":"Page de démarrage","Chat & AI":"Chat et IA","Stream responses":"Réponses en streaming","Enter to send":"Entrée pour envoyer","Save conversations":"Enregistrer les conversations","Confirm new chat":"Confirmer le nouveau chat","Default context size":"Taille de contexte","Default temperature":"Température","Appearance":"Apparence","Reduce animations":"Réduire les animations","Glass transparency":"Transparence","Privacy & Storage":"Confidentialité et stockage","Clear chat history":"Effacer l'historique","Reset preferences":"Réinitialiser","Clear":"Effacer","Reset":"Réinitialiser","Automatic (language)":"Automatique","Left to right (LTR)":"De gauche à droite","Right to left (RTL)":"De droite à gauche"},"es":{"Setting":"Configuración","Settings":"Configuración","General":"General","Language":"Idioma","Text direction":"Dirección del texto","Keep screen awake":"Mantener pantalla encendida","Startup page":"Página inicial","Chat & AI":"Chat e IA","Stream responses":"Transmitir respuestas","Enter to send":"Enter para enviar","Save conversations":"Guardar conversaciones","Confirm new chat":"Confirmar nuevo chat","Default context size":"Contexto predeterminado","Default temperature":"Temperatura","Appearance":"Apariencia","Reduce animations":"Reducir animaciones","Glass transparency":"Transparencia","Privacy & Storage":"Privacidad y almacenamiento","Clear chat history":"Borrar historial","Reset preferences":"Restablecer preferencias","Clear":"Borrar","Reset":"Restablecer","Automatic (language)":"Automática","Left to right (LTR)":"Izquierda a derecha","Right to left (RTL)":"Derecha a izquierda"},"pt":{"Setting":"Configurações","Settings":"Configurações","General":"Geral","Language":"Idioma","Text direction":"Direção do texto","Keep screen awake":"Manter tela ligada","Startup page":"Página inicial","Chat & AI":"Chat e IA","Stream responses":"Transmitir respostas","Enter to send":"Enter para enviar","Save conversations":"Salvar conversas","Confirm new chat":"Confirmar novo chat","Default context size":"Contexto padrão","Default temperature":"Temperatura","Appearance":"Aparência","Reduce animations":"Reduzir animações","Glass transparency":"Transparência","Privacy & Storage":"Privacidade e armazenamento","Clear chat history":"Limpar histórico","Reset preferences":"Redefinir preferências","Clear":"Limpar","Reset":"Redefinir","Automatic (language)":"Automática","Left to right (LTR)":"Esquerda para direita","Right to left (RTL)":"Direita para esquerda"},"zh":{"Setting":"设置","Settings":"设置","General":"常规","Language":"语言","Text direction":"文字方向","Keep screen awake":"保持屏幕常亮","Startup page":"启动页面","Chat & AI":"聊天与 AI","Stream responses":"流式输出","Enter to send":"回车发送","Save conversations":"保存对话","Confirm new chat":"确认新聊天","Default context size":"默认上下文长度","Default temperature":"默认温度","Appearance":"外观","Reduce animations":"减少动画","Glass transparency":"玻璃透明度","Privacy & Storage":"隐私与存储","Clear chat history":"清除聊天记录","Reset preferences":"重置设置","Clear":"清除","Reset":"重置","Automatic (language)":"自动","Left to right (LTR)":"从左到右","Right to left (RTL)":"从右到左"},"ja":{"Setting":"設定","Settings":"設定","General":"一般","Language":"言語","Text direction":"文字方向","Keep screen awake":"画面を常にオン","Startup page":"起動ページ","Chat & AI":"チャットと AI","Stream responses":"回答をストリーミング","Enter to send":"Enterで送信","Save conversations":"会話を保存","Confirm new chat":"新しいチャットを確認","Default context size":"既定のコンテキスト","Default temperature":"既定の温度","Appearance":"外観","Reduce animations":"アニメーションを減らす","Glass transparency":"透明度","Privacy & Storage":"プライバシーと保存","Clear chat history":"チャット履歴を削除","Reset preferences":"設定をリセット","Clear":"削除","Reset":"リセット","Automatic (language)":"自動","Left to right (LTR)":"左から右","Right to left (RTL)":"右から左"},"ko":{"Setting":"설정","Settings":"설정","General":"일반","Language":"언어","Text direction":"텍스트 방향","Keep screen awake":"화면 켜짐 유지","Startup page":"시작 페이지","Chat & AI":"채팅 및 AI","Stream responses":"응답 스트리밍","Enter to send":"Enter로 보내기","Save conversations":"대화 저장","Confirm new chat":"새 채팅 확인","Default context size":"기본 컨텍스트","Default temperature":"기본 온도","Appearance":"모양","Reduce animations":"애니메이션 줄이기","Glass transparency":"투명도","Privacy & Storage":"개인정보 및 저장소","Clear chat history":"채팅 기록 삭제","Reset preferences":"설정 초기화","Clear":"삭제","Reset":"초기화","Automatic (language)":"자동","Left to right (LTR)":"왼쪽에서 오른쪽","Right to left (RTL)":"오른쪽에서 왼쪽"},"ar":{"Setting":"الإعدادات","Settings":"الإعدادات","General":"عام","Language":"اللغة","Text direction":"اتجاه النص","Keep screen awake":"إبقاء الشاشة مضاءة","Startup page":"صفحة البداية","Chat & AI":"الدردشة والذكاء الاصطناعي","Stream responses":"عرض الرد تدريجيًا","Enter to send":"Enter للإرسال","Save conversations":"حفظ المحادثات","Confirm new chat":"تأكيد محادثة جديدة","Default context size":"حجم السياق","Default temperature":"درجة الحرارة","Appearance":"المظهر","Reduce animations":"تقليل الحركة","Glass transparency":"الشفافية","Privacy & Storage":"الخصوصية والتخزين","Clear chat history":"مسح سجل الدردشة","Reset preferences":"إعادة ضبط الإعدادات","Clear":"مسح","Reset":"إعادة ضبط","Automatic (language)":"تلقائي","Left to right (LTR)":"من اليسار إلى اليمين","Right to left (RTL)":"من اليمين إلى اليسار"},"fa":{"Setting":"تنظیمات","Settings":"تنظیمات","General":"عمومی","Language":"زبان","Text direction":"جهت نوشتار","Keep screen awake":"روشن نگه داشتن صفحه","Startup page":"صفحه آغاز","Chat & AI":"چت و هوش مصنوعی","Stream responses":"نمایش تدریجی پاسخ","Enter to send":"Enter برای ارسال","Save conversations":"ذخیره گفتگوها","Confirm new chat":"تأیید چت جدید","Default context size":"اندازه پیش‌فرض Context","Default temperature":"Temperature پیش‌فرض","Appearance":"ظاهر","Reduce animations":"کاهش انیمیشن","Glass transparency":"شفافیت شیشه","Privacy & Storage":"حریم خصوصی و ذخیره‌سازی","Clear chat history":"پاک کردن تاریخچه چت","Reset preferences":"بازنشانی تنظیمات","Clear":"پاک کردن","Reset":"بازنشانی","Automatic (language)":"خودکار بر اساس زبان","Left to right (LTR)":"چپ به راست (LTR)","Right to left (RTL)":"راست به چپ (RTL)"}};
function applyLocale(lang){const dict=localeDict[lang]||{};document.documentElement.lang=lang;const dirSetting=settingValues.direction||'auto';document.documentElement.dir=dirSetting==='auto'?(['fa','ar'].includes(lang)?'rtl':'ltr'):dirSetting;document.body.dir=document.documentElement.dir;const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){const v=n.nodeValue.trim();if(v&&dict[v])n.nodeValue=n.nodeValue.replace(v,dict[v])}document.querySelectorAll('[placeholder]').forEach(e=>{if(dict[e.placeholder])e.placeholder=dict[e.placeholder]});document.querySelectorAll('[aria-label]').forEach(e=>{if(dict[e.getAttribute('aria-label')])e.setAttribute('aria-label',dict[e.getAttribute('aria-label')])});const l=document.getElementById('setting-language');if(l)l.value=lang;const dir=document.getElementById('setting-direction');if(dir)dir.value=dirSetting;document.documentElement.classList.toggle('rtl-layout',document.documentElement.dir==='rtl')}
// Settings screen: populate controls and persist preferences locally.
const settingDefaults={language:'en',direction:'auto',userName:'Admin',assistantName:'',customInstructions:'',privateConversation:false,memoryEnabled:false,awake:false,startup:'dashboard',stream:true,enter:true,savechats:true,confirm:false,motion:false,animationOn:true,logoAnimation:true,electricityAnimation:true,flyKeyAnimation:true,welcomeTime:5,blurTone:3,fontFamily:'Noto Sans',fontColor:'#F1F7FF',fontScale:100,context:4096,temperature:0.7,opacity:0.23};
function settingLoad(){let v={};try{v=JSON.parse(localStorage.getItem('rootai-settings')||'{}')}catch(_){}const out={...settingDefaults,...v,userName:String(v.userName||'').trim()||'Admin'};if(v.animationOn===undefined)out.animationOn=!Boolean(v.motion);out.motion=!out.animationOn;return out}
function activeModelDisplayName(source){let snap=source&&typeof source==='object'?(source.snapshot&&typeof source.snapshot==='object'?source.snapshot:source):null;if(!snap){try{snap=JSON.parse(window.RootAI?.getSnapshot?.()||'{}')}catch(_){snap={}}}return String(snap?.activeModel||'').trim()}
function refreshAssistantNameField(source){const input=document.getElementById('setting-assistant-name');if(input&&!String(settingValues.assistantName||'').trim())input.value=activeModelDisplayName(source)}
let settingValues=settingLoad();
function settingSave(){settingValues.motion=!settingValues.animationOn;try{localStorage.setItem('rootai-settings',JSON.stringify(settingValues))}catch(_){}try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,privateConversation:settingValues.privateConversation,memoryEnabled:settingValues.memoryEnabled,customInstructions:settingValues.customInstructions,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,textDirection:settingValues.direction,glassOpacity:settingValues.opacity,glassBlur:settingValues.blurTone,reduceMotion:!settingValues.animationOn,userName:settingValues.userName,assistantName:settingValues.assistantName,animationOn:settingValues.animationOn,logoAnimation:settingValues.logoAnimation,electricityAnimation:settingValues.electricityAnimation,flyKeyAnimation:settingValues.flyKeyAnimation,welcomeTime:settingValues.welcomeTime,fontFamily:settingValues.fontFamily,fontColor:settingValues.fontColor,fontScale:settingValues.fontScale}))}catch(_){}applyUISettings();try{window.RootAI?.setKeepScreenAwake?.(!!settingValues.awake)}catch(_){}const st=document.getElementById('settings-status');if(st)st.textContent='Preferences saved';}
function initConnectionsSettings(){
 const root=document.getElementById('settings-section-connections');
 const list=root?.querySelector('.connections-category-list');
 const detail=document.getElementById('connections-detail');
 const title=document.getElementById('connections-detail-title');
 const back=document.getElementById('connections-back');
 const body=document.getElementById('connections-detail-body');
 if(!root||!list||!detail||!title||!body)return;
 const labels={api:'API Settings',mcp:'MCP Settings',tools:'Tools Settings',permissions:'All Permissions'};
 const descriptions={
  api:'API connection controls will be completed when the API service integration is implemented.',
  mcp:'MCP server connections, discovery and configuration will be completed during MCP implementation.',
  tools:'Local Agent tools and their individual controls will be added when the Agent and local tool modules are implemented.',
  permissions:'The complete permission inventory and per-tool permission controls will be added alongside Agent and MCP capabilities.'
 };
 function showList(){detail.hidden=true;list.hidden=false}
 function showDetail(key){
  if(!labels[key])return;
  title.textContent=labels[key];
  body.replaceChildren();
  const note=document.createElement('p');
  note.className='connections-placeholder-note';
  note.textContent=descriptions[key];
  const status=document.createElement('span');
  status.className='connections-placeholder-status';
  status.textContent='Configuration pending implementation';
  body.append(note,status);
  list.hidden=true;detail.hidden=false;
  const scroller=document.querySelector('.settings-scroll');if(scroller)scroller.scrollTop=0;
 }
 list.querySelectorAll('[data-connection-section]').forEach(button=>button.addEventListener('click',()=>showDetail(button.dataset.connectionSection)));
 back?.addEventListener('click',showList);
}
initConnectionsSettings();
function initSettingsSections(){
 const home=document.getElementById('settings-home');
 const detail=document.getElementById('settings-detail');
 const title=document.getElementById('settings-section-title');
 const back=document.getElementById('settings-back');
 const sections=[...document.querySelectorAll('[data-settings-section]')];
 function openSection(key){
  const button=sections.find(item=>item.dataset.settingsSection===key);
  if(!button||!home||!detail||!title)return;
  home.hidden=true;detail.hidden=false;title.textContent=button.querySelector('strong')?.textContent||key;
  detail.querySelectorAll('.settings-section-content').forEach(panel=>panel.hidden=panel.id!=='settings-section-'+key);
  const scroller=document.querySelector('.settings-scroll');if(scroller)scroller.scrollTop=0;
 }
 function showHome(){
  if(!home||!detail)return;
  detail.hidden=true;home.hidden=false;
  const scroller=document.querySelector('.settings-scroll');if(scroller)scroller.scrollTop=0;
 }
 sections.forEach(button=>button.addEventListener('click',()=>{
  const key=button.dataset.settingsSection;
  if(key==='logs'){window.RootAiUI?.show?.('log');return;}
  if(key==='exit'){window.RootAI?.exitApp?.();return;}
  openSection(key);
 }));
 back?.addEventListener('click',showHome);
}
initSettingsSections();
function renderGeneralDeviceInfo(){
 const ids=['ram','cpu','gpu','storage','android','network','temperature'];
 const set=(key,value,sub)=>{const a=document.getElementById('device-'+key),b=document.getElementById('device-'+key+'-sub');if(a)a.textContent=value||'Unavailable';if(b&&sub!==undefined)b.textContent=sub||''};
 const formatBytes=n=>{n=Number(n);if(!Number.isFinite(n)||n<0)return 'Unavailable';const u=['B','KB','MB','GB','TB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]};
 try{
  if(!window.RootAI?.getDeviceInfo){ids.forEach(k=>set(k,'Unavailable'));return}
  const d=JSON.parse(window.RootAI.getDeviceInfo()||'{}');
  set('ram',formatBytes(d.usedRam)+' used',formatBytes(d.availableRam)+' available · '+formatBytes(d.totalRam)+' total');
  set('cpu',d.cpuModel||'Unavailable',(d.cpuCores||'—')+' cores · '+(d.cpuAbi||''));
  set('gpu',d.gpuName||'Unavailable',d.gpuDetails||'Graphics details');
  set('storage',formatBytes(d.storageUsed)+' used',formatBytes(d.storageFree)+' free / '+formatBytes(d.storageTotal));
  set('android',d.androidVersion||'Unavailable','API '+(d.androidApi??'—'));
  set('network',d.networkType||'Unavailable',d.networkDetail||'Connection type');
  set('temperature',d.batteryTemperatureC!==null&&d.batteryTemperatureC!==undefined&&Number.isFinite(Number(d.batteryTemperatureC))?Number(d.batteryTemperatureC).toFixed(1)+' °C':'Unavailable',d.temperatureSource||'Battery sensor');
 }catch(_){ids.forEach(k=>set(k,'Unavailable'))}
}
document.getElementById('settings-device-refresh')?.addEventListener('click',renderGeneralDeviceInfo);
document.getElementById('settings-home')?.addEventListener('click',e=>{if(e.target.closest('[data-settings-section="general"]'))setTimeout(renderGeneralDeviceInfo,0)});
function applyIdentityField(key,inputId){
 const input=document.getElementById(inputId);if(!input)return;
 input.value=key==='assistantName'?(settingValues.assistantName||activeModelDisplayName()):((settingValues[key]||'Admin'));
 if(key==='assistantName')input.placeholder='Uses the loaded model name by default';
 const apply=()=>{const entered=input.value.trim().slice(0,48);settingValues[key]=key==='userName'?(entered||'Admin'):entered;input.value=key==='assistantName'?(settingValues.assistantName||activeModelDisplayName()):settingValues[key];settingSave();const st=document.getElementById('settings-status');if(st)st.textContent='Personalization saved';};
 document.getElementById(inputId+'-apply')?.addEventListener('click',apply);
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();input.blur()}});
}
applyIdentityField('userName','setting-user-name');
applyIdentityField('assistantName','setting-assistant-name');
function applyFontScaleToText(root=document.getElementById('stage')){
 if(!root)return;
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 const nodes=[];let node;while(node=walker.nextNode())if(node.nodeValue.trim())nodes.push(node);
 for(const textNode of nodes){const el=textNode.parentElement;if(!el||el.dataset.fontScaleBound)return;const size=parseFloat(getComputedStyle(el).fontSize);if(Number.isFinite(size)&&size>0){el.style.fontSize='calc(var(--font-scale, 1) * '+size+'px)';el.dataset.fontScaleBound='1';}}
 root.querySelectorAll('input:not([type=hidden]),textarea,select,button').forEach(el=>{if(el.dataset.fontScaleBound)return;const size=parseFloat(getComputedStyle(el).fontSize);if(Number.isFinite(size)&&size>0){el.style.fontSize='calc(var(--font-scale, 1) * '+size+'px)';el.dataset.fontScaleBound='1';}});
}
function applyUISettings(){
 const root=document.documentElement;
 const animationOn=settingValues.animationOn!==false;
 root.classList.toggle('reduce-motion',!animationOn);
 root.classList.toggle('no-electricity-animation',!animationOn||!settingValues.electricityAnimation);
 root.classList.toggle('logo-animation-off',!animationOn||!settingValues.logoAnimation);
 root.classList.toggle('fly-key-animation-off',!animationOn||!settingValues.flyKeyAnimation);
 root.style.setProperty('--glass-blur',Math.max(0,Math.min(6,Number(settingValues.blurTone??3)))+'px');
 const fonts={'Noto Sans':'"Noto Sans","Noto Sans Arabic","Noto Sans SC","Noto Sans JP","Noto Sans KR",Roboto,"Segoe UI",Arial,sans-serif','Roboto':'Roboto,"Noto Sans",Arial,sans-serif','System UI':'system-ui,"Noto Sans",sans-serif','Arial':'Arial,"Noto Sans",sans-serif','Serif':'Georgia,"Noto Serif",serif','Monospace':'monospace'};
 root.style.setProperty('--ui-font',fonts[settingValues.fontFamily]||fonts['Noto Sans']);
 root.style.setProperty('--font-scale',String(Math.max(80,Math.min(120,Number(settingValues.fontScale??100)))/100));
 root.style.setProperty('--user-font-color',settingValues.fontColor||'#F1F7FF');
 applyFontScaleToText();
 document.querySelectorAll('[data-animation-child]').forEach(row=>{
  const enabled=animationOn;
  row.classList.toggle('setting-disabled',!enabled);
  const control=row.querySelector('button');
  if(control)control.disabled=!enabled;
 });
 const welcome=document.getElementById('setting-welcome-time');if(welcome)welcome.value=settingValues.welcomeTime;
 const welcomeOut=document.getElementById('setting-welcome-time-value');if(welcomeOut)welcomeOut.textContent=settingValues.welcomeTime+' s';
 const blur=document.getElementById('setting-blur-tone');if(blur)blur.value=settingValues.blurTone;
 const blurOut=document.getElementById('setting-blur-tone-value');if(blurOut)blurOut.textContent=settingValues.blurTone;
 const size=document.getElementById('setting-font-size');if(size)size.value=settingValues.fontScale;
 const sizeOut=document.getElementById('setting-font-size-value');if(sizeOut)sizeOut.textContent=settingValues.fontScale+'%';
 const customInstructions=document.getElementById('setting-custom-instructions');if(customInstructions){customInstructions.value=settingValues.customInstructions||'';const saveCustom=()=>{settingValues.customInstructions=customInstructions.value.slice(0,6000);settingSave()};customInstructions.addEventListener('change',saveCustom);customInstructions.addEventListener('blur',saveCustom)}
 const font=document.getElementById('setting-font-family');if(font)font.value=settingValues.fontFamily;
 const color=document.getElementById('setting-font-color');if(color)color.value=settingValues.fontColor;
 const master=document.getElementById('setting-animation-on');if(master)master.setAttribute('aria-checked',String(animationOn));
 for(const [key,id] of [['logoAnimation','setting-logo-animation'],['electricityAnimation','setting-electricity-animation'],['flyKeyAnimation','setting-fly-key-animation']]){const el=document.getElementById(id);if(el)el.setAttribute('aria-checked',String(!!settingValues[key]));}
}
function settingInit(){const keys={language:'setting-language',direction:'setting-direction',startup:'setting-startup',context:'setting-context',temperature:'setting-temperature',opacity:'setting-opacity',welcomeTime:'setting-welcome-time',blurTone:'setting-blur-tone',fontScale:'setting-font-size'};Object.entries(keys).forEach(([k,id])=>{const el=document.getElementById(id);if(el){el.value=settingValues[k];el.addEventListener('input',()=>{settingValues[k]=k==='context'?Math.max(512,Math.min(32768,Math.round(Number(el.value)/512)*512)):k==='temperature'?Math.max(0,Math.min(2,Number(el.value))):k==='opacity'?Math.max(0.08,Math.min(0.5,Number(el.value))):k==='welcomeTime'?Math.max(0,Math.min(10,Number(el.value))):k==='blurTone'?Math.max(0,Math.min(6,Number(el.value))):k==='fontScale'?Math.max(80,Math.min(120,Number(el.value))):el.value;el.value=settingValues[k];settingSave();if(k==='opacity')document.documentElement.style.setProperty('--glass-opacity',settingValues.opacity);if(k==='welcomeTime')document.getElementById('setting-welcome-time-value').textContent=settingValues.welcomeTime+' s';if(k==='blurTone')document.getElementById('setting-blur-tone-value').textContent=settingValues.blurTone;if(k==='fontScale'){document.getElementById('setting-font-size-value').textContent=settingValues.fontScale+'%';document.querySelectorAll('#stage *').forEach(el=>{if(el.dataset.fontScaleBound){el.style.removeProperty('font-size');delete el.dataset.fontScaleBound}});applyFontScaleToText()}if(k==='language'||k==='direction'){applyLocale(settingValues.language);location.reload()}})}});
const toggles={stream:'setting-stream',enter:'setting-enter',savechats:'setting-savechats',privateConversation:'setting-private-conversation',memoryEnabled:'setting-memory',confirm:'setting-confirm',animationOn:'setting-animation-on',logoAnimation:'setting-logo-animation',electricityAnimation:'setting-electricity-animation',flyKeyAnimation:'setting-fly-key-animation'};Object.entries(toggles).forEach(([k,id])=>{const el=document.getElementById(id);if(el){el.setAttribute('aria-checked',String(!!settingValues[k]));el.addEventListener('click',()=>{settingValues[k]=!settingValues[k];el.setAttribute('aria-checked',String(settingValues[k]));settingSave();if(k==='awake')window.RootAI?.setKeepScreenAwake?.(settingValues[k]);if(k==='savechats'){chatConversations=pruneConversations(chatConversations);persistChats();renderChat()}if(k==='privateConversation'){if(settingValues.privateConversation){chatConversations=[];chatCurrent={id:Date.now().toString(),title:'Private conversation',messages:[]};chatStreaming=null;chatPendingImage=null;renderChat();updatePrivateChatUI();window.RootAI?.resetConversation?.();window.RootAiUI?.show('chat')}else{try{chatConversations=pruneConversations(JSON.parse(localStorage.getItem('rootai-chat-history')||'[]'))}catch(_){chatConversations=[]}chatCurrent=null;newConversation(false);updatePrivateChatUI()}}if(k==='memoryEnabled'&&settingValues.memoryEnabled&&!settingValues.privateConversation){chatStatus.textContent='Memory enabled. Important details will be summarized when you start a new conversation.'}if(k==='memoryEnabled'&&settingValues.privateConversation){settingValues.memoryEnabled=false;el.setAttribute('aria-checked','false');settingSave()}})}});
const font=document.getElementById('setting-font-family');if(font){font.value=settingValues.fontFamily;font.addEventListener('change',()=>{settingValues.fontFamily=font.value;settingSave()})}
const color=document.getElementById('setting-font-color');if(color){color.value=settingValues.fontColor;color.addEventListener('input',()=>{settingValues.fontColor=color.value;settingSave()})}

document.getElementById('setting-clear-chats')?.addEventListener('click',()=>{if(confirm('Delete all saved conversations?')){localStorage.removeItem('rootai-chat-history');chatConversations=[];chatCurrent=null;chatStreaming=null;if(chatMsgs)chatMsgs.innerHTML='';if(chatHistoryList)chatHistoryList.innerHTML='';if(window.RootAI?.resetConversation)try{window.RootAI.resetConversation()}catch(_){}renderChat();settingSave();const st=document.getElementById('settings-status');if(st)st.textContent='Conversation history cleared'}});document.getElementById('setting-reset')?.addEventListener('click',()=>{if(confirm('Reset all app preferences to defaults?')){settingValues={...settingDefaults};settingSave();location.reload()}});
applyUISettings();
const fontScaleObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)applyFontScaleToText(node)})));
const stageForFontScale=document.getElementById('stage');if(stageForFontScale)fontScaleObserver.observe(stageForFontScale,{childList:true,subtree:true});
if(!privateConversationOn()){chatConversations=pruneConversations(chatConversations);persistChats()}else{chatConversations=[];chatCurrent={id:Date.now().toString(),title:'Private conversation',messages:[]};renderChat()}updatePrivateChatUI();if(settingValues.opacity!==undefined)document.documentElement.style.setProperty('--glass-opacity',settingValues.opacity);if(settingValues.motion)document.documentElement.classList.add('reduce-motion');window.RootAI?.setKeepScreenAwake?.(!!settingValues.awake);const start=settingValues.privateConversation?'chat':settingValues.startup;if(names.has(start)&&start!=='dashboard')show(start);}
settingInit();applyLocale(settingValues.language);renderGeneralDeviceInfo();
// Persist initial defaults so the native inference configuration uses the same values as the UI.
try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,privateConversation:settingValues.privateConversation,memoryEnabled:settingValues.memoryEnabled,customInstructions:settingValues.customInstructions,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,glassOpacity:settingValues.opacity,glassBlur:settingValues.blurTone,reduceMotion:!settingValues.animationOn,userName:settingValues.userName,assistantName:settingValues.assistantName,animationOn:settingValues.animationOn,logoAnimation:settingValues.logoAnimation,electricityAnimation:settingValues.electricityAnimation,flyKeyAnimation:settingValues.flyKeyAnimation,welcomeTime:settingValues.welcomeTime,fontFamily:settingValues.fontFamily,fontColor:settingValues.fontColor,fontScale:settingValues.fontScale}))}catch(_){}
})();

// Root AI startup sequence: permission gate, logo transfer, bottom-up reveal, and nav entrance.
(function(){
 const splash=document.getElementById('startup-screen');
 const splashLogo=splash?.querySelector('.startup-logo');
 const splashContent=splash?.querySelector('.startup-content');
 const status=document.getElementById('startup-status');
 const brand=document.getElementById('brand-mark');
 const dashboard=document.querySelector('.screen[data-screen="dashboard"]');
 const navButtons=[...(dashboard?.querySelectorAll('.side-nav .nav-pill')||[])];
 let permissionFinished=false;
 let startupFinished=false;
 let reducedMotion=false,logoAnimation=true,flyKeyAnimation=true,welcomeDuration=5000;
 try{
  const saved=JSON.parse(localStorage.getItem('rootai-settings')||'{}');
  const animationOn=saved.animationOn===undefined?!Boolean(saved.motion):!!saved.animationOn;
  reducedMotion=!animationOn;
  logoAnimation=saved.logoAnimation!==false;
  flyKeyAnimation=saved.flyKeyAnimation!==false;
  welcomeDuration=Math.max(0,Math.min(10,Number(saved.welcomeTime??5)))*1000;
 }catch(_){}
 const setStatus=value=>{if(status)status.textContent=value};
 if(!reducedMotion){const startupSettings=JSON.parse(localStorage.getItem('rootai-settings')||'{}');document.documentElement.classList.toggle('no-electricity-animation',startupSettings.electricityAnimation===false);document.documentElement.classList.toggle('logo-animation-off',!logoAnimation);document.documentElement.classList.toggle('fly-key-animation-off',!flyKeyAnimation)}else document.documentElement.classList.add('reduce-motion');
 function showAboutDashboard(){
  let privateOn=false;try{privateOn=!!JSON.parse(localStorage.getItem('rootai-settings')||'{}').privateConversation}catch(_){}
  if(window.RootAiUI?.show)window.RootAiUI.show(privateOn?'chat':'dashboard');
  if(privateOn)return;
  document.querySelectorAll('[data-dash-page]').forEach((page,index)=>page.classList.toggle('active',index===0));
  document.querySelectorAll('.dash-dot').forEach((dot,index)=>{
   dot.classList.toggle('active',index===0);
   dot.setAttribute('aria-current',index===0?'page':'false');
  });
  const label=document.getElementById('dash-page-label');
  if(label)label.textContent='About';
 }
 function resetNav(){
  navButtons.forEach(button=>{
   button.style.opacity='1';
   button.style.transform='';
   button.querySelector('svg')?.style.removeProperty('transform');
  });
 }
 function animateNavigation(startDelay=0,durationScale=1){
  if(reducedMotion||!flyKeyAnimation||!navButtons.length){resetNav();return Promise.resolve()}
  const scale=Math.max(.05,Math.min(1,durationScale));
  const animations=[];
  navButtons.forEach((button,index)=>{
   const icon=button.querySelector('svg');
   const from=[
    'translateY(-105vh) scale(.92)',
    'translateY(-105vh) rotate(-13deg) scale(.9)',
    'translateY(-105vh) translateX(-8px) scale(.9)',
    'translateY(-105vh) rotate(18deg) scale(.86)',
    'translateY(-105vh) rotate(-22deg) scale(.9)'
   ][index]||'translateY(-105vh) scale(.9)';
   button.style.opacity='0';
   button.style.transform=from;
   const fall=button.animate([
    {transform:from,opacity:0,offset:0},
    {transform:'translateY(9px) scale(1.035)',opacity:1,offset:.78},
    {transform:'translateY(-3px) scale(.99)',opacity:1,offset:.9},
    {transform:'translateY(0) scale(1)',opacity:1,offset:1}
   ],{duration:760*scale,delay:startDelay+index*125*scale,easing:'cubic-bezier(.18,.82,.28,1.18)',fill:'forwards'});
   fall.onfinish=()=>{button.style.opacity='1';button.style.transform='';};
   animations.push(fall.finished.catch(()=>{}));
   if(icon){
    const iconFrom=[
     'rotate(-28deg) scale(.55)','rotate(38deg) scale(.55)',
     'translateX(-9px) scale(.65)','rotate(-55deg) scale(.55)',
     'rotate(75deg) scale(.55)'
    ][index]||'scale(.6)';
    const iconAnim=icon.animate([
     {transform:iconFrom,opacity:.35},
     {transform:'rotate(8deg) scale(1.12)',opacity:1,offset:.72},
     {transform:'rotate(0) scale(1)',opacity:1}
    ],{duration:590*scale,delay:startDelay+index*125*scale+90*scale,easing:'cubic-bezier(.2,.8,.25,1.15)',fill:'forwards'});
    iconAnim.onfinish=()=>icon.style.removeProperty('transform');
    animations.push(iconAnim.finished.catch(()=>{}));
   }
  });
  return Promise.all(animations);
 }
 async function runStartupAnimation(){
  if(startupFinished)return;
  startupFinished=true;
  showAboutDashboard();
  if(!splash){resetNav();return}
  if(reducedMotion||welcomeDuration===0||!splashLogo||!brand||!stage){
   resetNav();
   splash.remove();
   return;
  }
  const source=splashLogo.getBoundingClientRect();
  const target=brand.getBoundingClientRect();
  if(!source.width||!source.height||!target.width||!target.height){
   resetNav();splash.remove();return;
  }
  if(logoAnimation)brand.style.opacity='0';
  if(splashContent){
   [...splashContent.children].filter(node=>node!==splashLogo).forEach(node=>{
    node.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-8px)'}],
     {duration:520,easing:'ease-out',fill:'forwards'});
   });
  }
  if(logoAnimation){
   splashLogo.style.position='fixed';
   splashLogo.style.left=source.left+'px';
   splashLogo.style.top=source.top+'px';
   splashLogo.style.width=source.width+'px';
   splashLogo.style.height=source.height+'px';
   splashLogo.style.margin='0';
   splashLogo.style.zIndex='10002';
   splashLogo.style.transformOrigin='top left';
   splashLogo.style.pointerEvents='none';
   document.body.appendChild(splashLogo);
  }else{
   splashLogo.remove();
  }

  // Keep the black permission screen fixed behind the app. Reveal the app stage
  // from its bottom edge upward while the logo travels to the permanent header.
  stage.style.zIndex='10001';
  stage.style.clipPath='inset(100% 0 0 0)';
  const totalDuration=welcomeDuration;
  const logoMove=logoAnimation?splashLogo.animate([
   {left:source.left+'px',top:source.top+'px',width:source.width+'px',height:source.height+'px'},
   {left:target.left+'px',top:target.top+'px',width:target.width+'px',height:target.height+'px'}
  ],{duration:totalDuration,easing:'cubic-bezier(.22,.72,.2,1)',fill:'forwards'}):null;
  const reveal=stage.animate([
   {clipPath:'inset(100% 0 0 0)'},
   {clipPath:'inset(0 0 0 0)'}
  ],{duration:totalDuration,easing:'cubic-bezier(.22,.72,.2,1)',fill:'forwards'});
  const navigation=animateNavigation(Math.max(0,totalDuration-1260),Math.min(1,totalDuration/1260));
  await Promise.all([logoMove?logoMove.finished.catch(()=>{}):Promise.resolve(),reveal.finished.catch(()=>{}),navigation]);
  splashLogo.remove();
  brand.style.opacity='1';
  stage.style.clipPath='';
  stage.style.zIndex='';
  splash.remove();
 }
 function finishPermissionFlow(message){
  if(permissionFinished)return;
  permissionFinished=true;
  if(message)setStatus(message);
  // Let the permission result remain readable briefly before the visual transition.
  window.setTimeout(runStartupAnimation,420);
 }
 const previous=window.RootApp&&window.RootApp.onNativeEvent;
 if(window.RootApp){
  window.RootApp.onNativeEvent=function(name,data){
   if(typeof previous==='function')previous(name,data);
   if(name==='microphonePermission'){
    const granted=!!(data&&data.granted);
    finishPermissionFlow(granted?'Microphone permission granted':'Microphone access not enabled. You can enable it later in Chat settings.');
   }else if(name==='startupPermissionsComplete'){
    finishPermissionFlow('Microphone access not enabled. You can enable it later in Chat settings.');
   }
  };
 }
 function beginPermissionFlow(){
  if(!splash){resetNav();return}
  try{
   if(window.RootAI?.hasMicrophonePermission?.()){
    setStatus('Microphone permission already available');
   }else{
    setStatus('Requesting microphone permission…');
   }
   if(window.RootAI?.requestStartupPermissions){
    window.RootAI.requestStartupPermissions();
   }else{
    setStatus('Continuing without optional microphone access');
    finishPermissionFlow();
   }
  }catch(error){
   setStatus('Permission setup unavailable. Continuing without microphone access.');
   console.warn('Root AI startup permission flow:',error);
   finishPermissionFlow();
  }
 }
 // The dashboard/About state is the defined landing state after every cold launch.
 showAboutDashboard();
 navButtons.forEach(button=>{button.style.opacity='0';button.style.transform='translateY(-105vh)'});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',beginPermissionFlow,{once:true});
 else beginPermissionFlow();
})();