const assert=require("node:assert/strict");
const starts=[],stops=[],levels=[],freqs=[];
class MockAudio {
 constructor(){this.state="suspended";this.currentTime=3;this.destination={};}
 resume(){this.state="running";return Promise.resolve();}
 close(){this.state="closed";return Promise.resolve();}
 createOscillator(){return {type:"",frequency:{setValueAtTime:(f,t)=>freqs.push(f)},connect(){},start:t=>starts.push(t),stop:t=>stops.push(t)};}
 createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime:v=>levels.push(v),exponentialRampToValueAtTime(){}},connect(){}};}
}
globalThis.AudioContext=MockAudio;
require("../audio.js");
const S=globalThis.RangeSound;
(async()=>{
 assert.equal(S.play(),false);
 assert.equal(await S.unlock(),true);
 assert.equal(S.ready(),true);
 assert.equal(S.play(50),true);
 assert.deepEqual(freqs,[740,1050]);
 assert.equal(starts.length,2);assert.equal(stops.length,2);
 assert.equal(levels[0],0.16);
 assert.equal(S.play(0),true);assert.equal(starts.length,2);
 S.close();assert.equal(S.ready(),false);
 console.log("Audio envelope and mute tests passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
