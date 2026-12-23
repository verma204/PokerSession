// Play alerts in the extension's offscreen document, not the game page.
// Messages contain only a volume level and route indicator.
"use strict";
let creating=null;
const offscreenPath="offscreen.html";
async function ensureOffscreen(){
  const url=chrome.runtime.getURL(offscreenPath);
  const contexts=typeof chrome.runtime.getContexts==="function"
    ? await chrome.runtime.getContexts({contextTypes:["OFFSCREEN_DOCUMENT"],documentUrls:[url]})
    : (await clients.matchAll()).filter(c=>c.url===url);
  if(contexts.length)return;
  if(!creating){
    creating=chrome.offscreen.createDocument({url:offscreenPath,reasons:["AUDIO_PLAYBACK"],justification:"Play a short local range-match chime."})
      .finally(()=>{creating=null;});
  }
  await creating;
}
async function play(message,sender){
  // A live request must be from an enabled content script. Popup tests are
  // permitted in the extension itself, even before live monitoring is enabled.
  if(message.test!==true){
    const {praConfig:cfg}=await chrome.storage.local.get("praConfig");
    if(!cfg?.liveAuthorized||!cfg?.liveEnabled||cfg.soundEnabled===false)return {ok:false,played:false,reason:"disabled"};
  }else if(!String(sender.url||"").startsWith(chrome.runtime.getURL(""))){
    return {ok:false,played:false,reason:"invalid-test-source"};
  }
  const volume=Math.max(0,Math.min(100,Number(message.volume)||0));
  if(volume===0)return {ok:true,played:false,reason:"muted"};
  try{
    await ensureOffscreen();
    const result=await chrome.runtime.sendMessage({type:"PRA_OFFSCREEN_CHIME",volume});
    return result?.ok===true?result:{ok:false,played:false,reason:result?.reason||"offscreen-no-response"};
  }catch(e){return {ok:false,played:false,reason:"offscreen-unavailable"};}
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=="PRA_PLAY_CHIME"||sender.id!==chrome.runtime.id)return;
  play(message,sender).then(reply).catch(()=>reply({ok:false,played:false,reason:"audio-error"}));
  return true;
});
