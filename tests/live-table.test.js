const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create,read}=require('../live-table')
const {index}=require('../hud')

function table(){
 const t=create()
 const play=(a,b,board=0,props={},dealer='Ada',n=42)=>t.observe({dealer,n,board,seats:[
  {name:'Ada',bet:a,turn:true,...props.a},{name:'Bob',bet:b,...props.b}
 ]})
 play(0,0)
 play(1,2)
 return {play,t}
}
test('closed log: raise, call, check, continuation bet and fold, counted once',()=>{
 const {play}=table()
 play(6,2)
 play(6,6)
 play(0,0,3)
 play(0,0,3,{b:{action:'check'}})
 play(4,0,3)
 const fold={b:{folded:true}}
 const {hand}=play(4,0,3,fold)
 assert.deepEqual(hand.players.map(p=>p.stats),[[1,1,null,1,null],[1,0,0,null,1]])
 assert.equal(play(4,0,3,fold).hand,undefined)
 const raw={'sess/x/42':{game:'x',players:[{id:'a',name:'Ada',stats:[0,0,null,null,null]}]}}
 assert.equal(index({},'x',false,[hand])('Bob').stats.hands,1)
 assert.equal(index(raw,'x',false,[hand])('Ada').stats.hands,1)
})
test('three-bet, then new dealer and blind fold without hand numbers',()=>{
 const {play}=table()
 play(6,2)
 play(6,18)
 const result=play(6,18,0,{a:{folded:true}})
 assert.equal(result.hand.players[1].stats[2],1)
 play(2,1,0,{},'Bob',0)
 const next=play(2,1,0,{b:{folded:true}},'Bob',0)
 assert.deepEqual(next.hand.players.map(p=>p.stats[0]),[0,0])
})
test('showdown after checked streets',()=>{
 const {play}=table()
 play(2,2)
 play(2,2,0,{b:{action:'check'}})
 for(const street of [3,4,5]){
  play(0,0,street)
  play(0,0,street,{b:{action:'check'}})
  play(0,0,street,{a:{action:'check'}})
 }
 assert.ok(play(0,0,5,{b:{winner:true}}).hand)
})
test('missed amounts, hidden-tab reset and ambiguous names never create samples',()=>{
 const {play,t}=table()
 play(6,2)
 assert.match(play(0,0,3).status,/Skipped/)
 assert.ok(!play(0,0,3,{a:{folded:true}}).hand)
 t.reset()
 assert.ok(!play(0,0,5,{b:{winner:true}}).hand)
 assert.match(play(1,2,0,{b:{name:'Ada'}}).status,/Duplicate/)
})
test('visible DOM adapter with two seats, no log or private cards',()=>{
 const nodes=['Ada','Bob'].map((name,i)=>({
  matches:q=>q==='.decision-current'&&!i,
  querySelectorAll(q){
   if(q.includes('player-name'))return [{innerText:name}]
   if(q.includes('player-bet'))return [{innerText:(i+1)+' BB'}]
   if(q.includes('dealer-button')&&!i)return [{}]
   if(q.includes('player-decision')&&i)return [{innerText:'Fold'}]
   return []
  }
 }))
 const frame=read({querySelectorAll:q=>q==='.table-player'?nodes:[]},{visible:()=>true})
 assert.equal(frame.dealer,'Ada')
 assert.equal(frame.seats[1].folded,true)
 assert.equal(frame.seats[0].bet,1)
})
