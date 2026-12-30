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
 let trace=null,log=null,traceLength=0,lineVersion=0,recent=[]
 function updateLine(next,archive=false){
  if(typeof ActionLines==='undefined')return
  if(next===trace&&traceLength===(next?.events.length||0))return
  if(archive&&trace&&trace!==next&&log){
   recent.unshift({log,n:trace.n,names:trace.names})
   recent.length=Math.min(5,recent.length)
  }
  trace=next;traceLength=next?.events.length||0
  log=next?ActionLines.decode(next.events,next.bb):null
  lineVersion++
 }
 function renderLine(p,name,ambiguous){
  if(!p.line)return
  const key=JSON.stringify([lineVersion,name,ambiguous,raw.hudLine,raw.hudSizing,raw.hudDim,raw.recordLogs])
  if(p.lineKey===key)return
  p.lineKey=key
  const enabled=raw.recordLogs&&raw.hudLine!=='off'&&!ambiguous
  p.line.hidden=!enabled;p.el.style.opacity='1'
  if(!enabled){p.detail.hidden=true;return}
  const current=log&&trace.names.includes(name)?ActionLines.format(log,name,raw.hudLine,raw.hudSizing):null
  if(current){
   ActionLines.paint(document,p.line,current)
   if(current.folded&&raw.hudDim!==false)p.el.style.opacity='.54'
  }else p.line.textContent='Waiting for deal'
  p.line.setAttribute('aria-label',name+' · '+(current?.text||'Waiting')+' · Toggle history')
  p.detail.replaceChildren()
  function add(text,cls=''){
   const item=document.createElement('div');item.textContent=text;item.className=cls;p.detail.append(item)
  }
  add('ACTION HISTORY · '+name,'heading')
  if(current){
   let street=-1
   for(const r of log.rows){
    if(street!==r.street){street=r.street;add(ActionLines.streets[street],'heading')}
    add((r.id?r.id+' · ':'')+r.detail,r.id===name?'focus':'')
   }
  }
  const past=recent.filter(h=>h.names.includes(name))
  if(past.length)add('PREVIOUS DEALS · THIS TAB','heading')
  for(const h of past)add((h.n?'#'+h.n:'Earlier')+'   '+ActionLines.format(h.log,name,'full',raw.hudSizing).text)
  if(!current&&!past.length)add('Waiting for visible blinds.')
  add('Preflop in BB · '+(raw.hudSizing==='bb'?'Postflop in BB':'Postflop in % pot')+' · ? missed action')
 }
 let sizingBox
 function observeTable(){
  pending=false
  if(sizingBox)sizingBox.hidden=true
  if(!watcher||!loaded||!active()||!raw.recordLogs||document.hidden||!game||game!==location.pathname.split('/')[2]){
   watcher?.reset();updateLine(null);tableStatus='';return
  }
  try{
   const frame=LiveTable.read(document,PokerTableAdapter)
   const result=watcher.observe(frame)
   updateLine(watcher.trace,true)
   tableStatus=result.status
   const h=result.hand
   if(h&&(!h.n||(!raw['sess/'+game+'/'+h.n]&&!samples.some(x=>x.n===h.n)))){
    samples.push(h);reindex();draw()
   }
   if(sizingBox&&raw.hudGeometry!==false&&result.status.startsWith('Tracking ')&&typeof BetGeometry!=='undefined'){
    const plan=BetGeometry.live(frame,watcher.trace,document,PokerTableAdapter.visible)
    if(plan){
     const text=plan.sizes.map(s=>BetGeometry.label(s,plan.unit)).join('    |    ')
     if(sizingBox.textContent!==text)sizingBox.textContent=text
     sizingBox.hidden=false
    }
   }
  }catch{watcher.reset();updateLine(null);tableStatus='Table unavailable · reload tab'}
 }
 if(watcher){
  new MutationObserver(()=>{
   if(!pending&&active()&&raw.recordLogs&&!document.hidden){
    pending=true;requestAnimationFrame(observeTable)
   }
  }).observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-hand-number']})
  document.addEventListener('visibilitychange',()=>{watcher.reset();updateLine(null);tableStatus=''})
 }
 function create(){
  host=document.createElement('div')
  host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483645!important;pointer-events:none!important;'
  document.documentElement.append(host)
  shadow=host.attachShadow({mode:'closed'})
  const css=document.createElement('style')
  css.textContent='*{box-sizing:border-box}article,aside{position:absolute;background:#0b1726f5;color:#f3f7fb;box-shadow:0 2px 8px #0006;border:1px solid #ffffff24;border-radius:6px;font:11px/1.2 system-ui;pointer-events:auto;user-select:none}article{width:162px;transform-origin:0 0;padding:3px 4px 4px;font-variant-numeric:tabular-nums}header{display:flex;justify-content:space-between;cursor:grab;touch-action:none;color:#b8d2df;font-size:10px;gap:5px;margin-bottom:3px}header:active{cursor:grabbing}header span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}header b{white-space:nowrap;color:#86efd4}section{display:flex;text-align:center}section div{flex:1;cursor:help;font-size:9px;color:#adc1d2}strong{display:block;font-size:13px}aside{bottom:7px;left:7px;padding:5px 8px;pointer-events:none;color:#b3e7db}'
  css.textContent+='article:hover,article:focus-within{opacity:1!important;z-index:2}button{display:flex;justify-content:center;gap:2px;flex-wrap:wrap;color:#a3b9d0;background:#09131f;border:0;border-top:1px solid #294458;width:100%;cursor:pointer;padding:4px 0 2px;margin-top:3px;font:600 11px/1.3 ui-monospace,monospace}button:hover{background:#173046}button span{padding:0 3px}button[hidden],details[hidden]{display:none}.history{position:absolute;width:224px;max-height:190px;overflow:auto;overscroll-behavior:contain;background:#101f30;border:1px solid #3e566d;padding:9px;color:#c2d4e5;font:11px/1.55 system-ui;border-radius:8px;box-shadow:0 6px 16px #0007;overflow-wrap:anywhere}.heading{color:white;font-weight:700;margin:4px 0}.focus{color:#78e5c0}'
  status=document.createElement('aside');shadow.append(css,status)
  sizingBox=document.createElement('aside');sizingBox.hidden=true
  sizingBox.style.cssText='bottom:37px;max-width:95vw;white-space:pre-wrap;font:600 12px system-ui;color:#ffdc93'
  shadow.append(sizingBox)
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
  if(typeof ActionLines!=='undefined'){
   const line=panel.line=document.createElement('button'),detail=panel.detail=document.createElement('div')
   line.type='button';detail.className='history';detail.hidden=true
   line.onclick=e=>{
    e.stopPropagation()
    for(const other of panels.values())if(other!==panel)other.detail.hidden=true
    detail.hidden=!detail.hidden
    const rect=el.getBoundingClientRect(),scale=(raw.hudScale||100)/100
    detail.style.top=rect.bottom+195*scale>innerHeight?'auto':'100%'
    detail.style.bottom=detail.style.top==='auto'?'100%':'auto'
    detail.style.left=rect.left+226*scale>innerWidth?'-64px':'0'
   }
   line.onkeydown=e=>{if(e.key==='Escape')detail.hidden=true}
   line.onblur=()=>{detail.hidden=true}
   detail.onmousedown=e=>e.preventDefault()
   el.append(line,detail)
  }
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
  if(game!==current){game=current;samples=[];recent=[];watcher?.reset();updateLine(null);tableStatus='';reindex()}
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
   renderLine(p,name,ambiguous)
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
  const liveStatus=[tableStatus,samples.length?samples.length+' live this tab':'',feed==='Open English log'?'':feed].filter(Boolean).join(' · ')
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
  if(sizingBox&&(!active()||!raw.recordLogs||raw.hudGeometry===false))sizingBox.hidden=true
  if(!active()||!raw.recordLogs){watcher?.reset();tableStatus=''}
  if(update)reindex()
  draw()
 })
 db.get(null).then(v=>{raw=v;loaded=true;reindex();draw()})
 setInterval(()=>{feed=globalThis.praLogStatus||'';observeTable();draw()},450)
})()
