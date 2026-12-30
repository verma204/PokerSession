const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')

test('closed-log HUD renders a hand and reconciles it with saved history',async()=>{
 let root,mutation,storageChanged,visibleChanged,tick
 class El{
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.offsetHeight=40}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  setAttribute(k,v){this[k]=v}
  getBoundingClientRect(){return {left:120,bottom:200}}
  attachShadow(){return root=new El('shadow')}
  get firstChild(){return this.children[0]}
  get lastChild(){return this.children.at(-1)}
  set innerHTML(v){const header=new El('header');header.append(new El('span'),new El('b'));this.append(header,new El('section'))}
 }
 const seats=['Amy','Bea'].map((name,i)=>({
  bet:0,fold:false,
  matches(q){return q==='.decision-current'&&!i},
  getClientRects:()=>[{}],getBoundingClientRect:()=>({left:i*400,width:120,top:100,bottom:180}),
  querySelector(){return {innerText:name}},
  querySelectorAll(q){
   if(q.includes('player-name'))return [{innerText:name}]
   if(q.includes('player-bet'))return [{innerText:this.bet+' BB'}]
   if(q.includes('dealer-button')&&!i)return [{}]
   if(q.includes('player-decision')&&this.fold)return [{innerText:'FOLD'}]
   return []
  }
 }))
 const doc={documentElement:new El('html'),createElement:t=>new El(t),
  addEventListener:(name,fn)=>visibleChanged=fn,
  querySelectorAll(q){
   assert.doesNotMatch(q,/log-entry|session-log/)
   if(q==='.table-player')return seats
   if(q.includes('hand-number'))return [{innerText:'Hand #10'}]
   return []
  }}
 const settings={hudOn:true,recordLogs:true,praConfig:{liveAuthorized:true}}
 const ctx=vm.createContext({document:doc,location:{pathname:'/games/example'},innerWidth:1000,innerHeight:700,
  getComputedStyle:()=>({visibility:'visible'}),PokerTableAdapter:{visible:()=>true},
  MutationObserver:class{constructor(fn){mutation=fn}observe(){}},requestAnimationFrame:fn=>fn(),
  setInterval:fn=>tick=fn,chrome:{storage:{local:{get:async()=>settings},onChanged:{addListener:fn=>storageChanged=fn}}}})
 for(const name of ['action-lines','live-table','hud'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 await new Promise(resolve=>setImmediate(resolve))
 const panel=root.children.find(e=>e.tag==='article')
 const count=()=>panel.firstChild.lastChild.textContent
 assert.equal(count(),'0 h')
 tick()
 seats[0].bet=1;seats[1].bet=2;mutation()
 seats[0].bet=6;mutation()
 seats[1].fold=true;mutation();mutation();tick()
 assert.equal(count(),'1 h')
 assert.equal(panel.children[1].children[0].lastChild.textContent,'100')
 assert.equal(panel.children[1].children[1].lastChild.textContent,'100')
 const line=panel.children[2]
 assert.match(line['aria-label'],/R3/)
 line.onclick({stopPropagation(){}})
 assert.equal(panel.lastChild.hidden,false)
 assert.ok(panel.lastChild.children.some(n=>n.textContent.includes('Raise to 3 BB')))
 assert.ok(panel.lastChild.children.some(n=>n.textContent.includes('Bea · Fold')))
 line.onkeydown({key:'Escape'})
 assert.equal(panel.lastChild.hidden,true)
 storageChanged({hudSizing:{newValue:'none'}},'local')
 assert.doesNotMatch(line['aria-label'],/R3/)
 storageChanged({'sess/example/10':{newValue:{game:'example',n:10,players:[{name:'Amy',id:'a',stats:[0,0,null,null,null]}]}}},'local')
 assert.equal(count(),'1 h')
 assert.equal(panel.children[1].children[0].lastChild.textContent,'0')
 doc.hidden=true;visibleChanged();tick()
 storageChanged({recordLogs:{newValue:false}},'local')
 assert.match(root.children[1].textContent,/Saved hands only/)
})
