const assert=require("node:assert/strict");
const E=require("../engine.js");
assert.equal(E.ALL.length,169);assert.equal(new Set(E.ALL).size,169);
assert.equal(E.summarize(E.parseRange(E.ALL.join(",")).range).combos,1326);
assert.equal(E.handClass(["As","Js"]),"AJs");
assert.equal(E.handClass(["Jh","As"]),"AJo");
assert.equal(E.handClass(["10♣","Ts"]),"TT");
assert.equal(E.handClass(["As","As"]),null);
assert.equal(E.handClass(["As","Jx"]),null);
assert.deepEqual(Object.keys(E.parseRange("TT+").range),["AA","KK","QQ","JJ","TT"]);
assert.deepEqual(Object.keys(E.parseRange("A2s-A5s").range),["A5s","A4s","A3s","A2s"]);
assert.equal(E.parseRange("AJo+").range.AKo,100);
assert.equal(E.parseRange("AK").range.AKo,100);
assert.equal(E.parseRange("AK").range.AKs,100);
assert.equal(E.parseRange("KQs:50").range.KQs,50);
assert.equal(E.parseRange("AKs, AKs:0").range.AKs,undefined);
assert.equal(E.parseRange("AA:101, random, AAs").errors.length,3);
assert.equal(E.position(6,3,4),"SB");
assert.equal(E.position(6,3,0),"UTG");
assert.equal(E.position(2,1,1),"BTN/SB");
assert.equal(E.position(2,1,0),"BB");
for(let n=2;n<=10;n++){
  assert.equal(E.positions(n).length,n);
  for(let d=0;d<n;d++){
    assert.equal(E.position(n,d,d),n===2?"BTN/SB":"BTN");
    assert.equal(new Set(Array.from({length:n},(_,i)=>E.position(n,d,i))).size,n);
  }
}
assert.equal(E.findMatch({"6:BTN":{AJs:40}},6,"BTN",["As","Js"]).weight,40);
assert.equal(E.findMatch({"6:BTN":{AJs:40}},6,"BB",["As","Js"]).matched,false);
console.log("All engine tests passed.");
