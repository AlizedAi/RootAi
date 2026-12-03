(() => {
 const screens=[...document.querySelectorAll('[data-screen]')];
 const names=new Set(screens.map(s=>s.dataset.screen));
 const brand=document.getElementById('brand-mark');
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
// Dashboard swipe pager and snapshot readout
const dp=[...document.querySelectorAll('[data-dash-page]')];let di=0,dx0=0,dy0=0;function dshow(i){di=(i+dp.length)%dp.length;dp.forEach((p,n)=>p.classList.toggle('active',n===di));document.querySelectorAll('.dash-dot').forEach((dot,n)=>{dot.classList.toggle('active',n===di);dot.setAttribute('aria-current',n===di?'page':'false')});let l=document.getElementById('dash-page-label');if(l)l.textContent=['About','Hint','Dashboard'][di]}document.querySelectorAll('.dash-dot').forEach((dot,n)=>dot.addEventListener('click',()=>dshow(n)));const dc=document.getElementById('dashboard-pages');dc?.addEventListener('touchstart',e=>{dx0=e.touches[0].clientX;dy0=e.touches[0].clientY},{passive:true});dc?.addEventListener('touchend',e=>{let x=e.changedTouches[0].clientX-dx0,y=e.changedTouches[0].clientY-dy0;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y))dshow(x>0?di-1:di+1)},{passive:true});dshow(0);let dashboardInitialOpen=true;document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard'){dshow(dashboardInitialOpen?0:2);dashboardInitialOpen=false}});function dbfmt(v){if(!Number.isFinite(v)||v<0)return'—';let u=['B','KB','MB','GB','TB'],n=v,i=0;while(n>=1024&&i<4){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}function dashboardRefresh(){try{if(!window.RootAI?.getSnapshot)return;let s=JSON.parse(window.RootAI.getSnapshot());const modelStatus=document.getElementById('dash-model-status');if(modelStatus)modelStatus.textContent=s.activeModel?'Loaded: '+s.activeModel:'Not loaded';const ram=Number(s.appRamBytes);document.getElementById('dash-ram').textContent=Number.isFinite(ram)&&ram>=0?dbfmt(ram):'Unavailable';const cpu=Number(s.appCpuPercent);document.getElementById('dash-cpu').textContent=Number.isFinite(cpu)?cpu.toFixed(1)+'%':'Measuring…';const computeMode=String(s.activeComputeMode||'Not loaded').toUpperCase();const computeLabel=computeMode==='CPU + GPU'||computeMode==='CPU/GPU'?'CPU/GPU':computeMode==='CPU'?'CPU':computeMode==='GPU'?'GPU':'Not loaded';document.getElementById('dash-gpu').textContent=computeLabel;const phoneTemp=Number(s.deviceTemperatureC);document.getElementById('dash-temp').textContent=Number.isFinite(phoneTemp)?phoneTemp.toFixed(1)+' °C':'Unavailable';const network=Number(s.appNetworkBytes);document.getElementById('dash-net').textContent=Number.isFinite(network)&&network>=0?dbfmt(network):'Unavailable'}catch(e){console.warn('Dashboard data',e)}}dashboardRefresh();setInterval(dashboardRefresh,3000);document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard')dashboardRefresh()});document.addEventListener('rootai:deviceupdate',dashboardRefresh);
const modelStatusCard=document.getElementById('dash-model-status')?.closest('.metric-card');
if(modelStatusCard){
 modelStatusCard.setAttribute('role','button');
 modelStatusCard.setAttribute('tabindex','0');
 modelStatusCard.setAttribute('aria-label','Open Models and locate the active model or Import Models');
 modelStatusCard.style.cursor='pointer';
 const locateModelTarget=()=>{
  let snap={};try{snap=JSON.parse(window.RootAI?.getSnapshot?.()||'{}')}catch(_){}
  show('model');
  requestAnimationFrame(()=>{
   const target=snap.activeModel
    ?document.querySelector('#models-list .model-card.loaded .model-card-name')
    :document.getElementById('models-import');
   if(!target)return;
   const card=target.closest('.model-card')||target;
   card.scrollIntoView({behavior:'smooth',block:'center'});
   document.querySelectorAll('.model-status-highlight').forEach(el=>el.classList.remove('model-status-highlight'));
   card.classList.add('model-status-highlight');
   window.setTimeout(()=>card.classList.remove('model-status-highlight'),2600);
  });
 };
 modelStatusCard.addEventListener('click',locateModelTarget);
 modelStatusCard.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();locateModelTarget()}});
 const style=document.createElement('style');
 style.textContent='@keyframes modelStatusPulse{0%,100%{outline-color:rgba(35,174,255,0);box-shadow:0 0 0 0 rgba(35,174,255,0)}35%,70%{outline-color:rgba(35,210,255,.95);box-shadow:0 0 22px 5px rgba(35,174,255,.42)}}.model-status-highlight{outline:2px solid rgba(35,210,255,.95)!important;animation:modelStatusPulse .85s ease-in-out 2}';
 document.head.append(style);
}


 // Dashboard RAM and CPU cards open their matching rows in Settings > Resources.
function bindResourceShortcut(metricId,resourceId,label){
 const card=document.getElementById(metricId)?.closest('.metric-card');
 if(!card)return;
 card.classList.add('dash-ram-resource-shortcut');
 card.setAttribute('role','button');
 card.setAttribute('tabindex','0');
 card.setAttribute('aria-label','Open '+label+' in Settings Resources');
 card.style.cursor='pointer';
 const openResource=()=>{
  show('setting');
  setSettingsPage('resources');
  requestAnimationFrame(()=>{
   const value=document.getElementById(resourceId);
   const row=value?.closest('.setting-row');
   if(!row)return;
   row.scrollIntoView({behavior:'smooth',block:'center'});
   document.querySelectorAll('.resource-shortcut-highlight').forEach(el=>el.classList.remove('resource-shortcut-highlight'));
   row.classList.add('resource-shortcut-highlight');
   window.setTimeout(()=>row.classList.remove('resource-shortcut-highlight'),2600);
  });
 };
 card.addEventListener('click',openResource);
 card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openResource()}});
}
bindResourceShortcut('dash-ram','resource-ram-total','RAM');
bindResourceShortcut('dash-cpu','resource-cpu-model','CPU');
const resourceShortcutStyle=document.createElement('style');
resourceShortcutStyle.textContent='@keyframes resourceShortcutPulse{0%,100%{outline-color:rgba(35,174,255,0);box-shadow:0 0 0 0 rgba(35,174,255,0)}35%,70%{outline-color:rgba(35,210,255,.95);box-shadow:0 0 22px 5px rgba(35,174,255,.38)}}.resource-shortcut-highlight{outline:2px solid rgba(35,210,255,.95)!important;animation:resourceShortcutPulse .85s ease-in-out 2;border-radius:12px}';
document.head.append(resourceShortcutStyle);

 // Chat UI: conversation archive, streaming responses, and native controls
 const chatMsgs=document.getElementById('chat-messages'), chatInput=document.getElementById('chat-input');
 const chatStatus=document.getElementById('chat-status'), chatDrawer=document.getElementById('chat-history-drawer');
 const chatModelLabel=document.getElementById('chat-model-label');
 function updateChatModelLabel(source){
  let active='';
  let snap=source&&typeof source==='object'?(source.snapshot&&typeof source.snapshot==='object'?source.snapshot:source):null;
  if(typeof source==='string')active=source;
  else if(snap){active=typeof snap.activeModel==='string'?snap.activeModel:'';if(!active&&typeof source.name==='string')active=source.name;}
  if(chatModelLabel)chatModelLabel.textContent=active.trim()||'Chat With Model';
  if(snap)refreshChatToolAvailability(snap);
 }
 function refreshChatToolAvailability(snap){
  const menu=document.getElementById('chat-attachment-menu');if(!menu)return;
  const probe=snap?.multimodalProbe||{};
  const sameProbe=!!snap?.activeModel&&snap.activeModel===snap.multimodalProbeModel&&!!snap?.projectorName&&snap.projectorName===snap.multimodalProbeProjector;
  const probeOK=probe.ok===true||probe.success===true||probe.supported===true||probe.compatible===true||String(probe.status||'').toLowerCase()==='success';
  const availability={image:!!(sameProbe&&probeOK),video:!!(sameProbe&&probeOK),file:!!snap?.activeModel,mcp:!!snap?.mcpConnected,agent:!!snap?.agentConnected};
  menu.querySelectorAll('[data-chat-tool]').forEach(button=>{
   const enabled=!!availability[button.dataset.chatTool];
   button.disabled=!enabled;button.classList.toggle('enabled',enabled);
   button.setAttribute('aria-disabled',String(!enabled));
  });
 }
 const chatHistoryList=document.getElementById('chat-history-list'), chatAttach=document.getElementById('chat-attachment');
 let chatConversations=[],chatCurrent=null,chatPendingImage=null,chatPendingMediaKind='image',chatStreaming=null,chatProbeRequested=false;
 try{chatConversations=JSON.parse(localStorage.getItem('rootai-chat-history')||'[]')}catch(_){chatConversations=[]}
 function persistChats(){if(!settingValues.savechats||settingValues.private){try{localStorage.removeItem('rootai-chat-history')}catch(_){}return}try{localStorage.setItem('rootai-chat-history',JSON.stringify(chatConversations))}catch(_){chatStatus.textContent='Conversation storage unavailable'}}
 function newConversation(resetNative=true){if(settingValues.confirm&&chatCurrent?.messages?.length&&!confirm('Start a new conversation?'))return;chatCurrent={id:Date.now().toString(),title:'New conversation',messages:[]};chatConversations.unshift(chatCurrent);persistChats();renderChat();if(resetNative&&window.RootAI?.resetConversation)window.RootAI.resetConversation();chatInput?.focus()}
 function renderChat(){if(!chatMsgs)return;chatMsgs.innerHTML='';if(!chatCurrent){chatCurrent=chatConversations[0]||null}if(chatCurrent){chatCurrent.messages.forEach(m=>{const b=document.createElement('div');b.className='chat-bubble '+m.role;b.textContent=m.content;chatMsgs.appendChild(b)})}chatMsgs.scrollTop=chatMsgs.scrollHeight;renderChatHistory()}
 function renderChatHistory(){if(!chatHistoryList)return;chatHistoryList.innerHTML='';chatConversations.forEach(c=>{const b=document.createElement('button');b.className='chat-history-item'+(c.id===chatCurrent?.id?' active':'');b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatDrawer.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};chatHistoryList.appendChild(b)})}
 function addChatMessage(role,content){if(!chatCurrent)newConversation(false);chatCurrent.messages.push({role,content});if(chatCurrent.messages.length===1&&role==='user')chatCurrent.title=content.slice(0,36)||'Conversation';persistChats();renderChat()}
 function setChatBusy(v){document.getElementById('chat-send').disabled=v;document.getElementById('chat-input').disabled=v;chatStatus.textContent=v?'Generating…':''}
 document.getElementById('chat-send')?.addEventListener('click',sendChat);
 const chatOptions=document.getElementById('chat-options-panel');let chatOptionState={mic:false,think:false,memory:false,tools:false};try{chatOptionState={...chatOptionState,...JSON.parse(localStorage.getItem('rootai-chat-options')||'{}')}}catch(_){}function updateChatOption(id,on){const b=document.getElementById(id);if(b){b.setAttribute('aria-checked',String(!!on));b.classList.toggle('on',!!on)}}function saveChatOptions(){try{localStorage.setItem('rootai-chat-options',JSON.stringify(chatOptionState))}catch(_){}Object.entries({mic:'chat-option-mic',think:'chat-option-think',memory:'chat-option-memory',tools:'chat-option-tools'}).forEach(([k,id])=>updateChatOption(id,chatOptionState[k]));document.getElementById('chat-voice').disabled=false;document.getElementById('chat-voice').title='Start voice input'}function renderChatRecent(){const list=document.getElementById('chat-recent-list');if(!list)return;list.innerHTML='';const cutoff=Date.now()-14*24*60*60*1000;const recent=chatConversations.filter(c=>{const t=Number(c.id);return Number.isFinite(t)&&t>=cutoff}).slice(0,60);if(!recent.length){list.innerHTML='<div class="chat-recent-empty">No conversations from the last 14 days.</div>';return}recent.forEach(c=>{const b=document.createElement('button');b.className='chat-recent-item';b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatOptions.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};list.appendChild(b)})}saveChatOptions();document.getElementById('chat-log-shortcut')?.addEventListener('click',()=>{chatOptions.hidden=!chatOptions.hidden;if(!chatOptions.hidden)renderChatRecent()});document.getElementById('chat-option-mic')?.addEventListener('click',()=>{if(!chatOptionState.mic){if(window.RootAI?.hasMicrophonePermission?.()){chatOptionState.mic=true;saveChatOptions()}else if(window.RootAI?.requestMicrophonePermission)window.RootAI.requestMicrophonePermission();else chatStatus.textContent='Microphone permission is only available in the Android app'}else{chatOptionState.mic=false;saveChatOptions();chatStatus.textContent='Microphone use disabled inside Root AI'}});['think','memory','tools'].forEach(k=>document.getElementById('chat-option-'+k)?.addEventListener('click',()=>{chatOptionState[k]=!chatOptionState[k];saveChatOptions()}));
 chatInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&settingValues.enter){e.preventDefault();sendChat()}});
function buildRecentMemorySummary(){const cutoff=Date.now()-3*24*60*60*1000;const past=chatConversations.filter(c=>Number(c.id)>=cutoff&&c.id!==chatCurrent?.id).flatMap(c=>c.messages||[]).slice(-80);return past.map(m=>(m.role==='user'?'User: ':'Assistant: ')+m.content).join('\\n').slice(-6000)} function sendChat(){const text=chatInput?.value.trim()||'';if(!text&&!chatPendingImage)return;if(chatStreaming)return;if(!chatCurrent)newConversation(false);if(chatPendingImage&&!text){addChatMessage('user','['+chatPendingMediaKind.toUpperCase()+']');}else addChatMessage('user',text+(chatPendingImage?'\n[Media attached]':''));chatInput.value='';chatStreaming={role:'assistant',content:''};const b=document.createElement('div');b.className='chat-bubble assistant';b.textContent='';b.dataset.stream='true';chatMsgs.appendChild(b);chatMsgs.scrollTop=chatMsgs.scrollHeight;setChatBusy(true);if(chatPendingImage&&window.RootAI?.sendMessageWithMedia){try{const snap=JSON.parse(window.RootAI.getSnapshot());if(snap?.settings?.chatMode==='remote'){finishChatError('Media attachments are currently available only with a loaded local model.');return}}catch(_){}window.RootAI.sendMessageWithMedia(text);chatPendingImage=null;chatAttach.hidden=true;}else if(window.RootAI?.sendMessage){const history=chatCurrent.messages.filter(m=>m.role==='user'||m.role==='assistant').slice(0,-1);window.RootAI.sendMessage(JSON.stringify({text:text,messages:history,think:chatOptionState.think,tools:chatOptionState.tools,memory:chatOptionState.memory,memorySummary:chatOptionState.memory?buildRecentMemorySummary():''}))}else{finishChatError('Native chat bridge is unavailable.')}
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
  if(tool==='image'||tool==='video'||tool==='file'){chatAttachmentMenu.hidden=true;const picker=tool==='image'?'pickChatImage':tool==='video'?'pickChatVideo':'pickChatFile';if(window.RootAI?.[picker])window.RootAI[picker]();else chatStatus.textContent='This input requires the updated Android app'}
  else if(tool==='mcp'||tool==='agent'){chatStatus.textContent='Connected tool list is not available yet.'}
 }));

 document.getElementById('chat-clear-image')?.addEventListener('click',()=>{chatPendingImage=null;chatPendingMediaKind='image';chatAttach.hidden=true;window.RootAI?.clearChatImage?.()});
 let pendingVoiceStart=false;document.getElementById('chat-voice')?.addEventListener('click',()=>{if(!window.RootAI?.startVoiceInput){chatStatus.textContent='Voice input requires the Android app';return}if(window.RootAI.hasMicrophonePermission?.()){chatStatus.textContent='Listening…';window.RootAI.startVoiceInput()}else if(window.RootAI.requestMicrophonePermission){pendingVoiceStart=true;chatStatus.textContent='Requesting microphone permission…';window.RootAI.requestMicrophonePermission()}else{chatStatus.textContent='Microphone permission is unavailable'}});
 window.RootApp={onNativeEvent(name,data){if(name==='restoreDefaultsComplete'){location.reload();return}else if(name==='restoreDefaultsFailed'){const st=document.getElementById('settings-status');if(st)st.textContent=data?.message||'Restore failed.';return}else if(name==='gpuDetected'){const gpu=document.getElementById('device-info-gpu');if(gpu)gpu.textContent=data.gpu||'Not detected';document.dispatchEvent(new CustomEvent('rootai:deviceupdate'))}else if(name==='deviceInfo'){const fmt=n=>{const v=Number(n);if(!Number.isFinite(v)||v<0)return'—';const units=['B','KB','MB','GB','TB'];let i=0,x=v;while(x>=1024&&i<units.length-1){x/=1024;i++}return x.toFixed(i?1:0)+' '+units[i]};const put=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value||'—'};put('device-info-model',data.device||'—');put('device-info-cpu',(data.cpu||'—')+(data.cpuCores?' · '+data.cpuCores+' cores':''));put('device-info-gpu',data.gpu||'Not detected');put('device-info-ram',fmt(data.totalRam));put('device-info-internal',fmt(data.internalTotal)+' total · '+fmt(data.internalAvailable)+' free');const cards=Array.isArray(data.memoryCards)?data.memoryCards:[];put('device-info-sd',cards.length?cards.map(c=>(c.name||'Memory card')+' · '+fmt(c.totalBytes)+' total · '+fmt(c.availableBytes)+' free').join(' / '):'No memory card detected');put('device-info-android',data.android||'—');put('device-info-ui',data.systemUi||'—');put('device-info-battery',data.batteryPercent==null?'Unavailable':data.batteryPercent+'%')}else if(name==='modelRecommendations'){const b=document.getElementById('models-find');if(b){b.disabled=false;b.textContent='Find Recommended Models'}renderHfRecommendations(data.models||[]);modelStatus.textContent=(data.models||[]).length+' model recommendations found'}else if(name==='modelRecommendationsFailed'){const b=document.getElementById('models-find');if(b){b.disabled=false;b.textContent='Find Recommended Models'}const box=document.getElementById('models-recommendations');if(box){box.innerHTML='';const note=document.createElement('div');note.className='models-empty';note.textContent=data.message||'Hugging Face search failed';box.append(note)}modelStatus.textContent=data.message||'Hugging Face search failed'}else if(name==='modelDownloadProgress'){renderModelDownloadProgress(data);modelStatus.textContent='Downloading '+(data.name||'model')+'…'}else if(name==='modelDownloadComplete'){const p=document.getElementById('models-download-progress');if(p)p.hidden=true;renderModels(data.snapshot||{});modelStatus.textContent='Download complete: '+(data.download?.name||'model')}else if(name==='modelDownloadFailed'){const p=document.getElementById('models-download-progress');if(p)p.hidden=true;modelStatus.textContent=data.message||'Model download failed'}else if(name==='token'){if(!chatStreaming)chatStreaming={role:'assistant',content:''};chatStreaming.content+=data.token||'';if(settingValues.stream){const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}}else if(name==='messageComplete'){if(chatStreaming){chatCurrent?.messages.push({role:'assistant',content:chatStreaming.content});persistChats();const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.removeAttribute('data-stream');bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}chatStreaming=null;setChatBusy(false)}else if(name==='messageStart'){setChatBusy(true)}else if(name==='error'){finishChatError(data.message||'An error occurred')}else if(name==='chatMediaSelected'){chatPendingImage=data.name||'Media';chatPendingMediaKind=data.kind||'image';chatAttach.hidden=false;document.getElementById('chat-attachment-name').textContent=chatPendingImage;chatStatus.textContent=(chatPendingMediaKind==='video'?'Video':chatPendingMediaKind==='file'?'File':'Image')+' ready to send'}else if(name==='speechResult'){chatInput.value=(chatInput.value+' '+(data.text||'')).trim();chatInput.focus()}else if(name==='microphonePermission'){chatStatus.textContent=data.granted?'Microphone permission granted':'Microphone permission denied';if(data.granted){if(!chatOptionState.mic){chatOptionState.mic=true;saveChatOptions()}if(pendingVoiceStart){pendingVoiceStart=false;chatStatus.textContent='Listening…';window.RootAI?.startVoiceInput?.()}}else{pendingVoiceStart=false;chatOptionState.mic=false;saveChatOptions()}}else if(name==='conversationReset'){chatStatus.textContent='Conversation context reset'}else if(['snapshot','modelImported','modelLoaded','modelUnloaded','multimodalProbe','projectorImported','hfDownloadedModelLoaded'].includes(name)){renderModels(data?.snapshot||data);updateAssistantLabel(data?.snapshot||data);if(name==='modelLoaded'||name==='modelUnloaded'||name==='snapshot'||name==='multimodalProbe'){updateChatModelLabel(data?.snapshot||data);if(name==='modelLoaded'||name==='modelUnloaded')chatProbeRequested=false;if(name==='multimodalProbe'){chatProbeRequested=false;if(chatStatus)chatStatus.textContent='Image capability check completed'}}document.dispatchEvent(new CustomEvent('rootai:deviceupdate'));if(modelStatus)modelStatus.textContent=name==='modelImported'?'Model imported':name==='projectorImported'?'Projector imported':name==='hfDownloadedModelLoaded'?(data?.projectorLoaded?'Model and mmproj loaded':'Model loaded'):name==='modelLoaded'?'Model loaded':name==='modelUnloaded'?'Model unloaded':''}else if(name==='logsCleared'){renderLog()}else if(name==='modelStatus'){if(modelStatus)modelStatus.textContent=data?.status==='loading'?'Loading '+(data.name||'model')+'…':''}} ,back(){if(typeof settingsBack==='function'&&settingsBack())return;if(chatDrawer&&!chatDrawer.hidden){chatDrawer.hidden=true;return}window.RootAiUI?.show('dashboard')}};
 try{updateChatModelLabel(JSON.parse(window.RootAI?.getSnapshot?.()||'{}'))}catch(_){updateChatModelLabel('')}
 if(!chatCurrent&&chatConversations.length)chatCurrent=chatConversations[0];renderChat();


 // Models library view with compact cards and expandable settings.
 const modelList=document.getElementById('models-list'),modelStatus=document.getElementById('models-status');
 function modelSize(n){if(!Number.isFinite(n)||n<0)return '—';let u=['B','KB','MB','GB','TB'],i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}

 function renderDownloadedModels(rows){
  const list=document.getElementById('models-downloaded-list');if(!list)return;list.innerHTML='';
  if(!Array.isArray(rows)||!rows.length){list.innerHTML='<div class="models-empty">No downloaded models yet.</div>';return}
  rows.forEach(item=>{
   const card=document.createElement('article');card.className='downloaded-model-card';
   const name=document.createElement('div');name.className='downloaded-model-name';name.textContent=item.name||'GGUF model';
   const meta=document.createElement('div');meta.className='downloaded-model-meta';meta.textContent=(item.repoId||'Hugging Face')+' · '+modelSize(Number(item.size)||0);
   if(item.projectorUri){const paired=document.createElement('div');paired.className='downloaded-model-meta';paired.textContent='Includes mmproj: '+(item.projectorName||'projector GGUF')+' · '+modelSize(Number(item.projectorSize)||0);card.append(paired)}
   const actions=document.createElement('div');actions.className='downloaded-model-actions';
   const open=document.createElement('button');open.textContent='Open';open.onclick=()=>window.RootAI?.openHfDownloadsFolder?.();
   const load=document.createElement('button');load.className='load-action';load.textContent='Load';load.onclick=()=>{if(window.RootAI?.loadDownloadedHfModel){modelStatus.textContent='Copying '+(item.name||'model')+' into Root AI…';window.RootAI.loadDownloadedHfModel(item.uri)}else modelStatus.textContent='Native bridge unavailable'};
   actions.append(open,load);card.append(name,meta,actions);list.append(card);
  });
 }
 function renderHfRecommendations(rows){
  const box=document.getElementById('models-recommendations');if(!box)return;box.innerHTML='';
  if(!Array.isArray(rows)||!rows.length){box.innerHTML='<div class="models-empty">No compatible public GGUF models matched these capabilities. Try another capability.</div>';return}
  rows.forEach(model=>{
   const card=document.createElement('article');card.className='hf-model-card'+(model.bestMatch?' best-match':'');
   const titleRow=document.createElement('div');titleRow.className='hf-model-title-row';
   const name=document.createElement('div');name.className='hf-model-name';name.textContent=model.repoId||model.name||'Model';
   titleRow.append(name);
   if(model.bestMatch){const badge=document.createElement('span');badge.className='hf-model-badge';badge.textContent='Best match for your device';titleRow.append(badge)}
   const meta=document.createElement('div');meta.className='hf-model-meta';
   meta.textContent='File: '+(model.fileName||'GGUF')+' · '+modelSize(Number(model.size)||0)+' · '+(model.quantization||'Quantization unknown')+' · Downloads: '+(Number(model.downloads)||0).toLocaleString();
   const caps=document.createElement('div');caps.className='hf-model-meta';caps.textContent='Capabilities: '+(model.matchedCapabilities||[]).join(', ');
   card.append(titleRow,meta,caps);
   if(model.cpuSuitable===false){const note=document.createElement('div');note.className='hf-model-note';note.textContent='Your device CPU core count may limit responsiveness for this model.';card.append(note)}
   if(!model.fitsRam||!model.fitsStorage){const note=document.createElement('div');note.className='hf-model-note';note.textContent=!model.fitsRam&&!model.fitsStorage?'May exceed available RAM and storage.':!model.fitsRam?'May exceed available free RAM.':'Not enough free storage for this download.';card.append(note)}
   if(model.projectorFileName){const note=document.createElement('div');note.className='hf-model-meta';note.textContent='Matching projector: '+model.projectorFileName+' · '+modelSize(Number(model.projectorSize)||0)+' (downloads together)';card.append(note)}else if(model.requiresProjector){const note=document.createElement('div');note.className='hf-model-note';note.textContent='No matching mmproj GGUF was found in this repository. Image input may need a separate projector.';card.append(note)}
   const actions=document.createElement('div');actions.className='hf-model-actions';
   const download=document.createElement('button');download.className='download-action';download.textContent='Download';download.onclick=()=>{if(window.RootAI?.downloadHfModel){modelStatus.textContent='Starting download: '+model.name;window.RootAI.downloadHfModel(model.repoId,model.fileName,model.revision||'main',model.projectorFileName||'',String(model.size||0),String(model.projectorSize||0))}else modelStatus.textContent='Native bridge unavailable'};
   const browser=document.createElement('button');browser.textContent='Browser';browser.onclick=()=>{if(window.RootAI?.openHfBrowser)window.RootAI.openHfBrowser(model.browserUrl);else modelStatus.textContent='Native bridge unavailable'};
   actions.append(download,browser);card.append(actions);box.append(card);
  });
 }
 function renderModelDownloadProgress(data){
  const box=document.getElementById('models-download-progress');if(!box)return;box.hidden=false;box.innerHTML='';
  const card=document.createElement('div');card.className='model-progress-card';
  const title=document.createElement('div');title.className='model-progress-title';
  const name=document.createElement('span');name.textContent=(data.asset==='mmproj'?'Downloading projector: ':'Downloading model: ')+(data.assetName||data.name||'GGUF');
  const percent=document.createElement('strong');percent.textContent=Number(data.percent)>=0?String(data.percent)+'%':modelSize(Number(data.downloaded)||0);
  title.append(name,percent);
  const track=document.createElement('div');track.className='model-progress-track';
  const fill=document.createElement('div');fill.className='model-progress-fill';fill.style.width=Number(data.percent)>=0?Math.max(0,Math.min(100,Number(data.percent)))+'%':'18%';track.append(fill);
  const meta=document.createElement('div');meta.className='model-progress-meta';meta.textContent=modelSize(Number(data.downloaded)||0)+' / '+(Number(data.total)>0?modelSize(Number(data.total)):'size unknown');
  card.append(title,track,meta);box.append(card);
 }

 function renderModels(data){if(!modelList)return;let snap=data;try{if(!snap&&window.RootAI?.getSnapshot)snap=JSON.parse(window.RootAI.getSnapshot())}catch(_){snap=null}const rows=snap?.models||[],active=snap?.activeModel||'',settings=snap?.modelSettings||{};modelList.innerHTML='';renderDownloadedModels(snap?.downloadedModels||[]);if(!rows.length){modelList.innerHTML='<div class="models-empty">No models imported yet.<br>Tap Import Models to add a GGUF file.</div>';return}rows.forEach(r=>{const cfg=settings[r.name]||{},card=document.createElement('article');card.className='model-card'+(r.name===active?' loaded':'');const head=document.createElement('div');head.className='model-card-head';const nm=document.createElement('div');nm.className='model-card-name';nm.textContent=r.name;head.append(nm);card.append(head);
 const actions=document.createElement('div');actions.className='model-card-actions';const load=document.createElement('button');load.className='primary';load.textContent=r.name===active?'Unload':'Load';load.onclick=()=>{if(window.RootAI){modelStatus.textContent=r.name===active?'Unloading model…':'Loading '+r.name+'…';if(r.name===active)window.RootAI.unloadModel?.();else window.RootAI.loadModel?.(r.name)}else modelStatus.textContent='Native bridge unavailable'};
 const toggle=document.createElement('button');toggle.className='secondary';toggle.textContent='Setting';toggle.onclick=()=>{const open=card.querySelector('.model-settings-panel');if(open){open.remove();toggle.textContent='Setting';return}document.querySelectorAll('.model-settings-panel').forEach(x=>x.remove());document.querySelectorAll('.model-card-actions button.secondary').forEach(x=>x.textContent='Setting');const panel=document.createElement('section');panel.className='model-settings-panel';const title=document.createElement('h3');title.textContent=r.name;panel.append(title);const form=document.createElement('div');form.className='model-config';
 function field(label,key,value,opts){const l=document.createElement('label');l.textContent=label;const input=document.createElement('input');input.type='number';input.min=opts.min;input.max=opts.max;input.step=opts.step;input.value=value??opts.def;input.dataset.setting=key;l.append(input);form.append(l)}
 const computeLabel=document.createElement('label');computeLabel.textContent='Model Compute';const computeSelect=document.createElement('select');computeSelect.dataset.setting='computeMode';[['auto','Automatic'],['cpu','CPU'],['gpu','GPU'],['hybrid','CPU + GPU']].forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;computeSelect.append(o)});computeSelect.value=cfg.computeMode||'auto';computeLabel.append(computeSelect);form.append(computeLabel);field('GPU Layers','gpuLayers',cfg.gpuLayers,{min:0,max:999,step:1,def:20});const gpuHint=document.createElement('small');gpuHint.textContent='In CPU + GPU mode, these layers are offloaded to GPU; remaining layers stay on CPU.';form.append(gpuHint);computeSelect.addEventListener('change',()=>{gpuHint.textContent=computeSelect.value==='cpu'?'CPU-only mode; GPU layers are ignored.':computeSelect.value==='gpu'?'GPU mode; all supported layers are requested for GPU.':'GPU Layers controls how much of the model is offloaded; remaining layers run on CPU.'});field('Context size','contextSize',cfg.contextSize,{min:512,max:32768,step:512,def:8192});field('Temperature','temperature',cfg.temperature,{min:0,max:2,step:0.05,def:0.3});field('Top K','topK',cfg.topK,{min:0,max:200,step:1,def:40});field('Top P','topP',cfg.topP,{min:0.01,max:1,step:0.01,def:0.95});field('Repeat penalty','repeatPenalty',cfg.repeatPenalty,{min:1,max:2,step:0.01,def:1.05});field('Seed (-1 random)','seed',cfg.seed,{min:-1,max:2147483647,step:1,def:-1});field('Max output tokens','maxTokens',cfg.maxTokens,{min:16,max:8192,step:16,def:512});const pl=document.createElement('label');pl.textContent='System prompt';const prompt=document.createElement('textarea');prompt.dataset.setting='systemPrompt';prompt.value=cfg.systemPrompt||'';prompt.placeholder='Optional instructions for this model';pl.append(prompt);form.append(pl);const save=document.createElement('button');save.className='model-save';save.textContent='Save settings';save.onclick=()=>{const v={};form.querySelectorAll('[data-setting]').forEach(x=>v[x.dataset.setting]=x.tagName==='TEXTAREA'||x.tagName==='SELECT'?x.value:Number(x.value));if(window.RootAI?.saveModelSettings){v.gpuLayers=Math.max(0,Math.min(999,Math.round(Number(v.gpuLayers))));v.contextSize=Math.max(512,Math.min(32768,Math.round(Number(v.contextSize)/512)*512));v.temperature=Math.max(0,Math.min(2,Number(v.temperature)));v.topK=Math.max(0,Math.min(200,Math.round(Number(v.topK))));v.topP=Math.max(0.01,Math.min(1,Number(v.topP)));v.repeatPenalty=Math.max(1,Math.min(2,Number(v.repeatPenalty)));v.maxTokens=Math.max(16,Math.min(8192,Math.round(Number(v.maxTokens))));v.seed=Math.max(-1,Math.min(2147483647,Math.round(Number(v.seed))));window.RootAI.saveModelSettings(r.name,JSON.stringify(v));modelStatus.textContent='Settings saved for '+r.name}else modelStatus.textContent='Native bridge unavailable'};form.append(save);panel.append(form);card.append(panel);toggle.textContent='Close settings'};
 const remove=document.createElement('button');remove.className='danger';remove.textContent='Delete';remove.onclick=()=>{if(!window.confirm('Delete '+r.name+' from Root AI? The original file in Downloads or another folder will not be affected.'))return;if(window.RootAI?.deleteModel){modelStatus.textContent='Deleting '+r.name+'…';window.RootAI.deleteModel(r.name)}else modelStatus.textContent='Native bridge unavailable'};actions.append(load,toggle,remove);card.append(actions);modelList.append(card)})}

 document.getElementById('model-capabilities-toggle')?.addEventListener('click',()=>{
  const panel=document.getElementById('model-capability-options');const button=document.getElementById('model-capabilities-toggle');if(!panel||!button)return;
  panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));const label=button.querySelector('span');if(label)label.textContent=panel.hidden?'⌄':'⌃';
 });
 document.getElementById('models-find')?.addEventListener('click',()=>{
  const selected=Array.from(document.querySelectorAll('.model-capability input:checked')).map(x=>x.value);
  if(!selected.length){modelStatus.textContent='Select at least one model capability.';return}
  const button=document.getElementById('models-find');if(button){button.disabled=true;button.textContent='Searching Hugging Face…'}
  const box=document.getElementById('models-recommendations');if(box)box.innerHTML='<div class="models-empty">Searching public GGUF models on Hugging Face…</div>';
  if(window.RootAI?.searchHuggingFaceModels)window.RootAI.searchHuggingFaceModels(JSON.stringify(selected));
  else{if(button){button.disabled=false;button.textContent='Find Recommended Models'}modelStatus.textContent='Native bridge unavailable'}
 });
 document.getElementById('models-open-downloads')?.addEventListener('click',()=>window.RootAI?.openHfDownloadsFolder?.());

 document.getElementById('models-import')?.addEventListener('click',()=>window.RootAI?.pickModel());document.getElementById('models-unload')?.addEventListener('click',()=>window.RootAI?.unloadModel());document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='model')renderModels()});renderModels();
 // Grow the restored Conversations bar into a five-line composer.
 const chatScreen=document.getElementById('screen-chat');
 const chatPanel=chatScreen?.querySelector('.chat-panel');
 const chatComposer=document.getElementById('conversation-bar');
 let chatViewportBaseHeight=window.innerHeight;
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
 // Fit the chat panel to the actual visible viewport bottom. This supports
 // both Android adjustResize and WebView visual-viewport overlay behavior.
 function syncChatViewport(){
  if(!chatScreen||!chatPanel)return;
  const vv=window.visualViewport;
  const layoutHeight=window.innerHeight;
  const visibleBottom=vv?Math.min(layoutHeight,vv.offsetTop+vv.height):layoutHeight;
  const visibleHeight=vv?vv.height:layoutHeight;
  const focused=chatInput===document.activeElement;
  const keyboardOpen=focused&&(chatViewportBaseHeight-visibleHeight>100||layoutHeight-visibleBottom>100);
  if(!keyboardOpen)chatViewportBaseHeight=layoutHeight;
  const obstruction=keyboardOpen?Math.max(0,layoutHeight-visibleBottom):0;
  chatScreen.style.setProperty('--chat-keyboard-obstruction',obstruction+'px');
  chatScreen.classList.toggle('keyboard-open',keyboardOpen);
  resizeChatInput();
 }
 if(window.visualViewport){window.visualViewport.addEventListener('resize',syncChatViewport);window.visualViewport.addEventListener('scroll',syncChatViewport)}
 window.addEventListener('resize',syncChatViewport);
 chatInput?.addEventListener('focus',()=>{chatViewportBaseHeight=Math.max(chatViewportBaseHeight,window.innerHeight);syncChatViewport()});
 chatInput?.addEventListener('blur',()=>{chatScreen?.classList.remove('keyboard-open');chatScreen?.style.setProperty('--chat-keyboard-obstruction','0px');chatViewportBaseHeight=window.innerHeight});
 syncChatViewport();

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
 const serverApp=document.getElementById('app'),serverStage=document.getElementById('stage');
 let serverBaseHeight=0,serverBaseWidth=0;
 function syncServerKeyboard(){
  if(!serverApp?.classList.contains('server-keyboard-open'))return;
  const vv=window.visualViewport;
  const visibleHeight=vv?vv.height:window.innerHeight;
  const keyboardHeight=Math.max(0,serverBaseHeight-visibleHeight);
  serverApp.style.setProperty('--server-keyboard-height',keyboardHeight+'px');
  box.style.height='calc(100% - var(--server-keyboard-height, 0px))';
  const field=document.activeElement;
  if(field&&box.contains(field)&&field.matches('input,textarea,select')){
   const fieldRect=field.getBoundingClientRect(),boxRect=box.getBoundingClientRect();
   const margin=18;
   if(fieldRect.bottom>boxRect.bottom-margin)box.scrollTop+=fieldRect.bottom-boxRect.bottom+margin;
   else if(fieldRect.top<boxRect.top+margin)box.scrollTop-=boxRect.top+margin-fieldRect.top;
  }
 }
 box.addEventListener('focusin',e=>{
  if(!e.target.matches('input,textarea,select'))return;
  if(!serverApp.classList.contains('server-keyboard-open')){
   const r=serverStage.getBoundingClientRect();
   serverBaseHeight=window.innerHeight;
   serverBaseWidth=r.width;
   serverApp.style.setProperty('--server-base-height',serverBaseHeight+'px');
   serverApp.style.setProperty('--server-base-width',serverBaseWidth+'px');
   serverApp.classList.add('server-keyboard-open');
  }
  syncServerKeyboard();
 });
 box.addEventListener('focusout',()=>{
  requestAnimationFrame(()=>{
   if(box.contains(document.activeElement))return;
   serverApp.classList.remove('server-keyboard-open');
   serverApp.style.removeProperty('--server-keyboard-height');
   box.style.height='';
  });
 });
 if(window.visualViewport){
  window.visualViewport.addEventListener('resize',syncServerKeyboard);
  window.visualViewport.addEventListener('scroll',syncServerKeyboard);
 }
 window.addEventListener('resize',syncServerKeyboard);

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
const apiKeyInput=document.getElementById('api-key'),apiGen=document.getElementById('api-generate');
const apiCapabilityStatus=document.getElementById('api-capability-status');
const toolsDefaults={enabled:{agent:false,api:false,mcp:false},agent:{mode:'hybrid',permissions:[],requireApprovalForExternalActions:true,maxSteps:12,maxToolOutputChars:12000}};
let toolsConfig=(()=>{try{return {...toolsDefaults,...JSON.parse(localStorage.getItem('rootai-tools-config')||'{}'),enabled:{...toolsDefaults.enabled,...(JSON.parse(localStorage.getItem('rootai-tools-config')||'{}').enabled||{})},agent:{...toolsDefaults.agent,...(JSON.parse(localStorage.getItem('rootai-tools-config')||'{}').agent||{})}}}catch(_){return JSON.parse(JSON.stringify(toolsDefaults))}})();
function saveToolsConfig(){try{localStorage.setItem('rootai-tools-config',JSON.stringify(toolsConfig))}catch(_){}}
function setToolsToggle(button,on){if(!button)return;button.setAttribute('aria-checked',String(!!on));}
document.querySelectorAll('[data-tools-toggle]').forEach(button=>{
 const key=button.dataset.toolsToggle;
 setToolsToggle(button,!!toolsConfig.enabled[key]);
 button.addEventListener('click',()=>{toolsConfig.enabled[key]=!toolsConfig.enabled[key];setToolsToggle(button,toolsConfig.enabled[key]);saveToolsConfig()});
});
const agentMode=document.getElementById('agent-execution-mode');
if(agentMode){agentMode.value=toolsConfig.agent.mode;agentMode.addEventListener('change',()=>{toolsConfig.agent.mode=agentMode.value;saveToolsConfig()})}
document.querySelectorAll('[data-agent-permission]').forEach(button=>{
 const permission=button.dataset.agentPermission;
 setToolsToggle(button,toolsConfig.agent.permissions.includes(permission));
 button.addEventListener('click',()=>{const set=new Set(toolsConfig.agent.permissions);if(set.has(permission))set.delete(permission);else set.add(permission);toolsConfig.agent.permissions=[...set];setToolsToggle(button,set.has(permission));saveToolsConfig()});
});
const approvalToggle=document.getElementById('agent-require-approval');
setToolsToggle(approvalToggle,toolsConfig.agent.requireApprovalForExternalActions);
approvalToggle?.addEventListener('click',()=>{toolsConfig.agent.requireApprovalForExternalActions=!toolsConfig.agent.requireApprovalForExternalActions;setToolsToggle(approvalToggle,toolsConfig.agent.requireApprovalForExternalActions);saveToolsConfig()});
function bindAgentRange(id,key,outId){const el=document.getElementById(id),out=document.getElementById(outId);if(!el)return;el.value=String(toolsConfig.agent[key]);if(out)out.textContent=el.value;el.addEventListener('input',()=>{toolsConfig.agent[key]=Number(el.value);if(out)out.textContent=el.value;saveToolsConfig()})}
bindAgentRange('agent-max-steps','maxSteps','agent-max-steps-value');
bindAgentRange('agent-max-output','maxToolOutputChars','agent-max-output-value');
const apiReveal=document.getElementById('api-key-reveal');
apiReveal?.addEventListener('click',()=>{if(apiKeyInput){const visible=apiKeyInput.type==='password';apiKeyInput.type=visible?'text':'password';setToolsToggle(apiReveal,visible);apiReveal.setAttribute('aria-label',visible?'Hide API key':'Show API key')}});
function apiRefresh(){try{const s=JSON.parse(window.RootAI?.getSnapshot?.()||'{}');if(apiKeyInput&&s.generatedApiKey&&!apiKeyInput.value)apiKeyInput.value=s.generatedApiKey}catch(_){}}
apiGen?.addEventListener('click',()=>{const key=window.RootAI?.generateApiKey?.();if(apiKeyInput&&key){apiKeyInput.value=key;if(apiCapabilityStatus)apiCapabilityStatus.textContent='Key generated and stored locally. Endpoint not exposed in this build.'}});
document.getElementById('api-copy-key')?.addEventListener('click',()=>{if(apiKeyInput?.value)window.RootAI?.copyText?.(apiKeyInput.value);else if(apiCapabilityStatus)apiCapabilityStatus.textContent='Generate or enter a key first'});
document.getElementById('api-save-key')?.addEventListener('click',()=>{if(apiCapabilityStatus)apiCapabilityStatus.textContent='Generated key storage is handled by the Native Generate action; manually entered keys are not persisted.'});
apiRefresh();

// Basic localization and text-direction controls.
const localeDict={"de":{"Setting":"Einstellungen","Settings":"Einstellungen","General":"Allgemein","Language":"Sprache","Text direction":"Textrichtung","Keep screen awake":"Bildschirm eingeschaltet lassen","Startup page":"Startseite","Chat & AI":"Chat & KI","Stream responses":"Antworten streamen","Enter to send":"Enter zum Senden","Save conversations":"Gespräche speichern","Confirm new chat":"Neuen Chat bestätigen","Default context size":"Standard-Kontextgröße","Default temperature":"Standard-Temperatur","Appearance":"Darstellung","Reduce animations":"Animationen reduzieren","Glass transparency":"Glas-Transparenz","Privacy & Storage":"Datenschutz & Speicher","Clear chat history":"Chatverlauf löschen","Reset preferences":"Einstellungen zurücksetzen","Clear":"Löschen","Reset":"Zurücksetzen","Automatic (language)":"Automatisch (Sprache)","Left to right (LTR)":"Links nach rechts (LTR)","Right to left (RTL)":"Rechts nach links (RTL)"},"fr":{"Setting":"Paramètres","Settings":"Paramètres","General":"Général","Language":"Langue","Text direction":"Direction du texte","Keep screen awake":"Garder l'écran allumé","Startup page":"Page de démarrage","Chat & AI":"Chat et IA","Stream responses":"Réponses en streaming","Enter to send":"Entrée pour envoyer","Save conversations":"Enregistrer les conversations","Confirm new chat":"Confirmer le nouveau chat","Default context size":"Taille de contexte","Default temperature":"Température","Appearance":"Apparence","Reduce animations":"Réduire les animations","Glass transparency":"Transparence","Privacy & Storage":"Confidentialité et stockage","Clear chat history":"Effacer l'historique","Reset preferences":"Réinitialiser","Clear":"Effacer","Reset":"Réinitialiser","Automatic (language)":"Automatique","Left to right (LTR)":"De gauche à droite","Right to left (RTL)":"De droite à gauche"},"es":{"Setting":"Configuración","Settings":"Configuración","General":"General","Language":"Idioma","Text direction":"Dirección del texto","Keep screen awake":"Mantener pantalla encendida","Startup page":"Página inicial","Chat & AI":"Chat e IA","Stream responses":"Transmitir respuestas","Enter to send":"Enter para enviar","Save conversations":"Guardar conversaciones","Confirm new chat":"Confirmar nuevo chat","Default context size":"Contexto predeterminado","Default temperature":"Temperatura","Appearance":"Apariencia","Reduce animations":"Reducir animaciones","Glass transparency":"Transparencia","Privacy & Storage":"Privacidad y almacenamiento","Clear chat history":"Borrar historial","Reset preferences":"Restablecer preferencias","Clear":"Borrar","Reset":"Restablecer","Automatic (language)":"Automática","Left to right (LTR)":"Izquierda a derecha","Right to left (RTL)":"Derecha a izquierda"},"pt":{"Setting":"Configurações","Settings":"Configurações","General":"Geral","Language":"Idioma","Text direction":"Direção do texto","Keep screen awake":"Manter tela ligada","Startup page":"Página inicial","Chat & AI":"Chat e IA","Stream responses":"Transmitir respostas","Enter to send":"Enter para enviar","Save conversations":"Salvar conversas","Confirm new chat":"Confirmar novo chat","Default context size":"Contexto padrão","Default temperature":"Temperatura","Appearance":"Aparência","Reduce animations":"Reduzir animações","Glass transparency":"Transparência","Privacy & Storage":"Privacidade e armazenamento","Clear chat history":"Limpar histórico","Reset preferences":"Redefinir preferências","Clear":"Limpar","Reset":"Redefinir","Automatic (language)":"Automática","Left to right (LTR)":"Esquerda para direita","Right to left (RTL)":"Direita para esquerda"},"zh":{"Setting":"设置","Settings":"设置","General":"常规","Language":"语言","Text direction":"文字方向","Keep screen awake":"保持屏幕常亮","Startup page":"启动页面","Chat & AI":"聊天与 AI","Stream responses":"流式输出","Enter to send":"回车发送","Save conversations":"保存对话","Confirm new chat":"确认新聊天","Default context size":"默认上下文长度","Default temperature":"默认温度","Appearance":"外观","Reduce animations":"减少动画","Glass transparency":"玻璃透明度","Privacy & Storage":"隐私与存储","Clear chat history":"清除聊天记录","Reset preferences":"重置设置","Clear":"清除","Reset":"重置","Automatic (language)":"自动","Left to right (LTR)":"从左到右","Right to left (RTL)":"从右到左"},"ja":{"Setting":"設定","Settings":"設定","General":"一般","Language":"言語","Text direction":"文字方向","Keep screen awake":"画面を常にオン","Startup page":"起動ページ","Chat & AI":"チャットと AI","Stream responses":"回答をストリーミング","Enter to send":"Enterで送信","Save conversations":"会話を保存","Confirm new chat":"新しいチャットを確認","Default context size":"既定のコンテキスト","Default temperature":"既定の温度","Appearance":"外観","Reduce animations":"アニメーションを減らす","Glass transparency":"透明度","Privacy & Storage":"プライバシーと保存","Clear chat history":"チャット履歴を削除","Reset preferences":"設定をリセット","Clear":"削除","Reset":"リセット","Automatic (language)":"自動","Left to right (LTR)":"左から右","Right to left (RTL)":"右から左"},"ko":{"Setting":"설정","Settings":"설정","General":"일반","Language":"언어","Text direction":"텍스트 방향","Keep screen awake":"화면 켜짐 유지","Startup page":"시작 페이지","Chat & AI":"채팅 및 AI","Stream responses":"응답 스트리밍","Enter to send":"Enter로 보내기","Save conversations":"대화 저장","Confirm new chat":"새 채팅 확인","Default context size":"기본 컨텍스트","Default temperature":"기본 온도","Appearance":"모양","Reduce animations":"애니메이션 줄이기","Glass transparency":"투명도","Privacy & Storage":"개인정보 및 저장소","Clear chat history":"채팅 기록 삭제","Reset preferences":"설정 초기화","Clear":"삭제","Reset":"초기화","Automatic (language)":"자동","Left to right (LTR)":"왼쪽에서 오른쪽","Right to left (RTL)":"오른쪽에서 왼쪽"},"ar":{"Setting":"الإعدادات","Settings":"الإعدادات","General":"عام","Language":"اللغة","Text direction":"اتجاه النص","Keep screen awake":"إبقاء الشاشة مضاءة","Startup page":"صفحة البداية","Chat & AI":"الدردشة والذكاء الاصطناعي","Stream responses":"عرض الرد تدريجيًا","Enter to send":"Enter للإرسال","Save conversations":"حفظ المحادثات","Confirm new chat":"تأكيد محادثة جديدة","Default context size":"حجم السياق","Default temperature":"درجة الحرارة","Appearance":"المظهر","Reduce animations":"تقليل الحركة","Glass transparency":"الشفافية","Privacy & Storage":"الخصوصية والتخزين","Clear chat history":"مسح سجل الدردشة","Reset preferences":"إعادة ضبط الإعدادات","Clear":"مسح","Reset":"إعادة ضبط","Automatic (language)":"تلقائي","Left to right (LTR)":"من اليسار إلى اليمين","Right to left (RTL)":"من اليمين إلى اليسار"},"fa":{"Setting":"تنظیمات","Settings":"تنظیمات","General":"عمومی","Language":"زبان","Text direction":"جهت نوشتار","Keep screen awake":"روشن نگه داشتن صفحه","Startup page":"صفحه آغاز","Chat & AI":"چت و هوش مصنوعی","Stream responses":"نمایش تدریجی پاسخ","Enter to send":"Enter برای ارسال","Save conversations":"ذخیره گفتگوها","Confirm new chat":"تأیید چت جدید","Default context size":"اندازه پیش‌فرض Context","Default temperature":"Temperature پیش‌فرض","Appearance":"ظاهر","Reduce animations":"کاهش انیمیشن","Glass transparency":"شفافیت شیشه","Privacy & Storage":"حریم خصوصی و ذخیره‌سازی","Clear chat history":"پاک کردن تاریخچه چت","Reset preferences":"بازنشانی تنظیمات","Clear":"پاک کردن","Reset":"بازنشانی","Automatic (language)":"خودکار بر اساس زبان","Left to right (LTR)":"چپ به راست (LTR)","Right to left (RTL)":"راست به چپ (RTL)"}};
// Settings screen: keep edits as drafts until the user presses Apply.
const settingDefaults={language:'en',awake:false,startup:'dashboard',stream:true,enter:true,savechats:true,private:false,memory:false,confirm:false,motion:true,logoAnimation:true,electricityAnimation:true,flyAnimation:true,flyAnimationTime:1.25,welcomeTime:2.5,blurTone:3,context:4096,temperature:0.7,opacity:0.23,font:'Noto Sans',fontSize:1,fontColor:'#F1F7FF',username:'Admin',assistantName:'Root Ai',instructions:'',resourceMonitor:true};
function settingLoad(){let v={};try{v=JSON.parse(localStorage.getItem('rootai-settings')||'{}')}catch(_){}if(v.welcomeTimeVersion!==1){v.welcomeTime=2.5;v.welcomeTimeVersion=1}return {...settingDefaults,...v,username:(v.username||'Admin'),assistantName:'Root Ai'}}
let settingValues=settingLoad();
let appliedSettingValues={...settingValues};
function settingStatus(message,pending=false){const st=document.getElementById('settings-status');if(st){st.textContent=message;st.classList.toggle('pending',pending)}const btn=document.getElementById('settings-apply');if(btn)btn.disabled=!pending}
function settingMarkPending(){if(activeSettingsPage==='appearance'){settingStatus('Changes not applied',true);return}const uiKeys=['motion','logoAnimation','electricityAnimation','flyAnimation','flyAnimationTime','welcomeTime','blurTone','opacity','font','fontSize','fontColor'];const draft={...settingValues};uiKeys.forEach(k=>settingValues[k]=appliedSettingValues[k]);const previous={...appliedSettingValues};settingSave();applySettingEffects(previous);appliedSettingValues={...settingValues};settingValues=draft;settingStatus('Changes saved',false)}
function settingSave(){try{localStorage.setItem('rootai-settings',JSON.stringify(settingValues))}catch(_){}try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,privateConversation:settingValues.private,memoryEnabled:settingValues.memory,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,glassOpacity:settingValues.opacity,reduceMotion:!settingValues.motion,logoAnimation:settingValues.logoAnimation,electricityAnimation:settingValues.electricityAnimation,flyAnimation:settingValues.flyAnimation,welcomeTime:settingValues.welcomeTime,blurTone:settingValues.blurTone,font:settingValues.font,fontSize:settingValues.fontSize,fontColor:settingValues.fontColor,username:settingValues.username,assistantName:settingValues.assistantName,customInstructions:settingValues.instructions,resourceMonitor:settingValues.resourceMonitor}))}catch(_){}}
function applySettingEffects(previous){
 if(settingValues.opacity!==undefined)document.documentElement.style.setProperty('--glass-opacity',settingValues.opacity);
 document.documentElement.style.setProperty('--glass-blur',(Number(settingValues.blurTone||0)*1.5)+'px');
 document.documentElement.style.setProperty('--ui-font','"'+settingValues.font+'",Roboto,Arial,sans-serif');
 document.documentElement.style.setProperty('--font-scale',String(settingValues.fontSize||1));
 document.documentElement.style.setProperty('--text',settingValues.fontColor||'#F1F7FF');
 document.documentElement.classList.toggle('reduce-motion',!settingValues.motion);
 try{window.RootAI?.setKeepScreenAwake?.(!!settingValues.awake)}catch(_){}
 if(previous&&!previous.private&&settingValues.private){
  settingValues.savechats=false;
  const save=document.getElementById('setting-savechats');if(save)save.setAttribute('aria-checked','false');
  try{localStorage.removeItem('rootai-chat-history')}catch(_){}
  chatConversations=[];chatCurrent=null;renderChat();
 }
 if(previous&&previous.language!==settingValues.language){applyLocale(settingValues.language);location.reload();return}
}
function applySettings(){
 if(activeSettingsPage!=='appearance')return;
 const previous={...appliedSettingValues};
 settingSave();
 applySettingEffects(previous);
 appliedSettingValues={...settingValues};
 settingStatus('Preferences applied',false);
}
function applyLocale(lang){const dict=localeDict[lang]||{};document.documentElement.lang=lang;document.documentElement.dir=['fa','ar'].includes(lang)?'rtl':'ltr';document.body.dir=document.documentElement.dir;const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){const v=n.nodeValue.trim();if(v&&dict[v])n.nodeValue=n.nodeValue.replace(v,dict[v])}document.querySelectorAll('[placeholder]').forEach(e=>{if(dict[e.placeholder])e.placeholder=dict[e.placeholder]});document.querySelectorAll('[aria-label]').forEach(e=>{if(dict[e.getAttribute('aria-label')])e.setAttribute('aria-label',dict[e.getAttribute('aria-label')])});const l=document.getElementById('setting-language');if(l)l.value=lang;document.documentElement.classList.toggle('rtl-layout',document.documentElement.dir==='rtl')}
let activeSettingsPage=null;
function setSettingsPage(page){
 activeSettingsPage=page||null;
 if(activeSettingsPage==='general'){try{updateAssistantLabel(JSON.parse(window.RootAI?.getSnapshot?.()||'{}'))}catch(_){updateAssistantLabel({})}}
 document.getElementById('screen-setting')?.classList.toggle('ui-settings-active',activeSettingsPage==='appearance');
 const home=document.getElementById('settings-home');
 if(home)home.hidden=!!activeSettingsPage;
 document.querySelectorAll('.settings-detail[data-settings-page]').forEach(p=>{p.hidden=p.dataset.settingsPage!==activeSettingsPage});
 const current=activeSettingsPage?document.querySelector('.settings-detail[data-settings-page="'+activeSettingsPage+'"]'):null;
 if(current)current.scrollTop=0;
 const list=document.getElementById('settings-home');if(!activeSettingsPage&&list)list.scrollTop=0;
}
function settingsBack(){if(!activeSettingsPage)return false;setSettingsPage(null);return true}
document.addEventListener('click',event=>{
 const open=event.target.closest('[data-settings-open]');
 if(open){
  const destination=open.dataset.settingsOpen;
  if(destination==='exit'){window.RootAI?.exitApp?.();return}
  if(destination==='logs'){show('log');return}
  if(destination==='about'){show('dashboard');dshow(0);return}
  setSettingsPage(destination);
  if(destination==='general')window.RootAI?.getDeviceInfo?.();
  return;
 }
 if(event.target.closest('.settings-back'))settingsBack();
});
document.addEventListener('rootai:screenchange',event=>{if(event.detail?.screen==='setting')setSettingsPage(null)});
document.addEventListener('click',event=>{
 const shortcut=event.target.closest('[data-open-connection]');
 if(!shortcut)return;
 const section=shortcut.dataset.openConnection;
 const targetId={agent:'connection-agent-tools-group',api:'connection-api-tools-group',mcp:'connection-mcp-tools-group'}[section];
 if(!targetId)return;
 show('setting');
 setSettingsPage('connections');
 requestAnimationFrame(()=>document.getElementById(targetId)?.scrollIntoView({block:'start',behavior:'smooth'}));
});
document.addEventListener('keydown',event=>{
 if((event.key==='Enter'||event.key===' ')&&event.target.matches('[data-open-connection]')){
  event.preventDefault();
  event.target.click();
 }
});


(function(){
 const toggle=document.getElementById('security-password-toggle');
 const editor=document.getElementById('security-password-editor');
 const status=document.getElementById('security-password-status');
 const pass=document.getElementById('security-new-pass');
 const repeat=document.getElementById('security-repeat-pass');
 const hint=document.getElementById('security-pass-hint');
 if(!toggle||!editor)return;
 function setEnabled(enabled){
  toggle.setAttribute('aria-checked',String(!!enabled));
  editor.hidden=!enabled;
 }
 let enabled=false;
 try{enabled=!!window.RootAI?.isAppPasswordEnabled?.()}catch(_){}
 setEnabled(enabled);
 toggle.addEventListener('click',()=>{
  const next=toggle.getAttribute('aria-checked')!=='true';
  if(!next){
   const cleared=!!window.RootAI?.clearAppPassword?.();
   if(!cleared){if(status)status.textContent='Password could not be disabled.';return}
   setEnabled(false);
   if(pass)pass.value='';
   if(repeat)repeat.value='';
   if(hint)hint.value='';
   if(status)status.textContent='Password protection is off.';
  }else{
   setEnabled(true);
   if(status)status.textContent='';
  }
 });
 document.getElementById('security-password-apply')?.addEventListener('click',()=>{
  const first=pass?.value||'',second=repeat?.value||'',reminder=hint?.value.trim()||'';
  if(!/^[0-9]{4,8}$/.test(first)){if(status)status.textContent='Password must contain 4–8 digits.';return}
  if(first!==second){if(status)status.textContent='The passwords do not match.';return}
  if(!reminder){if(status)status.textContent='Enter a hint for your password.';return}
  const saved=!!window.RootAI?.setAppPassword?.(first,reminder);
  if(!saved){if(status)status.textContent='Password could not be saved.';return}
  setEnabled(true);
  if(pass)pass.value='';
  if(repeat)repeat.value='';
  if(status)status.textContent='Password saved.';
 });
 const micToggle=document.getElementById('permission-microphone-toggle');
 const micStatus=document.getElementById('permission-microphone-status');
 function updateMicrophonePermission(granted){
  if(micToggle)micToggle.setAttribute('aria-checked',String(!!granted));
  if(micStatus)micStatus.textContent=granted?'Allowed · tap to manage in Android settings':'Not allowed · tap to request';
 }
 try{updateMicrophonePermission(!!window.RootAI?.hasMicrophonePermission?.())}catch(_){updateMicrophonePermission(false)}
 micToggle?.addEventListener('click',()=>{
  const granted=micToggle.getAttribute('aria-checked')==='true';
  if(granted)window.RootAI?.openAppPermissionSettings?.();
  else window.RootAI?.requestMicrophonePermission?.();
 });
 const internetToggle=document.getElementById('permission-internet-toggle');
 if(internetToggle)internetToggle.setAttribute('aria-checked','true');
 window.RootApp=window.RootApp||{};
 const previousPermissionEvent=window.RootApp.onNativeEvent;
 window.RootApp.onNativeEvent=function(name,data){
  if(typeof previousPermissionEvent==='function')previousPermissionEvent(name,data);
  if(name==='microphonePermission')updateMicrophonePermission(!!data?.granted);
  if(name==='devicePermissionStatus')updateMicrophonePermission(!!data?.microphone);
 };
})();
function updateAssistantLabel(snapshot){const field=document.getElementById('setting-assistant-name');if(!field)return;const active=String(snapshot?.activeModel||'').trim();if(!active){field.value='Root Ai';return}const file=active.split(/[\\/]/).pop().replace(/\.gguf$/i,'');const token=(file.match(/^(gemma|qwen|llama|phi|mistral|deepseek|granite|command-r|smollm|falcon|internlm|yi|aya)/i)||[])[0];const short=token?token.split(/[-_.]/)[0]:file.split(/[-_. ]/)[0];field.value=short?short.charAt(0).toUpperCase()+short.slice(1).toLowerCase():'Root Ai';settingValues.assistantName=field.value}
 function settingInit(){
 const fields={language:'setting-language',startup:'setting-startup',context:'setting-context',temperature:'setting-temperature',opacity:'setting-opacity',username:'setting-username',assistantName:'setting-assistant-name',instructions:'setting-instructions',welcomeTime:'setting-welcome-time',flyAnimationTime:'setting-fly-animation-time',blurTone:'setting-blur-tone',font:'setting-font',fontSize:'setting-font-size',fontColor:'setting-font-color'};
 Object.entries(fields).forEach(([k,id])=>{const el=document.getElementById(id);if(!el)return;el.value=settingValues[k];el.addEventListener('change',()=>{let v=el.value;if(k==='context')v=Math.max(512,Math.min(32768,Math.round(Number(v)/512)*512));if(k==='temperature')v=Math.max(0,Math.min(2,Number(v)));if(k==='opacity')v=Math.max(.08,Math.min(.5,Number(v)));if(k==='blurTone')v=Math.max(0,Math.min(6,Number(v)));if(k==='fontSize'||k==='welcomeTime'||k==='flyAnimationTime')v=Number(v);settingValues[k]=v;el.value=v;settingMarkPending()})});
 const welcomeTimeInput=document.getElementById('setting-welcome-time');
 const welcomeTimeOutput=document.getElementById('setting-welcome-time-value');
 const updateWelcomeTimeLabel=()=>{if(welcomeTimeInput&&welcomeTimeOutput)welcomeTimeOutput.textContent=Number(welcomeTimeInput.value).toFixed(1)+' s'};
 updateWelcomeTimeLabel();welcomeTimeInput?.addEventListener('input',updateWelcomeTimeLabel);
 const flyTimeInput=document.getElementById('setting-fly-animation-time');
 const flyTimeOutput=document.getElementById('setting-fly-animation-time-value');
 const updateFlyTimeLabel=()=>{if(flyTimeInput&&flyTimeOutput)flyTimeOutput.textContent=Number(flyTimeInput.value).toFixed(2)+' s'};
 updateFlyTimeLabel();flyTimeInput?.addEventListener('input',updateFlyTimeLabel);
 const toggles={awake:'setting-awake',stream:'setting-stream',enter:'setting-enter',savechats:'setting-savechats',private:'setting-private',memory:'setting-memory',confirm:'setting-confirm',motion:'setting-motion',logoAnimation:'setting-logo-animation',electricityAnimation:'setting-electricity-animation',flyAnimation:'setting-fly-animation',resourceMonitor:'setting-resource-monitor'};
 Object.entries(toggles).forEach(([k,id])=>{const el=document.getElementById(id);if(!el)return;el.setAttribute('aria-checked',String(!!settingValues[k]));el.addEventListener('click',()=>{settingValues[k]=!settingValues[k];if(k==='private'&&settingValues.private){settingValues.savechats=false;const save=document.getElementById('setting-savechats');if(save)save.setAttribute('aria-checked','false')}if(k==='savechats'&&settingValues.savechats&&settingValues.private){settingValues.private=false;document.getElementById('setting-private')?.setAttribute('aria-checked','false')}el.setAttribute('aria-checked',String(!!settingValues[k]));settingMarkPending()})});
 document.getElementById('settings-apply')?.addEventListener('click',applySettings);
 const restoreOverlay=document.getElementById('restore-confirm-overlay');
 const closeRestoreConfirm=()=>{if(restoreOverlay)restoreOverlay.hidden=true};
 const performRestore=()=>{
  const status=document.getElementById('settings-status');
  const started=!!window.RootAI?.restoreDefaultsAndClearChats?.();
  closeRestoreConfirm();
  if(!started){if(status)status.textContent='Restore could not start. Stop the current response and try again.';return}
  try{['rootai-chat-history','rootai-chat-options','rootai-tools-config'].forEach(key=>localStorage.removeItem(key))}catch(_){}
  settingValues={...settingDefaults};
  appliedSettingValues={...settingDefaults};
  chatConversations=[];chatCurrent=null;chatStreaming=null;chatOptionState={mic:false,think:false,memory:false,tools:false};
  settingSave();
  if(status)status.textContent='Restoring original settings and clearing conversations…';
 };
 document.getElementById('setting-restore-defaults')?.addEventListener('click',()=>{
  if(restoreOverlay)restoreOverlay.hidden=false;
 });
 document.getElementById('restore-confirm-no')?.addEventListener('click',closeRestoreConfirm);
 document.getElementById('restore-confirm-yes')?.addEventListener('click',performRestore);
 document.getElementById('setting-exit')?.addEventListener('click',()=>window.RootAI?.exitApp?.());
 document.querySelectorAll('[data-settings-go]').forEach(b=>b.addEventListener('click',()=>{const target=b.dataset.settingsGo;if(target==='dashboard'){show('dashboard');dshow(0)}else show(target)}));
 if(!settingValues.savechats||settingValues.private){chatConversations=[];chatCurrent=null;try{localStorage.removeItem('rootai-chat-history')}catch(_){}renderChat()}
 applySettingEffects(null);
 const start=settingValues.startup;if(names.has(start)&&start!=='dashboard')show(start);
 function refreshResourceStats(){try{const snap=JSON.parse(window.RootAI?.getSnapshot?.()||'{}');const fmt=n=>{n=Number(n);if(!Number.isFinite(n)||n<0)return'—';const u=['B','KB','MB','GB','TB'];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]};const put=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};const totalRam=Number(snap.totalRam),freeRam=Number(snap.availableRam);put('resource-ram-total',fmt(totalRam));put('resource-ram-used',fmt(Math.max(0,totalRam-freeRam)));put('resource-ram-free',fmt(freeRam));put('resource-cpu-model',snap.cpuModel||'Not detected');put('resource-cpu-cores',String(snap.cpuCores||'—'));const cpu=Number(snap.systemCpuPercent);put('resource-cpu-used',Number.isFinite(cpu)?cpu.toFixed(1)+'%':'Measuring…');put('resource-cpu-free',Number.isFinite(cpu)?Math.max(0,100-cpu).toFixed(1)+'%':'Measuring…');const mode=String(snap.activeComputeMode||'').toUpperCase(),gpuActive=!!snap.activeModel&&(mode==='GPU'||mode==='CPU/GPU'||mode==='CPU + GPU');const gpuRow=document.getElementById('resource-gpu-row');if(gpuRow)gpuRow.hidden=!gpuActive;if(gpuActive){put('resource-gpu-model',snap.gpuModel||snap.backend||'GPU');put('resource-gpu-used',Number.isFinite(Number(snap.appGpuPercent))?Number(snap.appGpuPercent).toFixed(1)+'%':'Usage unavailable on this Android device');}const totalStorage=Number(snap.totalStorage),freeStorage=Number(snap.availableStorage);put('resource-storage-total',fmt(totalStorage));put('resource-storage-used',fmt(Math.max(0,totalStorage-freeStorage)));put('resource-storage-free',fmt(freeStorage));}catch(e){console.warn('Resource statistics',e)}}refreshResourceStats();setInterval(refreshResourceStats,3000);document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='setting')refreshResourceStats()});document.addEventListener('rootai:deviceupdate',refreshResourceStats);
 settingStatus('No unapplied changes',false);
}
settingInit();applyLocale(settingValues.language);
// Keep the native inference configuration in sync with the last applied preferences.
try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,glassOpacity:settingValues.opacity,reduceMotion:!settingValues.motion}))}catch(_){}
})();
