(()=>{
 const db=chrome.storage.local, game=location.pathname.split('/')[2]
 let busy=false,previous=''
 async function check(){
  if(busy||!game)return
  busy=true
  try{
   const {praConfig,recordLogs}=await db.get(['praConfig','recordLogs'])
   if(!recordLogs||!praConfig?.liveAuthorized){previous='';return}
   const lines=[...document.querySelectorAll('.log-entry .message, .log-entry-message, .game-log .message, .log-entries .message')].filter(e=>e.getClientRects().length).map(e=>e.innerText.trim())
   if(!lines.length)return
   const sig=lines.join('\n')
   if(previous===sig)return
   const hands=[...Tracker.parse(lines),...Tracker.parse(lines.reverse())]
   const writes={}
   for(const h of hands)writes['sess/'+game+'/'+h.n]={...h,game,live:true}
   const old=await db.get(Object.keys(writes))
   for(const k in old)delete writes[k]
   if(Object.keys(writes).length)await db.set(writes)
   previous=sig
  }finally{busy=false}
 }
 setInterval(check,2500)
})()
