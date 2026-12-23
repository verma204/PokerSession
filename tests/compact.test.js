const assert = require('node:assert/strict')
const {compact} = require('../tracker')
const players = new Map([
 ['@0',{id:'a',name:'Alice'}],['@1',{id:'b',name:'Bob'}]
])
const log = 'Session Log end of hand # 42 · Tue, Dec 22 19:49 @0 collected 7.00 19:49 Uncalled 2.50 returned to @0 19:49 @1 folds 19:49 @0 bets 2.50 19:49 @1 checks 19:49 Flop 3 ♣ 2 ♦ 10 ♣ 19:49 @1 calls 3.50 19:49 @0 raises to 3.50 19:49 BB @1 big blind 1.00 19:49 SB @0 small blind 0.50 19:49 @1 79.25 · @0 450.75 19:49 Hand # 42 NLH · dealer @0'
const [h] = compact(log,players)
assert.equal(h.n,42)
assert.equal(h.bb,1)
assert.deepEqual(h.players,[
 {id:'b',name:'Bob',net:-3.5,stats:[1,0,0,null,1]},
 {id:'a',name:'Alice',net:3.5,stats:[1,1,null,1,null]}
])
for(const bad of ['end of hand','returned to','small blind','Hand # 42','NLH','7.00']){
 assert.deepEqual(compact(log.replace(bad,'?'),players),[])
}
