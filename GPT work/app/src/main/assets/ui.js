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

// Expanded UI localization: English source phrases map to all supported app languages.
const localeExtraRows = {"About Root AI":["Über Root AI","À propos de Root AI","Acerca de Root AI","Sobre o Root AI","关于 Root AI","Root AI について","Root AI 정보","حول Root AI","درباره Root AI"],"A local-first AI assistant for your Android device.":["Ein lokaler KI-Assistent für Ihr Android-Gerät.","Un assistant IA local pour votre appareil Android.","Un asistente de IA local para tu dispositivo Android.","Um assistente de IA local para o seu dispositivo Android.","适用于 Android 设备的本地优先 AI 助手。","Android デバイス向けのローカル優先 AI アシスタント。","Android 기기를 위한 로컬 우선 AI 비서입니다.","مساعد ذكاء اصطناعي محلي لجهاز Android الخاص بك.","یک دستیار هوش مصنوعی محلی برای دستگاه اندرویدی شما."],"Application":["Anwendung","Application","Aplicación","Aplicativo","应用程序","アプリケーション","애플리케이션","التطبيق","برنامه"],"Developer":["Entwickler","Développeur","Desarrollador","Desenvolvedor","开发者","開発者","개발자","المطوّر","توسعه‌دهنده"],"Contact":["Kontakt","Contact","Contacto","Contato","联系方式","連絡先","연락처","جهة الاتصال","راه ارتباطی"],"Not configured":["Nicht konfiguriert","Non configuré","No configurado","Não configurado","未配置","未設定","구성되지 않음","غير مُعدّ","تنظیم نشده"],"Hint & Guide":["Hinweise und Anleitung","Conseils et guide","Consejos y guía","Dicas e guia","提示与指南","ヒントとガイド","도움말 및 안내","تلميحات ودليل","راهنما و نکته‌ها"],"Load a model":["Ein Modell laden","Charger un modèle","Cargar un modelo","Carregar um modelo","加载模型","モデルを読み込む","모델 불러오기","تحميل نموذج","بارگذاری مدل"],"Open Models, import a compatible GGUF file, then tap Load. Start with a compact quantized model that fits available memory.":["Öffnen Sie Modelle, importieren Sie eine kompatible GGUF-Datei und tippen Sie auf Laden. Beginnen Sie mit einem kompakten quantisierten Modell, das in den verfügbaren Speicher passt.","Ouvrez Modèles, importez un fichier GGUF compatible, puis appuyez sur Charger. Commencez par un petit modèle quantifié adapté à la mémoire disponible.","Abre Modelos, importa un archivo GGUF compatible y pulsa Cargar. Empieza con un modelo cuantizado compacto que quepa en la memoria disponible.","Abra Modelos, importe um arquivo GGUF compatível e toque em Carregar. Comece com um modelo quantizado compacto que caiba na memória disponível.","打开“模型”，导入兼容的 GGUF 文件，然后点按“加载”。建议先使用适合可用内存的小型量化模型。","モデルを開き、対応する GGUF ファイルをインポートして「読み込む」をタップします。使用可能なメモリに収まる小型量子化モデルから始めてください。","모델에서 호환되는 GGUF 파일을 가져온 다음 불러오기를 누르세요. 사용 가능한 메모리에 맞는 소형 양자화 모델부터 시작하세요.","افتح النماذج واستورد ملف GGUF متوافقًا ثم اضغط تحميل. ابدأ بنموذج صغير مكمّم يناسب الذاكرة المتاحة.","وارد بخش مدل‌ها شوید، یک فایل GGUF سازگار وارد کنید و بارگذاری را بزنید. با یک مدل کوانتیزه کوچک متناسب با حافظهٔ موجود شروع کنید."],"Choose a model":["Ein Modell auswählen","Choisir un modèle","Elegir un modelo","Escolher um modelo","选择模型","モデルを選択","모델 선택","اختيار نموذج","انتخاب مدل"],"Downloads":["Downloads","Téléchargements","Descargas","Downloads","下载","ダウンロード","다운로드","التنزيلات","دانلودها"],"Security":["Sicherheit","Sécurité","Seguridad","Segurança","安全","セキュリティ","보안","الأمان","امنیت"],"Use trusted sources. Treat model outputs and imported files as untrusted. Local inference does not automatically make every file safe.":["Verwenden Sie vertrauenswürdige Quellen. Behandeln Sie Modellausgaben und importierte Dateien als nicht vertrauenswürdig. Lokale Inferenz macht nicht automatisch jede Datei sicher.","Utilisez des sources fiables. Considérez les réponses du modèle et les fichiers importés comme non fiables. L’inférence locale ne rend pas automatiquement tous les fichiers sûrs.","Usa fuentes confiables. Trata las respuestas del modelo y los archivos importados como no confiables. La inferencia local no hace que todos los archivos sean seguros.","Use fontes confiáveis. Considere as respostas do modelo e os arquivos importados como não confiáveis. A inferência local não torna todos os arquivos seguros automaticamente.","请使用可信来源。将模型输出和导入文件视为不可信内容。本地推理并不意味着所有文件都安全。","信頼できるソースを使用してください。モデルの出力やインポートしたファイルは信頼できないものとして扱ってください。ローカル推論でも、すべてのファイルが安全になるわけではありません。","신뢰할 수 있는 출처를 사용하세요. 모델 출력과 가져온 파일은 신뢰할 수 없는 것으로 취급하세요. 로컬 추론이라고 해서 모든 파일이 안전한 것은 아닙니다.","استخدم مصادر موثوقة. تعامل مع مخرجات النموذج والملفات المستوردة على أنها غير موثوقة. التشغيل المحلي لا يجعل كل ملف آمنًا تلقائيًا.","از منابع معتبر استفاده کنید. خروجی مدل و فایل‌های واردشده را غیرقابل‌اعتماد در نظر بگیرید. اجرای محلی به‌تنهایی همهٔ فایل‌ها را امن نمی‌کند."],"Model Status":["Modellstatus","État du modèle","Estado del modelo","Estado do modelo","模型状态","モデルの状態","모델 상태","حالة النموذج","وضعیت مدل"],"RAM Usage":["RAM-Auslastung","Utilisation de la RAM","Uso de RAM","Uso de RAM","内存使用量","RAM 使用量","RAM 사용량","استخدام RAM","مصرف RAM"],"CPU Usage":["CPU-Auslastung","Utilisation du CPU","Uso de CPU","Uso de CPU","CPU 使用量","CPU 使用率","CPU 사용량","استخدام CPU","مصرف CPU"],"Model Compute":["Modellberechnung","Calcul du modèle","Cómputo del modelo","Processamento do modelo","模型计算","モデル演算","모델 연산","معالجة النموذج","پردازش مدل"],"Phone Temperature":["Telefontemperatur","Température du téléphone","Temperatura del teléfono","Temperatura do telefone","手机温度","端末温度","휴대전화 온도","درجة حرارة الهاتف","دمای گوشی"],"Internet Used":["Internetnutzung","Données Internet utilisées","Internet utilizado","Internet usado","网络用量","インターネット使用量","인터넷 사용량","استخدام الإنترنت","مصرف اینترنت"],"Manage your app preferences":["App-Einstellungen verwalten","Gérer les préférences de l’application","Gestiona las preferencias de la aplicación","Gerencie as preferências do aplicativo","管理应用偏好设置","アプリの設定を管理","앱 환경설정 관리","إدارة تفضيلات التطبيق","مدیریت تنظیمات برنامه"],"UI & Appearance":["Benutzeroberfläche und Darstellung","Interface et apparence","Interfaz y apariencia","Interface e aparência","界面与外观","UI と外観","UI 및 모양","واجهة المستخدم والمظهر","رابط کاربری و ظاهر"],"Theme, motion and display":["Design, Animationen und Anzeige","Thème, animations et affichage","Tema, movimiento y pantalla","Tema, movimento e exibição","主题、动画和显示","テーマ、動き、表示","테마, 모션 및 디스플레이","السمة والحركة والعرض","پوسته، حرکت و نمایش"],"Conversation and model behavior":["Gesprächs- und Modellverhalten","Comportement des conversations et du modèle","Comportamiento de conversaciones y del modelo","Comportamento das conversas e do modelo","对话和模型行为","会話とモデルの動作","대화 및 모델 동작","سلوك المحادثة والنموذج","رفتار گفتگو و مدل"],"Device status and resource usage":["Gerätestatus und Ressourcennutzung","État de l’appareil et utilisation des ressources","Estado del dispositivo y uso de recursos","Status do dispositivo e uso de recursos","设备状态和资源使用情况","デバイス状態とリソース使用量","기기 상태 및 리소스 사용량","حالة الجهاز واستخدام الموارد","وضعیت دستگاه و مصرف منابع"],"Servers, API and MCP tools":["Server, API- und MCP-Tools","Serveurs, API et outils MCP","Servidores, API y herramientas MCP","Servidores, API e ferramentas MCP","服务器、API 和 MCP 工具","サーバー、API、MCP ツール","서버, API 및 MCP 도구","الخوادم وواجهات API وأدوات MCP","سرورها، API و ابزارهای MCP"],"Privacy and local data protection":["Datenschutz und lokaler Datenschutz","Confidentialité et protection locale des données","Privacidad y protección local de datos","Privacidade e proteção local de dados","隐私和本地数据保护","プライバシーとローカルデータ保護","개인정보 및 로컬 데이터 보호","الخصوصية وحماية البيانات المحلية","حریم خصوصی و محافظت از داده‌های محلی"],"App version and information":["App-Version und Informationen","Version et informations de l’application","Versión e información de la aplicación","Versão e informações do aplicativo","应用版本和信息","アプリのバージョンと情報","앱 버전 및 정보","إصدار التطبيق ومعلوماته","نسخه و اطلاعات برنامه"],"Application activity and diagnostics":["Anwendungsaktivität und Diagnose","Activité et diagnostics de l’application","Actividad y diagnóstico de la aplicación","Atividade e diagnóstico do aplicativo","应用活动和诊断","アプリの動作と診断","앱 활동 및 진단","نشاط التطبيق والتشخيص","فعالیت و عیب‌یابی برنامه"],"Restore Setting":["Einstellungen wiederherstellen","Restaurer les paramètres","Restaurar ajustes","Restaurar configurações","恢复设置","設定を復元","설정 복원","استعادة الإعدادات","بازیابی تنظیمات"],"Restore original settings and clear chats":["Ursprüngliche Einstellungen wiederherstellen und Chats löschen","Restaurer les paramètres d’origine et supprimer les conversations","Restaurar la configuración original y borrar los chats","Restaurar as configurações originais e apagar as conversas","恢复初始设置并清除聊天记录","初期設定に戻してチャットを削除","기본 설정으로 복원하고 채팅 삭제","استعادة الإعدادات الأصلية ومسح المحادثات","بازگردانی تنظیمات اولیه و پاک کردن گفتگوها"],"Close the Root AI application":["Root AI schließen","Fermer l’application Root AI","Cerrar la aplicación Root AI","Fechar o aplicativo Root AI","关闭 Root AI 应用","Root AI アプリを終了","Root AI 앱 닫기","إغلاق تطبيق Root AI","بستن برنامه Root AI"],"Your Name":["Ihr Name","Votre nom","Tu nombre","Seu nome","您的姓名","あなたの名前","사용자 이름","اسمك","نام شما"],"Your Assistant":["Ihr Assistent","Votre assistant","Tu asistente","Seu assistente","您的助手","あなたのアシスタント","내 어시스턴트","مساعدك","دستیار شما"],"Your name":["Ihr Name","Votre nom","Tu nombre","Seu nome","您的姓名","あなたの名前","사용자 이름","اسمك","نام شما"],"Assistant / loaded model":["Assistent / geladenes Modell","Assistant / modèle chargé","Asistente / modelo cargado","Assistente / modelo carregado","助手 / 已加载模型","アシスタント / 読み込み済みモデル","어시스턴트 / 로드된 모델","المساعد / النموذج المحمّل","دستیار / مدل بارگذاری‌شده"],"Device Information":["Geräteinformationen","Informations sur l’appareil","Información del dispositivo","Informações do dispositivo","设备信息","デバイス情報","기기 정보","معلومات الجهاز","اطلاعات دستگاه"],"Internal Storage":["Interner Speicher","Stockage interne","Almacenamiento interno","Armazenamento interno","内部存储","内部ストレージ","내부 저장소","التخزين الداخلي","حافظهٔ داخلی"],"Memory Card":["Speicherkarte","Carte mémoire","Tarjeta de memoria","Cartão de memória","存储卡","メモリーカード","메모리 카드","بطاقة الذاكرة","کارت حافظه"],"System Interface":["Systemoberfläche","Interface système","Interfaz del sistema","Interface do sistema","系统界面","システム UI","시스템 인터페이스","واجهة النظام","رابط کاربری سیستم"],"Animations":["Animationen","Animations","Animaciones","Animações","动画","アニメーション","애니메이션","الحركات","انیمیشن‌ها"],"Master switch for interface animations":["Hauptschalter für Oberflächenanimationen","Interrupteur principal des animations de l’interface","Interruptor general de las animaciones de la interfaz","Chave geral das animações da interface","界面动画总开关","インターフェースアニメーションのマスター切替","인터페이스 애니메이션 전체 스위치","المفتاح الرئيسي لحركات الواجهة","کلید اصلی انیمیشن‌های رابط کاربری"],"Logo animation":["Logo-Animation","Animation du logo","Animación del logotipo","Animação do logotipo","徽标动画","ロゴアニメーション","로고 애니메이션","حركة الشعار","انیمیشن لوگو"],"Electricity animation":["Elektrizitätsanimation","Animation électrique","Animación eléctrica","Animação elétrica","电流动画","電気アニメーション","전기 애니메이션","حركة الكهرباء","انیمیشن الکتریسیته"],"Fly Key animation":["Fly-Key-Animation","Animation des touches volantes","Animación de teclas flotantes","Animação das teclas flutuantes","飞键动画","フライキーアニメーション","플라이 키 애니메이션","حركة المفاتيح الطائرة","انیمیشن کلیدهای پروازی"],"Welcome animation time":["Dauer der Startanimation","Durée de l’animation de bienvenue","Duración de la animación de bienvenida","Duração da animação de boas-vindas","欢迎动画时长","ウェルカムアニメーション時間","환영 애니메이션 시간","مدة حركة الترحيب","مدت انیمیشن خوش‌آمدگویی"],"Glass blur tone":["Glas-Weichzeichnung","Intensité du flou du verre","Intensidad del desenfoque del vidrio","Intensidade do desfoque do vidro","玻璃模糊强度","ガラスのぼかし強度","유리 흐림 강도","شدة ضبابية الزجاج","شدت تاری شیشه"],"Glass transparency":["Glastransparenz","Transparence du verre","Transparencia del vidrio","Transparência do vidro","玻璃透明度","ガラスの透明度","유리 투명도","شفافية الزجاج","شفافیت شیشه"],"Panel opacity":["Deckkraft des Bedienfelds","Opacité du panneau","Opacidad del panel","Opacidade do painel","面板不透明度","パネルの不透明度","패널 불투명도","عتامة اللوحة","میزان تیرگی پنل"],"Font size":["Schriftgröße","Taille de police","Tamaño de fuente","Tamanho da fonte","字体大小","フォントサイズ","글꼴 크기","حجم الخط","اندازه قلم"],"Font color":["Schriftfarbe","Couleur du texte","Color de fuente","Cor da fonte","字体颜色","フォントの色","글꼴 색상","لون الخط","رنگ قلم"],"Save conversations":["Gespräche speichern","Enregistrer les conversations","Guardar conversaciones","Salvar conversas","保存对话","会話を保存","대화 저장","حفظ المحادثات","ذخیره گفتگوها"],"Keep conversations on this device":["Gespräche auf diesem Gerät speichern","Conserver les conversations sur cet appareil","Guardar conversaciones en este dispositivo","Manter conversas neste dispositivo","在此设备上保存对话","この端末に会話を保存","이 기기에 대화 저장","الاحتفاظ بالمحادثات على هذا الجهاز","ذخیره گفتگوها روی این دستگاه"],"Private conversation":["Privates Gespräch","Conversation privée","Conversación privada","Conversa privada","私密对话","プライベート会話","비공개 대화","محادثة خاصة","گفتگوی خصوصی"],"Do not retain this session in chat history":["Diese Sitzung nicht im Chatverlauf speichern","Ne pas conserver cette session dans l’historique","No guardar esta sesión en el historial","Não manter esta sessão no histórico","不在聊天记录中保留本次会话","このセッションをチャット履歴に保存しない","이 세션을 채팅 기록에 저장하지 않음","عدم الاحتفاظ بهذه الجلسة في سجل الدردشة","این نشست در تاریخچه چت ذخیره نشود"],"Memory":["Speicher","Mémoire","Memoria","Memória","记忆","メモリ","메모리","الذاكرة","حافظه"],"Stream responses":["Antworten streamen","Diffuser les réponses","Transmitir respuestas","Transmitir respostas","流式输出回复","回答をストリーミング","응답 스트리밍","بث الردود","نمایش جریانی پاسخ‌ها"],"Show output while the model generates it":["Ausgabe während der Generierung anzeigen","Afficher la réponse pendant sa génération","Mostrar la respuesta mientras se genera","Mostrar a resposta enquanto é gerada","在模型生成时显示输出","モデルの生成中に出力を表示","모델 생성 중 출력 표시","عرض الرد أثناء إنشائه","نمایش پاسخ هنگام تولید مدل"],"Enter to send":["Mit Enter senden","Envoyer avec Entrée","Enviar con Enter","Enviar com Enter","按 Enter 发送","Enter キーで送信","Enter로 전송","الإرسال بزر Enter","ارسال با Enter"],"Confirm new chat":["Neuen Chat bestätigen","Confirmer une nouvelle conversation","Confirmar nuevo chat","Confirmar novo chat","确认新聊天","新しいチャットを確認","새 채팅 확인","تأكيد محادثة جديدة","تأیید گفتگوی جدید"],"Default context size":["Standard-Kontextgröße","Taille de contexte par défaut","Tamaño de contexto predeterminado","Tamanho de contexto padrão","默认上下文长度","既定のコンテキスト長","기본 컨텍스트 크기","حجم السياق الافتراضي","اندازه پیش‌فرض زمینه"],"Default temperature":["Standard-Temperatur","Température par défaut","Temperatura predeterminada","Temperatura padrão","默认温度","既定の温度","기본 온도","درجة الحرارة الافتراضية","دمای پیش‌فرض"],"Custom instructions":["Eigene Anweisungen","Instructions personnalisées","Instrucciones personalizadas","Instruções personalizadas","自定义指令","カスタム指示","사용자 지정 지침","تعليمات مخصصة","دستورالعمل‌های سفارشی"],"Guidance for your assistant":["Anweisungen für Ihren Assistenten","Consignes pour votre assistant","Indicaciones para tu asistente","Orientações para seu assistente","给助手的指导","アシスタントへの指示","어시스턴트 지침","إرشادات لمساعدك","راهنمای دستیار شما"],"Resource monitoring":["Ressourcenüberwachung","Surveillance des ressources","Monitorización de recursos","Monitoramento de recursos","资源监控","リソース監視","리소스 모니터링","مراقبة الموارد","پایش منابع"],"Show device resource information":["Geräteressourcen anzeigen","Afficher les ressources de l’appareil","Mostrar información de recursos del dispositivo","Mostrar informações de recursos do dispositivo","显示设备资源信息","デバイスのリソース情報を表示","기기 리소스 정보 표시","عرض معلومات موارد الجهاز","نمایش اطلاعات منابع دستگاه"],"Execution Mode":["Ausführungsmodus","Mode d’exécution","Modo de ejecución","Modo de execução","执行模式","実行モード","실행 모드","وضع التنفيذ","حالت اجرا"],"Permissions":["Berechtigungen","Autorisations","Permisos","Permissões","权限","権限","권한","الأذونات","مجوزها"],"Network":["Netzwerk","Réseau","Red","Rede","网络","ネットワーク","네트워크","الشبكة","شبکه"],"Phone Files":["Telefond Dateien","Fichiers du téléphone","Archivos del teléfono","Arquivos do telefone","手机文件","端末ファイル","휴대전화 파일","ملفات الهاتف","فایل‌های گوشی"],"Device Read":["Gerät lesen","Lecture de l’appareil","Lectura del dispositivo","Leitura do dispositivo","读取设备","デバイスの読み取り","기기 읽기","قراءة الجهاز","خواندن دستگاه"],"Device Write":["Gerät schreiben","Écriture sur l’appareil","Escritura en el dispositivo","Gravação no dispositivo","写入设备","デバイスへの書き込み","기기 쓰기","الكتابة على الجهاز","نوشتن روی دستگاه"],"App Launch":["App starten","Lancement d’applications","Inicio de aplicaciones","Inicialização de aplicativos","启动应用","アプリの起動","앱 실행","تشغيل التطبيقات","اجرای برنامه"],"Account Action":["Kontoaktion","Action sur le compte","Acción de cuenta","Ação da conta","账户操作","アカウント操作","계정 작업","إجراء الحساب","عملیات حساب"],"Require approval for external actions":["Genehmigung für externe Aktionen erforderlich","Exiger une approbation pour les actions externes","Solicitar aprobación para acciones externas","Exigir aprovação para ações externas","外部操作需要批准","外部アクションに承認を要求","외부 작업 승인 필요","طلب الموافقة على الإجراءات الخارجية","نیاز به تأیید برای اقدامات خارجی"],"Maximum Steps":["Maximale Schritte","Nombre maximal d’étapes","Pasos máximos","Máximo de etapas","最大步骤数","最大ステップ数","최대 단계","الحد الأقصى للخطوات","حداکثر مراحل"],"Maximum Tool Output":["Maximale Tool-Ausgabe","Sortie maximale des outils","Salida máxima de herramientas","Saída máxima da ferramenta","工具输出上限","ツール出力の上限","도구 출력 최대값","الحد الأقصى لمخرجات الأدوات","حداکثر خروجی ابزار"],"API Key":["API-Schlüssel","Clé API","Clave API","Chave de API","API 密钥","API キー","API 키","مفتاح API","کلید API"],"Generate":["Generieren","Générer","Generar","Gerar","生成","生成","생성","إنشاء","تولید"],"Copy key":["Schlüssel kopieren","Copier la clé","Copiar clave","Copiar chave","复制密钥","キーをコピー","키 복사","نسخ المفتاح","کپی کلید"],"Save key":["Schlüssel speichern","Enregistrer la clé","Guardar clave","Salvar chave","保存密钥","キーを保存","키 저장","حفظ المفتاح","ذخیره کلید"],"Set Password for Root Ai":["Passwort für Root Ai festlegen","Définir un mot de passe pour Root Ai","Establecer contraseña para Root Ai","Definir senha para Root Ai","为 Root Ai 设置密码","Root Ai のパスワードを設定","Root Ai 비밀번호 설정","تعيين كلمة مرور لـ Root Ai","تنظیم رمز عبور برای Root Ai"],"Enter New Pass":["Neues Passwort eingeben","Saisir le nouveau mot de passe","Introduce la nueva contraseña","Digite a nova senha","输入新密码","新しいパスワードを入力","새 비밀번호 입력","أدخل كلمة المرور الجديدة","رمز جدید را وارد کنید"],"Repeat Your Pass":["Passwort wiederholen","Répéter le mot de passe","Repite tu contraseña","Repita sua senha","再次输入密码","パスワードを再入力","비밀번호 다시 입력","أعد إدخال كلمة المرور","رمز عبور را تکرار کنید"],"Choose Hint For Pass":["Passworthinweis wählen","Choisir un indice","Elige una pista para la contraseña","Escolha uma dica para a senha","设置密码提示","パスワードのヒントを設定","비밀번호 힌트 선택","اختر تلميحًا لكلمة المرور","راهنمای رمز عبور را انتخاب کنید"],"Device Permissions":["Geräteberechtigungen","Autorisations de l’appareil","Permisos del dispositivo","Permissões do dispositivo","设备权限","デバイス権限","기기 권한","أذونات الجهاز","مجوزهای دستگاه"],"Microphone":["Mikrofon","Microphone","Micrófono","Microfone","麦克风","マイク","마이크","الميكروفون","میکروفون"],"Internet / Wi-Fi":["Internet / WLAN","Internet / Wi-Fi","Internet / Wi-Fi","Internet / Wi-Fi","互联网 / Wi-Fi","インターネット / Wi-Fi","인터넷 / Wi-Fi","الإنترنت / Wi-Fi","اینترنت / وای‌فای"],"Are you sure":["Sind Sie sicher?","Êtes-vous sûr ?","¿Estás seguro?","Tem certeza?","确定吗？","よろしいですか？","정말 진행할까요?","هل أنت متأكد؟","آیا مطمئن هستید؟"],"No":["Nein","Non","No","Não","否","いいえ","아니요","لا","خیر"],"Yes":["Ja","Oui","Sí","Sim","是","はい","예","نعم","بله"],"Chat With Model":["Mit dem Modell chatten","Discuter avec le modèle","Chatear con el modelo","Conversar com o modelo","与模型聊天","モデルとチャット","모델과 채팅","الدردشة مع النموذج","گفتگو با مدل"],"Conversations":["Gespräche","Conversations","Conversaciones","Conversas","对话","会話","대화","المحادثات","گفتگوها"],"Models":["Modelle","Modèles","Modelos","Modelos","模型","モデル","모델","النماذج","مدل‌ها"],"Your Models":["Ihre Modelle","Vos modèles","Tus modelos","Seus modelos","你的模型","マイモデル","내 모델","نماذجك","مدل‌های شما"],"Import Models":["Modelle importieren","Importer des modèles","Importar modelos","Importar modelos","导入模型","モデルをインポート","모델 가져오기","استيراد النماذج","وارد کردن مدل‌ها"],"No models imported yet.":["Noch keine Modelle importiert.","Aucun modèle importé pour le moment.","Todavía no se han importado modelos.","Nenhum modelo importado ainda.","尚未导入模型。","モデルはまだインポートされていません。","아직 가져온 모델이 없습니다.","لم يتم استيراد أي نماذج بعد.","هنوز مدلی وارد نشده است."],"Model Download":["Modelle herunterladen","Téléchargement de modèles","Descarga de modelos","Download de modelos","模型下载","モデルのダウンロード","모델 다운로드","تنزيل النماذج","دریافت مدل"],"Model Capabilities":["Modellfunktionen","Capacités du modèle","Capacidades del modelo","Recursos do modelo","模型能力","モデルの機能","모델 기능","إمكانات النموذج","قابلیت‌های مدل"],"Find Recommended Models":["Empfohlene Modelle finden","Trouver des modèles recommandés","Buscar modelos recomendados","Encontrar modelos recomendados","查找推荐模型","おすすめモデルを検索","추천 모델 찾기","العثور على نماذج موصى بها","پیدا کردن مدل‌های پیشنهادی"],"Downloaded Models":["Heruntergeladene Modelle","Modèles téléchargés","Modelos descargados","Modelos baixados","已下载模型","ダウンロード済みモデル","다운로드한 모델","النماذج التي تم تنزيلها","مدل‌های دانلودشده"],"Open Folder":["Ordner öffnen","Ouvrir le dossier","Abrir carpeta","Abrir pasta","打开文件夹","フォルダーを開く","폴더 열기","فتح المجلد","باز کردن پوشه"],"Log":["Protokoll","Journal","Registro","Log","日志","ログ","로그","السجل","گزارش"],"Refresh":["Aktualisieren","Actualiser","Actualizar","Atualizar","刷新","更新","새로고침","تحديث","تازه‌سازی"],"Select all":["Alle auswählen","Tout sélectionner","Seleccionar todo","Selecionar tudo","全选","すべて選択","모두 선택","تحديد الكل","انتخاب همه"],"Copy":["Kopieren","Copier","Copiar","Copiar","复制","コピー","복사","نسخ","کپی"],"Clear":["Leeren","Effacer","Borrar","Limpar","清除","クリア","지우기","مسح","پاک کردن"],"Message":["Nachricht","Message","Mensaje","Mensagem","消息","メッセージ","메시지","رسالة","پیام"],"New conversation":["Neues Gespräch","Nouvelle conversation","Nueva conversación","Nova conversa","新建对话","新しい会話","새 대화","محادثة جديدة","گفتگوی جدید"],"Generating…":["Wird generiert…","Génération…","Generando…","Gerando…","正在生成…","生成中…","생성 중…","جارٍ الإنشاء…","در حال تولید…"],"Loading…":["Wird geladen…","Chargement…","Cargando…","Carregando…","加载中…","読み込み中…","불러오는 중…","جارٍ التحميل…","در حال بارگذاری…"],"Loaded:":["Geladen:","Chargé :","Cargado:","Carregado:","已加载：","読み込み済み：","로드됨:","تم التحميل:","بارگذاری‌شده:"],"Not loaded":["Nicht geladen","Non chargé","No cargado","Não carregado","未加载","未読み込み","로드되지 않음","غير محمّل","بارگذاری نشده"],"Unavailable":["Nicht verfügbar","Indisponible","No disponible","Indisponível","不可用","利用不可","사용할 수 없음","غير متاح","در دسترس نیست"],"Measuring…":["Wird gemessen…","Mesure…","Midiendo…","Medindo…","测量中…","測定中…","측정 중…","جارٍ القياس…","در حال اندازه‌گیری…"],"An error occurred":["Ein Fehler ist aufgetreten","Une erreur s’est produite","Se ha producido un error","Ocorreu um erro","发生错误","エラーが発生しました","오류가 발생했습니다","حدث خطأ","خطایی رخ داد"],"Download complete:":["Download abgeschlossen:","Téléchargement terminé :","Descarga completada:","Download concluído:","下载完成：","ダウンロード完了：","다운로드 완료:","اكتمل التنزيل:","دانلود کامل شد:"],"Model download failed":["Modelldownload fehlgeschlagen","Échec du téléchargement du modèle","Error al descargar el modelo","Falha ao baixar o modelo","模型下载失败","モデルのダウンロードに失敗しました","모델 다운로드 실패","فشل تنزيل النموذج","دانلود مدل ناموفق بود"],"Password must contain 4–8 digits.":["Das Passwort muss aus 4–8 Ziffern bestehen.","Le mot de passe doit contenir 4 à 8 chiffres.","La contraseña debe contener entre 4 y 8 dígitos.","A senha deve conter de 4 a 8 dígitos.","密码必须包含 4–8 位数字。","パスワードは4～8桁の数字で入力してください。","비밀번호는 4~8자리 숫자여야 합니다.","يجب أن تتكون كلمة المرور من 4 إلى 8 أرقام.","رمز عبور باید ۴ تا ۸ رقم باشد."],"The passwords do not match.":["Die Passwörter stimmen nicht überein.","Les mots de passe ne correspondent pas.","Las contraseñas no coinciden.","As senhas não coincidem.","两次输入的密码不一致。","パスワードが一致しません。","비밀번호가 일치하지 않습니다.","كلمتا المرور غير متطابقتين.","رمزهای عبور مطابقت ندارند."],"Enter a hint for your password.":["Geben Sie einen Passworthinweis ein.","Saisissez un indice pour votre mot de passe.","Introduce una pista para tu contraseña.","Digite uma dica para sua senha.","请输入密码提示。","パスワードのヒントを入力してください。","비밀번호 힌트를 입력하세요.","أدخل تلميحًا لكلمة المرور.","راهنمای رمز عبور را وارد کنید."],"Password saved.":["Passwort gespeichert.","Mot de passe enregistré.","Contraseña guardada.","Senha salva.","密码已保存。","パスワードを保存しました。","비밀번호가 저장되었습니다.","تم حفظ كلمة المرور.","رمز عبور ذخیره شد."],"Password protection is off.":["Passwortschutz ist deaktiviert.","La protection par mot de passe est désactivée.","La protección con contraseña está desactivada.","A proteção por senha está desativada.","密码保护已关闭。","パスワード保護はオフです。","비밀번호 보호가 꺼져 있습니다.","حماية كلمة المرور متوقفة.","محافظت با رمز عبور خاموش است."],"Allowed · tap to manage in Android settings":["Erlaubt · tippen, um es in den Android-Einstellungen zu verwalten","Autorisé · appuyez pour gérer dans les paramètres Android","Permitido · toca para administrar en los ajustes de Android","Permitido · toque para gerenciar nas configurações do Android","已允许 · 点按以在 Android 设置中管理","許可済み · タップして Android 設定で管理","허용됨 · 탭하여 Android 설정에서 관리","مسموح · اضغط للإدارة في إعدادات Android","مجاز · برای مدیریت در تنظیمات اندروید لمس کنید"],"Not allowed · tap to request":["Nicht erlaubt · tippen, um anzufordern","Non autorisé · appuyez pour demander","No permitido · toca para solicitar","Não permitido · toque para solicitar","未允许 · 点按以请求权限","未許可 · タップして許可をリクエスト","허용되지 않음 · 탭하여 요청","غير مسموح · اضغط لطلب الإذن","غیرمجاز · برای درخواست لمس کنید"],"Dashboard":["Dashboard","Tableau de bord","Panel","Painel","仪表板","ダッシュボード","대시보드","لوحة المعلومات","داشبورد"],"About":["Info","À propos","Acerca de","Sobre","关于","概要","정보","حول","درباره"],"Chat":["Chat","Discussion","Chat","Conversa","聊天","チャット","채팅","الدردشة","چت"],"Server":["Server","Serveur","Servidor","Servidor","服务器","サーバー","서버","الخادم","سرور"],"Agent Tools":["Agent-Tools","Outils Agent","Herramientas de agente","Ferramentas do agente","Agent 工具","エージェントツール","에이전트 도구","أدوات الوكيل","ابزارهای عامل"],"Api Tools":["API-Tools","Outils API","Herramientas API","Ferramentas de API","API 工具","API ツール","API 도구","أدوات API","ابزارهای API"],"Mcp Tools":["MCP-Tools","Outils MCP","Herramientas MCP","Ferramentas MCP","MCP 工具","MCP ツール","MCP 도구","أدوات MCP","ابزارهای MCP"],"Agent/Api/Mcp":["Agent / API / MCP","Agent / API / MCP","Agente / API / MCP","Agente / API / MCP","Agent / API / MCP","エージェント / API / MCP","에이전트 / API / MCP","الوكيل / API / MCP","عامل / API / MCP"],"Language, account and startup":["Sprache, Konto und Start","Langue, compte et démarrage","Idioma, cuenta e inicio","Idioma, conta e inicialização","语言、账户和启动","言語、アカウント、起動","언어, 계정 및 시작","اللغة والحساب وبدء التشغيل","زبان، حساب و شروع برنامه"],"Logs":["Protokolle","Journaux","Registros","Registros","日志","ログ","로그","السجلات","گزارش‌ها"],"App language · direction follows the selected language":["App-Sprache · Schreibrichtung folgt der ausgewählten Sprache","Langue de l’application · le sens suit la langue choisie","Idioma de la aplicación · la dirección sigue el idioma seleccionado","Idioma do aplicativo · a direção segue o idioma selecionado","应用语言 · 文字方向随所选语言变化","アプリの言語 · 選択した言語に合わせて文字方向を変更","앱 언어 · 선택한 언어에 따라 쓰기 방향 변경","لغة التطبيق · يتبع اتجاه النص اللغة المحددة","زبان برنامه · جهت نوشتار با زبان انتخابی هماهنگ می‌شود"],"Animate the Root AI logo":["Root-AI-Logo animieren","Animer le logo Root AI","Animar el logotipo de Root AI","Animar o logotipo do Root AI","播放 Root AI 徽标动画","Root AI ロゴをアニメーション表示","Root AI 로고 애니메이션","تحريك شعار Root AI","متحرک‌سازی لوگوی Root AI"],"Animated electrical effects":["Animierte elektrische Effekte","Effets électriques animés","Efectos eléctricos animados","Efeitos elétricos animados","动态电流效果","電気エフェクトをアニメーション表示","전기 효과 애니메이션","تأثيرات كهربائية متحركة","جلوه‌های الکتریکی متحرک"],"Animate falling navigation keys":["Herabfallende Navigationstasten animieren","Animer la chute des touches de navigation","Animar la caída de las teclas de navegación","Animar a queda das teclas de navegação","播放导航按键下落动画","ナビゲーションキーの落下をアニメーション表示","탐색 키 낙하 애니메이션","تحريك سقوط مفاتيح التنقل","متحرک‌سازی افتادن کلیدهای ناوبری"],"Fly Key animation time":["Dauer der Fly-Key-Animation","Durée de l’animation des touches volantes","Duración de la animación de teclas flotantes","Duração da animação das teclas flutuantes","飞键动画时间","フライキーアニメーション時間","플라이 키 애니메이션 시간","مدة حركة المفاتيح الطائرة","مدت انیمیشن کلیدهای پروازی"],"Falling duration · 0.5–2.5 seconds":["Falldauer · 0,5–2,5 Sekunden","Durée de chute · 0,5 à 2,5 secondes","Duración de caída · 0,5–2,5 segundos","Duração da queda · 0,5–2,5 segundos","下落时长 · 0.5–2.5 秒","落下時間 · 0.5～2.5 秒","낙하 시간 · 0.5~2.5초","مدة السقوط · 0.5–2.5 ثانية","مدت سقوط · ۰٫۵ تا ۲٫۵ ثانیه"],"Startup transition duration only":["Nur Dauer des Startübergangs","Durée de la transition de démarrage uniquement","Solo duración de la transición de inicio","Somente duração da transição inicial","仅控制启动过渡时长","起動トランジションの時間のみ","시작 전환 시간만 조정","مدة انتقال بدء التشغيل فقط","فقط مدت گذار شروع برنامه"],"Blur intensity · 0 to 6":["Unschärfe · 0 bis 6","Intensité du flou · 0 à 6","Intensidad del desenfoque · 0 a 6","Intensidade do desfoque · 0 a 6","模糊强度 · 0 到 6","ぼかし強度 · 0～6","흐림 강도 · 0~6","شدة التمويه · من 0 إلى 6","شدت تاری · از ۰ تا ۶"],"Interface typeface":["Schriftart der Oberfläche","Police de l’interface","Tipografía de la interfaz","Fonte da interface","界面字体","インターフェースの書体","인터페이스 글꼴","خط الواجهة","قلم رابط کاربری"],"Interface text scale":["Textgröße der Oberfläche","Échelle du texte de l’interface","Escala del texto de la interfaz","Escala do texto da interface","界面文字缩放","インターフェース文字サイズ","인터페이스 글자 크기","مقياس نص الواجهة","مقیاس متن رابط کاربری"],"Text color":["Textfarbe","Couleur du texte","Color del texto","Cor do texto","文字颜色","文字色","텍스트 색상","لون النص","رنگ متن"],"Allow chat context summaries to be used":["Zusammenfassungen des Chatkontexts zulassen","Autoriser l’utilisation des résumés du contexte","Permitir resúmenes del contexto del chat","Permitir o uso de resumos do contexto do chat","允许使用聊天上下文摘要","チャットのコンテキスト要約を使用","채팅 컨텍스트 요약 사용 허용","السماح باستخدام ملخصات سياق الدردشة","اجازه استفاده از خلاصه‌های زمینهٔ گفتگو"],"Use Enter to send · Shift+Enter for a new line":["Mit Enter senden · Umschalt+Enter für neue Zeile","Entrée pour envoyer · Maj+Entrée pour un retour à la ligne","Enter para enviar · Mayús+Enter para nueva línea","Enter para enviar · Shift+Enter para nova linha","按 Enter 发送 · Shift+Enter 换行","Enterで送信 · Shift+Enterで改行","Enter로 전송 · Shift+Enter로 줄바꿈","Enter للإرسال · Shift+Enter لسطر جديد","Enter برای ارسال · Shift+Enter برای خط جدید"],"Ask before starting a new conversation":["Vor einer neuen Unterhaltung nachfragen","Demander avant de démarrer une nouvelle conversation","Preguntar antes de iniciar una nueva conversación","Perguntar antes de iniciar uma nova conversa","开始新对话前确认","新しい会話を始める前に確認","새 대화를 시작하기 전에 확인","السؤال قبل بدء محادثة جديدة","پیش از شروع گفتگوی جدید سؤال شود"],"Tokens · model dependent":["Tokens · modellabhängig","Jetons · selon le modèle","Tokens · depende del modelo","Tokens · depende do modelo","Token 数 · 取决于模型","トークン数 · モデルによる","토큰 · 모델에 따라 다름","رموز · حسب النموذج","توکن · وابسته به مدل"],"Response creativity":["Kreativität der Antwort","Créativité des réponses","Creatividad de la respuesta","Criatividade da resposta","回复创造性","回答の創造性","응답 창의성","إبداع الرد","خلاقیت پاسخ"],"RAM ·":["RAM ·","RAM ·","RAM ·","RAM ·","内存 ·","RAM ·","RAM ·","RAM ·","RAM ·"],"Used:":["Belegt:","Utilisé :","Usado:","Usado:","已用：","使用済み：","사용됨:","المستخدم:","مصرف‌شده:"],"· Free:":["· Frei:","· Libre :","· Libre:","· Livre:","· 可用：","· 空き：","· 여유:","· المتاح:","· آزاد:"],"cores":["Kerne","cœurs","núcleos","núcleos","核心","コア","코어","أنوية","هسته"],"Usage:":["Nutzung:","Utilisation :","Uso:","Uso:","使用量：","使用量：","사용량:","الاستخدام:","مصرف:"],"Storage ·":["Speicher ·","Stockage ·","Almacenamiento ·","Armazenamento ·","存储 ·","ストレージ ·","저장 공간 ·","التخزين ·","فضای ذخیره‌سازی ·"],"Agent Core and planners are present. Android tool registration and approval UI are not connected yet.":["Agent Core und Planer sind vorhanden. Die Android-Toolregistrierung und die Genehmigungsoberfläche sind noch nicht verbunden.","Le cœur Agent et les planificateurs sont présents. L’enregistrement des outils Android et l’interface d’approbation ne sont pas encore connectés.","El núcleo Agent y los planificadores están presentes. El registro de herramientas de Android y la interfaz de aprobación aún no están conectados.","O núcleo Agent e os planejadores estão presentes. O registro de ferramentas do Android e a interface de aprovação ainda não estão conectados.","Agent Core 和规划器已存在，但尚未连接 Android 工具注册和审批界面。","Agent Core とプランナーはありますが、Android ツール登録と承認 UI はまだ接続されていません。","Agent Core와 플래너는 있지만 Android 도구 등록 및 승인 UI는 아직 연결되지 않았습니다.","يتوفر Agent Core والمخططات، لكن تسجيل أدوات Android وواجهة الموافقة غير متصلين بعد.","هسته Agent و برنامه‌ریزها وجود دارند، اما ثبت ابزارهای اندروید و رابط تأیید هنوز متصل نشده‌اند."],"Local API key tools are available. A local API endpoint is not exposed in this build.":["Lokale API-Schlüsselwerkzeuge sind verfügbar. Ein lokaler API-Endpunkt wird in diesem Build nicht bereitgestellt.","Les outils de clé API locale sont disponibles. Aucun point de terminaison API local n’est exposé dans cette version.","Las herramientas de clave API local están disponibles. Esta versión no expone un endpoint de API local.","As ferramentas de chave de API local estão disponíveis. Esta versão não expõe um endpoint de API local.","本地 API 密钥工具可用，但此版本未开放本地 API 端点。","ローカル API キーツールは利用できます。このビルドではローカル API エンドポイントは公開されていません。","로컬 API 키 도구를 사용할 수 있습니다. 이 빌드에서는 로컬 API 엔드포인트가 노출되지 않습니다.","تتوفر أدوات مفتاح API المحلي. لا تعرض هذه النسخة نقطة نهاية API محلية.","ابزارهای کلید API محلی در دسترس‌اند. در این نسخه نقطه پایانی API محلی ارائه نشده است."],"MCP client/server connections and tool discovery are not implemented in this build yet.":["MCP-Client-/Serververbindungen und Tool-Erkennung sind in diesem Build noch nicht implementiert.","Les connexions client/serveur MCP et la découverte d’outils ne sont pas encore implémentées dans cette version.","Las conexiones cliente/servidor MCP y el descubrimiento de herramientas aún no están implementados en esta versión.","As conexões cliente/servidor MCP e a descoberta de ferramentas ainda não foram implementadas nesta versão.","此版本尚未实现 MCP 客户端/服务器连接和工具发现。","このビルドでは MCP クライアント/サーバー接続とツール検出はまだ実装されていません。","이 빌드에는 MCP 클라이언트/서버 연결 및 도구 검색이 아직 구현되지 않았습니다.","لم يتم تنفيذ اتصالات عميل/خادم MCP واكتشاف الأدوات في هذا الإصدار بعد.","اتصال‌های کارخواه/کارساز MCP و کشف ابزارها هنوز در این نسخه پیاده‌سازی نشده‌اند."],"Checking permission…":["Berechtigung wird geprüft…","Vérification de l’autorisation…","Comprobando permiso…","Verificando permissão…","正在检查权限…","権限を確認中…","권한 확인 중…","جارٍ التحقق من الإذن…","در حال بررسی مجوز…"],"Required for downloads and remote connections · managed by Android":["Für Downloads und Remoteverbindungen erforderlich · wird von Android verwaltet","Nécessaire pour les téléchargements et les connexions distantes · géré par Android","Necesario para descargas y conexiones remotas · gestionado por Android","Necessário para downloads e conexões remotas · gerenciado pelo Android","下载和远程连接所需 · 由 Android 管理","ダウンロードとリモート接続に必要 · Android が管理","다운로드 및 원격 연결에 필요 · Android에서 관리","مطلوب للتنزيلات والاتصالات البعيدة · تتم إدارته بواسطة Android","برای دانلود و اتصال‌های راه دور لازم است · توسط اندروید مدیریت می‌شود"],"Files are selected through Android’s secure file picker, so Root AI does not need broad storage access. Camera and notification permissions are not requested because this version does not currently use them. Battery and background activity are managed separately by Android, not as app permissions.":["Dateien werden über die sichere Android-Dateiauswahl gewählt, daher benötigt Root AI keinen umfassenden Speicherzugriff. Kamera- und Benachrichtigungsberechtigungen werden nicht angefordert, da diese Version sie nicht verwendet. Akku- und Hintergrundaktivitäten werden separat von Android verwaltet.","Les fichiers sont sélectionnés via le sélecteur sécurisé d’Android ; Root AI n’a donc pas besoin d’un accès étendu au stockage. Les autorisations de caméra et de notifications ne sont pas demandées, car cette version ne les utilise pas. La batterie et l’activité en arrière-plan sont gérées séparément par Android.","Los archivos se seleccionan mediante el selector seguro de Android, por lo que Root AI no necesita acceso amplio al almacenamiento. No se solicitan permisos de cámara ni notificaciones porque esta versión no los utiliza. Android gestiona por separado la batería y la actividad en segundo plano.","Os arquivos são selecionados pelo seletor seguro do Android, então o Root AI não precisa de acesso amplo ao armazenamento. As permissões de câmera e notificações não são solicitadas porque esta versão não as utiliza. A bateria e a atividade em segundo plano são gerenciadas separadamente pelo Android.","文件通过 Android 安全文件选择器选取，因此 Root AI 不需要广泛的存储权限。此版本目前不使用相机和通知，因此不会请求相关权限。电池和后台活动由 Android 单独管理。","ファイルは Android の安全なファイル選択機能で選ぶため、Root AI に広範なストレージ権限は不要です。このバージョンではカメラと通知を使用しないため、それらの権限は要求しません。バッテリーとバックグラウンド動作は Android が別途管理します。","파일은 Android의 보안 파일 선택기를 통해 선택되므로 Root AI에는 광범위한 저장소 권한이 필요하지 않습니다. 이 버전에서는 카메라와 알림을 사용하지 않아 해당 권한을 요청하지 않습니다. 배터리 및 백그라운드 활동은 Android에서 별도로 관리합니다.","يتم اختيار الملفات عبر منتقي الملفات الآمن في Android، لذلك لا يحتاج Root AI إلى وصول واسع للتخزين. لا يتم طلب أذونات الكاميرا والإشعارات لأن هذا الإصدار لا يستخدمها حاليًا. تتم إدارة البطارية والنشاط في الخلفية بشكل منفصل بواسطة Android.","فایل‌ها از طریق انتخاب‌گر امن فایل اندروید انتخاب می‌شوند؛ بنابراین Root AI به دسترسی گستردهٔ حافظه نیاز ندارد. چون این نسخه از دوربین و اعلان‌ها استفاده نمی‌کند، مجوز آن‌ها درخواست نمی‌شود. باتری و فعالیت پس‌زمینه جداگانه توسط اندروید مدیریت می‌شوند."],"Local-first AI assistant":["KI-Assistent mit lokalem Vorrang","Assistant IA privilégiant le local","Asistente de IA con prioridad local","Assistente de IA com prioridade local","本地优先 AI 助手","ローカル優先 AI アシスタント","로컬 우선 AI 비서","مساعد ذكاء اصطناعي محلي أولاً","دستیار هوش مصنوعی با اولویت پردازش محلی"],"Version":["Version","Version","Versión","Versão","版本","バージョン","버전","الإصدار","نسخه"],"Current application version":["Aktuelle Anwendungsversion","Version actuelle de l’application","Versión actual de la aplicación","Versão atual do aplicativo","当前应用版本","現在のアプリバージョン","현재 앱 버전","إصدار التطبيق الحالي","نسخهٔ فعلی برنامه"],"Local inference runtime":["Lokale Inferenz-Laufzeit","Moteur d’inférence local","Entorno de inferencia local","Runtime de inferência local","本地推理运行时","ローカル推論ランタイム","로컬 추론 런타임","بيئة الاستدلال المحلية","محیط اجرای استنتاج محلی"],"Application creator":["Anwendungsersteller","Créateur de l’application","Creador de la aplicación","Criador do aplicativo","应用创建者","アプリ開発者","앱 제작자","منشئ التطبيق","سازندهٔ برنامه"],"Review application events, warnings and errors.":["Anwendungsereignisse, Warnungen und Fehler anzeigen.","Consultez les événements, avertissements et erreurs de l’application.","Revisa los eventos, avisos y errores de la aplicación.","Revise eventos, avisos e erros do aplicativo.","查看应用事件、警告和错误。","アプリのイベント、警告、エラーを確認します。","앱 이벤트, 경고 및 오류를 확인하세요.","راجع أحداث التطبيق والتحذيرات والأخطاء.","رویدادها، هشدارها و خطاهای برنامه را بررسی کنید."],"Open full log":["Vollständiges Protokoll öffnen","Ouvrir le journal complet","Abrir registro completo","Abrir log completo","打开完整日志","完全なログを開く","전체 로그 열기","فتح السجل الكامل","باز کردن گزارش کامل"],"Close Root AI.":["Root AI schließen.","Fermer Root AI.","Cerrar Root AI.","Fechar o Root AI.","关闭 Root AI。","Root AI を終了します。","Root AI를 종료합니다.","إغلاق Root AI.","بستن Root AI."],"Exit application":["Anwendung beenden","Quitter l’application","Salir de la aplicación","Sair do aplicativo","退出应用","アプリを終了","앱 종료","الخروج من التطبيق","خروج از برنامه"],"No unapplied changes":["Keine nicht übernommenen Änderungen","Aucune modification non appliquée","No hay cambios sin aplicar","Não há alterações pendentes","没有未应用的更改","未適用の変更はありません","적용되지 않은 변경 사항 없음","لا توجد تغييرات غير مطبقة","تغییر اعمال‌نشده‌ای وجود ندارد"],"Think":["Denken","Réflexion","Pensar","Pensar","思考","思考","생각","تفكير","تفکر"],"Tools":["Werkzeuge","Outils","Herramientas","Ferramentas","工具","ツール","도구","الأدوات","ابزارها"],"Recent":["Zuletzt","Récents","Recientes","Recentes","最近","最近","최근","الأخيرة","اخیر"],"Image attached":["Bild angehängt","Image jointe","Imagen adjunta","Imagem anexada","已附加图片","画像を添付しました","이미지 첨부됨","تم إرفاق الصورة","تصویر پیوست شد"],"LOCAL LIBRARY":["LOKALE BIBLIOTHEK","BIBLIOTHÈQUE LOCALE","BIBLIOTECA LOCAL","BIBLIOTECA LOCAL","本地库","ローカルライブラリ","로컬 라이브러리","المكتبة المحلية","کتابخانه محلی"],"HUGGING FACE":["HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE","HUGGING FACE"],"Tap Import Models to add a GGUF file.":["Tippen Sie auf „Modelle importieren“, um eine GGUF-Datei hinzuzufügen.","Appuyez sur Importer des modèles pour ajouter un fichier GGUF.","Pulsa Importar modelos para añadir un archivo GGUF.","Toque em Importar modelos para adicionar um arquivo GGUF.","点按“导入模型”以添加 GGUF 文件。","「モデルをインポート」をタップして GGUF ファイルを追加します。","GGUF 파일을 추가하려면 모델 가져오기를 누르세요.","اضغط على استيراد النماذج لإضافة ملف GGUF.","برای افزودن فایل GGUF روی وارد کردن مدل‌ها بزنید."],"Find GGUF models that match your needs and device.":["Finden Sie GGUF-Modelle, die zu Ihren Anforderungen und Ihrem Gerät passen.","Trouvez des modèles GGUF adaptés à vos besoins et à votre appareil.","Encuentra modelos GGUF que se adapten a tus necesidades y dispositivo.","Encontre modelos GGUF adequados às suas necessidades e ao seu dispositivo.","查找符合需求和设备条件的 GGUF 模型。","用途とデバイスに合った GGUF モデルを検索します。","필요와 기기에 맞는 GGUF 모델을 찾으세요.","اعثر على نماذج GGUF تناسب احتياجاتك وجهازك.","مدل‌های GGUF متناسب با نیاز و دستگاه خود پیدا کنید."],"Choose one or more capabilities, then find recommended models.":["Wählen Sie eine oder mehrere Funktionen und suchen Sie dann nach empfohlenen Modellen.","Choisissez une ou plusieurs capacités, puis recherchez des modèles recommandés.","Elige una o varias capacidades y busca modelos recomendados.","Escolha um ou mais recursos e encontre modelos recomendados.","选择一项或多项能力，然后查找推荐模型。","機能を1つ以上選択して、おすすめモデルを検索します。","하나 이상의 기능을 선택한 다음 추천 모델을 찾으세요.","اختر قدرة واحدة أو أكثر ثم ابحث عن النماذج الموصى بها.","یک یا چند قابلیت را انتخاب کنید و سپس مدل‌های پیشنهادی را بیابید."],"No downloaded models yet.":["Noch keine Modelle heruntergeladen.","Aucun modèle téléchargé pour le moment.","Todavía no hay modelos descargados.","Ainda não há modelos baixados.","尚未下载模型。","ダウンロード済みモデルはありません。","다운로드한 모델이 아직 없습니다.","لا توجد نماذج تم تنزيلها بعد.","هنوز مدلی دانلود نشده است."],"0 entries":["0 Einträge","0 entrée","0 entradas","0 entradas","0 条","0 件","항목 0개","0 إدخال","۰ مورد"],"Copy selection":["Auswahl kopieren","Copier la sélection","Copiar selección","Copiar seleção","复制所选内容","選択項目をコピー","선택 항목 복사","نسخ التحديد","کپی موارد انتخاب‌شده"],"Copy all log":["Gesamtes Protokoll kopieren","Copier tout le journal","Copiar todo el registro","Copiar todo o log","复制全部日志","ログをすべてコピー","로그 전체 복사","نسخ السجل بالكامل","کپی کل گزارش"],"Security check unavailable. Please restart Root AI.":["Sicherheitsprüfung nicht verfügbar. Bitte starten Sie Root AI neu.","Vérification de sécurité indisponible. Veuillez redémarrer Root AI.","La comprobación de seguridad no está disponible. Reinicia Root AI.","Verificação de segurança indisponível. Reinicie o Root AI.","安全检查不可用。请重新启动 Root AI。","セキュリティチェックを利用できません。Root AI を再起動してください。","보안 확인을 사용할 수 없습니다. Root AI를 다시 시작하세요.","فحص الأمان غير متاح. يُرجى إعادة تشغيل Root AI.","بررسی امنیتی در دسترس نیست. لطفاً Root AI را دوباره اجرا کنید."]};
for (const [source, translations] of Object.entries(localeExtraRows)) {
  codesLoop: for (let i=0;i<9;i++) { const code=['de','fr','es','pt','zh','ja','ko','ar','fa'][i]; if(localeDict[code]) localeDict[code][source]=translations[i]; }
}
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
function applyLocale(lang){
 const dict=localeDict[lang]||{};
 document.documentElement.lang=lang;
 document.documentElement.dir=['fa','ar'].includes(lang)?'rtl':'ltr';
 document.body.dir=document.documentElement.dir;
 const translateText=value=>{
  if(!value)return value;
  const trimmed=value.trim();
  if(dict[trimmed])return value.replace(trimmed,dict[trimmed]);
  const prefixes=Object.keys(dict).filter(k=>k.length>3&&trimmed.startsWith(k+':'));
  if(prefixes.length){const key=prefixes.sort((a,b)=>b.length-a.length)[0];return value.replace(key,dict[key]);}
  return value;
 };
 const translateNode=node=>{
  if(node.nodeType===Node.TEXT_NODE){const next=translateText(node.nodeValue);if(next!==node.nodeValue)node.nodeValue=next;return;}
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  for(const attr of ['placeholder','aria-label','title','alt']){
   const value=node.getAttribute(attr);if(value){const next=translateText(value);if(next!==value)node.setAttribute(attr,next);}
  }
 };
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 let node;while(node=walker.nextNode())translateNode(node);
 document.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(translateNode);
 const langSelect=document.getElementById('setting-language');if(langSelect)langSelect.value=lang;
 document.documentElement.classList.toggle('rtl-layout',document.documentElement.dir==='rtl');
 if(!window.__rootAiLocaleObserver){
  window.__rootAiLocaleObserver=new MutationObserver(records=>{
   for(const record of records){
    if(record.type==='characterData')translateNode(record.target);
    else record.addedNodes.forEach(n=>{if(n.nodeType===Node.TEXT_NODE)translateNode(n);else if(n.nodeType===Node.ELEMENT_NODE){translateNode(n);const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);let t;while(t=w.nextNode())translateNode(t);n.querySelectorAll?.('[placeholder],[aria-label],[title],[alt]').forEach(translateNode);}});
    if(record.type==='attributes')translateNode(record.target);
   }
  });
  window.__rootAiLocaleObserver.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','aria-label','title','alt']});
 }
}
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
