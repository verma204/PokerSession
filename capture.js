// No seat, hole cards or hero marker required. Only rendered log entries are read.
(()=>{
 const db=chrome.storage.local
 let busy=false,previous='',last='',timer
 function status(text){globalThis.praLogStatus=text}
 async function check(){
  const game=location.pathname.split('/')[2]
  if(busy||!game)return
  busy=true
  try{
   const {praConfig,recordLogs}=await db.get(['praConfig','recordLogs'])
   if(!recordLogs||!praConfig?.liveAuthorized){previous=last='';status('');return}
   const lines=[...document.querySelectorAll('.log-entry .message, .log-entry-message, .game-log .message, .log-entries .message, .log-modal .message, .log-entries .entry-message, .log-container .message')]
    .filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')
    .map(e=>e.innerText.trim()).filter(Boolean)
   if(!lines.length){previous='';status('Open English log');return}
   const sig=game+'\n'+lines.join('\n')
   if(previous===sig)return
   const hands=[...Tracker.parse(lines),...Tracker.parse(lines.reverse())]
   const writes={}
   for(const h of hands)writes['sess/'+game+'/'+h.n]={...h,game,live:true}
   if(hands.length){
    const old=await db.get(Object.keys(writes))
    for(const k in old)delete writes[k]
    if(Object.keys(writes).length)await db.set(writes)
    last='Last read #'+Math.max(...hands.map(h=>h.n))
   }
   status(last||'Waiting for a complete hand')
   previous=sig
  }catch(err){status('Capture error · check storage or reload')}
  finally{busy=false}
 }
 // Coalesce DOM changes. The timer also catches panels opened by CSS alone.
 function schedule(){if(!timer)timer=setTimeout(()=>{timer=null;check()},300)}
 new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,characterData:true})
 chrome.storage.onChanged.addListener(ch=>{if(ch.praConfig||ch.recordLogs)schedule()})
 setInterval(check,2500);check()
})()
