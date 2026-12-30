const test=require('node:test'),assert=require('node:assert/strict')
const G=require('../geometry')
test('equal pot fractions exhaust the effective stack',()=>{
 for(const pot of [1,10,32.75,997])for(const stack of [0.1,40,152.25]){
  for(const {percent,n} of G.sizes(pot,stack)){
   let remaining=stack,p=pot
   for(let i=0;i<n;i++){
    const bet=p*percent/100
    remaining-=bet;p+=2*bet
   }
   assert.ok(Math.abs(remaining)<1e-8)
  }
 }
 assert.equal(G.label(G.sizes(10,40)[1],'BB'),'2e 100% · 10 BB')
 for(const v of [0,-1,Infinity,NaN])assert.deepEqual(G.sizes(v,10),[])
})
test('live heads-up sizing includes dead money, changes with street and hides with a bet',()=>{
 const frame={board:3,seats:['A','B','C'].map((name,i)=>({name,folded:i===2,bet:0,el:{querySelectorAll:()=>[{innerText:(40+i*20)+' BB'}]}}))}
 const trace={names:['A','B','C'],bb:1,inBB:true,events:[[3,'C',.5],[2,'B',1],[8,'A',4.75],[11,'C'],[7,'B',4.75],[9]]}
 const live=(text='10 BB')=>G.live(frame,trace,{querySelectorAll:()=>text?[{innerText:text}]:[]},()=>true)
 assert.equal(live().sizes.length,3)
 assert.equal(live().stack,40)
 assert.equal(live('').pot,10)
 assert.equal(live('11 BB'),undefined)
 assert.equal(live('$10'),undefined)
 frame.board=4;trace.events.push([9])
 assert.equal(live().sizes.length,2)
 frame.board=5;trace.events.push([9])
 assert.equal(live().sizes.length,1)
 frame.seats[0].bet=4
 assert.equal(live(),undefined)
 frame.seats[0].bet=0;trace.events.push([-1,null])
 assert.equal(live(),undefined)
})
test('multiway, mixed units, unreadable amounts and all-ins are suppressed',()=>{
 const trace={names:['a','b','c'],events:[[3,'a',1],[2,'b',2],[7,'c',2],[7,'a',2],[9]]}
 const frame={board:3,seats:trace.names.map(name=>({name,bet:0,el:{querySelectorAll:()=>[{innerText:'100'}]}}))}
 const live=()=>G.live(frame,trace,{querySelectorAll:()=>[]},()=>true)
 assert.equal(live(),undefined)
 trace.events.splice(2,1,[11,'c'])
 frame.seats[0].allIn=true
 assert.equal(live(),undefined)
 frame.seats[0].allIn=false
 frame.seats[0].el.querySelectorAll=()=>[{innerText:'50 BB'}]
 assert.equal(live(),undefined)
 assert.equal(G.parse('AWAY'),undefined)
})
