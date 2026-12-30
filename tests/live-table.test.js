const {test}=require('node:test')
const assert=require('node:assert/strict')
const {create,read}=require('../live-table')
const {index}=require('../hud')

test('ten seats resume in BB mode after a skipped deal and pass 17 hands',()=>{
 const t=create()
 const frame=(i,folds=false)=>({board:0,n:0,seats:Array.from({length:10},(_,j)=>({
  name:'P'+j,inBB:true,bet:j===i%10?.5:j===(i+1)%10?1:0,folded:folds&&j!==(i+1)%10
 }))})
 for(let i=0;i<100;i++){
  if(i===17){
   t.reset()
   assert.ok(!t.observe({...frame(i),board:3}).hand)
   t.reset()
  }
  const first=frame(i)
  if(i>=59)first.seats[(i+2)%10].folded=true
  assert.equal(t.observe(first).status,'Tracking preflop')
  assert.equal(t.observe(frame(i,true)).hand.players.length,10)
  assert.ok(!t.observe(frame(i,true)).hand)
 }
})

test('a missing dealer marker and a skipped hand do not block later deals',()=>{
 const t=create()
 const seats=[1,2,0].map((bet,i)=>({name:String(i),bet}))
 const see=(dealer,rows)=>t.observe({board:0,seats:rows,dealer})
 see('0',seats.map(s=>({...s,bet:0})))
 see('0',seats)
 assert.match(see('0',seats.map(s=>({...s,bet:s.bet+4}))).status,/Skipped/)
 assert.match(see(undefined,seats).status,/Skipped/)
 assert.equal(see('1',seats).status,'Tracking preflop')
})

test('BB text fallback excludes offline seats and never treats a stack as a bet',()=>{
 const nodes=['0.5\nBB\nA\n100 BB','1 BB\nB\n95 BB','C\n42 BB','AWAY (OFFLINE)\nD\n56 BB'].map((innerText,i)=>({
  innerText,matches:()=>false,querySelectorAll:q=>q.includes('player-name')?[{innerText:'ABCD'[i]}]:[]
 }))
 const f=read({querySelectorAll:q=>q==='.table-player'?nodes:[]},{visible:()=>true})
 assert.deepEqual(f.seats.map(s=>s.bet),[.5,1,0])
 assert.equal(create().observe(f).status,'Tracking preflop')
})

function table(){
 const t=create()
 const play=(a,b,board=0,props={},dealer='Ada',n=42)=>t.observe({dealer,n,board,seats:[
  {name:'Ada',bet:a,turn:true,...props.a},{name:'Bob',bet:b,...props.b}
 ]})
 play(0,0)
 play(1,2)
 return {play,t}
}
test('a floating dealer chip cannot reset a hand during folds or on the flop',()=>{
 const t=create()
 const see=(dealer,board,bets,folded=[])=>t.observe({dealer,board,n:0,
  seats:bets.map((bet,i)=>({name:String(i),bet,folded:folded.includes(i)}))})
 see('3',0,[0,0,0,0])
 see('3',0,[1,2,0,0])
 see('3',0,[1,2,6,0])
 assert.equal(see('2',0,[1,2,6,0],[3]).status,'Tracking preflop')
 see('3',0,[1,6,6,0],[0,3])
 see('3',3,[0,0,0,0],[0,3])
 const bet=see('0',3,[0,0,4,0],[0,3])
 assert.equal(bet.hand,undefined)
 const result=see('3',3,[0,0,4,0],[0,1,3])
 assert.equal(result.hand.players[2].stats[3],1)
 assert.equal(see('3',3,[0,0,4,0],[0,1,3]).hand,undefined)
})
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
test('a missed late action retains verified streets once at the next deal',()=>{
 const {play}=table()
 play(6,2)
 play(6,6)
 play(0,0,3)
 play(4,0,3)
 play(4,4,3)
 play(0,0,4)
 assert.equal(play(8,8,4).hand,undefined)
 const next=play(2,1,0,{},'Bob',43)
 assert.equal(next.hand.n,42)
 assert.deepEqual(next.hand.players.map(p=>p.stats),[[1,1,null,1,null],[1,0,0,null,0]])
 assert.equal(play(2,1,0,{},'Bob',43).hand,undefined)
 assert.equal(play(2,1,0,{b:{folded:true}},'Bob',43).hand.n,43)
})
test('a missed flop excludes uncertain c-bets and counts preflop once on payout',()=>{
 const {play}=table()
 play(6,2);play(6,6);play(0,0,3)
 play(5,0,3)
 play(0,0,4)
 const payout=play(0,0,5,{a:{winner:true}})
 assert.deepEqual(payout.hand.players.map(p=>p.stats),[[1,1,null,null,null],[1,0,0,null,null]])
 assert.equal(play(0,0,5,{a:{winner:true}}).hand,undefined)
 assert.equal(play(2,1,0,{},'Bob',43).hand,undefined)
})
test('folded seats leaving and simultaneous calls do not erase a hand',()=>{
 const t=create()
 const play=rows=>t.observe({board:0,n:7,seats:rows.map(([name,bet,folded])=>({name,bet,folded}))})
 play([['a',0],['b',0],['c',0],['d',0]])
 play([['a',1],['b',2],['c',0],['d',0]])
 play([['a',1],['b',2],['c',6],['d',0]])
 play([['a',6],['b',6],['c',6],['d',0,true]])
 const result=play([['a',6,true],['b',6,true],['c',6],['new',0]])
 assert.deepEqual(result.hand.players.map(p=>p.name),['a','b','c','d'])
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
