(function(){
  "use strict";
  const E=RangeEngine;
  let config={},observer=null,timer=null,heartbeat=null,host=null,shadow=null;
  let currentDeal=null,lastAlert=null,missingSince=0,pendingKey="",stableSince=0;
  let turnState=null,lastRoll=null,pendingSound=null,lastStatus="Waiting for deal",run=0;
  let lastTurn=null,autoRolls=0,manualRolls=0,inactiveSince=null;
  let audioState="idle",matchedDeals=0,playedAlerts=0,lastRange={reason:"waiting",cardsRead:0};
  function enabled(){return config.liveAuthorized===true&&config.liveEnabled===true;}
  function soundEnabled(){return config.soundEnabled!==false;}
  function autoRng(){return config.autoRng!==false;}
  function volume(){return config.soundVolume??65;}
  function updateTooltip(){
    if(!shadow)return;
    const b=shadow.querySelector("button"),audio=soundEnabled()?" · Audio: "+audioState:" · Sound off";
    b.title=(autoRng()?"RNG 1–100 · new roll on each detected turn":"RNG 1–100 · manual mode")+" · Click to reroll"+audio+" · Turn: "+(lastTurn?.source||"waiting")+" · "+lastStatus;
  }
  function mount(){
    if(host&&host.isConnected)return;
    host=document.createElement("div");host.id="pra-extension-root";
    host.style.cssText="position:fixed;top:12px;right:12px;z-index:2147483647;pointer-events:none";
    shadow=host.attachShadow({mode:"closed"});
    shadow.innerHTML='<style>:host{font:12px system-ui}button{pointer-events:auto;width:27px;height:25px;display:grid;place-content:center;color:#eff8f3;border:1px solid #425a4c;border-radius:5px;background:#14241e;box-shadow:0 1px 4px #0003;cursor:pointer;padding:0;font:700 13px/1 system-ui;font-variant-numeric:tabular-nums}button:hover{background:#223a2c}button:focus-visible{outline:2px solid #a4e7c0}button[data-active="true"]{border-color:#80c39d}</style><button type="button" aria-label="RNG 1 to 100. Click to reroll"><strong aria-live="polite">—</strong></button>';
    shadow.querySelector("button").addEventListener("click",e=>{e.stopPropagation();manualRolls++;roll();unlockSound();});
    document.body.append(host);paintRoll();updateTooltip();
  }
  function paintRoll(){
    if(!shadow)return;
    const el=shadow.querySelector("strong"),value=lastRoll===null?"—":String(lastRoll);
    if(el.textContent!==value)el.textContent=value;
  }
  function roll(){lastRoll=DecisionRng.roll();paintRoll();}
  function status(s){if(lastStatus===s)return;lastStatus=s;updateTooltip();}
  function markAudio(next){audioState=next;updateTooltip();}
  function played(via){playedAlerts++;markAudio("played-"+via);}
  // Game-tab WebAudio is only a fallback for unsupported/blocked offscreen
  // playback. Unlock it with an actual user gesture, never a synthetic click.
  function unlockSound(){
    if(!enabled()||!soundEnabled())return;
    const generation=run;
    RangeSound.unlock().then(ok=>{
      if(!ok||!enabled()||generation!==run)return;
      if(pendingSound&&currentDeal?.key===pendingSound&&soundEnabled()){
        if(RangeSound.play(volume())){pendingSound=null;played("game-tab");}
      }
    }).catch(()=>{});
  }
  async function alertSound(dealKey){
    if(!soundEnabled()){markAudio("disabled");return;}
    if(Number(volume())===0){markAudio("muted");return;}
    const generation=run;
    markAudio("requested");
    let response;
    try{response=await chrome.runtime.sendMessage({type:"PRA_PLAY_CHIME",volume:volume()});}
    catch{response={ok:false,reason:"background-unavailable"};}
    if(generation!==run||!enabled()||!soundEnabled())return;
    if(response?.played){played("extension");return;}
    if(response?.reason==="disabled"||response?.reason==="muted"){markAudio(response.reason);return;}
    // Do not play a delayed fallback for a previous deal.
    if(currentDeal?.key!==dealKey){markAudio(response?.reason||"expired");return;}
    if(RangeSound.play(volume())){played("game-tab");return;}
    pendingSound=dealKey;
    markAudio("waiting-for-page-audio");
    unlockSound();
  }
  function clearDeal(){currentDeal=null;lastAlert=null;pendingKey="";pendingSound=null;}
  function scanTurn(){
    if(!enabled())return;
    const view=PokerTableAdapter.readTurn();
    const changed=lastTurn?.source!==view.source||lastTurn?.active!==view.active;
    lastTurn=view;
    if(shadow&&changed){
      shadow.querySelector("button").dataset.active=String(view.active);
      updateTooltip();
    }
    if(!autoRng()){turnState=null;inactiveSince=null;return;}
    // Explicit other-player markers end a turn immediately. Brief missing
    // controls during a UI re-render do not by themselves create a new turn.
    if(view.active||view.source==="other-player"){inactiveSince=null;}
    else if(turnState?.active){
      inactiveSince??=performance.now();
      if(performance.now()-inactiveSince<125)return;
    }
    const result=DecisionRng.advance(turnState,view);
    turnState=result.state;
    if(result.fresh){autoRolls++;roll();}
  }
  function scan(){
    if(!enabled())return;
    mount();scanTurn();
    const state=PokerTableAdapter.read(),now=Date.now();
    lastRange={reason:state.reason||"unrecognized",cardsRead:state.cardsRead??state.cards?.length??0,
      players:state.count??null,position:state.position??null,dealerMarkers:state.dealerMarkers??null,
      profileSaved:false,matched:false};
    if(state.noCards){
      if(!missingSince)missingSince=now;
      if(now-missingSince>650)clearDeal();
      status(state.status);return;
    }
    missingSince=0;
    if(state.postflop){clearDeal();status(state.status);return;}
    if(!state.position){pendingKey="";status(state.status);return;}
    const combo=[...state.cards].sort().join("-");
    const dealKey=(state.handId||"")+"|"+combo;
    const snapshot=dealKey+"|"+state.count+"|"+state.position;
    if(snapshot!==pendingKey){pendingKey=snapshot;stableSince=now;lastRange.reason="stabilizing";return;}
    if(now-stableSince<300)return;
    if(!currentDeal||currentDeal.key!==dealKey){pendingSound=null;currentDeal={key:dealKey,count:state.count,position:state.position};}
    state.count=currentDeal.count;state.position=currentDeal.position;
    const match=E.findMatch(config.profiles,state.count,state.position,state.cards);
    const profileSaved=Object.hasOwn(config.profiles||{},E.key(state.count,state.position));
    lastRange={reason:!profileSaved?"no-saved-range":match.matched?"matched":"not-in-range",cardsRead:2,
      players:state.count,position:state.position,profileSaved,matched:match.matched};
    status(state.count+" players · "+state.position+" · "+(!profileSaved?"no saved range":match.matched?"range matched":"not in range"));
    if(match.matched&&lastAlert!==currentDeal.key){
      lastAlert=currentDeal.key;matchedDeals++;
      alertSound(currentDeal.key);
    }
  }
  function queue(){if(timer)return;timer=setTimeout(()=>{timer=null;scan();},100);}
  function start(){
    run++;lastRoll=DecisionRng.roll();mount();
    document.addEventListener("pointerdown",unlockSound,true);
    document.addEventListener("keydown",unlockSound,true);
    observer=new MutationObserver(records=>{
      if(records.some(r=>r.target!==host&&!host?.contains(r.target))){
        // Track turn transitions immediately so normal DOM updates do not reroll.
        scanTurn();queue();
      }
    });
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["class","style","hidden","aria-hidden","disabled","aria-disabled","aria-label","aria-checked","inert","value","data-hand-number"]});
    heartbeat=setInterval(scan,250);scan();
  }
  function stop(){
    run++;observer?.disconnect();observer=null;
    clearTimeout(timer);timer=null;clearInterval(heartbeat);heartbeat=null;
    document.removeEventListener("pointerdown",unlockSound,true);
    document.removeEventListener("keydown",unlockSound,true);
    host?.remove();host=null;shadow=null;lastStatus="Waiting for deal";
    clearDeal();missingSince=0;turnState=null;lastRoll=null;lastTurn=null;autoRolls=0;manualRolls=0;inactiveSince=null;audioState="idle";matchedDeals=0;playedAlerts=0;lastRange={reason:"waiting",cardsRead:0};RangeSound.close();
  }
  function apply(next){
    config=next||{};
    if(!soundEnabled()){pendingSound=null;audioState="disabled";RangeSound.close();}
    if(enabled()){if(!observer)start();else{updateTooltip();queue();}}else stop();
  }
  // Read-only diagnostics on request from our own popup. Never return card values,
  // hand IDs, player names, table URL, chips, or full page markup.
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(message?.type!=="PRA_TURN_DIAGNOSTICS"||sender.id!==chrome.runtime.id)return;
    const v=enabled()?PokerTableAdapter.readTurn():null;
    reply({version:chrome.runtime.getManifest().version,monitoring:enabled(),autoRng:autoRng(),
      heroFound:v?.heroFound??false,heroTurnMarker:v?.marker??false,otherTurnMarker:v?.otherMarker??false,
      recognizedActions:v?.actions??[],active:v?.active??false,source:v?.source??"off",
      boardStreet:v?.street??null,autoRolls,manualRolls,
      range:enabled()?lastRange:{reason:"off",cardsRead:0},
      soundEnabled:soundEnabled(),soundVolume:volume(),audioState,matchedDeals,playedAlerts});
  });
  chrome.storage.local.get("praConfig").then(v=>apply(v.praConfig));
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes.praConfig)apply(changes.praConfig.newValue);});
})();
