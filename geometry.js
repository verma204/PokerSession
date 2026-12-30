'use strict'
const BetGeometry=(()=>{
 function sizes(pot,stack,count=3){
  if(![pot,stack].every(x=>Number.isFinite(x)&&x>0)||![1,2,3].includes(count))return []
  return Array.from({length:count},(_,i)=>{
   const n=i+1,fraction=Math.expm1(Math.log1p(2*stack/pot)/n)/2
   return {n,percent:100*fraction,amount:n===1?stack:pot*fraction}
  })
 }
 function parse(text){
  const m=String(text||'').trim().match(/^(?:total(?: pot)?|pot)?\s*[: ]?\s*([$€£]?)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(BB)?$/i)
  if(!m||m[1]&&m[3])return
  return {value:Number(m[2].replace(/,/g,'')),unit:m[3]?'BB':m[1]||'chips'}
 }
 function live(frame,trace,doc,visible){
  const count=({3:3,4:2,5:1})[frame.board]
  if(!count||!trace||trace.events.some(([t])=>t===-1))return
  const active=new Set(trace.names),paid=new Map()
  let pot=0,streets=0
  for(const [t,id,v] of trace.events){
   if(t===11)active.delete(id)
   if(t===9){paid.clear();streets++}
   if([2,3,7,8].includes(t)){
    const prior=paid.get(id)||0
    if(!Number.isFinite(v)||v<prior)return
    pot+=v-prior;paid.set(id,v)
   }
  }
  if(streets!==frame.board-2||paid.size||active.size!==2||!(pot>0))return
  const seats=frame.seats.filter(s=>active.has(s.name))
  if(seats.length!==2||seats.some(s=>s.folded||s.winner||s.allIn||s.bet!==0))return
  const first=(root,q)=>[...root.querySelectorAll(q)].find(visible)
  const stacks=seats.map(s=>{
   const el=first(s.el,'.table-player-stack, .player-stack, .table-player-stack-value')
   const lines=(s.el.innerText||'').trim().split('\n').map(x=>x.trim())
   const pos=lines.indexOf(s.name)
   return parse(el?.innerText)||(pos>=0?parse(lines.slice(pos+1).join(' ')):undefined)
  })
  if(stacks.some(x=>!x||x.value<=0)||stacks[0].unit!==stacks[1].unit)return
  const unit=stacks[0].unit
  const node=first(doc,'.table-pot-size, .table-pot-value, .table-pot .value, .table-pot, .pot-size')
  const shown=parse(node?.innerText)
  if(shown){
   if(shown.unit!==unit||Math.abs(shown.value-pot)>0.05)return
   pot=shown.value
  }else if((unit==='BB')!==!!trace.inBB||(trace.inBB&&trace.bb!==1))return
  const stack=Math.min(...stacks.map(x=>x.value))
  return {pot,stack,unit,sizes:sizes(pot,stack,count)}
 }
 function label({n,percent,amount},unit){
  const value=Number(amount.toFixed(2))
  return n+'e '+Number(percent.toFixed(1))+'% · '+(unit==='BB'||unit==='chips'?value+' '+unit:unit+value)
 }
 return {sizes,live,label,parse}
})()
if(typeof module!=='undefined')module.exports=BetGeometry
