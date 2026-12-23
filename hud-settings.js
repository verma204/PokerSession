(()=>{
 const db=chrome.storage.local,get=id=>document.getElementById('hud'+id)
 async function refresh(){
  const {praConfig,recordLogs,hudOn,hudMode,hudScale}=await db.get(['praConfig','recordLogs','hudOn','hudMode','hudScale'])
  const allowed=praConfig?.liveAuthorized===true
  get('On').disabled=get('Capture').disabled=!allowed
  get('On').checked=allowed&&!!hudOn;get('Capture').checked=allowed&&!!recordLogs
  get('Mode').value=hudMode||'session';get('Scale').value=hudScale||100
  get('Pct').textContent=get('Scale').value+'%'
  get('Note').textContent=!allowed?'See Live monitoring below. Only enable with permission.':recordLogs?'Keep the game tab visible. New deals update the HUD without the log. Live samples last until reload. Open the English log for saved history.':'Showing saved data only. Enable tracking for automatic updates.'
 }
 for(const key of ['On','Capture','Mode','Scale']){
  get(key).onchange=()=>db.set({[key==='Capture'?'recordLogs':'hud'+key]:['On','Capture'].includes(key)?get(key).checked:key==='Scale'?+get(key).value:get(key).value})
 }
 get('Scale').oninput=()=>get('Pct').textContent=get('Scale').value+'%'
 get('Reset').onclick=async()=>{
  const keys=Object.keys(await db.get(null)).filter(k=>k.startsWith('hudOffset/'))
  await db.remove(keys);await db.set({hudScale:100})
 }
 chrome.storage.onChanged.addListener(ch=>{if(Object.keys(ch).some(k=>k.startsWith('hud')||k==='recordLogs'||k==='praConfig'))refresh()})
 refresh()
})()
