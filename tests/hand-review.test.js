const test=require('node:test'),assert=require('node:assert/strict')
const {list,timeline,evaluation}=require('../hand-review')
const hero={id:'x',seat:1,hand:['Kh','Kd']}
const h={valid:true,bb:2,n:11,players:[{id:'x',net:-14}],history:{
 players:[hero,{seat:2,id:'y',hand:['8d','8s']}],bb:200,
 events:[[3,1,100],[2,2,200],[7,1,200],[0,2],[9,0,0,['2s','5d','8c'],1,1],[8,2,200],[7,1,200],[9,0,0,['9d'],2,1],[9,0,0,['Jh'],3,1],[12,2],[10,2,800]]}}
test('hand list scopes to player, converts blinds and preserves unsupported outcomes',()=>{
 const items=list([h,{...h,valid:false},{players:[]}],'x',true)
 assert.deepEqual(items.map(x=>x.net),[-7,null])
 assert.equal(list([h],'x',false)[0].net,-14)
 assert.deepEqual(timeline({h:{}}),[])
})
test('price uses incremental amounts and the AI context excludes future cards and payouts',()=>{
 const rows=timeline({h,hero}),[first,second]=rows.filter(x=>x.decision).map(x=>x.decision)
 assert.equal(first.potBB,1.5)
 assert.equal(first.price,25)
 assert.equal(second.price,25)
 assert.deepEqual(second.board,['2s','5d','8c'])
 assert.doesNotMatch(JSON.stringify(second),/Jh|8d|collects|9d/)
 assert.match(evaluation(second),/Unscored/)
 assert.match(evaluation({...second,played:'Call',ev:{Call:-2,Fold:0}}),/Fold leads by 2.000/)
})
test('two runouts label the second turn correctly',()=>{
 const rows=timeline({h:{...h,history:{...h.history,events:[[9,0,0,['Jc'],2,2]]}},hero})
 assert.equal(rows[0].label,'Turn · Run 2 · Jc')
})
