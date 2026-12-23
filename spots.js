function decisions(h,id,size){
 const history=h.history
 if(!history)return []
 const {players,events,bb}=history,hero=players.find(p=>p.id===id)
 if(!hero||!(bb>0))return []
 const alive=new Set(players.map(p=>p.seat)),paid=new Map(),left=new Map(players.map(p=>[p.seat,p.stack]))
 let board=[],pot=0,river,actions=[],street=0,line=[],out=[]
 for(const [index,[t,s,v,cards]] of events.entries()){
  if(t===9){
   board=board.concat(cards||[]);street++;paid.clear()
   line.push(board.join(' '))
   if(street===3&&alive.size===2&&alive.has(hero.seat)&&board.length===5){
    river={pot:pot/bb,stack:Math.min(...[...alive].map(k=>left.get(k)))/bb}
   }
   continue
  }
  if([0,7,8,11].includes(t)){
   const verb=({0:'Check',7:'Call',8:[...paid.values()].some(x=>x>0)?'Raise':'Bet',11:'Fold'})[t]
   if(s===hero.seat){
    const d={hand:h.n,event:index+1,street:['Preflop','Flop','Turn','River'][street],played:verb,hole:hero.hand||[],board:board.slice(),line:line.slice(),reason:'External EVs required'}
    out.push(d)
    if(!h.valid||!h.players.find(p=>p.id===id)?.stats)d.reason='Unsupported format'
    else if(d.hole.length!==2)d.reason='Missing hole cards'
    else if(street===3&&river&&river.stack>0){
     const seq=actions.map(x=>x.t).join(',')
     const kind=({'':0,'8':1,'0':2,'0,8':3})[seq]
     if(kind!=null&&(kind%2?[7,11]:[0,8]).includes(t)){
      const amount=kind%2?actions.at(-1).v/bb:t===8?v/bb:river.pot*size/100
      d.model={role:[0,1,1,0][kind],kind,pot:river.pot,bet:Math.min(amount,river.stack),board:d.board,hole:d.hole}
      d.reason='Ready'
     }else d.reason='Raise outside tree'
    }
   }
   if(street===3)actions.push({t,v})
   if(t===11)alive.delete(s)
  }
  if([0,2,3,7,8,11].includes(t))line.push((s===hero.seat?'Hero':'Seat '+s)+' '+({0:'checks',2:'BB',3:'SB',7:'calls to',8:'bets/raises to',11:'folds'})[t]+(v?' '+(v/bb).toFixed(2)+' BB':''))
  if([2,3,7,8].includes(t)){
   const diff=v-(paid.get(s)||0);pot+=diff;left.set(s,left.get(s)-diff);paid.set(s,v)
  }
 }
 if(actions.some((a,i)=>a.t===8&&actions.slice(0,i).some(b=>b.t===8))||street>3)
  for(const d of out)if(d.model){delete d.model;d.reason='Raise or multiple boards'}
 return out
}
if(typeof module!=='undefined')module.exports=decisions
