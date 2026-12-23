const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
let handler,creates=0,requests=0,existing=false,settings={liveAuthorized:true,liveEnabled:true,soundEnabled:true};
const chrome={
 runtime:{id:"extension",getURL:p=>"chrome-extension://extension/"+p,getContexts:async()=>existing?[{}]:[],
   sendMessage:async msg=>{assert.equal(msg.type,"PRA_OFFSCREEN_CHIME");assert.equal(msg.volume,65);requests++;return {ok:true,played:true,via:"extension"};},
   onMessage:{addListener:fn=>handler=fn}},
 offscreen:{createDocument:async opts=>{assert.deepEqual(Array.from(opts.reasons),["AUDIO_PLAYBACK"]);creates++;existing=true;}},
 storage:{local:{get:async()=>({praConfig:settings})}}
};
vm.runInNewContext(fs.readFileSync(require.resolve("../background.js"),"utf8"),{chrome});
const send=(message,sender={id:"extension",url:"https://www.pokernow.com/games/example"})=>new Promise(resolve=>handler(message,sender,resolve));
(async()=>{
 const r=await send({type:"PRA_PLAY_CHIME",volume:65});assert.equal(r.played,true);
 assert.equal(creates,1);assert.equal(requests,1);
 const r2=await send({type:"PRA_PLAY_CHIME",volume:65});assert.equal(r2.played,true);assert.equal(creates,1);
 settings={liveEnabled:false};const disabled=await send({type:"PRA_PLAY_CHIME",volume:65});assert.equal(disabled.reason,"disabled");
 const test=await send({type:"PRA_PLAY_CHIME",test:true,volume:65},{id:"extension",url:"chrome-extension://extension/popup.html"});
 assert.equal(test.played,true);
 const invalid=await send({type:"PRA_PLAY_CHIME",test:true,volume:65});assert.equal(invalid.reason,"invalid-test-source");
 const muted=await send({type:"PRA_PLAY_CHIME",test:true,volume:0},{id:"extension",url:"chrome-extension://extension/popup.html"});assert.equal(muted.reason,"muted");
 assert.equal(requests,3);
 console.log("Extension audio routing, offscreen lifecycle and authorization tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
