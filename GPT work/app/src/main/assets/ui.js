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
// Dashboard swipe pager and snapshot readout
const dp=[...document.querySelectorAll('[data-dash-page]')];let di=0,dx0=0,dy0=0;function dshow(i){di=(i+dp.length)%dp.length;dp.forEach((p,n)=>p.classList.toggle('active',n===di));document.querySelectorAll('.dash-dot').forEach((dot,n)=>{dot.classList.toggle('active',n===di);dot.setAttribute('aria-current',n===di?'page':'false')});let l=document.getElementById('dash-page-label');if(l)l.textContent=['About','Hint','Dashboard'][di]}document.querySelectorAll('.dash-dot').forEach((dot,n)=>dot.addEventListener('click',()=>dshow(n)));const dc=document.getElementById('dashboard-pages');dc?.addEventListener('touchstart',e=>{dx0=e.touches[0].clientX;dy0=e.touches[0].clientY},{passive:true});dc?.addEventListener('touchend',e=>{let x=e.changedTouches[0].clientX-dx0,y=e.changedTouches[0].clientY-dy0;if(Math.abs(x)>55&&Math.abs(x)>Math.abs(y))dshow(x>0?di-1:di+1)},{passive:true});dshow(0);let dashboardInitialOpen=false;document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard')dshow(2)});function dbfmt(v){if(!Number.isFinite(v)||v<0)return'—';let u=['B','KB','MB','GB'],n=v,i=0;while(n>=1024&&i<3){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}function dashboardRefresh(){try{if(!window.RootAI?.getSnapshot)return;let s=JSON.parse(window.RootAI.getSnapshot());document.getElementById('dash-ram').textContent=dbfmt(s.availableRam);document.getElementById('dash-ram-sub').textContent='of '+dbfmt(s.totalRam)+' total';document.getElementById('dash-cpu').textContent=(s.cpuCores||'—')+' cores';document.getElementById('dash-cpu-sub').textContent='CPU utilization unavailable';document.getElementById('dash-gpu').textContent=s.gpuAvailable?'Available':'Not detected';document.getElementById('dash-gpu-sub').textContent=s.backend||'Backend unavailable';document.getElementById('dash-temp').textContent='Unavailable';document.getElementById('dash-net').textContent='Traffic data unavailable';let g=s.availableRam/1024/1024/1024;document.getElementById('dash-model-advice').textContent=g>=8?'Comfortable memory for several compact/medium quantized models; keep RAM headroom.':g>=4?'Prefer compact quantized models and shorter context; avoid heavy background apps.':'Very limited free memory. Prefer a small quantized model and short context.';document.getElementById('dash-status').textContent=s.activeModel?'Loaded model: '+s.activeModel:'No local model loaded'}catch(e){console.warn('Dashboard data',e)}}dashboardRefresh();document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='dashboard')dashboardRefresh()});document.addEventListener('rootai:deviceupdate',dashboardRefresh);

 // Chat UI: conversation archive, streaming responses, and native controls
 const chatMsgs=document.getElementById('chat-messages'), chatInput=document.getElementById('chat-input');
 const chatStatus=document.getElementById('chat-status'), chatDrawer=document.getElementById('chat-history-drawer');
 const chatHistoryList=document.getElementById('chat-history-list'), chatAttach=document.getElementById('chat-attachment');
 let chatConversations=[],chatCurrent=null,chatPendingImage=null,chatStreaming=null;
 try{chatConversations=JSON.parse(localStorage.getItem('rootai-chat-history')||'[]')}catch(_){chatConversations=[]}
 function persistChats(){if(!settingValues.savechats){try{localStorage.removeItem('rootai-chat-history')}catch(_){}return}try{localStorage.setItem('rootai-chat-history',JSON.stringify(chatConversations))}catch(_){chatStatus.textContent='Conversation storage unavailable'}}
 function newConversation(resetNative=true){if(settingValues.confirm&&chatCurrent?.messages?.length&&!confirm('Start a new conversation?'))return;chatCurrent={id:Date.now().toString(),title:'New conversation',messages:[]};chatConversations.unshift(chatCurrent);persistChats();renderChat();if(resetNative&&window.RootAI?.resetConversation)window.RootAI.resetConversation();chatInput?.focus()}
 function renderChat(){if(!chatMsgs)return;chatMsgs.innerHTML='';if(!chatCurrent){chatCurrent=chatConversations[0]||null}if(chatCurrent){chatCurrent.messages.forEach(m=>{const b=document.createElement('div');b.className='chat-bubble '+m.role;b.textContent=m.content;chatMsgs.appendChild(b)})}chatMsgs.scrollTop=chatMsgs.scrollHeight;renderChatHistory()}
 function renderChatHistory(){if(!chatHistoryList)return;chatHistoryList.innerHTML='';chatConversations.forEach(c=>{const b=document.createElement('button');b.className='chat-history-item'+(c.id===chatCurrent?.id?' active':'');b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatDrawer.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};chatHistoryList.appendChild(b)})}
 function addChatMessage(role,content){if(!chatCurrent)newConversation(false);chatCurrent.messages.push({role,content});if(chatCurrent.messages.length===1&&role==='user')chatCurrent.title=content.slice(0,36)||'Conversation';persistChats();renderChat()}
 function setChatBusy(v){document.getElementById('chat-send').disabled=v;document.getElementById('chat-input').disabled=v;chatStatus.textContent=v?'Generating…':''}
 document.getElementById('chat-send')?.addEventListener('click',sendChat);
 const chatOptions=document.getElementById('chat-options-panel');let chatOptionState={mic:false,think:false,memory:false,tools:false};try{chatOptionState={...chatOptionState,...JSON.parse(localStorage.getItem('rootai-chat-options')||'{}')}}catch(_){}function updateChatOption(id,on){const b=document.getElementById(id);if(b){b.setAttribute('aria-checked',String(!!on));b.classList.toggle('on',!!on)}}function saveChatOptions(){try{localStorage.setItem('rootai-chat-options',JSON.stringify(chatOptionState))}catch(_){}Object.entries({mic:'chat-option-mic',think:'chat-option-think',memory:'chat-option-memory',tools:'chat-option-tools'}).forEach(([k,id])=>updateChatOption(id,chatOptionState[k]));document.getElementById('chat-voice').disabled=!chatOptionState.mic;document.getElementById('chat-voice').title=chatOptionState.mic?'Voice input enabled':'Enable Microphone in chat options'}function renderChatRecent(){const list=document.getElementById('chat-recent-list');if(!list)return;list.innerHTML='';const cutoff=Date.now()-14*24*60*60*1000;const recent=chatConversations.filter(c=>{const t=Number(c.id);return Number.isFinite(t)&&t>=cutoff}).slice(0,60);if(!recent.length){list.innerHTML='<div class="chat-recent-empty">No conversations from the last 14 days.</div>';return}recent.forEach(c=>{const b=document.createElement('button');b.className='chat-recent-item';b.textContent=c.title||'Conversation';b.onclick=()=>{chatCurrent=c;chatOptions.hidden=true;renderChat();if(window.RootAI?.resetConversation)window.RootAI.resetConversation();chatStatus.textContent='Archived chat selected. Local model context restoration is not yet supported.'};list.appendChild(b)})}saveChatOptions();document.getElementById('chat-log-shortcut')?.addEventListener('click',()=>{chatOptions.hidden=!chatOptions.hidden;if(!chatOptions.hidden)renderChatRecent()});document.getElementById('chat-option-mic')?.addEventListener('click',()=>{if(!chatOptionState.mic){if(window.RootAI?.hasMicrophonePermission?.()){chatOptionState.mic=true;saveChatOptions()}else if(window.RootAI?.requestMicrophonePermission)window.RootAI.requestMicrophonePermission();else chatStatus.textContent='Microphone permission is only available in the Android app'}else{chatOptionState.mic=false;saveChatOptions();chatStatus.textContent='Microphone use disabled inside Root AI'}});['think','memory','tools'].forEach(k=>document.getElementById('chat-option-'+k)?.addEventListener('click',()=>{chatOptionState[k]=!chatOptionState[k];saveChatOptions()}));
 chatInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&settingValues.enter){e.preventDefault();sendChat()}});
function buildRecentMemorySummary(){const cutoff=Date.now()-3*24*60*60*1000;const past=chatConversations.filter(c=>Number(c.id)>=cutoff&&c.id!==chatCurrent?.id).flatMap(c=>c.messages||[]).slice(-80);return past.map(m=>(m.role==='user'?'User: ':'Assistant: ')+m.content).join('\\n').slice(-6000)} function sendChat(){const text=chatInput?.value.trim()||'';if(!text&&!chatPendingImage)return;if(chatStreaming)return;if(!chatCurrent)newConversation(false);if(chatPendingImage&&!text){addChatMessage('user','[Image]');}else addChatMessage('user',text+(chatPendingImage?'\n[Image attached]':''));chatInput.value='';chatStreaming={role:'assistant',content:''};const b=document.createElement('div');b.className='chat-bubble assistant';b.textContent='';b.dataset.stream='true';chatMsgs.appendChild(b);chatMsgs.scrollTop=chatMsgs.scrollHeight;setChatBusy(true);if(chatPendingImage&&window.RootAI?.sendMessageWithMedia){try{const snap=JSON.parse(window.RootAI.getSnapshot());if(snap?.settings?.chatMode==='remote'){finishChatError('Image chat is currently available only with a loaded local multimodal model.');return}}catch(_){}window.RootAI.sendMessageWithMedia(text);chatPendingImage=null;chatAttach.hidden=true;}else if(window.RootAI?.sendMessage){const history=chatCurrent.messages.filter(m=>m.role==='user'||m.role==='assistant').slice(0,-1);window.RootAI.sendMessage(JSON.stringify({text:text,messages:history,think:chatOptionState.think,tools:chatOptionState.tools,memory:chatOptionState.memory,memorySummary:chatOptionState.memory?buildRecentMemorySummary():''}))}else{finishChatError('Native chat bridge is unavailable.')}
 }
 function finishChatError(msg){setChatBusy(false);const pending=chatMsgs?.querySelector('[data-stream=true]');if(pending)pending.remove();chatStreaming=null;const b=document.createElement('div');b.className='chat-bubble error';b.textContent=msg;chatMsgs.appendChild(b);chatMsgs.scrollTop=chatMsgs.scrollHeight}
 document.getElementById('chat-new')?.addEventListener('click',()=>newConversation());
 document.getElementById('chat-add-conversation')?.addEventListener('click',()=>newConversation());
 document.getElementById('chat-open-conversations')?.addEventListener('click',()=>{renderChatHistory();chatDrawer.hidden=false});
 document.getElementById('chat-history-close')?.addEventListener('click',()=>chatDrawer.hidden=true);
 document.getElementById('chat-image')?.addEventListener('click',()=>{if(window.RootAI?.pickChatImage)window.RootAI.pickChatImage();else chatStatus.textContent='Image attachment requires the Android app'});
 document.getElementById('chat-clear-image')?.addEventListener('click',()=>{chatPendingImage=null;chatAttach.hidden=true;window.RootAI?.clearChatImage?.()});
 document.getElementById('chat-voice')?.addEventListener('click',()=>{if(!chatOptionState.mic){chatStatus.textContent='Enable Microphone in chat options first';return}if(window.RootAI?.startVoiceInput)window.RootAI.startVoiceInput();else chatStatus.textContent='Voice input requires the Android app'});
 window.RootApp={onNativeEvent(name,data){if(name==='token'){if(!chatStreaming)chatStreaming={role:'assistant',content:''};chatStreaming.content+=data.token||'';if(settingValues.stream){const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}}else if(name==='messageComplete'){if(chatStreaming){chatCurrent?.messages.push({role:'assistant',content:chatStreaming.content});persistChats();const bubble=chatMsgs?.querySelector('[data-stream=true]');if(bubble){bubble.removeAttribute('data-stream');bubble.textContent=chatStreaming.content;chatMsgs.scrollTop=chatMsgs.scrollHeight}}chatStreaming=null;setChatBusy(false)}else if(name==='messageStart'){setChatBusy(true)}else if(name==='error'){finishChatError(data.message||'An error occurred')}else if(name==='chatMediaSelected'){chatPendingImage=data.name||'Image';chatAttach.hidden=false;document.getElementById('chat-attachment-name').textContent=chatPendingImage;chatStatus.textContent='Image ready to send'}else if(name==='speechResult'){chatInput.value=(chatInput.value+' '+(data.text||'')).trim();chatInput.focus()}else if(name==='microphonePermission'){chatStatus.textContent=data.granted?'Microphone permission granted':'Microphone permission denied';if(data.granted&& !chatOptionState.mic){chatOptionState.mic=true;saveChatOptions()}else if(!data.granted){chatOptionState.mic=false;saveChatOptions()}}else if(name==='conversationReset'){chatStatus.textContent='Conversation context reset'}else if(['snapshot','modelImported','modelLoaded','modelUnloaded'].includes(name)){renderModels(data?.snapshot||data);document.dispatchEvent(new CustomEvent('rootai:deviceupdate'));if(modelStatus)modelStatus.textContent=name==='modelImported'?'Model imported':name==='modelLoaded'?'Model loaded':name==='modelUnloaded'?'Model unloaded':''}else if(name==='logsCleared'){renderLog()}else if(name==='modelStatus'){if(modelStatus)modelStatus.textContent=data?.status==='loading'?'Loading '+(data.name||'model')+'…':''}} ,back(){if(chatDrawer&&!chatDrawer.hidden){chatDrawer.hidden=true;return}window.RootAiUI?.show('dashboard')}};
 if(!chatCurrent&&chatConversations.length)chatCurrent=chatConversations[0];renderChat();


 // Models library view with per-model configuration.
 const modelList=document.getElementById('models-list'),modelSearch=document.getElementById('models-search'),modelStatus=document.getElementById('models-status');
 function modelSize(n){if(!Number.isFinite(n)||n<0)return '—';let u=['B','KB','MB','GB','TB'],i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return n.toFixed(i?1:0)+' '+u[i]}
 function renderModels(data){if(!modelList)return;let snap=data;try{if(!snap&&window.RootAI?.getSnapshot)snap=JSON.parse(window.RootAI.getSnapshot())}catch(_){snap=null}const rows=snap?.models||[],active=snap?.activeModel||'',settings=snap?.modelSettings||{};const activeName=document.getElementById('models-active-name'),activeMode=document.getElementById('models-active-mode');if(activeName)activeName.textContent=active||'No model loaded';if(activeMode)activeMode.textContent=active?(snap.activeComputeMode||'Loaded')+' · '+(snap.activeGpuLayers>0?snap.activeGpuLayers+' GPU layers':snap.activeComputeMode==='GPU'?'Full GPU':'CPU'):'Ready to load a GGUF model';const unload=document.getElementById('models-unload');if(unload)unload.hidden=!active;const q=(modelSearch?.value||'').trim().toLowerCase();modelList.innerHTML='';const filtered=rows.filter(r=>r.name.toLowerCase().includes(q));if(!filtered.length){modelList.innerHTML='<div class="models-empty">'+(rows.length?'No models match your search.':'No models imported yet.<br>Tap Import Models to add a GGUF file.')+'</div>';return}filtered.forEach(r=>{const m=r.metadata||{},cfg=settings[r.name]||{},card=document.createElement('article');card.className='model-card'+(r.active?' loaded':'');const info=document.createElement('div'),nm=document.createElement('div'),sz=document.createElement('div');nm.className='model-card-name';nm.textContent=r.name;sz.className='model-card-size';sz.textContent=modelSize(r.size);info.append(nm,sz);card.append(info);const tags=document.createElement('div');tags.className='model-tags';[m.architecture,m.quantization,m.contextLength?('Context '+Number(m.contextLength).toLocaleString()):null,m.version?('GGUF '+m.version):null,m.blockCount?('Layers '+m.blockCount):null].filter(Boolean).forEach(v=>{const t=document.createElement('span');t.className='model-tag';t.textContent=String(v);tags.append(t)});if(tags.childElementCount)card.append(tags);
 const details=document.createElement('details');details.className='model-card-details';const summary=document.createElement('summary');summary.textContent='Model information & settings';details.append(summary);const form=document.createElement('div');form.className='model-config';
 function field(label,key,value,opts){const l=document.createElement('label');l.textContent=label;const input=document.createElement('input');input.type='number';input.min=opts.min;input.max=opts.max;input.step=opts.step;input.value=value??opts.def;input.dataset.setting=key;l.append(input);form.append(l)}
 field('Context size','contextSize',cfg.contextSize,{min:512,max:32768,step:512,def:8192});field('Temperature','temperature',cfg.temperature,{min:0,max:2,step:0.05,def:0.3});field('Top K','topK',cfg.topK,{min:0,max:200,step:1,def:40});field('Top P','topP',cfg.topP,{min:0.01,max:1,step:0.01,def:0.95});field('Repeat penalty','repeatPenalty',cfg.repeatPenalty,{min:1,max:2,step:0.01,def:1.05});field('Seed (-1 random)','seed',cfg.seed,{min:-1,max:2147483647,step:1,def:-1});field('Max output tokens','maxTokens',cfg.maxTokens,{min:16,max:8192,step:16,def:512});const promptLabel=document.createElement('label');promptLabel.textContent='System prompt';const prompt=document.createElement('textarea');prompt.dataset.setting='systemPrompt';prompt.value=cfg.systemPrompt||'';prompt.placeholder='Optional instructions for this model';promptLabel.append(prompt);form.append(promptLabel);
 const save=document.createElement('button');save.className='model-save';save.textContent='Save settings';save.onclick=()=>{const v={};form.querySelectorAll('[data-setting]').forEach(x=>v[x.dataset.setting]=x.tagName==='TEXTAREA'?x.value:Number(x.value));if(window.RootAI?.saveModelSettings){v.contextSize=Math.max(512,Math.min(32768,Math.round(Number(v.contextSize)/512)*512));v.temperature=Math.max(0,Math.min(2,Number(v.temperature)));v.topK=Math.max(0,Math.min(200,Math.round(Number(v.topK))));v.topP=Math.max(0.01,Math.min(1,Number(v.topP)));v.repeatPenalty=Math.max(1,Math.min(2,Number(v.repeatPenalty)));v.maxTokens=Math.max(16,Math.min(8192,Math.round(Number(v.maxTokens))));v.seed=Math.max(-1,Math.min(2147483647,Math.round(Number(v.seed))));window.RootAI.saveModelSettings(r.name,JSON.stringify(v));modelStatus.textContent='Settings saved for '+r.name}else modelStatus.textContent='Native bridge unavailable'};form.append(save);details.append(form);card.append(details);
 const actions=document.createElement('div');actions.className='model-card-actions';const load=document.createElement('button');load.className='primary';load.textContent=r.active?'Loaded':'Load';load.disabled=!!r.active;load.onclick=()=>{if(window.RootAI?.loadModel){modelStatus.textContent='Loading '+r.name+'…';window.RootAI.loadModel(r.name)}else modelStatus.textContent='Native bridge unavailable'};const del=document.createElement('button');del.className='danger';del.textContent='×';del.title='Delete model';del.onclick=()=>{if(confirm('Delete this model file? This cannot be undone.'))window.RootAI?.deleteModel(r.name)};actions.append(load,del);card.append(actions);modelList.append(card)})}
 document.getElementById('models-import')?.addEventListener('click',()=>window.RootAI?.pickModel());document.getElementById('models-refresh')?.addEventListener('click',()=>renderModels());modelSearch?.addEventListener('input',()=>renderModels());document.getElementById('models-unload')?.addEventListener('click',()=>window.RootAI?.unloadModel());document.addEventListener('rootai:screenchange',e=>{if(e.detail?.screen==='model')renderModels()});renderModels();
 // Grow chat input to five lines, then scroll inside.
 const chatScreen=document.getElementById('screen-chat');
 function resizeChatInput(){if(!chatInput)return;chatInput.style.height='auto';const lh=parseFloat(getComputedStyle(chatInput).lineHeight)||18;const cap=lh*5+10;chatInput.style.height=Math.min(chatInput.scrollHeight,cap)+'px';chatInput.classList.toggle('chat-input-scroll',chatInput.scrollHeight>cap+1)}
 chatInput?.addEventListener('input',resizeChatInput);resizeChatInput();
 // Adjust the chat panel based on the keyboard-visible viewport.
 function syncChatViewport(){if(!chatScreen||!window.visualViewport)return;const vv=window.visualViewport;const kb=Math.max(0,window.innerHeight-vv.height-vv.offsetTop);chatScreen.style.setProperty('--keyboard-chat-bottom',kb+'px');chatScreen.classList.toggle('keyboard-open',kb>100)}
 if(window.visualViewport){window.visualViewport.addEventListener('resize',syncChatViewport);window.visualViewport.addEventListener('scroll',syncChatViewport)}window.addEventListener('resize',syncChatViewport);syncChatViewport();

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

// Settings screen: populate controls and persist preferences locally.
const settingDefaults={language:'en',awake:false,startup:'dashboard',stream:true,enter:true,savechats:true,confirm:false,motion:false,context:4096,temperature:0.7,opacity:0.23};
function settingLoad(){let v={};try{v=JSON.parse(localStorage.getItem('rootai-settings')||'{}')}catch(_){}return {...settingDefaults,...v}}
let settingValues=settingLoad();
function settingSave(){try{localStorage.setItem('rootai-settings',JSON.stringify(settingValues))}catch(_){}try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,glassOpacity:settingValues.opacity,reduceMotion:settingValues.motion}))}catch(_){}try{window.RootAI?.setKeepScreenAwake?.(!!settingValues.awake)}catch(_){}const st=document.getElementById('settings-status');if(st)st.textContent='Preferences saved';}
function settingInit(){const keys={language:'setting-language',startup:'setting-startup',context:'setting-context',temperature:'setting-temperature',opacity:'setting-opacity'};Object.entries(keys).forEach(([k,id])=>{const el=document.getElementById(id);if(el){el.value=settingValues[k];el.addEventListener('change',()=>{settingValues[k]=k==='context'?Math.max(512,Math.min(32768,Math.round(Number(el.value)/512)*512)):k==='temperature'?Math.max(0,Math.min(2,Number(el.value))):k==='opacity'?Math.max(0.08,Math.min(0.5,Number(el.value))):el.value;el.value=settingValues[k];settingSave();if(k==='opacity')document.documentElement.style.setProperty('--glass-opacity',settingValues.opacity)})}});
const toggles={awake:'setting-awake',stream:'setting-stream',enter:'setting-enter',savechats:'setting-savechats',confirm:'setting-confirm',motion:'setting-motion'};Object.entries(toggles).forEach(([k,id])=>{const el=document.getElementById(id);if(el){el.setAttribute('aria-checked',String(!!settingValues[k]));el.addEventListener('click',()=>{settingValues[k]=!settingValues[k];el.setAttribute('aria-checked',String(settingValues[k]));settingSave();if(k==='motion')document.documentElement.classList.toggle('reduce-motion',settingValues[k]);if(k==='awake')window.RootAI?.setKeepScreenAwake?.(settingValues[k])})}});
document.getElementById('setting-clear-chats')?.addEventListener('click',()=>{if(confirm('Delete all saved conversations?')){localStorage.removeItem('rootai-chat-history');chatConversations=[];chatCurrent=null;chatStreaming=null;if(chatMsgs)chatMsgs.innerHTML='';if(chatHistoryList)chatHistoryList.innerHTML='';if(window.RootAI?.resetConversation)try{window.RootAI.resetConversation()}catch(_){}renderChat();settingSave();const st=document.getElementById('settings-status');if(st)st.textContent='Conversation history cleared'}});document.getElementById('setting-reset')?.addEventListener('click',()=>{if(confirm('Reset all app preferences to defaults?')){settingValues={...settingDefaults};settingSave();location.reload()}});
if(!settingValues.savechats){chatConversations=[];chatCurrent=null;try{localStorage.removeItem('rootai-chat-history')}catch(_){}renderChat()}if(settingValues.opacity!==undefined)document.documentElement.style.setProperty('--glass-opacity',settingValues.opacity);if(settingValues.motion)document.documentElement.classList.add('reduce-motion');window.RootAI?.setKeepScreenAwake?.(!!settingValues.awake);const start=settingValues.startup;if(names.has(start)&&start!=='dashboard')show(start);}
settingInit();
// Persist initial defaults so the native inference configuration uses the same values as the UI.
try{window.RootAI?.saveSettings?.(JSON.stringify({contextSize:settingValues.context,temperature:settingValues.temperature,keepScreenAwake:settingValues.awake,streamResponses:settingValues.stream,enterToSend:settingValues.enter,saveConversations:settingValues.savechats,confirmNewChat:settingValues.confirm,startupPage:settingValues.startup,language:settingValues.language,glassOpacity:settingValues.opacity,reduceMotion:settingValues.motion}))}catch(_){}
})();