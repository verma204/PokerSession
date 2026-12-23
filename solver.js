if(typeof importScripts==="function")importScripts("engine.js")
// River Hold'em, one fixed bet size per player, no raises. CFR+ with linear averaging.
const E=typeof require==='function'?require('./engine'):RangeEngine
const deck=E.RANKS.flatMap(r=>[...'cdhs'].map(s=>r+s))
function score(cards){
 const ranks=cards.map(c=>14-E.RANKS.indexOf(c[0])).sort((a,b)=>b-a)
 const freq=r=>ranks.filter(x=>x===r).length
 const distinct=[...new Set(ranks)],groups=distinct.slice().sort((a,b)=>freq(b)-freq(a))
 const code=(cat,a)=>Array.from({length:5},(_,i)=>a[i]||0).reduce((n,r)=>15*n+r,cat)
 function straight(a){
  const v=[...new Set(a)];if(v[0]===14)v.push(1)
  return v.find((r,i)=>r-v[i+4]===4)
 }
 const flush=[...'cdhs'].map(s=>cards.filter(c=>c[1]===s)).find(a=>a.length>=5)?.map(c=>14-E.RANKS.indexOf(c[0])).sort((a,b)=>b-a)
 if(flush&&straight(flush))return code(8,[straight(flush)])
 const [a,b]=groups,rest=distinct.filter(r=>r!==a&&r!==b)
 if(freq(a)===4)return code(7,[a,distinct.find(x=>x!==a)])
 if(freq(a)===3&&freq(b)>=2)return code(6,[a,b])
 if(flush)return code(5,flush)
 if(straight(distinct))return code(4,[straight(distinct)])
 if(freq(a)===3)return code(3,groups.slice(0,3))
 if(freq(b)===2)return code(2,[a,b,rest[0]])
 if(freq(a)===2)return code(1,groups.slice(0,4))
 return code(0,distinct)
}
function solve({board,hole,oop,ip,pot,bet,role,kind,steps=500}){
 if(new Set([...board,...hole]).size!==7||![...board,...hole].every(c=>deck.includes(c))||!(pot>0&&bet>0))throw Error('Invalid cards or pot')
 const ranges=[oop,ip].map(s=>{
  if(s.trim()==='*')return Object.fromEntries(E.ALL.map(k=>[k,100]))
  const {range,errors}=E.parseRange(s)
  if(errors.length)throw Error('Invalid range '+errors.join(' '))
  return range
 })
 const hands=[]
 for(let i=0;i<52;i++)for(let j=i+1;j<52;j++){
  const pair=[deck[i],deck[j]]
  if(pair.some(c=>board.includes(c)))continue
  const k=E.handClass(pair),w=ranges.map(r=>(r[k]||0)/100)
  if(w[0]||w[1])hands.push({i,j,w,hero:pair.every(c=>hole.includes(c)),rank:score(board.concat(pair))})
 }
 hands.sort((a,b)=>a.rank-b.rank)
 const hero=hands.findIndex(h=>h.hero)
 if(!hands[hero]?.w[role])throw Error('Outside selected range')
 const n=hands.length,arr=()=>new Float64Array(n)
 // For each hand accumulate eligible opponent mass and showdown shares, removing blockers.
 const total=new Float64Array(53),low=new Float64Array(53),tie=new Float64Array(53)
 function add(a,h,w){a[52]+=w;a[h.i]+=w;a[h.j]+=w}
 function mass(a,h){return a[52]-a[h.i]-a[h.j]}
 function sum(weights){
  total.fill(0);low.fill(0)
  const m=arr(),win=arr()
  for(let k=0;k<n;k++)add(total,hands[k],weights[k])
  for(let k=0,end;k<n;k=end){
   end=k;tie.fill(0)
   while(end<n&&hands[end].rank===hands[k].rank){add(tie,hands[end],weights[end]);end++}
   for(let l=k;l<end;l++){
    const h=hands[l]
    m[l]=mass(total,h)+weights[l]
    win[l]=mass(low,h)+(mass(tie,h)+weights[l])/2
   }
   for(let l=k;l<end;l++)add(low,hands[l],weights[l])
  }
  return {m,win}
 }
 const W=[0,1].map(r=>Float64Array.from(hands,h=>h.w[r]))
 const base=W.map(sum)
 // nodes: OOP bet, IP call, IP bet after check, OOP call after check
 const nodes=Array.from({length:4},()=>({p:arr().fill(.5),r:arr(),s:arr(),avg:arr(),den:arr(),a:arr(),b:arr()}))
 const [A,B,C,D]=nodes
 const weighted=(r,f)=>sum(W[r].map((w,k)=>w*f(k)))
 const call=(u,k)=>u.win[k]*(pot+2*bet)-u.m[k]*bet
 let faced
 for(let t=1;t<=steps+1;t++){
  if(t>steps)for(const o of nodes)for(let i=0;i<n;i++)o.p[i]=o.den[i]?o.avg[i]/o.den[i]:.5
  const lead=weighted(0,k=>A.p[k]),check=weighted(0,k=>1-A.p[k])
  const callLead=weighted(1,k=>B.p[k]),probe=weighted(1,k=>C.p[k])
  const checkCall=weighted(0,k=>(1-A.p[k])*D.p[k])
  faced=[base[1],lead,check,probe]
  for(let k=0;k<n;k++){
   B.b[k]=call(lead,k);D.b[k]=call(probe,k)
   C.a[k]=pot*check.win[k]
   C.b[k]=pot*(check.m[k]-checkCall.m[k])+call(checkCall,k)
   A.a[k]=pot*(base[1].win[k]-probe.win[k])+(t>steps?Math.max(0,D.b[k]):D.p[k]*D.b[k])
   A.b[k]=pot*(base[1].m[k]-callLead.m[k])+call(callLead,k)
  }
  if(t>steps)break
  for(let k=0;k<n;k++){
   const reach=1-A.p[k]
   for(const o of nodes){
    const p=o.p[k],weight=t*(o===D?reach:1),diff=o.b[k]-o.a[k]
    o.avg[k]+=weight*p;o.den[k]+=weight
    o.r[k]=Math.max(0,o.r[k]-p*diff);o.s[k]=Math.max(0,o.s[k]+(1-p)*diff)
    o.p[k]=o.r[k]+o.s[k]?o.s[k]/(o.r[k]+o.s[k]):.5
   }
  }
 }
 const o=nodes[kind],d=faced[kind].m[hero]
 if(d<1e-6||d/base[1-role].m[hero]<.001||kind===3&&1-A.p[hero]<.001)throw Error('Negligible model reach')
 return {ev:[o.a[hero]/d,o.b[hero]/d],freq:o.p[hero]}
}
if(typeof module!=='undefined')module.exports={solve,score}
else self.onmessage=e=>{try{postMessage(solve(e.data))}catch(err){postMessage({error:err.message})}}
