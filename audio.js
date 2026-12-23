/* A local, original two-tone alert; no audio file or remote assets needed. */
(function(root){
  "use strict";
  let context=null;
  function getContext(){
    if(context&&context.state!=="closed")return context;
    const Audio=root.AudioContext||root.webkitAudioContext;
    if(!Audio)return null;
    try{context=new Audio();return context;}catch{return null;}
  }
  function unlock(){
    const ctx=getContext();
    if(!ctx)return Promise.resolve(false);
    if(ctx.state==="running")return Promise.resolve(true);
    // Call resume synchronously from a real user gesture where possible.
    try{return ctx.resume().then(()=>ctx.state==="running").catch(()=>false);}catch{return Promise.resolve(false);}
  }
  function ready(){return context?.state==="running";}
  function play(volume=65){
    if(!ready())return false;
    const ctx=context,now=ctx.currentTime,level=Math.max(0,Math.min(100,Number(volume)||0))/100*0.32;
    if(level===0)return true;
    [740,1050].forEach((freq,i)=>{
      const start=now+i*0.115,osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type="sine";osc.frequency.setValueAtTime(freq,start);
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(level,start+0.012);
      gain.gain.exponentialRampToValueAtTime(0.001,start+0.105);
      osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+0.11);
    });
    return true;
  }
  function close(){
    if(context&&context.state!=="closed")context.close().catch(()=>{});
    context=null;
  }
  root.RangeSound={unlock,ready,play,close};
})(globalThis);
