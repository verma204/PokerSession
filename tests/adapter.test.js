/* Deterministic tests of DOM-reading logic using a minimal selector/geometry mock.
   fixture.html is also available for testing the same behavior in Chrome. */
const assert=require("node:assert/strict");
globalThis.RangeEngine=require("../engine.js");
const nodes=[];
class El {
  constructor(cls,rect={left:0,top:0,width:50,height:30},text="",tag="div",attrs={}){
    this.classes=cls.split(" ").filter(Boolean);this.rect=rect;this.children=[];this.parentElement=null;
    this.textContent=text;this.nodeType=1;this.isConnected=true;this.dataset={};this.tag=tag;this.attrs=attrs;this.disabled=false;
    this.classList={contains:c=>this.classes.includes(c)};
  }
  add(n){n.parentElement=this;this.children.push(n);return n;}
  remove(n){this.children=this.children.filter(x=>x!==n);n.parentElement=null;}
  getAttribute(name){return this.attrs[name]??null;}
  matches(s){return s.split(",").some(t=>{
    t=t.trim();
    if(t.startsWith("."))return this.classes.includes(t.slice(1));
    if(t===":disabled")return this.disabled;
    const m=t.match(/^\[([^=\]*]+)(\*?=)?(?:['"]([^'"]+)['"])?\]$/);
    if(m){
      const v=m[1]==="class"?this.classes.join(" "):this.attrs[m[1]];
      return m[2]==="*="?String(v||"").includes(m[3]):m[2]==="="?String(v)===m[3]:v!==undefined;
    }
    return t===this.tag;
  });}
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null;}
  querySelectorAll(s){return this.children.flatMap(n=>[...(n.matches(s)?[n]:[]),...n.querySelectorAll(s)]);}
  querySelector(s){return this.querySelectorAll(s)[0]||null;}
  getBoundingClientRect(){return this.rect;}
}
const body=new El("body");
const table=body.add(new El("table",{left:0,top:0,width:800,height:500}));
globalThis.document={querySelectorAll:s=>body.querySelectorAll(s),querySelector:s=>body.querySelector(s)};
globalThis.getComputedStyle=()=>({display:"block",visibility:"visible",opacity:"1"});
require("../table-adapter.js");
const A=globalThis.PokerTableAdapter;
function seat(i,n){
 const a=i*2*Math.PI/n;
 const p=table.add(new El("table-player"+(i===3?" you-player":""),{left:400+300*Math.cos(a)-25,top:250+180*Math.sin(a)-15,width:50,height:30}));
 p.add(new El("table-player-stack"));
 if(i===0)p.add(new El("dealer-button"));
 if(i===3){
  const w=p.add(new El("table-player-cards"));
  for(const r of ["A","J"]){const c=w.add(new El("card"));c.add(new El("value",undefined,r));c.add(new El("suit s",undefined,"♠"));}
 }
 return p;
}
const ps=Array.from({length:6},(_,i)=>seat(i,6));
let state=A.read();assert.equal(state.position,"UTG");assert.equal(state.count,6);assert.equal(RangeEngine.handClass(state.cards),"AJs");
const marker=ps[0].querySelector(".dealer-button");ps[0].remove(marker);
assert.equal(A.read().position,undefined);ps[0].add(marker);
const board=table.add(new El("card"));assert.equal(A.read().postflop,true);table.remove(board);
const cards=ps[3].querySelector(".table-player-cards");cards.classes.push("hide");assert.equal(A.read().noCards,true);cards.classes.pop();
const third=cards.add(new El("card"));assert.equal(A.read().noCards,true);cards.remove(third);
console.log("Mock table adapter tests passed.");
let decision=A.readTurn();assert.equal(decision.active,false);
ps[3].classes.push("decision-current");
decision=A.readTurn();assert.equal(decision.active,true);assert.equal(decision.street,0);
const flop=[table.add(new El("card")),table.add(new El("card")),table.add(new El("card"))];
decision=A.readTurn();assert.equal(decision.active,true);assert.equal(decision.street,3);
assert.equal(A.read().postflop,true);
for(const card of flop)table.remove(card);
ps[3].classes.pop();assert.equal(A.readTurn().active,false);
// Major regression: no recognized card ranks/suits, but hero marker must work.
cards.classes.push("hide");
ps[3].classes.push("decision-current");
assert.equal(A.readTurn().active,true);
assert.equal(A.readTurn().source,"hero-marker");
assert.equal(A.readTurn().cardsKey,"");
ps[3].classes.pop();

// Controls can be outside the table and independent of the hero markup.
const actions=body.add(new El("game-actions"));
const fold=actions.add(new El("btn",undefined,"Fold","button"));
const call=actions.add(new El("btn",undefined,"Call 12.5 BB","button"));
const raise=actions.add(new El("btn",undefined,"Raise to 50","button"));
assert.equal(A.readTurn().active,true);
assert.equal(A.readTurn().source,"action-controls");
assert.deepEqual(A.readTurn().actions,["fold","call","raise"]);
ps[3].classes=ps[3].classes.filter(x=>x!=="you-player");
assert.equal(A.readTurn().heroFound,false);
assert.equal(A.readTurn().active,true);
ps[1].classes.push("decision-current");
assert.equal(A.readTurn().active,false,"other player marker overrides pre-actions");
assert.equal(A.readTurn().source,"other-player");
ps[1].classes.pop();
call.disabled=true;raise.disabled=true;
assert.equal(A.readTurn().active,false,"disabled controls are not a decision");
call.disabled=false;raise.disabled=false;
actions.classes.push("pre-action-buttons");assert.equal(A.readTurn().active,false,"pre-action group ignored");
actions.classes.pop();
actions.classes.push("hide");assert.equal(A.readTurn().active,false,"hidden buttons ignored");
actions.classes.pop();
call.textContent="Call any";raise.textContent="Raise presets";
assert.equal(A.readTurn().active,false,"one real button insufficient");
call.textContent="Check";raise.textContent="Bet 1.50";
assert.equal(A.readTurn().active,true);
body.remove(actions);assert.equal(A.readTurn().active,false);assert.equal(A.readTurn().known,true);
body.add(actions);assert.equal(A.readTurn().active,true);
assert.equal(A.actionLabel("Fold (F)"),"fold");
assert.equal(A.actionLabel("Call 3.50"),"call");
assert.equal(A.actionLabel("Raise to 12"),"raise");
assert.equal(A.actionLabel("Check/Fold"),null);
assert.equal(A.actionLabel("Auto fold"),null);
assert.equal(A.actionLabel("Fold to any bet"),null);
console.log("Turn detection, missing-card, active-controls and pre-action tests passed.");
// Card and dealer variants that previously prevented audible range matches.
assert.equal(A.parseCardText("A ♠"),"As");
assert.equal(A.parseCardText("Ace of spades"),"As");
assert.equal(A.parseCardText("10♥"),"Th");
assert.equal(A.parseCardText("Queen diamonds"),"Qd");
assert.equal(A.parseCardText("face down"),null);
ps[3].classes.push("you-player");cards.classes=cards.classes.filter(c=>c!=="hide");
const ownCards=cards.querySelectorAll(".card");
ownCards[0].querySelector(".suit").classes=["suit","spades"];
ownCards[1].querySelector(".suit").classes=["suit","spades"];
assert.equal(RangeEngine.handClass(A.read().cards),"AJs");
ownCards[0].classes.push("face-down");
assert.equal(A.read().noCards,true);
ownCards[0].classes.pop();
ps[0].remove(marker);
const r=ps[0].getBoundingClientRect();
const external=table.add(new El("dealer-button",{left:r.left+10,top:r.top+8,width:15,height:15}));
assert.equal(A.read().position,"UTG","external visible dealer marker associated with clearly nearest seat");
table.remove(external);ps[0].add(marker);
const emptyBoard=table.add(new El("card placeholder"));
assert.equal(A.read().reason,"ready","board placeholders don't suppress preflop alert");table.remove(emptyBoard);
console.log("Alternative card/suit, external dealer and placeholder tests passed.");
