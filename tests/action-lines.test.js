const {test}=require('node:test'),assert=require('node:assert/strict')
const A=require('../action-lines'),Live=require('../live-table')
test('whole hand, check-call, check-raise, toggles and folded street',()=>{
 const log=A.decode([[3,1,0.5],[2,2,1],[8,1,5],[7,2,5],[9],[0,2],[8,1,5],[8,2,20],[7,1,20],[9],[0,2],[8,1,15],[7,2,15],[9],[0,2],[8,1,100],[11,2]],1)
 assert.equal(A.format(log,2).text,'C │ XR75 │ XC │ XF')
 assert.equal(A.format(log,1).text,'R5 │ B50‑C │ B30 │ B125')
 assert.equal(A.format(log,2,'street').text,'XF')
 assert.equal(A.format(log,2,'full','bb').text,'C │ XR20 │ XC │ XF')
 assert.equal(A.format(log,1,'full','none').text,'R │ BC │ B │ B')
 assert.equal(A.format(log,2).folded,true)
})
test('third bet and all-in use BB, unknown action stays explicit',()=>{
 const log=A.decode([[3,1,1],[2,2,2],[8,1,6],[8,2,18],[8,1,100],[-1,null]],2,new Map([[1,100]]))
 assert.equal(A.format(log,2).text,'3B9‑?')
 assert.equal(A.format(log,1).text,'R3‑AI50‑?')
})
test('live hand preserves sizes through street transitions and repeated observations',()=>{
 const t=Live.create()
 function play(a,b,board,more={}){
  t.observe({board,n:10,seats:[{name:'a',bet:a,turn:true},{name:'b',bet:b,...more}]})
 }
 play(0,0,0);play(1,2,0);play(10,2,0);play(10,10,0)
 play(0,0,3);play(0,0,3,{action:'check'});play(10,0,3);play(10,40,3);play(10,40,3)
 assert.equal(A.format(A.decode(t.trace.events,t.trace.bb),'b').text,'C │ XR75')
 t.reset();assert.equal(t.trace,null)
})
