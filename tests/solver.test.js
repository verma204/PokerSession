const {score,solve}=require('../solver'),assert=require('node:assert/strict'),decisions=require('../spots')
const cards=s=>s.split(' ')
const ranks=['As Ks Qs Js Ts 4h 2h','7c 7d 7h 7s Ac 2d 3d','7s 7h 7c 5c 5d 5h 4d','As Qs Ts 8s 6s 2h 3d','As 2h 3d 4s 5s Qs Jc','Ac As Ah 4s 7d 9h 3c','Ad Ah 2s 2d 3c 7s Td','2h 2c 3d 5d 7s 9h Tc','As Kc Qd 2h 3s 5s 9h'].map(x=>score(cards(x)))
for(let i=1;i<ranks.length;i++)assert.ok(ranks[i-1]>ranks[i])
const spot={board:cards('2s 3d 6c 8h Tc'),hole:cards('Kc Kd'),oop:'AA',ip:'KK',pot:12,bet:6,role:1,kind:1}
assert.ok(Math.abs(solve({...spot,kind:3,role:0,oop:'KK',ip:'AA'}).ev[1]+6)<1e-7)
assert.ok(Math.abs(solve({...spot,kind:0,role:0,oop:'KK',ip:'AA',board:cards('As Ks Qs Js Ts')}).ev[0]-6)<0.001)
assert.throws(()=>solve({...spot,oop:'22',ip:'QQ'}))
const h={n:1,valid:true,players:[{id:'a',stats:[]}],history:{bb:2,players:[{id:'a',seat:1,stack:100,hand:spot.hole},{id:'b',seat:2,stack:100}],events:[[3,1,1],[2,2,2],[8,1,12],[7,2,12],[9,null,null,spot.board.slice(0,3)],[0,2],[0,1],[9,null,null,['8h']],[0,2],[0,1],[9,null,null,['Tc']],[8,2,12],[7,1,12]]}}
assert.deepEqual(decisions(h,'a',75).at(-1).model,spotModel())
function spotModel(){const {oop,ip,...m}=spot;return m}
