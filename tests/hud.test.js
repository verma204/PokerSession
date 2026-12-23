const assert=require('node:assert/strict'),{index,cell}=require('../hud'),vm=require('node:vm'),fs=require('node:fs')
const hist={'sess/x/1':{game:'x',players:[{id:'p',name:'Alex',stats:[1,0,0,null,1]}]},'sess/y/1':{game:'y',players:[{id:'p',name:'Alex',stats:[1,1,null,1,null]},{id:'q',name:'Kai',stats:[0,0,null,null,null]}]}}
assert.equal(index(hist,'x',false)('Alex').stats.hands,1)
assert.equal(index(hist,'x',true)('Alex').stats.hands,2)
assert.equal(index(hist,'x',true)('Kai').inferred,true)
assert.equal(cell(3,[0,0]).text,'—')
assert.match(cell(4,[2,3]).tip,/2 \/ 3/)
hist['sess/x/1'].players.push({id:'z',name:'Alex'})
assert.equal(index(hist,'x',true)('Alex').id,null)
const seats=Array.from({length:10},(_,i)=>({matches:()=>false,getClientRects:()=>[{}],querySelector:()=>({innerText:'P'+i}),getBoundingClientRect:()=>({left:100+i*90,width:90,top:200,bottom:280})}))
const lines=['-- starting hand #101 --','Player stacks: '+seats.map((_,i)=>'#'+(i+1)+' "P'+i+' @ a'+i+'" (100)').join(' | '),'"P0 @ a0" posts a small blind of 1','"P1 @ a1" posts a big blind of 2',...seats.slice(2).map((_,i)=>'"P'+(i+2)+' @ a'+(i+2)+'" folds'),'"P0 @ a0" raises to 6','"P1 @ a1" calls 6','Flop: [2c, 3c, 7s]','"P1 @ a1" checks','"P0 @ a0" bets 5','"P1 @ a1" folds','Uncalled bet of 5 returned to "P0 @ a0"','"P0 @ a0" collected 12 from pot','-- ending hand #101 --'].reverse()
let root,reads=0
class Element{
 constructor(tag){this.tag=tag;this.style={};this.children=[];this.offsetHeight=50}
 append(...args){this.children.push(...args)}
 remove(){this.removed=true}
 attachShadow(){return root=new Element('shadow')}
 get firstChild(){return this.children[0]}
 get lastChild(){return this.children.at(-1)}
 set innerHTML(v){const head=new Element('header');head.append(new Element('span'),new Element('b'));this.append(head,new Element('section'))}
 setPointerCapture(){}
}
const db={praConfig:{liveAuthorized:true,liveEnabled:false},recordLogs:true,hudOn:true},handlers=[],ticks={}
const local={get:async keys=>Object.fromEntries((keys||Object.keys(db)).filter(k=>k in db).map(k=>[k,db[k]])),set:async obj=>{Object.assign(db,obj);handlers.forEach(f=>f(Object.fromEntries(Object.entries(obj).map(([k,newValue])=>[k,{newValue}])),'local'))}}
const ctx=vm.createContext({chrome:{storage:{local,onChanged:{addListener:f=>handlers.push(f)}}},location:{pathname:'/games/table'},innerWidth:1400,innerHeight:800,MutationObserver:class{observe(){}},getComputedStyle:()=>({visibility:'visible'}),setInterval:(fn,ms)=>ticks[ms]=fn,setTimeout:()=>1,document:{documentElement:new Element('html'),createElement:t=>new Element(t),querySelectorAll(q){assert.ok(!q.includes('you-player'));reads++;return q==='.table-player'?seats:lines.map(innerText=>({innerText,getClientRects:()=>[{}]}))}}})
for(const file of ['tracker','capture','hud'])vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),ctx)
setImmediate(async()=>{
 assert.ok(reads)
 const panels=root.children.filter(el=>el.tag==='article')
 assert.equal(panels.length,10)
 assert.equal(panels[0].firstChild.lastChild.textContent,'1 h')
 assert.equal(panels[0].lastChild.children[3].lastChild.textContent,'100')
 assert.equal(panels[1].lastChild.children[4].lastChild.textContent,'100')
 const bar=panels[0].firstChild
 bar.onpointerdown({button:0,clientX:0,clientY:0,preventDefault(){},stopPropagation(){}})
 bar.onpointermove({clientX:10,clientY:20});bar.onlostpointercapture()
 assert.equal(db['hudOffset/table/P0'][1],20)
 await local.set({hudScale:120})
 assert.equal(panels[0].style.transform,'scale(1.2)')
 lines[0]='-- ending hand #102 --';lines[lines.length-1]='-- starting hand #102 --'
 await ticks[2500]();await ticks[2500]()
 assert.equal(bar.lastChild.textContent,'2 h')
 await local.set({hudOn:false})
 assert.equal(ctx.document.documentElement.lastChild.removed,true)
})
