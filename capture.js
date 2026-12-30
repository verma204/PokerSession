// No seat, hole cards or hero marker required. Only rendered log entries are read.
(()=>{
 const db=chrome.storage.local
 let busy=false,previous='',last='',timer,disconnected=false
 function status(text){globalThis.praLogStatus=text}
 function sessionLog(){
  const selector='[title^="Player ID:"],[aria-label^="Player ID:"]'
  let root=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]')]
   .find(e=>e.getClientRects().length&&/^session log$/i.test(e.innerText.trim()))
  if(!root)return
  while(root&&root!==document.body&&!root.querySelector(selector))root=root.parentElement
  if(!root||root===document.body)return {text:'',players:new Map()}
  const players=new Map(),ids=new Map(),parts=[]
  function visit(el){
   if(el.nodeType===3){parts.push(el.nodeValue);return}
   if(el.nodeType!==1||el.matches('button,script,style,[hidden]'))return
   if(el.matches(selector)){
    const id=(el.title||el.getAttribute('aria-label')).slice(10).trim()
    if(!ids.has(id))ids.set(id,'@'+ids.size)
    players.set(ids.get(id),{id,name:el.innerText.trim()})
    parts.push(ids.get(id));return
   }
   for(const child of el.childNodes)visit(child)
  }
  visit(root)
  return {text:parts.join(' ').replace(/\s+/g,' ').trim(),players}
 }
 async function check(){
  const game=location.pathname.split('/')[2]
  if(busy||!game||disconnected)return
  busy=true
  let stage='settings read'
  try{
   const {praConfig,recordLogs}=await db.get(['praConfig','recordLogs'])
   stage='log parsing'
   if(!recordLogs||!praConfig?.liveAuthorized){previous=last='';status('');return}
   const lines=[...document.querySelectorAll('.log-entry .message, .log-entry-message, .game-log .message, .log-entries .message, .log-modal .message, .log-entries .entry-message, .log-container .message')]
    .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')
    .map(e=>e.innerText.trim()).filter(Boolean)
   const log=sessionLog()
   if(!lines.length&&!log){previous='';status('Open English log');return}
   const sig=game+'\n'+lines.join('\n')+JSON.stringify([log?.text,...(log?.players||[])])
   if(previous===sig)return
   const hands=[...Tracker.parse(lines),...Tracker.parse(lines.reverse()),...(log?Tracker.compact(log.text,log.players):[])]
   const writes={}
   for(const h of hands)writes['sess/'+game+'/'+h.n]={...h,game,live:true}
   if(hands.length){
    stage='history read'
    const old=await db.get(Object.keys(writes))
    for(const k in old)delete writes[k]
    stage='history save'
    if(Object.keys(writes).length)await db.set(writes)
    last='Last read #'+Math.max(...hands.map(h=>h.n))
   }
   status(hands.length?last:log&&!log.players.size?'No log players found':log&&/end of hand/i.test(log.text)?'Hand incomplete or unsupported':'Waiting for a complete hand')
   previous=sig
  }catch(err){
   previous=''
   const reason=String(err?.message||err)
   if(/extension context invalidated/i.test(reason)||(chrome.runtime&&!chrome.runtime.id)){
    disconnected=true
    status('Extension disconnected · refresh game tab between hands')
   }else if(/quota/i.test(reason)){
    status('Log save paused · storage quota reached')
   }else status('Log '+stage+' failed · retrying')
  }
  finally{busy=false}
 }
 // Coalesce DOM changes. The timer also catches panels opened by CSS alone.
 function schedule(){if(!timer&&!disconnected)timer=setTimeout(()=>{timer=null;check()},300)}
 new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true})
 chrome.storage.onChanged.addListener(ch=>{if(ch.praConfig||ch.recordLogs)schedule()})
 setInterval(check,2500);check()
})()
