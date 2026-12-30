'use strict'
// The live reader and exported histories use the same street-total event format.
const ActionLines=(()=>{
 const streets=['Preflop','Flop','Turn','River']
 const round=n=>Number(n.toFixed(2))
 const colors={X:'#c5d3e2',F:'#95a4ba',C:'#67e7b0',L:'#67e7b0',R:'#fa92d9',B:'#ffc466',AI:'#fc8088','?':'#ffb972'}
 function decode(events,bb,stacks=new Map()){
  const paid=new Map(),total=new Map(),rows=[]
  let street=0,pot=0,high=0,raises=0,limps=0,gap=false
  for(const [t,id,v,allIn] of events){
   if(t===9){street++;paid.clear();high=0;continue}
   if(t===15||t===12||t===14)continue
   if(street>3)continue
   const was=paid.get(id)||0,due=Math.max(0,high-was)
   let code,verb,size='',pct=null,blind=false
   const chips=[2,3,7,8].includes(t)
   if(t===3||t===2){code=t===3?'SB':'BB';verb=code;blind=true}
   else if(t===11){code='F';verb='Fold'}
   else if(t===0){code='X';verb='Check'}
   else if(t===7){
    const limp=!street&&!raises
    if(limp)limps++
    code=limp?'L':'C';verb=limp?'Limp':'Call'
   }else if(t===8){
    if(!street){
     raises++
     code=raises===1?(limps?'ISO':'R'):(raises+1)+'B'
     verb='Raise to';size=round(v/bb)
    }else{
     code=high?'R':'B';verb=high?'Raise to':'Bet'
     // After calling, the extra chips are the raise, relative to the new pot.
     pct=!gap&&pot+due>0?Math.round(100*(v-high)/(pot+due)):null
     size=pct??'?'
    }
   }else if(t===16){pot-=v;continue}
   else if(t===10)continue
   else{gap=true;code='?';verb='Action unclear'}
   if(chips){
    if(!Number.isFinite(v)||v<was||!(bb>0)){gap=true;code='?';verb='Amount unclear';size=''}
    else{
     total.set(id,(total.get(id)||0)+v-was)
     pot+=v-was;paid.set(id,v);high=Math.max(high,v)
     if(!blind&&(allIn===true||total.get(id)===stacks.get(id))){code='AI';verb='All-in to';size=round(v/bb)}
    }
   }
   const amount=chips&&Number.isFinite(v)&&bb>0?' '+round((t===7&&code!=='AI'?v-was:v)/bb)+' BB':''
   const detail=verb+amount+(pct==null?'':' · '+pct+'% pot')
   const color=code==='B'&&pct>100?'#c39aff':code==='B'&&pct>=75?'#ff8c74':colors[code]||colors.R
   rows.push({id,street,code,size,detail,blind,color,bbSize:chips&&bb>0?round(v/bb):null})
  }
  return {rows,street:Math.min(3,street)}
 }
 function format(log,id,mode='full',sizing='pot'){
  const stages=[],own=log.rows.filter(r=>r.id===id||r.id==null)
  const fold=own.find(r=>r.code==='F')
  const end=fold?.street??log.street
  for(let i=mode==='street'?end:0;i<=end;i++){
   const parts=[]
   for(const r of own.filter(r=>r.street===i&&!r.blind)){
    const n=sizing==='none'?'':sizing==='bb'&&r.size!==''&&r.bbSize!=null?r.bbSize:r.size
    const join=parts.length&&!['X','L'].includes(parts.at(-1).code)&&sizing!=='none'?'‑':''
    parts.push({...r,text:join+r.code+n})
   }
   stages.push({street:i,parts,text:parts.map(p=>p.text).join('')||'·'})
  }
  return {stages,folded:!!fold,text:stages.map(g=>g.text).join(' │ ')}
 }
 function paint(doc,node,line){
  node.replaceChildren()
  line.stages.forEach((g,i)=>{
   const span=doc.createElement('span')
   span.title=streets[g.street]+' · '+(g.parts.map(p=>p.detail).join(' → ')||'No action yet')
   if(i)span.style.borderLeft='1px solid #476077'
   if(!g.parts.length)span.textContent='·'
   for(const p of g.parts){
    const piece=doc.createElement('b');piece.textContent=p.text;piece.style.color=p.color;span.append(piece)
   }
   node.append(span)
  })
 }
 return {decode,format,paint,streets}
})()
if(typeof module!=='undefined')module.exports=ActionLines
