(()=>{
 const labels=['VPIP','PFR','3B','CB','FCB']
 const titles=['Voluntarily put money in preflop','Preflop raise','3-bet','Flop continuation bet','Fold to flop continuation bet']
 const normalize=s=>String(s||'').trim().replace(/\s+/g,' ')
 // Resolve a seat against this game's identities first. Never join accounts by name.
 function index(raw,game,all,samples=[]){
  const local=new Map(),globalNames=new Map(),stats=new Map()
  function remember(map,p){
   const name=normalize(p.name)
   map.set(name,map.has(name)&&map.get(name)!==p.id?null:p.id)
  }
  for(const [key,h] of Object.entries(raw)){
   if(!key.startsWith('sess/')||(!all&&h.game!==game))continue
   for(const p of h.players){
    remember(globalNames,p)
    if(h.game===game)remember(local,p)
    if(!p.stats||p.stats.length!==5)continue
    if(!stats.has(p.id))stats.set(p.id,{hands:0,f:labels.map(()=>[0,0])})
    const r=stats.get(p.id);r.hands++
    p.stats.forEach((v,i)=>{if(v===0||v===1){r.f[i][0]+=v;r.f[i][1]++}})
   }
  }
  // Table labels alone cannot identify an account across games.
  const live=new Map()
  for(const h of samples){
   if(h.n&&raw['sess/'+game+'/'+h.n])continue
   for(const p of h.players){
    const name=normalize(p.name)
    if(!live.has(name))live.set(name,{hands:0,f:labels.map(()=>[0,0])})
    const r=live.get(name);r.hands++
    p.stats.forEach((v,i)=>{if(v===0||v===1){r.f[i][0]+=v;r.f[i][1]++}})
   }
  }
  return name=>{
   name=normalize(name)
   const current=local.has(name),id=(current?local:globalNames).get(name)
   const a=stats.get(id),b=live.get(name)
   const combined=a&&b?{hands:a.hands+b.hands,f:a.f.map(([y,n],i)=>[y+b.f[i][0],n+b.f[i][1]])}:a||b
   return {id,stats:id===null?undefined:combined,inferred:!current&&!!id}
  }
 }
 function cell(i,[yes,n]){
  const value=n?Math.round(100*yes/n):null
  const low=[18,12,5,40,35],high=[35,25,10,70,65]
  return {text:n?String(value):'—',tip:titles[i]+' · '+yes+' / '+n+(n?' ('+value+'%)':''),color:n<10?'#bdcbd6':value<low[i]?'#79c5ff':value>=high[i]?'#ffba74':'#6de4bd'}
 }
 if(typeof module!=='undefined'){module.exports={index,cell};return}
 const db=chrome.storage.local,panels=new Map()
 let raw={},game='',lookup=()=>({}),host,shadow,status,drag,revision=0,loaded=false,feed=''
 const active=()=>raw.hudOn&&raw.praConfig?.liveAuthorized===true
 const watcher=typeof LiveTable==='undefined'?null:LiveTable.create()
 let samples=[],tableStatus='',pending=false
 function observeTable(){
  pending=false
  if(!watcher||!loaded||!active()||!raw.recordLogs||document.hidden||!game||game!==location.pathname.split('/')[2]){
   watcher?.reset();tableStatus='';return
  }
  try{
   const result=watcher.observe(LiveTable.read(document,PokerTableAdapter))
   tableStatus=result.status
   const h=result.hand
   if(h&&(!h.n||(!raw['sess/'+game+'/'+h.n]&&!samples.some(x=>x.n===h.n)))){
    samples.push(h);reindex();draw()
   }
  }catch{watcher.reset();tableStatus='Table unavailable · reload tab'}
 }
 if(watcher){
  new MutationObserver(()=>{
   if(!pending&&active()&&raw.recordLogs&&!document.hidden){
    pending=true;requestAnimationFrame(observeTable)
   }
  }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-hand-number']})
  document.addEventListener('visibilitychange',()=>{watcher.reset();tableStatus=''})
 }
 function create(){
  host=document.createElement('div')
  host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483645!important;pointer-events:none!important;'
  document.documentElement.append(host)
  shadow=host.attachShadow({mode:'closed'})
  const css=document.createElement('style')
  css.textContent='*{box-sizing:border-box}article,aside{position:absolute;background:#0b1726f5;color:#f3f7fb;box-shadow:0 2px 8px #0006;border:1px solid #ffffff24;border-radius:6px;font:11px/1.2 system-ui;pointer-events:auto;user-select:none}article{width:162px;transform-origin:0 0;padding:3px 4px 4px;font-variant-numeric:tabular-nums}header{display:flex;justify-content:space-between;cursor:grab;touch-action:none;color:#b8d2df;font-size:10px;gap:5px;margin-bottom:3px}header:active{cursor:grabbing}header span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}header b{white-space:nowrap;color:#86efd4}section{display:flex;text-align:center}section div{flex:1;cursor:help;font-size:9px;color:#adc1d2}strong{display:block;font-size:13px}aside{bottom:7px;left:7px;padding:5px 8px;pointer-events:none;color:#b3e7db}'
  status=document.createElement('aside');shadow.append(css,status)
 }
 function make(seat){
  const el=document.createElement("article")
  el.innerHTML='<header><span></span><b></b></header><section></section>'
  const bar=el.firstChild
  const cells=labels.map(label=>{
   const c=document.createElement('div');c.textContent=label;c.append(document.createElement('strong'));el.lastChild.append(c);return c
  })
  shadow.append(el)
  const panel={el,bar,cells}
  bar.onpointerdown=e=>{
   if(e.button!==0)return
   e.preventDefault();e.stopPropagation()
   bar.setPointerCapture(e.pointerId)
   const [dx,dy]=raw[panel.key]||[0,0]
   drag={panel,x:e.clientX-dx,y:e.clientY-dy,key:panel.key}
  }
  bar.onpointermove=e=>{
   if(drag?.panel!==panel)return
   raw[drag.key]=[e.clientX-drag.x,e.clientY-drag.y];draw()
  }
  bar.onlostpointercapture=()=>{
   if(drag?.panel!==panel)return
   const key=drag.key;drag=null
   if(raw[key])db.set({[key]:raw[key]})
  }
  panels.set(seat,panel);return panel
 }
 function draw(){
  const current=location.pathname.split('/')[2]
  if(!loaded||!active()||!current){
   host?.remove();host=null;panels.clear();drag=null;return
  }
  if(game!==current){game=current;samples=[];watcher?.reset();tableStatus='';reindex()}
  if(!host)create()
  const seats=[]
  for(const seat of document.querySelectorAll('.table-player')){
   if(seat.matches('.empty,.seat-empty,[hidden]')||!seat.getClientRects().length)continue
   const label=seat.querySelector('.table-player-name .name, .table-player-name a, .table-player-name, .player-name')
   const name=normalize(label?.innerText)
   if(!name||getComputedStyle(seat).visibility==='hidden')continue
   seats.push({seat,name,rect:seat.getBoundingClientRect()})
   if(seats.length===10)break
  }
  for(const [seat,p] of panels)if(!seats.some(s=>s.seat===seat)){p.el.remove();panels.delete(seat);if(drag?.panel===p)drag=null}
  const scale=(raw.hudScale||100)/100
  let matched=0
  for(const {seat,name,rect} of seats){
   const p=panels.get(seat)||make(seat)
   const info=lookup(name),duplicate=seats.filter(x=>x.name===name).length>1
   const r=duplicate?null:info.stats,ambiguous=duplicate||info.id===null
   if(r)matched++
   p.key='hudOffset/'+game+'/'+encodeURIComponent(name)+(duplicate?'/'+seats.findIndex(x=>x.seat===seat):'')
   const signature=[revision,name,duplicate].join('/')
   if(p.signature!==signature){
    p.signature=signature
    p.bar.firstChild.textContent='⠿ '+name
    p.bar.lastChild.textContent=ambiguous?'Ambiguous':(info.inferred?'≈ ':'')+(r?.hands||0)+' h'
    p.bar.title=ambiguous?'Multiple accounts share this name':info.inferred?'Name-only match from another game. Verify identity.':'Drag to move · Eligible hands'
    p.cells.forEach((c,i)=>{
     const v=cell(i,r?.f[i]||[0,0]);c.title=v.tip;c.lastChild.textContent=v.text;c.lastChild.style.color=v.color
    })
    p.el.style.transform='scale('+scale+')'
   }
   const [dx,dy]=raw[p.key]||[0,0]
   const w=162*scale,h=p.el.offsetHeight*scale
   const x=rect.left+(rect.width-w)/2+dx,y=(rect.bottom+h+6>innerHeight?rect.top-h-3:rect.bottom+3)+dy
   p.el.style.left=Math.max(0,Math.min(innerWidth-w,x))+'px'
   p.el.style.top=Math.max(0,Math.min(innerHeight-h,y))+'px'
  }
  const liveStatus=[tableStatus,feed==='Open English log'?'':feed].filter(Boolean).join(' · ')
  const text=(raw.hudMode==='all'?'Lifetime':'Session')+' · '+matched+'/'+seats.length+' matched · '+(raw.recordLogs?liveStatus||'Waiting for table':'Saved hands only')
  if(status.textContent!==text)status.textContent=text
 }
 function reindex(){lookup=index(raw,game,raw.hudMode==='all',samples);revision++}
 chrome.storage.onChanged.addListener((ch,area)=>{
  if(area!=='local')return
  let update=false
  for(const [key,change] of Object.entries(ch)){
   if(change.newValue===undefined)delete raw[key];else raw[key]=change.newValue
   if(key.startsWith('sess/'+game+'/')){
    // Unnumbered observations cannot be reconciled with a refreshed history.
    samples=samples.filter(h=>h.n&&key!=='sess/'+game+'/'+h.n)
   }
   if(!key.startsWith('hudOffset/'))update=true
  }
  if(!active()||!raw.recordLogs){watcher?.reset();tableStatus=''}
  if(update)reindex()
  draw()
 })
 db.get(null).then(v=>{raw=v;loaded=true;reindex();draw()})
 setInterval(()=>{feed=globalThis.praLogStatus||'';observeTable();draw()},450)
})()
