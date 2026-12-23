/* Integration test: run the actual content script against a mocked Chrome/tab,
   exercising real mount, turn handling, manual RNG, diagnostics and gating. */
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const actual=require("../decision.js"),engine=require("../engine.js");
let currentTime=0,heartbeat,observerTick,messageHandler,storageHandler,button,number,host,reads=0,rolls=0;
let soundRequests=[],rangeState={status:"No matching cards",noCards:true};
let view={known:true,active:false,source:"waiting",actions:[],street:0,handId:"",cardsKey:"",heroFound:false};
const makeDoc={
 body:{append(el){el.isConnected=true;}},
 createElement(){
   host={style:{},isConnected:false,contains(){return false;},remove(){this.isConnected=false;},attachShadow(){
     button={dataset:{},title:"",addEventListener(type,fn){this.click=fn;}};
     number={textContent:"—"};
     return {innerHTML:"",querySelector(s){return s==="button"?button:number;}};
   }};return host;
 },addEventListener(){},removeEventListener(){}
};
const cfg={liveAuthorized:true,liveEnabled:true,autoRng:true,soundEnabled:false,profiles:{}};
const context={
 RangeEngine:engine,DecisionRng:{advance:actual.advance,roll(){return ++rolls;}},
 RangeSound:{ready:()=>false,close(){},play:()=>false,unlock:()=>Promise.resolve(false)},
 PokerTableAdapter:{readTurn(){reads++;return {...view};},read(){return {...rangeState};}},
 chrome:{runtime:{id:"extension",getManifest:()=>({version:"0.4.0"}),sendMessage:async m=>{soundRequests.push(m);return {ok:true,played:true,via:"extension"};},onMessage:{addListener(fn){messageHandler=fn;}}},
 storage:{local:{get:()=>Promise.resolve({praConfig:{}})},onChanged:{addListener(fn){storageHandler=fn;}}}},
 document:makeDoc,performance:{now:()=>currentTime},
 MutationObserver:class{constructor(fn){observerTick=fn;}observe(){}disconnect(){}},
 setInterval(fn){heartbeat=fn;return 1;},clearInterval(){},setTimeout(){return 2;},clearTimeout(){},Date:{now:()=>currentTime}
};
vm.runInNewContext(fs.readFileSync(require.resolve("../content.js"),"utf8"),context);
const change=cfg=>storageHandler({praConfig:{newValue:cfg}},"local");
function tick(next,dt=20){Object.assign(view,next);currentTime+=dt;heartbeat();}
function report(){let data;messageHandler({type:"PRA_TURN_DIAGNOSTICS"},{id:"extension"},d=>{data=d;});return data;}
(async()=>{
 await Promise.resolve();await Promise.resolve();
 assert.equal(reads,0,"no reading when monitoring disabled");
 change(cfg);assert.equal(number.textContent,"1");assert.equal(report().autoRolls,0);
 // Turn controls recognized with no cards, no seat, no player indicator.
 tick({active:true,source:"action-controls",actions:["fold","call"]});
 assert.equal(number.textContent,"2");assert.equal(report().autoRolls,1);
 tick({actions:["fold","call","raise"]});assert.equal(number.textContent,"2","control updates not new decisions");
 tick({active:false,source:"waiting",actions:[]},40);
 tick({active:true,source:"action-controls",actions:["fold","call"]},45);
 assert.equal(number.textContent,"2","transient disappearance doesn't reroll");
 tick({active:false,source:"other-player",actions:[]});
 tick({active:true,source:"action-controls",actions:["fold","call"]});
 assert.equal(number.textContent,"3");assert.equal(report().autoRolls,2);
 tick({street:3});assert.equal(number.textContent,"4");assert.equal(report().autoRolls,3);
 // Controls disappear long enough to end a turn even without seat markers.
 tick({active:false,source:"waiting",actions:[]});tick({},150);
 tick({active:true,source:"action-controls",actions:["fold","check"]});
 assert.equal(number.textContent,"5");assert.equal(report().autoRolls,4);
 button.click({stopPropagation(){}});assert.equal(number.textContent,"6");
 assert.equal(report().manualRolls,1);assert.equal(report().autoRolls,4);
 assert(!Object.hasOwn(report(),"cardsKey"),"no card contents in diagnostics");
 change({...cfg,liveEnabled:false});const before=reads;assert.equal(host.isConnected,false);
 assert.equal(report().monitoring,false);assert.equal(reads,before,"diagnostics do not read while disabled");
 // Range playback is now independent of game-page WebAudio.
 rangeState={status:"Ready",reason:"ready",cardsRead:2,cards:["As","Js"],position:"UTG",count:6,handId:"1"};
 change({...cfg,soundEnabled:true,soundVolume:65,profiles:{"6:UTG":{AJs:100}}});
 tick({},350);await new Promise(setImmediate);
 assert.equal(soundRequests.length,1);assert.equal(soundRequests[0].type,"PRA_PLAY_CHIME");
 assert.equal(soundRequests[0].volume,65);assert.equal(report().range.matched,true);
 assert.equal(report().playedAlerts,1);assert.equal(report().audioState,"played-extension");
 tick({},500);assert.equal(soundRequests.length,1,"one alert per deal");
 rangeState={...rangeState,cards:["2s","7d"],handId:"2"};
 tick({},100);tick({},350);assert.equal(report().range.matched,false);
 assert.equal(report().range.reason,"not-in-range");assert.equal(soundRequests.length,1);
 rangeState={...rangeState,position:"BTN",cards:["As","Js"],handId:"3"};
 tick({},100);tick({},350);assert.equal(report().range.reason,"no-saved-range");assert.equal(soundRequests.length,1);
 assert(!JSON.stringify(report()).includes("As"),"no hole cards in report");
 console.log("Full content-script turn/RNG and range-audio integration tests passed.");
})().catch(err=>{console.error(err);process.exitCode=1;});
