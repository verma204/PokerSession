(function(){
"use strict";
const E=RangeEngine,$=id=>document.getElementById(id);
let config={profiles:{},liveAuthorized:false,liveEnabled:false,soundEnabled:true,soundVolume:65,autoRng:true,lastCount:6,lastPosition:"BTN"};
let selectedCount=6,selectedPosition="BTN",draft={},dirty=false,textDirty=false,initialized=false;
const status=(str,kind="")=>{$("rangeMessage").textContent=str;$("rangeMessage").className="status "+kind;};
function store(){return chrome.storage.local.set({praConfig:config});}
function profileKey(){return E.key(selectedCount,selectedPosition);}
function setPositions(n,prefer){
  $("position").replaceChildren(...E.positions(n).map(p=>new Option(p,p)));
  $("position").value=E.positions(n).includes(prefer)?prefer:E.positions(n)[0];
}
function loadDraft(){
 draft={...(config.profiles[profileKey()]||{})};dirty=false;textDirty=false;
 $("rangeText").value=E.formatRange(draft);
 render();status("");$("testResult").className="test-result";$("testResult").textContent="Enter two cards to preview an alert.";
}
function render(){
 const s=E.summarize(draft);
 $("coverage").textContent=s.percent.toFixed(1)+"%";
 $("combos").textContent=s.combos+" / 1,326 combos"+(s.weighted!==s.combos?" · weighted "+s.weighted.toFixed(1):"");
 $("profileStatus").textContent=dirty||textDirty?"Unsaved changes":Object.hasOwn(config.profiles,profileKey())?"Saved":"No saved range";
 for(const el of $("matrix").children){
   const h=el.dataset.hand,w=draft[h]||0;
   el.classList.toggle("selected",w===100);el.classList.toggle("partial",w>0&&w<100);
   el.setAttribute("aria-pressed",String(w>0));el.title=h+(w?" · "+w+"%":"");
 }
}
function syncText(){textDirty=false;$("rangeText").value=E.formatRange(draft);render();}
function applyText(){
 const parsed=E.parseRange($("rangeText").value);
 if(parsed.errors.length){status("Invalid notation: "+parsed.errors.join(", "),"error");return false;}
 draft=parsed.range;dirty=true;syncText();status("Range applied. Save to use live.","ok");return true;
}
async function save(){
 if(textDirty&&!applyText())return false;
 config.profiles[profileKey()]={...draft};config.lastCount=selectedCount;config.lastPosition=selectedPosition;
 await store();dirty=false;render();status("Saved "+selectedCount+" players · "+selectedPosition+".","ok");return true;
}
function switchProfile(n,p){
 if(dirty||textDirty){
  if(!confirm("Discard unsaved changes to "+selectedCount+" players · "+selectedPosition+"?")){
    $("count").value=selectedCount;setPositions(selectedCount,selectedPosition);return;
  }
 }
 selectedCount=n;setPositions(n,p);selectedPosition=$("position").value;
 config.lastCount=n;config.lastPosition=selectedPosition;store();loadDraft();
}
function renderTools(){
 $("soundEnabled").checked=config.soundEnabled!==false;
 $("soundVolume").value=config.soundVolume??65;
 $("volumeLabel").textContent=$("soundVolume").value+"%";
 $("autoRng").checked=config.autoRng!==false;
}
function renderLive(){
 $("watchOnly").disabled=!config.liveAuthorized;
 $("authorized").checked=!!config.liveAuthorized;
 $("live").disabled=!config.liveAuthorized;
 $("live").checked=!!config.liveEnabled&&!!config.liveAuthorized;
 $("monitorBadge").textContent=$("live").checked?"Alerts on":"Alerts off";
 $("monitorBadge").classList.toggle("active",$("live").checked);
 $("liveStatus").textContent=$("live").checked?"Refresh an authorized PokerNow game tab to start.":"Range alerts and RNG are off.";
}
$("watchOnly").onclick=async()=>{
 if(!config.liveAuthorized)return;
 config.liveEnabled=false;
 await chrome.storage.local.set({praConfig:config,hudOn:true,recordLogs:true});renderLive();
 $("watchOnly").textContent="Spectator mode started ✓";
};
function clickCell(h){
 if(textDirty&&!applyText())return;
 let w=Math.max(1,Math.min(100,Number($("weight").value)||100));$("weight").value=w;
 if(draft[h]===w)delete draft[h];else draft[h]=w;dirty=true;syncText();status("");
}
for(let n=2;n<=10;n++)$("count").add(new Option(n===2?"2 (heads-up)":n+" players",n));
for(let i=0;i<13;i++)for(let j=0;j<13;j++){
 const h=E.cell(i,j),b=document.createElement("button");
 b.type="button";b.dataset.hand=h;b.textContent=h;b.className="cell "+(i===j?"pair":i<j?"suited":"offsuit");
 b.setAttribute("aria-label",h);b.addEventListener("click",()=>clickCell(h));$("matrix").append(b);
}
$("count").addEventListener("change",()=>switchProfile(Number($("count").value),selectedPosition));
$("position").addEventListener("change",()=>switchProfile(selectedCount,$("position").value));
$("rangeText").addEventListener("input",()=>{textDirty=true;render();});
$("applyText").addEventListener("click",applyText);
$("save").addEventListener("click",()=>save().catch(e=>status("Could not save: "+e.message,"error")));
$("clear").addEventListener("click",()=>{draft={};dirty=true;syncText();status("Cleared draft. Save to apply.");});
$("testForm").addEventListener("submit",e=>{
 e.preventDefault();if(textDirty&&!applyText())return;
 const result=$("testResult"),h=E.handClass([$("card1").value,$("card2").value]);
 result.className="test-result";if(!h){result.textContent="Enter two distinct cards, e.g. As and Jh.";return;}
 const w=draft[h]||0;
 result.classList.toggle("match",w>0);
 result.textContent=h+" · "+selectedPosition+" · "+(w?"RANGE MATCH ("+w+"%)":"Not in range");
});
$("authorized").addEventListener("change",async()=>{
 config.liveAuthorized=$("authorized").checked;
 if(!config.liveAuthorized)config.liveEnabled=false;
 await store();renderLive();
});
$("live").addEventListener("change",async()=>{
 config.liveEnabled=config.liveAuthorized&&$("live").checked;await store();renderLive();
});
$("soundEnabled").addEventListener("change",async()=>{
 config.soundEnabled=$("soundEnabled").checked;await store();
});
$("soundVolume").addEventListener("input",()=>{
 $("volumeLabel").textContent=$("soundVolume").value+"%";
});
$("soundVolume").addEventListener("change",async()=>{
 config.soundVolume=Number($("soundVolume").value);await store();
});
$("autoRng").addEventListener("change",async()=>{
 config.autoRng=$("autoRng").checked;await store();
});
$("testSound").addEventListener("click",async()=>{
 const status=$("soundStatus"),volume=Number($("soundVolume").value);
 status.textContent="Testing extension audio…";
 if(volume===0){status.textContent="Volume is muted.";return;}
 try{
   const r=await chrome.runtime.sendMessage({type:"PRA_PLAY_CHIME",test:true,volume});
   status.textContent=r?.played?"Extension chime played. This is the same audio route as live alerts.":"Extension audio failed: "+(r?.reason||"no response")+".";
 }catch(e){status.textContent="Extension audio unavailable. Reload the extension and try again.";}
});
$("rollRng").addEventListener("click",()=>{
 $("rngPreview").textContent=DecisionRng.roll();
});
$("copyDiagnostics").addEventListener("click",async()=>{
 const message=$("diagnosticsStatus"),box=$("diagnosticsText");
 message.textContent="Reading turn signals…";box.hidden=true;
 try{
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
   if(tab?.id===undefined)throw Error("No active game tab");
   const data=await chrome.tabs.sendMessage(tab.id,{type:"PRA_TURN_DIAGNOSTICS"});
   if(!data)throw Error("No diagnostic response");
   const report=JSON.stringify(data,null,2);
   box.value=report;box.hidden=false;
   try{await navigator.clipboard.writeText(report);message.textContent="Copied. Send this report while your hole cards and betting buttons are visible.";}
   catch{box.select();message.textContent="Select and copy the report below.";}
 }catch(e){message.textContent="Open an authorized PokerNow game, reload the page, and try again.";}
});
$("export").addEventListener("click",()=>{
 const blob=new Blob([JSON.stringify({version:1,profiles:config.profiles},null,2)],{type:"application/json"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="position-ranges.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("import").addEventListener("change",async()=>{
 try{
  const file=$("import").files[0];if(!file)return;
  const data=JSON.parse(await file.text());
  if(data.version!==1||!data.profiles||typeof data.profiles!=="object"||Array.isArray(data.profiles))throw Error("Expected exported position-ranges.json format");
  const imported={};for(const [k,r] of Object.entries(data.profiles)){
    const split=k.split(":"),n=Number(split[0]),p=split[1];
    if(split.length!==2||!E.positions(n).includes(p)||!r||typeof r!=="object"||Array.isArray(r))throw Error("Invalid profile "+k);
    const clean={};for(const [h,w] of Object.entries(r)){if(!E.ALL.includes(h)||typeof w!=="number"||!Number.isFinite(w)||w<=0||w>100)throw Error("Invalid hand in "+k);clean[h]=w;}
    imported[k]=clean;
  }
  if(!confirm("Merge imported profiles? Matching positions and unsaved drafts will be replaced."))return;
  config.profiles={...config.profiles,...imported};await store();loadDraft();status("Imported "+Object.keys(imported).length+" profiles.","ok");
 }catch(e){status("Import failed: "+e.message,"error");}
 finally{$("import").value="";}
});
chrome.storage.local.get("praConfig").then(v=>{
 config={...config,...v.praConfig,profiles:v.praConfig?.profiles||{}};
 selectedCount=E.positions(config.lastCount).length?config.lastCount:6;
 $("count").value=selectedCount;setPositions(selectedCount,config.lastPosition);selectedPosition=$("position").value;
 loadDraft();renderLive();renderTools();initialized=true;
}).catch(e=>status("Storage unavailable: "+e.message,"error"));
})();
