const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync(__dirname+'/../capture.js','utf8')
async function simulate(error){
 let calls=0,check
 const local={async get(){
  if(++calls===1)throw Error(error)
  return {recordLogs:true,praConfig:{liveAuthorized:true}}
 }}
 const ctx={chrome:{runtime:{id:'test'},storage:{local,onChanged:{addListener(){}}}},
  location:{pathname:'/games/table'},document:{querySelectorAll:()=>[]},
  MutationObserver:class{observe(){}},setInterval:fn=>check=fn}
 vm.runInNewContext(source,ctx)
 await new Promise(resolve=>setImmediate(resolve))
 const first=ctx.praLogStatus
 await check()
 return {first,next:ctx.praLogStatus,calls}
}
test('invalidated extension requests a tab refresh without repeated reads',async()=>{
 const result=await simulate('Extension context invalidated.')
 assert.match(result.first,/disconnected/)
 assert.equal(result.calls,1)
})
test('temporary storage errors identify the failed step and recover',async()=>{
 const result=await simulate('temporary failure')
 assert.match(result.first,/settings read failed/)
 assert.equal(result.next,'Open English log')
 assert.match((await simulate('QUOTA_BYTES exceeded')).first,/quota reached/)
})
