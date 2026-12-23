"use strict";
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(message?.type!=="PRA_OFFSCREEN_CHIME"||sender.id!==chrome.runtime.id)return;
  const audio=new Audio(chrome.runtime.getURL("chime.wav"));
  audio.volume=Math.max(0,Math.min(1,Number(message.volume)/100));
  // Retain reference until the short chime finishes.
  window.activeChimes??=new Set();
  window.activeChimes.add(audio);
  const dispose=()=>window.activeChimes.delete(audio);
  audio.addEventListener("ended",dispose,{once:true});
  audio.addEventListener("error",dispose,{once:true});
  audio.play().then(()=>reply({ok:true,played:true,via:"extension"}))
    .catch(()=>{dispose();reply({ok:false,played:false,reason:"audio-playback-failed"});});
  return true;
});
