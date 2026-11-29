
(function(){
"use strict";
const PAGES=["dashboard","chat","model","server","api","settings","logs"];
const storage=(()=>{try{return window.localStorage;}catch(_){return null;}})();
const TITLES={dashboard:"Dashboard",chat:"Chat",model:"Models",server:"Server",api:"API",settings:"Settings",logs:"Log"};
const state={page:"dashboard",settingsFocus:"",snapshot:{models:[],logs:[],settings:{}},settings:{},profiles:[],activeServerId:"",messages:[],sessions:[],currentSessionId:"",showSessions:false,awaitingReset:false,generating:false,selectedModel:"",loadingModel:"",modelSettings:{},logs:[],logFilter:"ALL",apiKey:"",dashboardSlide:0,attachmentOpen:false,pendingChatImage:null,chatDrawerOpen:false};
const $=id=>document.getElementById(id);
const panel=$("panel"),scroll=$("scrollArea");
const fallback={
 getSnapshot:()=>JSON.stringify({models:[],logs:[],settings:{},engineState:"Preview only",backend:"Not connected",availableRam:0,totalRam:0,cpuCores:8,serverProfiles:[],activeServerId:""}),
 pickModel:()=>toast("انتخاب مدل فقط در نسخه اندروید فعال است"),
 pickChatImage:()=>toast("انتخاب تصویر فقط در نسخه اندروید فعال است"),clearChatImage:()=>{},sendMessageWithMedia:()=>toast("ارسال تصویر فقط در نسخه اندروید فعال است"),startVoiceInput:()=>toast("ورودی صوتی فقط در نسخه اندروید فعال است"),hasMicrophonePermission:()=>false,requestMicrophonePermission:()=>toast("دسترسی میکروفون فقط در نسخه اندروید فعال است"),
 loadModel:()=>toast("موتور اندروید در پیش‌نمایش مرورگر در دسترس نیست"),
 unloadModel:()=>{},deleteModel:()=>{},pickProjector:()=>toast("انتخاب Projector فقط در نسخه اندروید فعال است"),probeMultimodal:()=>toast("بررسی قابلیت چندرسانه‌ای به موتور اندروید نیاز دارد"),resetConversation:()=>window.RootApp?.onNativeEvent("conversationReset",{}),sendMessage:()=>toast("گفت‌وگو به Bridge اندروید نیاز دارد"),
 saveSettings:()=>{},refreshBackendInfo:()=>toast("بررسی backend فقط در نسخه اندروید انجام می‌شود"),saveModelSettings:()=>{},saveServerProfiles:()=>{},testServer:()=>toast("آزمون سرور در نسخه اندروید انجام می‌شود"),
 generateApiKey:()=>("preview-"+Math.random().toString(36).slice(2)),copyText:t=>navigator.clipboard?.writeText(t),getLogs:()=> "[]",clearLogs:()=>{}
};
const native=window.RootAI||fallback;
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function bytes(n){if(!n)return "—";const u=["B","KB","MB","GB"];let i=0,v=n;while(v>=1024&&i<u.length-1){v/=1024;i++;}return v.toFixed(i?1:0)+" "+u[i];}
function toast(message){const t=$("toast");t.textContent=message;t.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),2600);}
function loadLocal(){
 try{state.settings=Object.assign({},JSON.parse(storage?.getItem("rootai.settings")||"{}"),state.snapshot.settings||{});}catch(_){state.settings=state.snapshot.settings||{};}
 try{const storedProfiles=JSON.parse(storage?.getItem("rootai.profiles")||"[]");state.profiles=storedProfiles.length?storedProfiles:(state.snapshot.serverProfiles||[]);}catch(_){state.profiles=state.snapshot.serverProfiles||[];}
 try{state.messages=JSON.parse(storage?.getItem("rootai.messages")||"[]");}catch(_){state.messages=[];}
 try{state.sessions=JSON.parse(storage?.getItem("rootai.sessions")||"[]");}catch(_){state.sessions=[];}
 state.currentSessionId=storage?.getItem("rootai.currentSessionId")||"";
 const current=state.sessions.find(x=>x.id===state.currentSessionId);if(current&&Array.isArray(current.messages))state.messages=current.messages;
 try{state.modelSettings=Object.assign({},JSON.parse(storage?.getItem("rootai.modelSettings")||"{}"),state.snapshot.modelSettings||{});}catch(_){state.modelSettings=state.snapshot.modelSettings||{};}
 state.apiKey=state.snapshot.generatedApiKey||state.apiKey||"";
 state.logs=state.snapshot.logs||[];
 state.activeServerId=state.snapshot.activeServerId||storage?.getItem("rootai.activeServerId")||"";
}
function saveSettings(){
 storage?.setItem("rootai.settings",JSON.stringify(state.settings));
 native.saveSettings(JSON.stringify(state.settings));
}
function saveProfiles(){
 storage?.setItem("rootai.profiles",JSON.stringify(state.profiles));
 storage?.setItem("rootai.activeServerId",state.activeServerId);
 native.saveServerProfiles(JSON.stringify(state.profiles),state.activeServerId);
}
function refreshSnapshot(){
 try{state.snapshot=JSON.parse(native.getSnapshot()||"{}");}catch(_){state.snapshot={models:[],logs:[],settings:{}};}
 loadLocal();
}
function navigate(page){
 if(!PAGES.includes(page))return;
 state.page=page;
 history.pushState({page},"","#"+page);
 render();
 if(page==="settings"&&state.settingsFocus==="compute"){const target=scroll.querySelector(".compute-settings-section");if(target)target.scrollIntoView({block:"start",behavior:"smooth"});state.settingsFocus="";}
}
// Keep the navigation layer last in the stage so it paints above the glass panel.
const navLayer=$("navHotspots");
if(navLayer&&navLayer.parentElement)navLayer.parentElement.appendChild(navLayer);
function fit(){
 const vv=window.visualViewport;
 const w=Math.max(1,vv?.width||window.innerWidth||360);
 const h=Math.max(1,vv?.height||window.innerHeight||772);
 const scale=Math.min(w/360,h/772);
 const stage=$("stage");
 stage.style.position="fixed";
 stage.style.width="360px";
 stage.style.height="772px";
 stage.style.transformOrigin="top left";
 stage.style.left=((w-360*scale)/2)+"px";
 stage.style.top=((vv?.offsetTop||0)+(h-772*scale)/2)+"px";
 stage.style.transform="scale("+scale+")";
}
function drawNavigation(){
 $("navHotspots").replaceChildren();
 if(state.page!=="logs"){
  const icons={
   chat:'<svg viewBox="0 0 32 32"><path d="M7 10h18v12H7zM12 7h8v3h-8zM11 15h2m6 0h2M12 19h8"/></svg>',
   model:'<svg viewBox="0 0 32 32"><path d="m16 4 11 6v12l-11 6-11-6V10zM5 10l11 6 11-6M16 16v12"/></svg>',
   server:'<svg viewBox="0 0 32 32"><rect x="7" y="5" width="18" height="22" rx="3"/><path d="M11 11h10m-10 5h10m-10 5h6"/></svg>',
   api:'<svg viewBox="0 0 32 32"><path d="M16 3 19 6l4-1 1 4 4 2-2 4 2 4-4 2-1 4-4-1-3 3-3-3-4 1-1-4-4-2 2-4-2-4 4-2 1-4 4 1z"/><path d="M11 16h10m-8-4h6m-6 8h6"/></svg>',
   settings:'<svg viewBox="0 0 32 32"><path d="M13 3h6l1 4 3 2 4-1 3 5-3 3v4l3 3-3 5-4-1-3 2-1 4h-6l-1-4-3-2-4 1-3-5 3-3v-4l-3-3 3-5 4 1 3-2z"/><circle cx="16" cy="17" r="5"/></svg>'
  };
  const links=["chat","model","server","api","settings"];
  links.forEach((page,i)=>{
   if(state.page!=="dashboard"&&state.page===page)return;
   addHit(276,446+i*55,70,35,page,"Open "+page);
   const b=$("navHotspots").lastElementChild;
   b.className="nav-hit nav-pill";b.innerHTML=icons[page];
  });
  if(state.page!=="dashboard"){
   addHit(274,137,70,36,"dashboard","Open dashboard");
   const b=$("navHotspots").lastElementChild;
   b.className="nav-hit dashboard-shortcut";
   b.innerHTML='<svg viewBox="0 0 32 32"><path d="M4 15 16 5 28 15M8 13v14h16V13M13 27v-9h6v9"/></svg>';
  }
 }
}function addHit(x,y,w,h,page,label){
 const b=document.createElement("button");b.className="nav-hit";b.style.cssText="position:absolute;z-index:1001;display:grid;visibility:visible;opacity:1;pointer-events:auto;left:"+x+"px;top:"+y+"px;width:"+w+"px;height:"+h+"px;border:1.5px solid rgba(205,235,255,.9);border-radius:22px;padding:4px;background:linear-gradient(110deg,rgba(135,182,236,.62),rgba(76,124,180,.48));box-shadow:inset 0 1px 7px rgba(255,255,255,.3),0 0 15px rgba(0,160,255,.55)";b.setAttribute("aria-label",label);b.addEventListener("click",()=>navigate(page));$("navHotspots").appendChild(b);
}
function chatModelLabel(){const active=state.snapshot.activeModel||"";if((state.settings.chatMode||"local")==="remote"){const profile=state.profiles.find(x=>x.id===state.activeServerId);return profile?.model||profile?.name||active||"No model loaded";}return active||"No model loaded";}
function panelMode(page){
 panel.className=(page==="logs"?"logs":page==="chat"?"chat":page==="model"?"model":page==="api"?"api":"")+" page-"+page;
 if(["dashboard","settings","server","api"].includes(page))panel.classList.add("no-header");
 $("panelTitle").textContent=page==="model"?"Import Models":(TITLES[page]||page);
 $("headerActions").innerHTML="";
 $("composer").hidden=page!=="chat";$("conversationBar").hidden=page!=="chat";
 if(page==="model"){
  $("headerActions").innerHTML='<button class="btn small" data-action="pickModel" aria-label="Import model">＋</button>';
 }
 if(page==="chat"){$("panelTitle").textContent=chatModelLabel();$("headerActions").innerHTML='<button class="btn small secondary" data-action="newChat" aria-label="New chat" title="New chat">＋</button>';renderChatAttachmentSheet();renderChatControlDrawer();}
}
function card(title,body,extra=""){return '<section class="card '+extra+'">'+(title?'<div class="card-title">'+title+'</div>':"")+body+'</section>';}
function switchRow(label,key,disabled=false,description=""){
 const on=state.settings[key]===undefined?key==="gpuFallbackToCpu":!!state.settings[key];
 return '<div class="row"><div><div>'+esc(label)+'</div>'+(description?'<div class="muted">'+esc(description)+'</div>':"")+'</div><label class="switch"><input type="checkbox" data-setting="'+esc(key)+'" '+(on?"checked":"")+(disabled?" disabled":"")+'><span></span></label></div>';
}
function renderDashboard(){
 const s=state.snapshot,available=s.availableRam||0,total=s.totalRam||0,used=total?Math.max(0,total-available):0;
 const pct=total?Math.round(used/total*100):0;
 const active=s.activeModel||"بدون مدل فعال";
 const compute=s.activeComputeMode||(s.activeModel?"نامشخص":"مدلی بارگذاری نشده");
 const modelActive=(s.models||[]).find(m=>m.active);
 const version=s.appVersion||s.versionName||"در دسترس نیست";
 const about='<div class="dash-intro"><div class="dash-brand">ROOT <span>AI</span></div><p>دستیار هوش مصنوعی با تمرکز بر اجرای مدل‌ها و پردازش محلی روی دستگاه شما.</p></div>'+
  card("درباره نرم‌افزار",'<p>Root Ai بستری برای مدیریت مدل‌های هوش مصنوعی، گفت‌وگو با مدل بارگذاری‌شده و اتصال به سرویس‌های سازگار است.</p><p class="muted">قابلیت‌های قابل استفاده به مدل انتخاب‌شده، سخت‌افزار دستگاه و اجزای فعال برنامه بستگی دارند.</p>')+
  card("اطلاعات برنامه",'<div class="kv"><span>نام نرم‌افزار</span><b>Root Ai</b></div><div class="kv"><span>نسخه</span><b>'+esc(version)+'</b></div><div class="kv"><span>سازنده</span><b>Root Ai</b></div><div class="kv"><span>موتور هوش مصنوعی</span><b>llama.cpp</b></div>')+
  '<div class="dash-footnote">برای مشاهده راهنمای استفاده، صفحه بعد را باز کنید.</div>';
 const hints=card("افزودن مدل",'<ol class="dash-steps"><li>وارد صفحه <b>Models</b> شوید.</li><li>گزینه Import را بزنید و فایل مدل با فرمت <b>GGUF</b> را انتخاب کنید.</li><li>پس از اضافه‌شدن مدل، دکمه Load را بزنید تا بارگذاری شود.</li></ol>')+
  card("شروع گفت‌وگو",'<ol class="dash-steps"><li>پس از بارگذاری موفق مدل، وارد صفحه <b>Chat</b> شوید.</li><li>پیام خود را در کادر پایین صفحه بنویسید و ارسال کنید.</li><li>برای تغییر رفتار مدل، تنظیمات همان مدل را در صفحه Models بررسی کنید.</li></ol>')+
  card("نکته‌ها",'<ul class="dash-steps"><li>فضای RAM آزاد و اندازه مدل روی سرعت و امکان بارگذاری اثر دارند.</li><li>تا زمانی که مدل بارگذاری نشده باشد، گفت‌وگوی محلی در دسترس نیست.</li><li>برای اتصال به سرویس بیرونی، تنظیمات صفحه Server را بررسی کنید.</li></ul>');
 const dashboard=card("وضعیت حافظه",'<div class="grid2"><div class="metric"><span class="muted">RAM آزاد</span><strong>'+bytes(available)+'</strong></div><div class="metric"><span class="muted">RAM مصرف‌شده</span><strong>'+(total?bytes(used):"—")+'</strong></div><div class="metric"><span class="muted">RAM کل</span><strong>'+bytes(total)+'</strong></div><div class="metric"><span class="muted">درصد مصرف</span><strong>'+(total?pct+"%":"—")+'</strong></div></div>')+
  card("مدل بارگذاری‌شده",'<div class="kv"><span>مدل فعال</span><b>'+esc(active)+'</b></div><div class="kv"><span>وضعیت</span><b>'+(modelActive?"Loaded":"بارگذاری نشده")+'</b></div><button class="btn secondary" data-go="model">مدیریت مدل‌ها</button>')+
  card("حالت پردازش مدل",'<div class="kv"><span>مدل فعال</span><b>'+esc(active)+'</b></div><div class="kv"><span>پردازش واقعی</span><b>'+esc(String(compute).toUpperCase())+'</b></div><div class="kv"><span>GPU layers target</span><b>'+(s.activeGpuLayers===-1?"همه":(s.activeGpuLayers||0))+"</b></div><div class=\"kv\"><span>GPU backend</span><b>"+esc(s.backend||"نامشخص")+"</b></div><button class=\"btn secondary\" data-action=\"openComputeSettings\">تنظیمات پردازش</button>')+
  card("وضعیت موتور",'<div class="kv"><span>Engine</span><b>'+esc(s.engineState||"نامشخص")+'</b></div><div class="kv"><span>Backend</span><b>'+esc(s.backend||"نامشخص")+'</b></div><div class="kv"><span>هسته‌های CPU</span><b>'+esc(s.cpuCores||"—")+'</b></div>')+
  '<div class="row"><button class="btn secondary" data-go="chat">رفتن به Chat</button><button class="btn secondary" data-go="server">تنظیم Server</button></div>';
 const pages=[{name:"About",body:about},{name:"HINT",body:hints},{name:"Dashboard",body:dashboard}];
 return '<div class="dash-track" id="dashTrack" style="--dash-index:'+state.dashboardSlide+'">'+pages.map((p,i)=>'<section class="dash-page" aria-label="'+p.name+'"><div class="dash-page-title">'+p.name+'</div>'+p.body+'</section>').join("")+'</div><div class="dash-pagination" aria-label="Dashboard pages">'+pages.map((p,i)=>'<span class="dash-dot '+(i===state.dashboardSlide?"active":"")+'"></span>').join("")+'</div>';
}
function modelConfig(name){
 return Object.assign({
  temperature:.3,topP:.95,topK:40,minP:.05,typicalP:1,
  repeatPenalty:1.05,repeatLastN:64,presencePenalty:0,frequencyPenalty:0,penalizeNewline:false,
  dynatempRange:0,dynatempExponent:1,mirostat:0,mirostatTau:5,mirostatEta:.1,
  xtcProbability:0,xtcThreshold:.1,topNSigma:0,
  dryMultiplier:0,dryBase:1.75,dryAllowedLength:2,dryPenaltyLastN: -1,
  contextSize:8192,batchSize:512,ubatchSize:128,threads:4,threadsBatch:4,
  maxTokens:Number(state.settings.maxTokens||512),seed:-1,systemPrompt:"",
  computeMode:"cpu",gpuLayers:0,splitMode:"layer",mainGpu:0,tensorSplit:"",
  flashAttention:false,cacheTypeK:"f16",cacheTypeV:"f16",mmap:true,mlock:false,
  numa:"distribute",defragThreshold:.1,
  ropeScaling:"none",ropeFrequencyBase:0,ropeFrequencyScale:1,
  yarnOriginalContext:0,yarnExtFactor:1,yarnAttentionFactor:1,yarnBetaFast:32,yarnBetaSlow:1,
  ignoreEos:false,stopSequences:"",grammar:"",jsonSchema:"",chatTemplate:"",
  logitBias:"",cpuAffinity:""
 },state.modelSettings[name]||{});
}
function rangeField(label,key,value,min,max,step){
 return '<div class="field"><label>'+label+': <b data-range-value="'+key+'">'+esc(value)+'</b></label><input type="range" data-model-field="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value)+'"></div>';
}
function numberField(label,key,value,min,max,step="1"){
 return '<div class="field"><label>'+label+'</label><input type="number" data-model-field="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value)+'"></div>';
}
function selectField(label,key,value,options){
 return '<div class="field"><label>'+label+'</label><select data-model-field="'+key+'">'+options.map(o=>'<option value="'+esc(o[0])+'" '+(String(value)===String(o[0])?"selected":"")+(o[2]?" disabled":"")+'>'+esc(o[1])+'</option>').join("")+'</select></div>';
}
function checkField(label,key,value,description=""){
 return '<div class="row model-setting-check"><div><div>'+label+'</div>'+(description?'<div class="muted">'+description+'</div>':"")+'</div><label class="switch"><input type="checkbox" data-model-field="'+key+'" '+(value?"checked":"")+'><span></span></label></div>';
}
function textField(label,key,value,placeholder=""){
 return '<div class="field"><label>'+label+'</label><textarea data-model-field="'+key+'" placeholder="'+esc(placeholder)+'">'+esc(value||"")+'</textarea></div>';
}
function renderModel(){
 const models=state.snapshot.models||[];
 let html='<div class="model-import-hint">برای افزودن مدل، علامت + را بزنید و فایل GGUF را از حافظه انتخاب کنید.</div>';
 if(!models.length){
  html+=card("Imported model",'<div class="model-empty"><span class="model-empty-icon">＋</span><b>هنوز مدلی اضافه نشده است</b><span class="muted">مدل واردشده در این قسمت نمایش داده می‌شود.</span></div>',"model-glass-card");
 }else{
  models.forEach(m=>{
   const cfg=modelConfig(m.name),meta=m.metadata||{},active=!!m.active,loading=state.loadingModel===m.name,selected=state.selectedModel===m.name;
   html+=card("Imported model",'<div class="model-name-row"><div class="model-file-icon">GGUF</div><div class="model-name-wrap"><b class="model-file-name">'+esc(m.name)+'</b><span class="model-file-size">'+bytes(m.size)+'</span></div><span class="badge '+(loading?"warn":active?"ok":"")+'">'+(loading?"Loading…":active?"Loaded":"Imported")+'</span></div>'+
    '<div class="model-actions"><button class="btn model-action-primary" '+(loading?"disabled":"")+' data-action="'+(active?"unload":"load")+'" data-name="'+esc(m.name)+'">'+(loading?"Loading…":active?"Unload":"Load")+'</button><button class="btn secondary model-action-settings" '+(loading?"disabled":"")+' data-action="modelSettings" data-name="'+esc(m.name)+'">Settings</button></div>',"model-glass-card model-primary-card");
   if(selected){
    const core=
     rangeField("Temperature","temperature",cfg.temperature,0,2,.01)+
     numberField("Top-K","topK",cfg.topK,0,1000)+
     rangeField("Top-P","topP",cfg.topP,0,1,.01)+
     rangeField("Min-P","minP",cfg.minP,0,1,.005)+
     rangeField("Typical-P","typicalP",cfg.typicalP,0,1,.01)+
     numberField("Max output tokens (n_predict)","maxTokens",cfg.maxTokens, -1,131072)+
     numberField("Random seed (-1 = random)","seed",cfg.seed,-1,2147483647)+
     textField("System prompt","systemPrompt",cfg.systemPrompt,"دستور سیستمی مدل...");
    const penalties=
     rangeField("Repeat penalty","repeatPenalty",cfg.repeatPenalty,0.5,2,.01)+
     numberField("Repeat last-N","repeatLastN",cfg.repeatLastN,-1,131072)+
     numberField("Presence penalty","presencePenalty",cfg.presencePenalty,-2,2,.01)+
     numberField("Frequency penalty","frequencyPenalty",cfg.frequencyPenalty,-2,2,.01)+
     checkField("Penalize newline","penalizeNewline",cfg.penalizeNewline)+
     rangeField("Dynamic temperature range","dynatempRange",cfg.dynatempRange,0,2,.01)+
     numberField("Dynamic temperature exponent","dynatempExponent",cfg.dynatempExponent,.1,5,.1);
    const samplers=
     selectField("Mirostat mode","mirostat",cfg.mirostat,[["0","Disabled"],["1","Mirostat v1"],["2","Mirostat v2"]])+
     numberField("Mirostat tau","mirostatTau",cfg.mirostatTau,0,20,.1)+
     numberField("Mirostat eta","mirostatEta",cfg.mirostatEta,0,1,.01)+
     rangeField("XTC probability","xtcProbability",cfg.xtcProbability,0,1,.01)+
     rangeField("XTC threshold","xtcThreshold",cfg.xtcThreshold,0,1,.01)+
     numberField("Top-N sigma","topNSigma",cfg.topNSigma,0,10,.1)+
     numberField("DRY multiplier","dryMultiplier",cfg.dryMultiplier,0,10,.1)+
     numberField("DRY base","dryBase",cfg.dryBase,1,5,.05)+
     numberField("DRY allowed length","dryAllowedLength",cfg.dryAllowedLength,1,32)+
     numberField("DRY penalty last-N (-1 = context)","dryPenaltyLastN",cfg.dryPenaltyLastN,-1,131072);
    const context=
     numberField("Context length (n_ctx)","contextSize",cfg.contextSize,512,131072)+
     numberField("Batch size (n_batch)","batchSize",cfg.batchSize,1,8192)+
     numberField("Micro-batch size (n_ubatch)","ubatchSize",cfg.ubatchSize,1,4096)+
     numberField("CPU threads","threads",cfg.threads,1,256)+
     numberField("Batch CPU threads","threadsBatch",cfg.threadsBatch,1,256)+
     textField("CPU affinity mask","cpuAffinity",cfg.cpuAffinity,"مثلاً 0-3 یا ماسک هگزادسیمال")+
     selectField("NUMA strategy","numa",cfg.numa,[["distribute","Distribute"],["isolate","Isolate"],["numactl","Use numactl"],["disabled","Disabled"]])+
     checkField("Flash Attention","flashAttention",cfg.flashAttention)+
     selectField("K cache type","cacheTypeK",cfg.cacheTypeK,[["f16","F16"],["f32","F32"],["q8_0","Q8_0"],["q4_0","Q4_0"]])+
     selectField("V cache type","cacheTypeV",cfg.cacheTypeV,[["f16","F16"],["f32","F32"],["q8_0","Q8_0"],["q4_0","Q4_0"]])+
     checkField("Memory-map model file (mmap)","mmap",cfg.mmap)+
     checkField("Lock model pages in RAM (mlock)","mlock",cfg.mlock)+
     numberField("Context defragmentation threshold","defragThreshold",cfg.defragThreshold,-1,1,.05);
    const gpu=
     '<div class="kv"><span>Global compute mode</span><b>'+esc(state.settings.computeMode||"auto")+"</b></div>"+
     '<div class="kv"><span>Detected backend</span><b>'+esc(state.snapshot.backend||"Not initialized")+"</b></div>"+
     '<div class="notice">تنظیمات CPU، GPU، تعداد لایه‌های قابل انتقال و fallback به‌صورت یکپارچه در صفحه Settings مدیریت می‌شوند.</div>"+
     '<button class="btn secondary" data-action="openComputeSettings">Open processing settings</button>';
    const rope=
     selectField("RoPE scaling type","ropeScaling",cfg.ropeScaling,[["none","None"],["linear","Linear"],["yarn","YaRN"]])+
     numberField("RoPE frequency base","ropeFrequencyBase",cfg.ropeFrequencyBase,0,1000000)+
     numberField("RoPE frequency scale","ropeFrequencyScale",cfg.ropeFrequencyScale,.001,100,.001)+
     numberField("YaRN original context","yarnOriginalContext",cfg.yarnOriginalContext,0,131072)+
     numberField("YaRN extension factor","yarnExtFactor",cfg.yarnExtFactor,0,32,.1)+
     numberField("YaRN attention factor","yarnAttentionFactor",cfg.yarnAttentionFactor,0,32,.1)+
     numberField("YaRN beta fast","yarnBetaFast",cfg.yarnBetaFast,0,128,.1)+
     numberField("YaRN beta slow","yarnBetaSlow",cfg.yarnBetaSlow,0,128,.1);
    const output=
     checkField("Ignore EOS token","ignoreEos",cfg.ignoreEos)+
     textField("Stop sequences (one per line)","stopSequences",cfg.stopSequences,"متن‌های توقف، هرکدام در یک خط")+
     textField("Grammar (GBNF)","grammar",cfg.grammar,"قواعد GBNF...")+
     textField("JSON schema","jsonSchema",cfg.jsonSchema,"ساختار JSON مورد انتظار...")+
     textField("Chat template override","chatTemplate",cfg.chatTemplate,"قالب گفت‌وگوی سفارشی...")+
     textField("Logit bias","logitBias",cfg.logitBias,"token_id=bias، هر مورد در یک خط");
    const metadata=
     '<div class="kv"><span>Architecture</span><b>'+esc(meta.architecture||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Quantization</span><b>'+esc(meta.quantization||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Model size label</span><b>'+esc(meta.sizeLabel||"Not provided")+'</b></div>'+
     '<div class="kv"><span>Trained context</span><b>'+esc(meta.contextLength||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Layers / blocks</span><b>'+esc(meta.blockCount||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Embedding size</span><b>'+esc(meta.embeddingSize||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Vocabulary</span><b>'+esc(meta.vocabSize||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Tensors</span><b>'+esc(meta.tensorCount||"Unknown")+'</b></div>'+
     '<div class="kv"><span>Metadata entries</span><b>'+esc(meta.metadataEntries||"Unknown")+'</b></div>'+
     '<div class="notice">این اطلاعات از فایل GGUF خوانده می‌شوند و تنظیم قابل‌تغییر نیستند.</div>';
    html+=card("Model Settings",'<div class="model-settings-subtitle">تنظیمات پیشرفته و پارامترهای رایج llama.cpp برای این مدل</div>'+
     '<div class="notice warn">تنظیمات پایه‌ای که در نسخه فعلی به پیکربندی موتور منتقل می‌شوند: Context، CPU threads، Temperature، Top-K، Top-P، Repeat penalty، Seed، Max tokens و System prompt. سایر گزینه‌ها فعلاً ذخیره می‌شوند تا در مرحله اتصال backend پشتیبانی شوند.</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">01 · Generation</div>'+core+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">02 · Repetition & Dynamic sampling</div>'+penalties+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">03 · Advanced samplers</div>'+samplers+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">04 · Context & CPU / Memory</div>'+context+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">05 · GPU & Model offload</div>'+gpu+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">06 · RoPE & YaRN</div>'+rope+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">07 · Output constraints</div>'+output+'</div>'+
     '<div class="model-setting-section"><div class="model-setting-heading">08 · GGUF metadata</div>'+metadata+'</div>'+
     '<button class="btn model-save-button" data-action="saveModelSettings" data-name="'+esc(m.name)+'">Save Settings</button>',"model-glass-card model-settings-card");
   }
  });
 }
 html+='<div class="model-import-footer">فرمت قابل ورود: <b>GGUF</b></div>';
 return html;
}
function renderServer(){
 const active=selectedProfile(state.activeServerId);
 const profiles=state.profiles.map(p=>{
  const isActive=p.id===state.activeServerId;
  return '<div class="server-profile-row"><div class="server-profile-top"><b>'+esc(p.name||"Unnamed server")+'</b><span class="badge '+(isActive?"ok":"")+'">'+(isActive?"Active":"Saved")+'</span></div><div class="server-profile-url">'+esc(p.url||"")+'</div><div class="server-profile-actions"><button class="btn" data-action="activateServer" data-id="'+esc(p.id)+'">Select</button><button class="btn secondary" data-action="testServer" data-id="'+esc(p.id)+'">Test</button><button class="btn secondary" data-action="editServer" data-id="'+esc(p.id)+'">Edit</button><button class="btn danger" data-action="deleteServer" data-id="'+esc(p.id)+'">Delete</button></div></div>';
 }).join("");
 const p=state.editingServer;
 let form="";
 if(p){
  form='<div class="server-section"><div class="server-section-heading">'+(state.profiles.some(x=>x.id===p.id)?"EDIT PROFILE":"NEW SERVER PROFILE")+'</div>'+
   '<div class="field"><label>Server name</label><input id="serverName" autocomplete="off" placeholder="My llama.cpp server" value="'+esc(p.name||"")+'"></div>'+
   '<div class="field"><label>Base URL</label><input id="serverUrl" inputmode="url" autocomplete="url" placeholder="http://192.168.1.10:8080" value="'+esc(p.url||"")+'"></div>'+
   '<div class="field"><label>Model ID</label><input id="serverModel" autocomplete="off" placeholder="model name returned by server" value="'+esc(p.model||"")+'"></div>'+
   '<div class="field"><label>API Key <span class="muted">(optional)</span></label><input id="serverKey" type="password" autocomplete="off" placeholder="Bearer token" value="'+esc(p.apiKey||"")+'"></div>'+
   '<div class="server-save-row"><button class="btn" data-action="saveServer">Save profile</button><button class="btn secondary" data-action="cancelServer">Cancel</button></div>'+
   '<div class="server-footnote">آدرس را بدون مسیر chat/completions وارد کن؛ برنامه مسیر API را خودش اضافه می‌کند.</div></div>';
 }
 return card("Server Connection",
  '<div class="server-section"><div class="server-mode"><div><b>OpenAI-compatible API</b><small>Remote server · /v1/chat/completions</small></div><span class="badge">Supported</span></div></div>'+
  '<div class="server-section"><div class="server-section-heading">ACTIVE CONNECTION</div>'+
   (active?'<div class="server-profile-top"><b>'+esc(active.name||"Unnamed server")+'</b><span class="badge ok">Selected</span></div><div class="server-profile-url">'+esc(active.url||"")+'</div><div class="server-readonly"><span>Model ID</span><b>'+esc(active.model||"Not specified")+'</b></div><div class="row wrap" style="margin-top:8px"><button class="btn secondary" data-action="testServer" data-id="'+esc(active.id)+'">Test connection</button><button class="btn secondary" data-action="editServer" data-id="'+esc(active.id)+'">Edit active</button></div>'
    :'<div class="empty">No active server selected. Add a profile to get started.</div>')+
  '</div>'+
  '<div class="server-section"><div class="server-section-heading">SERVER PROFILES</div><div class="row" style="justify-content:space-between;margin-bottom:7px"><span class="muted">'+state.profiles.length+' saved</span><button class="btn small" data-action="newServer">＋ Add server</button></div>'+
   (profiles||'<div class="server-footnote">Saved server profiles will appear here.</div>')+'</div>'+
  form+
  '<div class="server-section"><div class="server-section-heading">CONNECTION DETAILS</div>'+
   '<div class="server-readonly"><span>Chat endpoint</span><b>/v1/chat/completions</b></div><div class="server-readonly"><span>Model discovery</span><b>/v1/models</b></div><div class="server-readonly"><span>Authentication</span><b>Bearer API Key · optional</b></div>'+
   '<div class="server-footnote">فقط پروفایل انتخاب‌شده برای ارسال پیام‌های Chat استفاده می‌شود. تست اتصال، ابتدا /health و سپس /v1/models را بررسی می‌کند.</div></div>'+
  '<div class="server-section"><div class="server-section-heading">ADVANCED NETWORK SETTINGS</div>'+
   '<div class="server-readonly"><span>Connect timeout</span><b>15 seconds · fixed</b></div><div class="server-readonly"><span>Read timeout</span><b>120 seconds · fixed</b></div><div class="server-readonly"><span>Custom HTTP headers</span><b>Not implemented</b></div>'+
   '<div class="server-footnote">این مقادیر فعلاً در لایه اتصال برنامه ثابت هستند؛ امکان تغییرشان هنوز پیاده‌سازی نشده است.</div></div>',
  "server-glass-card");
}
function renderApi(){
 const apiOn=!!state.settings.apiKeyEnabled,mcpOn=!!state.settings.mcpEnabled,toolsOn=!!state.settings.toolsEnabled;
 const key=state.apiKey||"",addr=state.settings.mcpAddress||"",transport=state.settings.mcpTransport||"streamable-http",token=state.settings.mcpToken||"";
 const opt=(v,t)=>'<option value="'+v+'" '+(transport===v?"selected":"")+'>'+t+'</option>';
 return card("API & MCP",
 '<div class="api-section"><div class="api-section-heading">LOCAL REST API</div>'+
 '<div class="api-status-row"><b>API service<small>Local HTTP access for compatible clients</small></b><span class="badge warn">Not implemented</span></div>'+
 '<div class="row"><span>Enable API access</span><label class="switch"><input type="checkbox" data-setting="apiKeyEnabled" '+(apiOn?"checked":"")+'><span></span></label></div>'+
 '<div class="field"><label>API authentication key</label><input id="apiKeyDisplay" readonly type="password" value="'+esc(key)+'" placeholder="Generate an access key"></div>'+
 '<div class="api-action-grid"><button class="btn" data-action="generateKey">Generate key</button><button class="btn secondary" data-action="showKey">Show / Hide</button><button class="btn secondary" data-action="copyKey">Copy key</button></div>'+
 '<div class="api-detail"><span>Endpoint</span><b>Unavailable in this build</b></div><div class="api-detail"><span>Authentication</span><b>Bearer key · planned</b></div>'+
 '<div class="notice warn">کلید و وضعیت فعال‌سازی ذخیره می‌شوند؛ سرویس REST و endpoint هنوز پیاده‌سازی نشده‌اند. روشن‌کردن این گزینه به‌تنهایی دسترسی API ایجاد نمی‌کند.</div></div>'+
 '<div class="api-section"><div class="api-section-heading">MODEL CONTEXT PROTOCOL (MCP)</div>'+
 '<div class="api-status-row"><b>MCP client<small>Connect servers and discover tools</small></b><span class="badge warn">Not connected</span></div>'+
 '<div class="row"><span>Enable MCP</span><label class="switch"><input type="checkbox" data-setting="mcpEnabled" '+(mcpOn?"checked":"")+'><span></span></label></div>'+
 '<div class="field"><label>MCP server address</label><input data-setting-text="mcpAddress" inputmode="url" value="'+esc(addr)+'" placeholder="https://server.example.com/mcp"></div>'+
 '<div class="field"><label>Transport protocol</label><select data-setting-select="mcpTransport">'+opt("streamable-http","Streamable HTTP")+opt("sse","Server-Sent Events (SSE)")+opt("stdio","Local stdio · unavailable on Android")+'</select></div>'+
 '<div class="field"><label>Authentication token <span class="muted">(optional)</span></label><input data-setting-text="mcpToken" type="password" autocomplete="off" value="'+esc(token)+'" placeholder="Bearer token"></div>'+
 '<div class="api-detail"><span>Connection status</span><b>Not connected</b></div><div class="api-detail"><span>Tool discovery</span><b>Not implemented</b></div>'+
 '<div class="notice warn">آدرس، پروتکل و توکن فقط محلی ذخیره می‌شوند؛ اتصال MCP و دریافت ابزارها هنوز پیاده‌سازی نشده‌اند.</div></div>'+
 '<div class="api-section"><div class="api-section-heading">TOOL ACCESS & PERMISSIONS</div>'+
 '<div class="row"><span>Allow model tools</span><label class="switch"><input type="checkbox" data-setting="toolsEnabled" '+(toolsOn?"checked":"")+'><span></span></label></div>'+
 '<div class="api-detail"><span>Web & Research</span><b>Not connected</b></div><div class="api-detail"><span>Files & Documents</span><b>Not connected</b></div><div class="api-detail"><span>Media & Apps</span><b>Not connected</b></div><div class="api-detail"><span>Device & System</span><b>Not connected</b></div>'+
 '<div class="notice">این گزینه فقط ترجیح کاربر را ذخیره می‌کند. هیچ ابزار یا دسترسی دستگاهی تا زمان پیاده‌سازی و تأیید کاربر اجرا نمی‌شود.</div></div>'+
 '<div class="api-footer"><span class="muted">تنظیمات هنگام تغییر ذخیره می‌شوند.</span><button class="btn secondary" data-action="saveAllSettings">Save settings</button></div>',
 "api-glass-card");
}
function chatCapabilities(){
 const active=state.snapshot.activeModel||"",probe=state.snapshot.multimodalProbe||{};
 const verified=!!active&&state.snapshot.multimodalProbeModel===active&&state.snapshot.multimodalProbeProjector===(state.snapshot.projectorName||"")&&probe.compatible===true&&(state.settings.chatMode||"local")==="local";
 return {image:verified&&probe.vision===true,video:verified&&probe.video===true,file:verified&&probe.file===true,tools:state.settings.chatTools&&Array.isArray(state.snapshot.availableTools)?state.snapshot.availableTools:[]};
}
function renderChatAttachmentSheet(){
 const sheet=$("chatAttachmentSheet");if(!sheet)return;
 const composer=$("composer");if(composer)sheet.style.bottom=(composer.offsetHeight+14)+"px";
 const c=chatCapabilities(),items=[];
 if(c.image)items.push('<button class="sheet-option" data-action="pickChatImage"><span>▧</span><b>Image</b></button>');
 if(c.video)items.push('<button class="sheet-option" data-action="pickChatVideo"><span>▹</span><b>Video</b></button>');
 if(c.file)items.push('<button class="sheet-option" data-action="pickChatFile"><span>▤</span><b>File</b></button>');
 c.tools.forEach(t=>items.push('<div class="sheet-option"><span>⚙</span><b>'+esc(t.name||t.id||"Tool")+'</b></div>'));
 sheet.innerHTML='<div class="sheet-title">Available for this model</div>'+(items.length?'<div class="sheet-options">'+items.join("")+'</div>':'<div class="muted">برای این مدل هنوز قابلیت رسانه یا ابزار متصل و تأییدشده‌ای وجود ندارد.</div>');
 sheet.hidden=!state.attachmentOpen;
}
function renderChat(){
 const msgs=state.messages.map(m=>'<div class="chat-bubble '+(m.role==="user"?"user":"assistant")+'">'+esc(m.text||"")+'</div>').join("");
 return msgs||'<div class="empty">گفت‌وگو را شروع کنید.<br>برای حالت محلی ابتدا یک مدل بارگذاری کنید.</div>';
}
function recentMemoryContext(){
 const cutoff=Date.now()-30*24*60*60*1000,parts=[];
 state.sessions.filter(x=>(x.updatedAt||0)>=cutoff).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).forEach(session=>{const lines=(session.messages||[]).filter(m=>m.text).slice(-18).map(m=>(m.role==="user"?"User: ":"Assistant: ")+String(m.text).slice(0,420));if(lines.length)parts.push("Conversation: "+(session.title||"Untitled")+"\n"+lines.join("\n"));});
 return parts.join("\n\n").slice(0,6500);
}
function renderChatControlDrawer(){
 const drawer=$("chatControlDrawer");if(!drawer)return;const composer=$("composer");if(composer)drawer.style.bottom=(composer.offsetHeight+55)+"px";
 const micGranted=!!native.hasMicrophonePermission();if(micGranted&&state.settings.chatVoiceEnabled===undefined)state.settings.chatVoiceEnabled=true;const voice=micGranted&&state.settings.chatVoiceEnabled!==false,think=!!state.settings.chatThink,memory=!!state.settings.chatMemory,tools=!!state.settings.chatTools;
 const toggle=(label,key,on,note="")=>'<div class="drawer-toggle"><span>'+label+'</span><label class="switch"><input type="checkbox" data-chat-toggle="'+key+'" '+(on?"checked":"")+'><span></span></label></div>'+(note?'<div class="drawer-note">'+note+'</div>':"");
 const recent=state.sessions.slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 const rows=recent.map(x=>'<button class="recent-item" data-action="openSession" data-id="'+esc(x.id)+'">'+esc(x.title||"New conversation")+'</button>').join("");
 drawer.innerHTML='<div class="drawer-heading">CHAT OPTIONS</div>'+toggle("Voice","voice",voice,"Microphone permission on this device")+toggle("Think","think",think,"درخواست پاسخ دقیق‌تر؛ وابسته به توانایی مدل")+toggle("Memory","memory",memory,"استفاده از گفتگوهای ذخیره‌شده در ۳۰ روز گذشته")+toggle("Tools","tools",tools,"ابزارها تا زمان تعریف و اتصال در دسترس نیستند")+'<div class="recent-title">Recent</div>'+(rows||'<div class="drawer-note">No conversations from the last 30 days.</div>');
 drawer.classList.toggle("open",state.chatDrawerOpen);
}
function renderSettings(){
 const s=state.settings,probe=state.snapshot.multimodalProbe||{},projector=state.snapshot.projectorName||"",probeModel=state.snapshot.multimodalProbeModel||"",probeProjector=state.snapshot.multimodalProbeProjector||"",hasProbe=Object.keys(probe).length>0&&probeModel===(state.snapshot.activeModel||"")&&probeProjector===projector;
 const probeStatus=hasProbe?(probe.compatible?"Compatible":"Not compatible"):"Not checked";
 const capability=k=>hasProbe?(probe[k]?"Supported":"Not supported"):"Not tested";
 const field=(label,key,value,placeholder="",type="text")=>'<div class="field"><label>'+label+'</label><input type="'+type+'" data-setting-text="'+key+'" value="'+esc(value||"")+'" placeholder="'+placeholder+'"></div>';
 const select=(label,key,options,def)=>'<div class="field"><label>'+label+'</label><select data-setting-select="'+key+'">'+options.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join("")+'</select></div>';
 const number=(label,key,value,min,max,step=1)=>'<div class="field"><label>'+label+'</label><input type="number" data-setting-number="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(value??"")+'"></div>';
 const group=(title,body)=>card(title,body,"settings-section-card"+(title==="PROCESSING & COMPUTE"?" compute-settings-section":""));
 const sections=
 group("APPLICATION & LANGUAGE",
  select("Language preference","language",[["auto","Automatic"],["fa","فارسی"],["en","English"],["ar","العربية"],["zh","简体中文"],["ja","日本語"],["ru","Русский"],["fr","Français"],["es","Español"],["hi","हिन्दी"],["de","Deutsch"],["tr","Türkçe"],["ko","한국어"]],"auto")+
  select("Text direction","direction",[["auto","Automatic"],["rtl","Right to left (RTL)"],["ltr","Left to right (LTR)"]],"auto")+
  select("App launch behavior","launchBehavior",[["dashboard","Open Dashboard"],["chat","Open Chat"],["last","Restore last page"]],"dashboard")+
  switchRow("Save conversations","saveConversations",false,"Keep chat history locally on this device")+
  switchRow("Restore last conversation","restoreConversation",false,"Preference only; session restore behavior is not fully connected"));
 const interfaceSection=group("INTERFACE & DISPLAY",
  select("Appearance","appearance",[["system","Follow system"],["dark","Dark"],["light","Light"]],"dark")+
  select("UI density","uiDensity",[["comfortable","Comfortable"],["compact","Compact"],["spacious","Spacious"]],"comfortable")+
  select("Font size","fontScale",[["small","Small"],["normal","Normal"],["large","Large"],["xlarge","Extra large"]],"normal")+
  switchRow("Reduce animations","reduceAnimations",false,"Preference only")+
  switchRow("Show performance indicators","showPerformance",false,"RAM and engine status indicators")+
  switchRow("Keep screen awake during generation","keepScreenAwake",false,"Requires Android screen-state integration")+
  switchRow("Haptic feedback","haptics",false,"Requires native Android haptics integration"));
 const chatSection=group("CHAT & CONVERSATION",
  select("Default chat mode","chatMode",[["local","Local llama.cpp"],["remote","Remote server"]],"local")+
  number("Default maximum output tokens","maxTokens",s.maxTokens||512,16,8192)+
  select("Default response style","responseStyle",[["balanced","Balanced"],["concise","Concise"],["detailed","Detailed"],["technical","Technical"]],"balanced")+
  switchRow("Think mode by default","chatThink",false,"Adds a careful-response instruction; depends on model behavior")+
  switchRow("Use conversation memory","chatMemory",false,"Uses locally stored recent conversation context")+
  switchRow("Enable chat tools preference","chatTools",false,"Tools remain unavailable until a runtime is connected")+
  '<div class="field"><label>Always-on system context</label><textarea data-setting-text="alwaysOnContext" placeholder="Instructions added to new conversations...">'+esc(s.alwaysOnContext||"")+'</textarea></div>'+
  number("Recent memory window (days)","memoryWindowDays",30,1,365,1));
 const modelSection=group("MODEL & GENERATION DEFAULTS",
  number("Default context size (tokens)","defaultContextSize",s.defaultContextSize||8192,512,131072,512)+
  number("Default CPU threads","defaultThreads",s.defaultThreads||4,1,64)+
  number("Default output tokens","maxTokens",s.maxTokens||512,16,8192)+
  select("Model load behavior","modelLoadBehavior",[["manual","Load manually"],["last","Restore last loaded model"]],"manual")+
  switchRow("Unload previous model before loading another","unloadPreviousModel",false,"Preference only; engine lifecycle policy is not connected")+
  '<div class="notice">پارامترهای اختصاصی هر مدل مانند Temperature، Samplers، RoPE و GPU layers در صفحه Models و تنظیمات همان مدل قرار دارند.</div>');
 const computeSection=group("PROCESSING & COMPUTE",
  select("Execution mode","computeMode",[["auto","Automatic · GPU when available"],["cpu","CPU only"],["gpu","GPU only"],["hybrid","CPU + GPU"]],"auto")+
  select("GPU backend","gpuBackend",[["auto","Automatic"],["vulkan","Vulkan"]],"auto")+
  number("GPU layers to offload","gpuLayers",s.gpuLayers??20,1,999)+
  number("CPU threads","cpuThreads",s.cpuThreads||s.defaultThreads||4,1,16)+
  switchRow("Fallback to CPU when GPU is unavailable","gpuFallbackToCpu",false,"Applies to Automatic and CPU + GPU modes; GPU-only remains strict")+
  '<div class="kv"><span>Detected backend</span><b>'+esc(state.snapshot.backend||"Not initialized")+'</b></div>'+
  '<div class="kv"><span>GPU availability</span><b>'+(state.snapshot.engineState==="NotInitialized"?"Not checked":((state.snapshot.gpuAvailable)?"Available":"Not detected"))+'</b></div>'+
  '<div class="kv"><span>Memory architecture</span><b>Shared system RAM</b></div>'+
  '<div class="notice">Automatic selects Vulkan when a compatible backend is detected; otherwise it uses CPU. GPU-only requires a working Vulkan device. CPU + GPU offloads the selected number of model layers; the remaining work stays on CPU. Changes take effect the next time you load a model.</div>'+
  '<div class="row wrap"><button class="btn secondary" data-action="refreshComputeStatus">Refresh hardware status</button></div>');
 const deviceSection=group("DEVICE & RESOURCE MANAGEMENT",
  switchRow("Automatic resource protection","resourceProtection",false,"Runtime resource governor is not connected")+
  switchRow("RAM usage warning","ramWarning",false,"Preference only; runtime warning is not connected")+
  number("RAM warning threshold (%)","ramWarningPercent",85,50,99)+
  switchRow("Thermal warning","thermalWarning",false,"Requires Android thermal monitoring integration")+
  number("Thermal warning threshold (°C)","thermalThreshold",42,30,90)+
  switchRow("Warn before loading large models","largeModelWarning",false,"Import/load warning integration pending")+
  number("Large model threshold (GB)","largeModelThresholdGb",4,1,100)+
  switchRow("Background generation","backgroundGeneration",false,"Requires Android background execution support"));
 const agentSection=group("AGENT & AUTOMATION",
  select("Agent execution mode","agentMode",[["local","Local"],["hybrid","Hybrid"],["cloud","Cloud"]],"hybrid")+
  select("Approval policy","approvalPolicy",[["sensitive","Ask for sensitive actions"],["all","Ask before every external action"],["none","Manual approval only"]],"sensitive")+
  number("Maximum tool calls per task","maxToolCalls",8,1,64)+
  number("Maximum agent steps","maxAgentSteps",12,1,100)+
  switchRow("Require confirmation before file changes","confirmFileChanges",true,"Safety preference")+
  switchRow("Allow network actions","allowNetworkActions",false,"No network tool runtime is connected")+
  '<div class="notice warn">Agent planner، چرخه اجرا و ابزارها هنوز به موتور متصل نشده‌اند؛ این گزینه‌ها فعلاً تنظیمات ذخیره‌شونده هستند.</div>');
 const connectionSection=group("NETWORK & MCP",
  select("Connection priority","connectionPriority",[["local","Local first"],["server","Selected server first"],["ask","Ask each time"]],"local")+
  field("MCP server address","mcpAddress",s.mcpAddress,"https://server.example.com/mcp","url")+
  select("MCP transport","mcpTransport",[["streamable-http","Streamable HTTP"],["sse","Server-Sent Events (SSE)"],["stdio","Local stdio · unavailable on Android"]],"streamable-http")+
  field("MCP authentication token","mcpToken",s.mcpToken,"Optional bearer token","password")+
  switchRow("Enable MCP","mcpEnabled",false,"MCP transport is not implemented yet")+
  switchRow("Enable local API key","apiKeyEnabled",false,"Local REST API endpoint is not implemented")+
  switchRow("Enable model tools","toolsEnabled",false,"Preference only; no tool runtime connected")+
  '<div class="notice warn">آدرس، پروتکل و توکن MCP و وضعیت کلید API ذخیره می‌شوند؛ اتصال واقعی MCP و سرویس REST هنوز پیاده‌سازی نشده‌اند.</div>');
 const mediaSection=group("MULTIMEDIA & MODEL COMPATIBILITY",
  '<div class="kv"><span>Active text model</span><b>'+esc(state.snapshot.activeModel||"No model loaded")+'</b></div>'+
  '<div class="kv"><span>Projector file</span><b>'+esc(projector||"Not imported")+'</b></div>'+
  '<div class="kv"><span>Compatibility</span><b>'+esc(probeStatus)+'</b></div>'+
  '<div class="kv"><span>Images / Vision</span><b>'+esc(capability("vision"))+'</b></div>'+
  '<div class="kv"><span>Audio</span><b>'+esc(capability("audio"))+'</b></div>'+
  '<div class="kv"><span>Video</span><b>Disabled in this build</b></div>'+
  '<div class="kv"><span>Documents</span><b>Not supported by current media pipeline</b></div>'+
  '<div class="row wrap"><button class="btn" data-action="pickProjector">Import projector</button><button class="btn secondary" data-action="probeMultimodal" '+(!projector||!state.snapshot.activeModel?"disabled":"")+'>Check compatibility</button></div>'+
  '<div class="notice warn">بررسی سازگاری به مدل متنی فعال و فایل Projector واقعی نیاز دارد. قابلیت Image فقط پس از تأیید Vision فعال می‌شود.</div>');
 const privacySection=group("PRIVACY & STORAGE",
  switchRow("Save chat history on device","saveConversations",false,"Local conversation storage")+
  switchRow("Include recent chats in memory context","chatMemory",false,"Recent stored messages may be added to prompts")+
  switchRow("Clear sensitive context when starting a new chat","clearContextOnNewChat",false,"Preference only")+
  switchRow("Store diagnostic logs","storeLogs",true,"Logging behavior is managed by the application")+
  select("Log detail level","logLevel",[["error","Errors only"],["warning","Warnings and errors"],["info","Information"],["debug","Debug"]],"info")+
  number("Maximum log entries","maxLogEntries",1000,100,10000,100)+
  '<div class="notice">پاک‌سازی تاریخچه و فایل‌های مدل از این بخش انجام نمی‌شود؛ برای جلوگیری از حذف ناخواسته، مدیریت آن‌ها جداگانه باقی می‌ماند.</div>');
 const toolsSection=group("TOOLS & PERMISSIONS",
  '<div class="api-detail"><span>Web & Research</span><b>Not connected</b></div><div class="api-detail"><span>Files & Documents</span><b>Not connected</b></div><div class="api-detail"><span>Media & Apps</span><b>Not connected</b></div><div class="api-detail"><span>Device & System</span><b>Not connected</b></div>'+
  select("Default device access","deviceAccessPolicy",[["ask","Ask every time"],["readonly","Read-only where possible"],["disabled","Disabled"]],"ask")+
  switchRow("Require confirmation for external tools","confirmExternalTools",true,"Safety preference")+
  '<div class="notice warn">هیچ ابزار خارجی بدون اتصال runtime، تعریف مجوز محدود و تأیید کاربر اجرا نمی‌شود.</div>');
 const aboutSection=group("ABOUT ROOT AI",
  '<div class="kv"><span>Application</span><b>Root Ai</b></div><div class="kv"><span>Engine</span><b>llama.cpp</b></div><div class="kv"><span>Workspace</span><b>GPT work</b></div><div class="kv"><span>Active model</span><b>'+esc(state.snapshot.activeModel||"None")+'</b></div><div class="kv"><span>Backend</span><b>'+esc(state.snapshot.backend||"Not connected")+'</b></div>');
 return card("Settings",sections+interfaceSection+chatSection+modelSection+computeSection+deviceSection+agentSection+connectionSection+mediaSection+privacySection+toolsSection+aboutSection+
  '<div class="settings-save-row"><button class="btn" data-action="saveAllSettings">Save all settings</button><span class="muted">تغییرات به‌صورت خودکار ذخیره می‌شوند.</span></div>',"settings-glass-card");
}
function renderLogs(){
 const logs=state.snapshot.logs||state.logs||[];
 const filtered=logs.filter(x=>state.logFilter==="ALL"||String(x.level||"INFO").toUpperCase()===state.logFilter);
 const rows=filtered.slice().reverse().map(x=>'<div class="card"><div class="row"><span class="badge '+(x.level==="ERROR"?"warn":"")+'">'+esc(x.level||"INFO")+'</span><span class="muted">'+new Date(x.time||Date.now()).toLocaleString()+'</span></div><div style="overflow-wrap:anywhere">'+esc(x.message||"")+'</div></div>').join("");
 $("panelTitle").textContent="Log";
 $("headerActions").innerHTML='<select id="logFilter" aria-label="Filter logs"><option value="ALL">All</option><option value="INFO">Info</option><option value="WARN">Warning</option><option value="ERROR">Error</option></select><button class="btn small secondary" data-action="refreshLogs">↻</button><button class="btn small danger" data-action="clearLogs">Clear</button><button class="btn small secondary" data-action="copyLogs">Copy</button><button class="btn small secondary" data-action="exportLogs">Export</button>';
 $("logFilter").value=state.logFilter;
 return rows||'<div class="empty">No matching logs.</div>';
}
function render(){
 $("brand-mark").hidden=state.page==="logs";$("logBrand").hidden=state.page!=="logs";
 panelMode(state.page);drawNavigation();
 if(state.page==="chat"){scroll.innerHTML=renderChat();scroll.scrollTop=scroll.scrollHeight;}
 else if(state.page==="dashboard")scroll.innerHTML=renderDashboard();
 else if(state.page==="model")scroll.innerHTML=renderModel();
 else if(state.page==="server")scroll.innerHTML=renderServer();
 else if(state.page==="api")scroll.innerHTML=renderApi();
 else if(state.page==="settings"){
  scroll.innerHTML=renderSettings();
  document.querySelectorAll("[data-setting-select]").forEach(el=>{const k=el.dataset.settingSelect;const defaults={language:"auto",direction:"auto",chatMode:"local",agentMode:"hybrid",approvalPolicy:"sensitive",mcpTransport:"streamable-http",computeMode:"auto",gpuBackend:"auto"};el.value=state.settings[k]??defaults[k]??"";});
 }
 else scroll.innerHTML=renderLogs();
}
function updateSetting(key,value){state.settings[key]=value;saveSettings();}
function selectedProfile(id){return state.profiles.find(p=>p.id===id);}
function handleAction(action,el){
 const name=el.dataset.name,id=el.dataset.id;
 if(action==="brandNavigation"){navigate(state.page==="logs"?"dashboard":"logs");return;}
 if(action==="openComputeSettings"){state.settingsFocus="compute";navigate("settings");return;}
 if(action==="refreshComputeStatus"){native.refreshBackendInfo();toast("در حال بررسی backend سخت‌افزاری...");return;}
 if(action==="pickModel"){native.pickModel();return;}
 if(action==="pickProjector"){native.pickProjector();return;}
 if(action==="probeMultimodal"){native.probeMultimodal();toast("در حال بررسی سازگاری Projector...");return;}
 if(action==="load"){native.loadModel(name);toast("بارگذاری مدل شروع شد");return;}
 if(action==="unload"){native.unloadModel();return;}
 if(action==="deleteModel"){if(confirm("Delete "+name+"?"))native.deleteModel(name);return;}
 if(action==="modelSettings"){state.selectedModel=state.selectedModel===name?"":name;render();return;}
 if(action==="saveModelSettings"){
  const cfg=modelConfig(name);document.querySelectorAll("[data-model-field]").forEach(input=>{const k=input.dataset.modelField;cfg[k]=input.type==="checkbox"?input.checked:(input.type==="number"||input.type==="range"?Number(input.value):input.value);});
  state.modelSettings[name]=cfg;storage?.setItem("rootai.modelSettings",JSON.stringify(state.modelSettings));native.saveModelSettings(name,JSON.stringify(cfg));toast("تنظیمات مدل ذخیره شد");return;
 }
 if(action==="newServer"){state.editingServer={id:"srv-"+Date.now(),name:"",url:"",model:"",apiKey:""};render();return;}
 if(action==="editServer"){state.editingServer=Object.assign({},selectedProfile(id));render();return;}
 if(action==="cancelServer"){state.editingServer=null;render();return;}
 if(action==="saveServer"){
  const p=state.editingServer||{};p.name=$("serverName").value.trim();p.url=$("serverUrl").value.trim();p.model=$("serverModel").value.trim();p.apiKey=$("serverKey").value.trim();
  if(!p.name||!p.url){toast("نام و آدرس سرور لازم است");return;}
  const i=state.profiles.findIndex(x=>x.id===p.id);if(i>=0)state.profiles[i]=p;else state.profiles.push(p);
  if(!state.activeServerId)state.activeServerId=p.id;state.editingServer=null;saveProfiles();render();return;
 }
 if(action==="activateServer"){state.activeServerId=id;saveProfiles();render();toast("سرور فعال تغییر کرد");return;}
 if(action==="deleteServer"){if(confirm("Delete this server profile?")){state.profiles=state.profiles.filter(p=>p.id!==id);if(state.activeServerId===id)state.activeServerId=state.profiles[0]?.id||"";saveProfiles();render();}return;}
 if(action==="testServer"){const p=selectedProfile(id);if(p)native.testServer(p.url,p.apiKey||"");return;}
 if(action==="generateKey"){state.apiKey=native.generateApiKey();$("apiKeyDisplay").value=state.apiKey;toast("کلید ساخته شد؛ endpoint محلی هنوز ارائه نمی‌شود");return;}
 if(action==="showKey"){const f=$("apiKeyDisplay");if(f)f.type=f.type==="password"?"text":"password";return;}
 if(action==="copyKey"){const f=$("apiKeyDisplay");if(f&&f.value)native.copyText(f.value);return;}
 if(action==="saveAllSettings"){saveSettings();toast("تنظیمات ذخیره شد");return;}
 if(action==="clearLogs"){if(confirm("Clear all logs?"))native.clearLogs();return;}
 if(action==="refreshLogs"){refreshSnapshot();render();return;}
 if(action==="copyLogs"){native.copyText(JSON.stringify(state.snapshot.logs||[],null,2));toast("Logs copied");return;}
 if(action==="exportLogs"){toast("Export/share برای Logs هنوز پیاده‌سازی نشده است");return;}
 if(action==="toggleAttachments"){state.attachmentOpen=!state.attachmentOpen;renderChatAttachmentSheet();return;}if(action==="pickChatImage"){state.attachmentOpen=false;renderChatAttachmentSheet();native.pickChatImage();return;}if(action==="pickChatVideo"||action==="pickChatFile"){toast("این نوع پیوست هنوز در موتور این نسخه پشتیبانی نمی‌شود");return;}if(action==="removeChatImage"){state.pendingChatImage=null;native.clearChatImage();updateChatAttachmentPreview();return;}if(action==="voiceInput"){if(native.hasMicrophonePermission()){if(state.settings.chatVoiceEnabled===false){toast("ابتدا Voice را از پنل مکالمات روشن کنید");return;}native.startVoiceInput();}else{state.chatDrawerOpen=true;renderChatControlDrawer();native.requestMicrophonePermission();}return;}if(action==="newChat"){if(state.generating){toast("ابتدا منتظر پایان پاسخ بمانید");return;}state.chatDrawerOpen=false;state.pendingChatImage=null;native.clearChatImage();updateChatAttachmentPreview();state.attachmentOpen=false;renderChatAttachmentSheet();persistMessages();state.awaitingReset=true;native.resetConversation();state.currentSessionId="session-"+Date.now();storage?.setItem("rootai.currentSessionId",state.currentSessionId);state.messages=[];state.showSessions=false;persistMessages();render();return;}
 if(action==="chatSessions"){state.chatDrawerOpen=!state.chatDrawerOpen;renderChatControlDrawer();return;}
 if(action==="backToChat"){state.showSessions=false;render();return;}
 if(action==="openSession"){if(state.generating){toast("ابتدا منتظر پایان پاسخ بمانید");return;}const session=state.sessions.find(x=>x.id===id);if(session){state.awaitingReset=true;native.resetConversation();state.currentSessionId=session.id;state.messages=Array.isArray(session.messages)?session.messages:[];storage?.setItem("rootai.currentSessionId",id);state.showSessions=false;state.chatDrawerOpen=false;render();}return;}
}
function persistMessages(){
 if(state.settings.saveConversations===false){storage?.removeItem("rootai.messages");storage?.removeItem("rootai.sessions");state.sessions=[];return;}
 if(!state.currentSessionId){state.currentSessionId="session-"+Date.now();storage?.setItem("rootai.currentSessionId",state.currentSessionId);}
 const messages=state.messages.slice(-120);
 storage?.setItem("rootai.messages",JSON.stringify(messages));
 const first=messages.find(m=>m.role==="user"&&m.text);
 const entry={id:state.currentSessionId,title:(first?.text||"New conversation").slice(0,54),updatedAt:Date.now(),messages};
 const index=state.sessions.findIndex(x=>x.id===entry.id);
 if(index>=0)state.sessions[index]=entry;else state.sessions.push(entry);
 state.sessions=state.sessions.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).slice(0,100);
 storage?.setItem("rootai.sessions",JSON.stringify(state.sessions));
}
function updateChatAttachmentPreview(){const p=$("chatAttachmentPreview");if(!p)return;if(!state.pendingChatImage){p.hidden=true;p.innerHTML="";return;}p.hidden=false;p.innerHTML='<span>▧ '+esc(state.pendingChatImage.name||"Image")+'</span><button class="btn small secondary" data-action="removeChatImage">×</button>';}
function resizeChatInput(){const i=$("chatInput");if(!i)return;i.style.height="30px";i.style.height=Math.min(i.scrollHeight,92)+"px";}
function sendChat(){
 const input=$("chatInput"),typed=input.value.trim();if(state.awaitingReset){toast("در حال آماده‌سازی گفت‌وگوی جدید...");return;}if(state.generating){toast("پاسخ قبلی هنوز در حال تولید است");return;}if(!typed&&!state.pendingChatImage)return;
 const text=typed||(state.pendingChatImage?"Describe the attached image.":"");
 const shown=state.pendingChatImage?"▧ "+state.pendingChatImage.name+"\n"+text:text,hasImage=!!state.pendingChatImage;
 state.messages.push({role:"user",text:shown});state.messages.push({role:"assistant",text:""});persistMessages();input.value="";resizeChatInput();state.attachmentOpen=false;renderChatAttachmentSheet();
 state.pendingChatImage=null;updateChatAttachmentPreview();render();if(hasImage)native.sendMessageWithMedia(text);else {let prompt=text;if(state.settings.chatThink)prompt="Please reason carefully, check assumptions, and prioritize accuracy. Mention uncertainty when needed.\n\n"+prompt;if(state.settings.chatMemory){const memory=recentMemoryContext();if(memory)prompt="Relevant memory from the last 30 days (use only if relevant):\n"+memory+"\n\nCurrent request:\n"+prompt;}native.sendMessage(prompt);}
}
function onNativeEvent(event,data){
 if(event==="messageStart"){
  state.generating=true;
  if(!state.messages.length||state.messages[state.messages.length-1].role!=="assistant")state.messages.push({role:"assistant",text:""});
  else state.messages[state.messages.length-1].text="";
  render();
 }else if(event==="token"){
  const last=state.messages[state.messages.length-1];if(last&&last.role==="assistant"){last.text+=(data.token||"");persistMessages();if(state.page==="chat"){scroll.innerHTML=renderChat();scroll.scrollTop=scroll.scrollHeight;}}
 }else if(event==="messageComplete"){state.generating=false;persistMessages();refreshSnapshot();}
 else if(event==="chatMediaSelected"){state.pendingChatImage={name:data.name||"Image",size:data.size||0};updateChatAttachmentPreview();toast("تصویر آماده ارسال است");}
 else if(event==="speechResult"){const i=$("chatInput");i.value=(i.value?i.value+" ":"")+(data.text||"");resizeChatInput();i.focus();}
 else if(event==="microphonePermission"){updateSetting("chatVoiceEnabled",!!data.granted);renderChatControlDrawer();toast(data.granted?"دسترسی میکروفون فعال شد":"دسترسی میکروفون داده نشد");}
 else if(event==="conversationReset"){state.awaitingReset=false;}
 else if(event==="conversationResetFailed"){toast(data.message||"Conversation reset failed");}
 else if(event==="modelImported"||event==="modelLoaded"||event==="modelUnloaded"||event==="snapshot"||event==="projectorImported"||event==="multimodalProbe"){state.loadingModel="";if(event==="modelLoaded")state.awaitingReset=false;refreshSnapshot();render();toast(event==="modelLoaded"?"مدل بارگذاری شد":event==="modelImported"?"مدل وارد شد":event==="projectorImported"?"Projector وارد شد":event==="multimodalProbe"?"بررسی قابلیت‌ها کامل شد":"به‌روزرسانی شد");}
 else if(event==="error"){state.generating=false;const last=state.messages[state.messages.length-1];if(last&&last.role==="assistant"&&!last.text){last.text="خطا: "+(data.message||"نامشخص");persistMessages();if(state.page==="chat")render();}toast(data.message||"خطا");}
 else if(event==="serverTest"){toast(data.ok?"اتصال سرور موفق بود":("خطا در اتصال: "+(data.message||"unknown")));}
 else if(event==="logsCleared"){refreshSnapshot();render();}
 else if(event==="settingsSaved"){refreshSnapshot();}
 else if(event==="modelStatus"){if(data.status==="loading"){state.loadingModel=data.name||"";toast("در حال بارگذاری مدل...");render();}else{state.loadingModel="";render();}}
}
window.RootApp={onNativeEvent,back:function(){if(state.page!=="dashboard")navigate("dashboard");},navigate};
window.addEventListener("popstate",e=>{state.page=e.state?.page||location.hash.replace("#","")||"dashboard";render();});
window.addEventListener("resize",fit);if(window.visualViewport){window.visualViewport.addEventListener("resize",fit);window.visualViewport.addEventListener("scroll",fit);}
$("brand-mark").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();navigate(state.page==="logs"?"dashboard":"logs");}});
["logBrandLogo",document.querySelector(".log-wordmark")].forEach(el=>el?.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();navigate("dashboard");}}));
document.addEventListener("click",e=>{
 const go=e.target.closest("[data-go]");if(go){navigate(go.dataset.go);return;}
 const action=e.target.closest("[data-action]");if(action){handleAction(action.dataset.action,action);return;}
});
document.addEventListener("change",e=>{
 const t=e.target;
 if(t.dataset.chatToggle){const key=t.dataset.chatToggle;if(key==="voice"){if(t.checked){if(native.hasMicrophonePermission())updateSetting("chatVoiceEnabled",true);else{t.checked=false;native.requestMicrophonePermission();}}else updateSetting("chatVoiceEnabled",false);renderChatControlDrawer();return;}const setting={think:"chatThink",memory:"chatMemory",tools:"chatTools"}[key];if(setting){updateSetting(setting,t.checked);renderChatControlDrawer();if(key==="tools"&&t.checked)toast("ابزارها هنوز متصل نشده‌اند؛ انتخاب ذخیره شد");}return;}
 if(t.dataset.setting){updateSetting(t.dataset.setting,t.checked);const status=document.querySelector('[data-setting-status="'+t.dataset.setting+'"]');if(status)status.textContent=t.dataset.setting==="chatMemory"?(t.checked?"On":"Off"):"Preference: "+(t.checked?"On":"Off")+" · saved";}
 if(t.dataset.settingSelect){updateSetting(t.dataset.settingSelect,t.value);if(t.dataset.settingSelect==="language"||t.dataset.settingSelect==="direction"){const lang=state.settings.language||"auto";document.documentElement.dir=(state.settings.direction==="auto"?(lang==="fa"||lang==="ar"?"rtl":"ltr"):state.settings.direction);}}
 if(t.dataset.settingNumber){updateSetting(t.dataset.settingNumber,Number(t.value));}
 if(t.dataset.settingText){updateSetting(t.dataset.settingText,t.value);}
 if(t.id==="logFilter"){state.logFilter=t.value;render();}
 if(t.dataset.modelField&&t.type==="range"){const out=document.querySelector('[data-range-value="'+t.dataset.modelField+'"]');if(out)out.textContent=t.value;}
});
$("sendButton").addEventListener("click",sendChat);
$("sessionButton").addEventListener("click",()=>{if(state.generating){toast("ابتدا منتظر پایان پاسخ بمانید");return;}persistMessages();state.chatDrawerOpen=!state.chatDrawerOpen;renderChatControlDrawer();});
$("chatInput").addEventListener("input",resizeChatInput);
$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendChat();}});

// Horizontal page-turn gestures are enabled only inside the Dashboard frame.
let dashGesture=null;
scroll.addEventListener("pointerdown",e=>{if(state.page==="dashboard"&&e.pointerType!=="mouse")dashGesture={x:e.clientX,y:e.clientY};},{passive:true});
document.addEventListener("pointerup",e=>{if(!dashGesture||state.page!=="dashboard")return;const dx=e.clientX-dashGesture.x,dy=e.clientY-dashGesture.y;dashGesture=null;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.25){state.dashboardSlide=Math.max(0,Math.min(2,state.dashboardSlide+(dx<0?1:-1)));render();scroll.scrollTop=0;}},{passive:true});
refreshSnapshot();
state.page="dashboard";
if(state.settings.direction==="rtl"||(state.settings.direction==="auto"&&["fa","ar"].includes(state.settings.language)))document.documentElement.dir="rtl";
else if(state.settings.direction==="ltr")document.documentElement.dir="ltr";
fit();render();
})();
