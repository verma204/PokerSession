const assert=require('node:assert/strict'),T=require('../tracker'),fs=require('fs'),vm=require('vm')
const lines=['-- starting hand #7 --','Player stacks: #1 "A @ a" (50) | #2 "B @ b" (50)','"A @ a" posts a small blind of 0.25','"B @ b" posts a big blind of 0.50','"A @ a" raises to 2','"B @ b" calls 2','Flop: [As, Ks, Th]','"B @ b" checks','"A @ a" bets 3','"B @ b" folds','Uncalled bet of 3 returned to "A @ a"','"A @ a" collected 4 from pot','-- ending hand #7 --']
let [h]=T.parse(lines)
assert.deepEqual(h.players.map(p=>p.net),[2,-2])
assert.deepEqual(h.players.map(p=>p.stats),[[1,1,null,1,null],[1,0,0,null,1]])
assert.equal(T.parse(lines.slice(1)).length,0)
assert.equal(T.parse(lines.filter(l=>!l.startsWith('Uncalled'))).length,0)
const store={}
class Element {
 constructor(){this.value='';this.children=[]}
 append(x){this.children.push(x)}
 replaceChildren(...a){this.children=a;this.value=a[0]?.value||''}
 insertRow(){let x=new Element();this.append(x);return x}
 insertCell(){return this.insertRow()}
 getContext(){return new Proxy({},{get:()=>()=>{}})}
}
async function run(){
 const elements={},get=s=>elements[s]??=new Element()
 const ctx={Tracker:T,Equity:require('../equity'),Worker:class{postMessage({key,hands,board}){setImmediate(()=>this.onmessage({data:{key,shares:ctx.Equity.shares({hands,board})}}))}},devicePixelRatio:1,window:{},document:{querySelector:get,createElement:()=>new Element()},chrome:{storage:{local:{get:async()=>store,set:async o=>Object.assign(store,o)},onChanged:{addListener(){}}}},Option:class{constructor(name,value){this.value=value}}}
 get('#unit').value='Money'
 vm.runInNewContext(fs.readFileSync(__dirname+'/../session.js','utf8'),ctx)
 await new Promise(resolve=>setImmediate(resolve))
 return get
}
;(async()=>{
 let get=await run()
 await get('#demo').onclick()
 assert.equal(get('tbody').children.length,6)
 assert.equal(get('#legend').children.length,4)
 assert.match(get('#point').textContent,/Non-showdown.*Showdown.*All-in EV/)
 assert.doesNotMatch(get('#point').textContent,/NaN/)
 get('#legend').children[1].onclick()
 assert.doesNotMatch(get('#point').textContent,/Non-showdown/)
 get('#legend').children[1].onclick()
 const file={text:async()=>process.env.SAMPLE?fs.readFileSync(process.env.SAMPLE,'utf8'):JSON.stringify({gameId:'test',hands:[{number:1,gameType:'th',players:[{name:'A',id:'a',seat:1},{name:'B',id:'b',seat:2}],events:[{type:8,seat:1,value:2},{type:7,seat:2,value:2},{type:15},{type:10,seat:1,value:4}].map(payload=>({payload}))}]})}
 for(let i=0;i<2;i++)await get('#file').onchange({target:{files:[file]}})
 assert.equal(Object.keys(store).length,120+JSON.parse(await file.text()).hands.length)
 console.log(get('#note').textContent)
 get=await run()
 assert.equal(get('#game').children.length,2)
 get('#unit').value='BB';get('#unit').onchange()
 get('tbody').children[1].onclick()
 assert.match(get('#point').textContent,/BB/)
})()
