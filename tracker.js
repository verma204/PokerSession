const Tracker=(()=>{
function hand(h,hero){
 const a=h.events.map(e=>e.payload)
 if(!a.some(e=>e.type===15)||!a.some(e=>e.type===10)||!Number(h.number))return
 const rows=new Map(),paid=new Map(),seen=new Set()
 for(const p of h.players){
  if(!p.id||!p.name||rows.has(p.seat)||seen.has(p.id))return
  rows.set(p.seat,{id:p.id,name:p.name,net:0,stats:[0,0,0,0,null,null,null]})
  seen.add(p.id)
 }
 let street=0,raises=0,last,first=true,facing=false
 let valid=!h.ante&&!h.straddleSeat&&!h.bombPot&&!h.sevenDeuceBounty
 const standard=h.gameType==='th'&&!h.bombPot&&!h.doubleBoard&&!h.straddleSeat
 for(const {type:t,seat:s,value:v} of a){
  if(t===9){street++;paid.clear();continue}
  if([12,14,15].includes(t))continue
  const r=rows.get(s)
  if(!r||![0,2,3,7,8,10,11,16].includes(t)){valid=false;continue}
  const f=r.stats
  if([2,3,7,8,10,16].includes(t)){
   if(!Number.isFinite(v)||v<0)valid=false
   if(t===10||t===16)r.net+=v
   else{
    const old=paid.get(s)||0
    if(v<old)valid=false
    r.net-=v-old;paid.set(s,v)
   }
  }
  if(!street){
   if(t===7||t===8)f[0]=1
   if(raises===1&&s!==last&&[7,8,11].includes(t)&&f[4]===null)f[4]=+(t===8)
   if(t===8){raises++;last=s;f[1]=1}
  }else if(street===1&&last!=null){
   if(first&&s===last&&[0,8].includes(t)){f[5]=+(t===8);facing=t===8;first=false;continue}
   if(facing&&s!==last&&[7,8,11].includes(t))f[6]=+(t===11)
   if(t===8){first=false;facing=false}
  }
 }
 const players=[...rows.values()]
 if(Math.abs(players.reduce((sum,p)=>sum+p.net,0))>1e-6)valid=false
 for(const p of players){
  if(!valid)p.net=null
  else p.net/=h.cents?100:1
  if(!standard)p.stats=null
  else p.stats.splice(2,2)
 }
 return {n:+h.number,players,hero,bb:h.bigBlind/(h.cents?100:1),money:!!h.cents,valid,at:h.startedAt}
}
// Visible English PokerNow log. Only commit complete, reconciled hands.
function parse(lines){
 let h,byId,byName,out=[]
 const num=x=>Math.round(Number(x.replace(/,/g,''))*100)
 for(const line of lines){
  const l=line.trim().replace(/[“”]/g,'"').replace(/^(?:\d{1,2}:){1,2}\d{2}\s+(?:AM |PM )?/i,'')
  const start=l.match(/starting hand #(\d+)/i)
  if(start){h={number:start[1],players:[],events:[],gameType:'th',cents:true};byId=new Map;byName=new Map;continue}
  if(!h)continue
  if(/ending hand/i.test(l)){
   if(l.match(/ending hand #(\d+)/i)?.[1]===h.number&&!h.bad){
    h.events.push({payload:{type:15}})
    const r=hand(h)
    if(r?.valid&&r.players.length>=2&&r.bb>0)out.push(r)
   }
   h=null;continue
  }
  if(/^Player stacks/i.test(l)){
   for(const m of l.matchAll(/#(\d+)\s+"([^"]+)"\s*\(/g)){
    const parts=m[2].split(' @ '),id=parts.length>1?parts.pop():null,name=parts.join(' @ '),seat=+m[1]
    h.players.push({name,id:id||name,seat});byId.set(id||name,seat);byName.set(m[2],seat)
   }
   continue
  }
  const push=(type,seat,value)=>h.events.push({payload:{type,seat,value}})
  if(/^(Flop|Turn|River)\b/i.test(l)){push(9);continue}
  if(/straddle|bomb pot|omaha|posts an ante|second run/i.test(l)){h.bad=true;continue}
  const refund=l.match(/^Uncalled bet of ([\d,.]+) returned to "([^"]+)"/i)
  if(refund){push(16,byName.get(refund[2]),num(refund[1]));continue}
  const m=l.match(/^"([^"]+)"\s+(.+)$/)
  if(!m)continue
  const s=byName.get(m[1])??byId.get(m[1].split(' @ ')[1])
  const x=m[2].toLowerCase()
  if(x.startsWith('checks'))push(0,s)
  else if(x.startsWith('folds'))push(11,s)
  else {
   const b=x.match(/^(posts (?:a |the )?(?:small|big) blind(?: of)?|calls|bets|raises to|collected|received)\s+[$]?([\d,.]+)/)
   if(!b){if(!/^(shows|does not show|mucks)/.test(x))h.bad=true;continue}
   const t=b[1].includes('small')?3:b[1].includes('big')?2:b[1]==='calls'?7:b[1]==='collected'?10:b[1]==='received'?16:8
   if(t===2)h.bigBlind=num(b[2])
   push(t,s,num(b[2]))
  }
 }
 return out
}
return {hand,parse}
})()
if(typeof module!=='undefined')module.exports=Tracker
