const test=require('node:test')
const assert=require('node:assert/strict')
const E=require('../equity'),T=require('../tracker'),{score}=require('../solver')
const cards=s=>s.split(' ').map(E.card)
const hands=[cards('As Ad'),cards('Ks Kd')]
test('preflop enumeration, split board, and turn outs',()=>{
 const [a,b]=E.shares({hands,board:[]})
 assert.ok(Math.abs(a-0.82636611)<1e-7)
 assert.equal(a+b,1)
 assert.deepEqual(E.shares({hands,board:cards('Tc Jc Qc Kc Ac')}),[.5,.5])
 assert.equal(E.shares({hands,board:cards('2c 3d 7h 8c')})[1],2/44)
 assert.throws(()=>E.shares({hands,board:cards('As 2c 3d')}))
})
test('seven card rankings agree with existing independent river evaluator',()=>{
 let seed=937
 const deck=[...'cdhs'].flatMap(s=>[...'23456789TJQKA'].map(r=>r+s))
 for(let n=0;n<4000;n++){
  for(let i=0;i<9;i++){
   seed=(1664525*seed+1013904223)>>>0
   const j=i+seed%(52-i)
   ;[deck[i],deck[j]]=[deck[j],deck[i]]
  }
  const a=deck.slice(0,7),b=deck.slice(2,9)
  assert.equal(Math.sign(E.rank(a.map(E.card))-E.rank(b.map(E.card))),Math.sign(score(a)-score(b)))
 }
})
test('locked flop uses no turn or river knowledge, refunds reduce cost',()=>{
 const players=[{seat:1,id:'a',stack:2000,hand:['As','Ad']},{seat:2,id:'b',stack:1000,hand:['Ks','Kd']}]
 const events=[[2,1,100],[7,2,100],[9,0,0,['2c','3d','7h']],[8,1,1900],[7,2,900],[16,1,1000],[9,0,0,['Kc']],[9,0,0,['5h']],[10,2,2000]]
 const h={history:{players,events},money:true,valid:true}
 const details=T.breakdown(players,events)
 assert.deepEqual(E.spot(h,details),{ids:['a','b'],hands,board:cards('2c 3d 7h'),pot:20,cost:10})
 players[1].stack=2000
 assert.equal(E.spot(h,details),undefined)
 players[1].stack=1000
 delete players[1].hand
 assert.equal(E.spot(h,details),undefined)
})
test('folding in a multiway hand is red even if the others show down',()=>{
 const p=[1,2,3].map(seat=>({seat,id:seat}))
 const details=T.breakdown(p,[[9],[8,2,10],[11,1],[7,3,10],[9],[9],[10,2,20]])
 assert.deepEqual(details.map(p=>p.sd),[false,true,true])
 assert.deepEqual(details.map(p=>p.won),[false,true,false])
 assert.equal(details[1].bets,1)
 assert.equal(details[2].calls,1)
 assert.ok(T.breakdown(p,[[11,1],[11,2],[10,3,3]]).every(p=>!p.sd))
})
