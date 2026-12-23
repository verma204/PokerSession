const assert=require("node:assert/strict");
const D=require("../decision.js");
let state=null;
const tick=(view,fresh)=>{const r=D.advance(state,view);assert.equal(r.fresh,fresh);state=r.state;};
const view=(active,street=0,handId="1",cardsKey="As-Js")=>({known:true,active,street,handId,cardsKey});
tick(view(false),false);
tick(view(true),true);
tick(view(true),false); // unchanged DOM
tick({known:false},false); // temporary loss of recognition
tick(view(true),false);
tick(view(false),false);
tick(view(true),true); // same street, new decision
tick(view(true,3),true); // changed street, continuous active marker
tick(view(true,3),false);
tick(view(true,4),true);
tick(view(true,5),true);
tick(view(true,0,"2","Ac-Kh"),true); // changed hand
tick(view(true,0,"",""),false); // missing metadata doesn't generate RNG
tick(view(true,0,"2","Ac-Kh"),false); // restored metadata no extra roll
assert.equal(D.roll({getRandomValues(a){a[0]=0;return a;}}),1);
assert.equal(D.roll({getRandomValues(a){a[0]=99;return a;}}),100);
let calls=0;assert.equal(D.roll({getRandomValues(a){a[0]=calls++===0?4294967295:9;return a;}}),10);assert.equal(calls,2);
for(let i=0;i<10000;i++){let r=D.roll();assert(Number.isInteger(r)&&r>=1&&r<=100);}
console.log("Decision and RNG tests passed.");
