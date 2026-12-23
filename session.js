'use strict'
const $=s=>document.querySelector(s),db=chrome.storage.local,game=$('#game'),person=$('#person'),unit=$('#unit'),canvas=$('canvas')
let groups=new Map(),series=[],data=[],hover=null
const color=n=>n>0?'pos':n<0?'neg':''
const fmt=n=>n==null?'—':(n<0?'−':n>0?'+':'')+(unit.value==='Money'&&data[0]?.money?'$':'')+Math.abs(n).toFixed(2)+(unit.value==='BB'?' BB':'')
const msg=t=>$('#message').textContent=t
function options(el,list,value){
 el.replaceChildren(...list.map(([k,v])=>new Option(v,k)))
 if(list.some(([k])=>k===value))el.value=value
}
async function load(target=game.value){
 const raw=await db.get(null)
 $('#live').checked=!!raw.recordLogs
 groups=new Map()
 for(const [k,h] of Object.entries(raw))if(k.startsWith('sess/')){
  if(!groups.has(h.game))groups.set(h.game,[])
  groups.get(h.game).push(h)
 }
 for(const a of groups.values())a.sort((x,y)=>x.n-y.n)
 options(game,[...groups].map(([id,a])=>[id,(a[0].at?new Date(a[0].at).toLocaleDateString()+' · ':'')+id+' · '+a.length+' hands']),target)
 render()
}
function render(){
 const same=data[0]?.game===game.value
 data=groups.get(game.value)||[]
 const players=new Map(),bb=unit.value==='BB'
 let gaps=0,bad=0
 data.forEach((h,i)=>{
  if(i)gaps+=Math.max(0,h.n-data[i-1].n-1)
  const ok=h.valid&&(!bb||h.bb>0)
  if(!ok)bad++
  for(const r of h.players){
   if(!players.has(r.id))players.set(r.id,{id:r.id,name:r.name,N:0,net:0,valid:0,points:[],f:Array.from({length:5},()=>[0,0])})
   const p=players.get(r.id)
   p.N++
   if(ok){const diff=r.net/(bb?h.bb:1);p.net+=diff;p.valid++;p.points.push({value:p.net,n:h.n,diff})}
   r.stats?.forEach((x,j)=>{if(x!=null){p.f[j][0]+=x;p.f[j][1]++}})
  }
 })
 const all=[...players.values()].sort((a,b)=>b.net-a.net)
 for(const p of all)if(all.some(q=>q!==p&&q.name===p.name))p.label=p.name+' · '+p.id.slice(-5)
 options(person,all.map(p=>[p.id,p.label||p.name]),same?person.value:data.find(h=>h.hero)?.hero)
 const selected=players.get(person.value)
 const body=$('tbody');body.replaceChildren()
 for(const p of all){
  const row=body.insertRow()
  row.className=p===selected?'active':''
  row.onclick=()=>{person.value=p.id;render()}
  row.insertCell().textContent=p.label||p.name
  row.insertCell().textContent=p.N
  const net=row.insertCell();net.textContent=fmt(p.valid?p.net:null);net.className=color(p.net)
  for(const [n,d] of p.f){
   const c=row.insertCell();c.textContent=d?Math.round(100*n/d)+'%':'—'
   const sub=document.createElement('small');sub.textContent=n+' / '+d;c.append(sub)
  }
 }
 series=[{value:0},...selected?.points||[]];hover=null
 const m=$('#metrics');m.replaceChildren()
 for(const [label,v,cl] of [['Net result',fmt(selected?.valid?selected.net:null),color(selected?.net)],['Hands played',selected?.N||0],['Biggest win',fmt(series.length>1?Math.max(0,...series.slice(1).map(x=>x.diff)):null)],['Biggest loss',fmt(series.length>1?Math.min(0,...series.slice(1).map(x=>x.diff)):null)]]){
  const d=document.createElement('div'),s=document.createElement('strong');d.textContent=label;s.textContent=v;s.className=cl||'';d.append(s);m.append(d)
 }
 $('#remove').disabled=!selected
 $('#note').textContent=data.length?'Hands #'+data[0].n+'–'+data.at(-1).n+' · '+gaps+' missing within this range · '+bad+' excluded from net · '+data.filter(h=>h.live).length+' from visible logs. '+(bad||gaps?'Results are partial. ':'')+(data[0].money?'Dollar display assumes USD.':'Values shown in table units or BB.'):''
 draw()
}
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio,c=canvas.getContext('2d')
 canvas.width=w*d;canvas.height=h*d;c.scale(d,d)
 c.fillStyle='#a5b8c8';c.font='13px system-ui'
 $('#point').textContent=''
 if(series.length<2){c.textAlign='center';c.fillText(data.length?'No balanced hands to plot':'Import hands or try the demo',w/2,h/2);return}
 const values=series.map(x=>x.value),lo=Math.min(...values),hi=Math.max(...values)||(!lo?1:0)
 const X=i=>86+(w-102)*i/(series.length-1),Y=v=>12+(hi-v)*(h-52)/(hi-lo)
 c.textAlign='right'
 for(let j=0;j<=4;j++){
  const v=lo+(hi-lo)*j/4,y=Y(v)
  c.fillText(fmt(v).replace(' BB',''),78,y+4);c.fillStyle='#283b49';c.fillRect(86,y,w-102,1);c.fillStyle='#a5b8c8'
 }
 c.fillRect(86,Y(0),w-102,1)
 c.fillText('Start',110,h-10);c.fillText('Hand #'+series.at(-1).n,w-14,h-10)
 c.beginPath();values.forEach((v,i)=>c.lineTo(X(i),Y(v)))
 c.strokeStyle='#60e7bd';c.lineWidth=2;c.stroke()
 c.lineTo(X(values.length-1),Y(0));c.lineTo(86,Y(0));c.fillStyle='#60e7bd12';c.fill()
 const i=hover??series.length-1,p=series[i]
 c.fillStyle='#60e7bd';c.fillRect(X(i),10,1,h-48);c.beginPath();c.arc(X(i),Y(p.value),4,0,7);c.fill()
 $('#point').textContent='Hand #'+p.n+'   ·   '+fmt(p.diff)+'   ·   Running net '+fmt(p.value)
}
canvas.onpointermove=e=>{hover=Math.max(1,Math.min(series.length-1,Math.round((e.offsetX-86)/(canvas.clientWidth-102)*(series.length-1))));draw()}
canvas.onpointerleave=()=>{hover=null;draw()}
window.onresize=draw
game.onchange=person.onchange=unit.onchange=render
$('#live').onchange=async e=>{
 const enabled=e.target.checked
 if(enabled&&!(await db.get('praConfig')).praConfig?.liveAuthorized){e.target.checked=false;msg('Live capture requires table permission in the extension popup.');return}
 await db.set({recordLogs:enabled});msg(enabled?'Keep the English game log visible.':'Capture off.')
}
$('#file').onchange=async e=>{
 try{
  let last,count=0,skipped=0
  for(const file of e.target.files){
   const doc=JSON.parse(await file.text()),game=doc.gameId
   if(typeof game!=='string'||!game||!Array.isArray(doc.hands))throw Error('Choose a PokerNow hands JSON export.')
   const writes={}
   for(const h of doc.hands){
    const r=Tracker.hand(h,doc.playerId)
    if(!r){skipped++;continue}
    writes['sess/'+game+'/'+r.n]={...r,game,history:{players:h.players.map(({id,seat,stack,hand})=>({id,seat,stack,hand})),bb:h.bigBlind,events:h.events.map(({payload:{type,seat,value,cards}})=>[type,seat,value,type===9?cards:null])}}
   }
   await db.set(writes);count+=Object.keys(writes).length;last=game
  }
  await load(last);msg(count+' hands processed · '+skipped+' incomplete or invalid')
 }catch(err){msg('Import error — '+err.message)}
 e.target.value=''
}
$('#remove').onclick=async()=>{
 if(data.length&&confirm('Delete the selected session from local storage?'))await db.remove(data.map(h=>'sess/'+h.game+'/'+h.n))
}
$('#demo').onclick=async()=>{
 const game='Demo · 6 max',writes={}
 for(let n=1;n<=120;n++){
  const players=['You','Kai','Alex','Sam','Robin','Drew'].map((name,i)=>({name,id:name,net:0,stats:[0,0,null,null,null]}))
  let a=players[(n*7+Math.floor(n/4))%6],b=players[(players.indexOf(a)+1+n%5)%6]
  a.stats=[1,1,null,+(n%3!==0),null];b.stats=[1,0,0,null,n%3?+(n%2===0):null]
  a.net=(n%4===0?-1:1)*(1+n*17%29)/2;b.net=-a.net
  writes['sess/'+game+'/'+n]={game,n,valid:true,money:true,players,hero:'You',bb:.5}
 }
 await db.set(writes);await load(game);msg('Synthetic demo data')
}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&Object.keys(changes).some(k=>k.startsWith('sess/')))load()})
load()
if(typeof location!=='undefined') $('#review').onclick=()=>window.open('review.html?game='+encodeURIComponent(game.value)+'&player='+encodeURIComponent(person.value),'_blank')
