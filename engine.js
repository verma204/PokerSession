/* Pure range/position engine, shared by the editor and the table adapter. */
(function (root) {
  "use strict";
  const RANKS = "AKQJT98765432".split("");
  const layouts = {
    2: ["BTN/SB","BB"],
    3: ["BTN","SB","BB"],
    4: ["BTN","SB","BB","CO"],
    5: ["BTN","SB","BB","HJ","CO"],
    6: ["BTN","SB","BB","UTG","HJ","CO"],
    7: ["BTN","SB","BB","UTG","LJ","HJ","CO"],
    8: ["BTN","SB","BB","UTG","MP","LJ","HJ","CO"],
    9: ["BTN","SB","BB","UTG","UTG+1","MP","LJ","HJ","CO"],
    10:["BTN","SB","BB","UTG","UTG+1","UTG+2","MP","LJ","HJ","CO"]
  };
  function positions(n) { return layouts[n] ? [...layouts[n]] : []; }
  function position(n, dealerIndex, heroIndex) {
    if (!layouts[n] || !Number.isInteger(dealerIndex) || !Number.isInteger(heroIndex) || dealerIndex < 0 || heroIndex < 0 || dealerIndex >= n || heroIndex >= n) return null;
    return layouts[n][(heroIndex - dealerIndex + n) % n];
  }
  function cell(i,j) { return i===j ? RANKS[i]+RANKS[j] : i<j ? RANKS[i]+RANKS[j]+"s" : RANKS[j]+RANKS[i]+"o"; }
  const ALL = RANKS.flatMap((_,i)=>RANKS.map((_,j)=>cell(i,j)));
  const COMBOS = h => h.length===2 ? 6 : h.endsWith("s") ? 4 : 12;
  function cardCode(value) {
    const s = String(value).trim().replace(/10/i,"T").replace(/[♠♥♦♣]/g,c=>({"♠":"s","♥":"h","♦":"d","♣":"c"}[c]));
    const m=s.match(/^([AKQJT2-9])([shdc])$/i);
    return m ? m[1].toUpperCase()+m[2].toLowerCase() : null;
  }
  function handClass(cards) {
    if (!Array.isArray(cards)||cards.length!==2) return null;
    const a=cardCode(cards[0]),b=cardCode(cards[1]);
    if (!a||!b||a===b) return null;
    const [x,y]=[a,b].sort((c,d)=>RANKS.indexOf(c[0])-RANKS.indexOf(d[0]));
    return x[0]===y[0] ? x[0]+y[0] : x[0]+y[0]+(x[1]===y[1]?"s":"o");
  }
  function single(token) {
    const m=token.match(/^([AKQJT2-9])([AKQJT2-9])([so]?)$/i);
    if(!m) return null;
    let a=m[1].toUpperCase(),b=m[2].toUpperCase(),s=m[3].toLowerCase();
    if(RANKS.indexOf(a)>RANKS.indexOf(b)) [a,b]=[b,a];
    if(a===b) return s ? null : [a+b];
    return s ? [a+b+s] : [a+b+"s",a+b+"o"];
  }
  function expansion(token) {
    if(token.endsWith("+")) {
      const base=single(token.slice(0,-1)); if(!base)return null;
      return base.flatMap(h=>{
        const i=RANKS.indexOf(h[0]), j=RANKS.indexOf(h[1]);
        if(i===j)return RANKS.slice(0,i+1).map(r=>r+r);
        return RANKS.slice(i+1,j+1).map(r=>h[0]+r+h[2]);
      });
    }
    if(token.includes("-")){
      const pieces=token.split("-"); if(pieces.length!==2)return null;
      const a=single(pieces[0]),b=single(pieces[1]); if(!a||!b||a.length!==b.length)return null;
      const out=[];
      for(let k=0;k<a.length;k++){
        const x=a[k],y=b[k];
        if(x.length===2&&y.length===2){
          const lo=Math.min(RANKS.indexOf(x[0]),RANKS.indexOf(y[0])),hi=Math.max(RANKS.indexOf(x[0]),RANKS.indexOf(y[0]));
          out.push(...RANKS.slice(lo,hi+1).map(r=>r+r));
        } else if(x.length===3&&y.length===3&&x[0]===y[0]&&x[2]===y[2]){
          const lo=Math.min(RANKS.indexOf(x[1]),RANKS.indexOf(y[1])),hi=Math.max(RANKS.indexOf(x[1]),RANKS.indexOf(y[1]));
          out.push(...RANKS.slice(lo,hi+1).map(r=>x[0]+r+x[2]));
        }else return null;
      }
      return out;
    }
    return single(token);
  }
  function parseRange(input) {
    const range={}, errors=[];
    for(const token of String(input).trim().split(/[\s,;]+/).filter(Boolean)){
      const m=token.match(/^([^:]+)(?::(\d+(?:\.\d+)?)(%)?)?$/);
      if(!m){errors.push(token);continue;}
      const weight=m[2]===undefined?100:Number(m[2]);
      const hands=expansion(m[1]);
      if(!hands || weight<0 || weight>100){errors.push(token);continue;}
      for(const h of hands) { if(weight===0)delete range[h];else range[h]=weight; }
    }
    return {range,errors};
  }
  function formatRange(range) { return ALL.filter(h=>range[h]>0).map(h=>range[h]===100?h:h+":"+range[h]).join(", "); }
  function summarize(range) {
    const set=ALL.filter(h=>range[h]>0);
    const combos=set.reduce((sum,h)=>sum+COMBOS(h),0);
    const weighted=set.reduce((sum,h)=>sum+COMBOS(h)*range[h]/100,0);
    return {classes:set.length,combos,weighted,percent:weighted/1326*100};
  }
  function key(n,p) {return n+":"+p;}
  function findMatch(profiles,n,p,cards) {
    const hand=handClass(cards),range=profiles?.[key(n,p)]||{};
    const weight=hand ? Number(range[hand])||0 : 0;
    return {hand,weight,matched:weight>0};
  }
  const api={RANKS,ALL,COMBOS,positions,position,cell,cardCode,handClass,parseRange,formatRange,summarize,key,findMatch};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.RangeEngine=api;
})(globalThis);
