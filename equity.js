'use strict'
// Enumerate every board from the point betting closed. Suits occupy 13 bits each.
const Equity=(()=>{
 const ranks='23456789TJQKA',suits='cdhs'
 function card(s){
  const m=/^(10|[2-9TJQKA])([cdhs])$/i.exec(String(s))
  return m?13*suits.indexOf(m[2].toLowerCase())+ranks.indexOf(m[1].toUpperCase().replace('10','T')):-1
 }
 const top=m=>31-Math.clz32(m)
 function best(mask,n){
  let out=0
  while(n--){const bit=1<<top(mask);out|=bit;mask^=bit}
  return out
 }
 function straight(m){
  const run=m&(m>>1)&(m>>2)&(m>>3)&(m>>4)
  return run?top(run)+4:(m&4111)===4111?3:0
 }
 const unit=1<<22
 function rank(cards){
  let all=0,pair=0,trips=0,four=0,a=0,b=0,c=0,d=0
  for(let i=0;i<7;i++){
   const x=cards[i],bit=1<<(x%13)
   four|=trips&bit;trips|=pair&bit;pair|=all&bit;all|=bit
   if(x<13)a|=bit
   else if(x<26)b|=bit
   else if(x<39)c|=bit
   else d|=bit
  }
  const five=m=>{for(let i=0;i<4&&m;i++)m&=m-1;return m!==0}
  const flush=five(a)?a:five(b)?b:five(c)?c:five(d)?d:0
  if(flush&&straight(flush))return 8*unit+straight(flush)
  if(four)return 7*unit+top(four)*16+top(all^four)
  const t=top(trips),p=top(pair)
  if(trips&&(pair^(1<<t)))return 6*unit+t*16+top(pair^(1<<t))
  if(flush)return 5*unit+best(flush,5)
  if(straight(all))return 4*unit+straight(all)
  if(trips)return 3*unit+t*8192+best(all^(1<<t),2)
  if(pair&&(pair^(1<<p))){
   const q=top(pair^(1<<p))
   return 2*unit+p*256+q*16+top(all^(1<<p)^(1<<q))
  }
  return pair?unit+p*8192+best(all^pair,3):best(all,5)
 }
 function shares({hands,board}){
  const known=[...board,...hands.flat()]
  if(known.some(x=>!Number.isInteger(x)||x<0||x>51)||new Set(known).size!==known.length)throw Error('Invalid deck')
  const deck=Array.from({length:52},(_,i)=>i).filter(i=>!known.includes(i))
  const sets=hands.map(h=>[...h,...board]),wins=hands.map(()=>0),scores=hands.map(()=>0)
  let count=0
  function deal(i,k){
   if(k===7){
    let high=-1,ties=0
    for(let j=0;j<sets.length;j++){
     const s=scores[j]=rank(sets[j])
     if(s>high){high=s;ties=1}else if(s===high)ties++
    }
    for(let j=0;j<sets.length;j++)if(scores[j]===high)wins[j]+=1/ties
    count++;return
   }
   for(;i<=deck.length-(7-k);i++){
    for(let j=0;j<sets.length;j++)sets[j][k]=deck[i]
    deal(i+1,k+1)
   }
  }
  deal(0,2+board.length)
  return wins.map(w=>w/count)
 }
 // Only adjust a single contested pot with equal effective contributions.
 function spot(h,details){
  if(!h.history||!h.valid||!details?.some(p=>p.sd))return
  const rows=h.history.players.map(p=>({...p,total:0,paid:0,fold:false}))
  const seats=new Map(rows.map(p=>[p.seat,p]))
  let board=[],lock=null,award=0
  for(const [type,seat,v,cards] of h.history.events){
   if(type===9){
    const live=rows.filter(p=>!p.fold)
    if(!lock&&live.length>=2&&live.filter(p=>p.total>=p.stack&&p.stack>0).length>=live.length-1)lock=board.slice()
    board.push(...(Array.isArray(cards)?cards:[]))
    for(const p of rows)p.paid=0
    continue
   }
   const r=seats.get(seat)
   if(!r)continue
   if([2,3,7,8].includes(type)){
    if(lock)return
    r.total+=v-r.paid;r.paid=v
   }
   if(type===11){if(lock)return;r.fold=true}
   if(type===16)r.total-=v
   if(type===10)award+=v
  }
  if(!lock||![0,3,4].includes(lock.length)||board.length!==5)return
  const live=rows.filter(p=>!p.fold)
  if(live.some(p=>p.total!==live[0].total||!(p.stack>=p.total)||!Array.isArray(p.hand)||p.hand.length!==2))return
  if(rows.some(p=>p.total>live[0].total)||rows.reduce((s,p)=>s+p.total,0)!==award)return
  const hands=live.map(p=>p.hand.map(card)),known=[...board.map(card),...hands.flat()]
  if(known.includes(-1)||new Set(known).size!==known.length)return
  const divisor=h.money?100:1
  return {hands,board:lock.map(card),ids:live.map(p=>p.id),pot:award/divisor,cost:live[0].total/divisor}
 }
 return {rank,card,shares,spot}
})()
if(typeof module!=='undefined')module.exports=Equity
else if(typeof importScripts==='function')self.onmessage=({data})=>{
 const {key,hands,board}=data
 self.postMessage({key,shares:Equity.shares({hands,board})})
}
