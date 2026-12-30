// Public table observations only. No hole cards or financial results.
const LiveTable=(()=>{
 const clean=s=>String(s||'').trim().replace(/\s+/g,' ')
 function read(doc,adapter){
  const visible=adapter.visible
  const first=(root,q)=>[...root.querySelectorAll(q)].find(visible)
  const nodes=[...doc.querySelectorAll('.table-player')].filter(el=>visible(el)&&!el.matches('.away,.sitting-out,.sit-out,.empty,.seat-empty,.not-in-game'))
  const seats=[]
  for(const el of nodes){
   const name=clean(first(el,'.table-player-name .name, .table-player-name a, .table-player-name, .player-name')?.innerText)
   if(!name)continue
   const amount=first(el,'.table-player-bet-value, .table-player-bet .value')||first(el,'.table-player-bet, .player-bet')
   const lines=(el.innerText||'').split('\n').map(clean)
   if(lines.some(x=>x!==name&&/^(?:away|sitting out|waiting)(?:\s*\(offline\))?$/i.test(x)))continue
   // BB mode can render a separate unit node or omit the bet wrapper.
   // Only use the amount before the name when a second BB value is the stack.
   const nameAt=lines.indexOf(name)
   const amounts=xs=>[...xs.join(' ').matchAll(/(?:^|\s)([\d,]+(?:\.\d+)?)\s*BB\b/gi)]
   const prior=nameAt>0?amounts(lines.slice(0,nameAt)):[]
   const fallback=prior.length===1&&amounts(lines.slice(nameAt+1)).length===1?prior[0][0]:''
   const display=clean(amount?.innerText||fallback)
   const value=display.replace(/[$,\s]/g,'').replace(/BB$/i,'')
   const badge=first(el,'.table-player-decision, .player-decision, .last-action, .table-player-action')
   const text=clean(badge?.innerText||el.innerText?.split('\n').find(x=>clean(x)!==name&&/^(fold|check|call|raise|bet|win)s?$/i.test(clean(x))))
   const action=text.match(/^(fold|check|call|bet|raise|all[ -]?in|win)(?:s|ed)?\b/i)?.[1].toLowerCase()
   seats.push({name,bet:Number(value),inBB:/BB$/i.test(display),action:action||'',allIn:/^all[ -]?in$/i.test(action||'')||el.matches('.all-in,.allin'),folded:el.matches('.fold,.folded,.decision-fold,.decision-folded')||action==='fold',
    winner:el.matches('.winner,.winning')||!!first(el,'.table-player-winner,.winner-message')||action==='win',
    turn:el.matches('.decision-current')||!!first(el,'.decision-current'),el})
  }
  const deal='.dealer-button,.dealer-button-ctn,.table-player-dealer,.table-player-dealer-button,.player-dealer,.dealer-marker,[data-dealer="true"],[aria-label="Dealer button"]'
  let dealer=seats.find(s=>s.el.matches(deal)||first(s.el,deal))?.name
  const chip=first(doc,deal)
  if(!dealer&&chip&&seats.length>=2){
   const center=el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
   const [x,y]=center(chip)
   const near=seats.map(s=>{const [a,b]=center(s.el);return {s,d:Math.hypot(x-a,y-b)}}).sort((a,b)=>a.d-b.d)
   if(near[1].d>near[0].d*1.4+10)dealer=near[0].s.name
  }
  const board=[...doc.querySelectorAll('.table-cards .card, .community-cards .card, .table-cards-container .card, #table .card, .table .card')]
   .filter(c=>!c.closest('.table-player,.you-player,.player-cards,.hole-cards')&&visible(c)&&!c.matches('.placeholder,.face-down,.card-back,.empty')).length
  const label=first(doc,'[data-hand-number],.hand-number')
  const n=Number(clean(label?.dataset?.handNumber||label?.innerText).match(/^(?:hand\s*)?#?\s*(\d+)$/i)?.[1])||0
  return {seats,dealer,board,n}
 }

 function create(){
  let h,previous,finished=false,ready=false,lastDealer,lastNumber,skipped=false,confirmed
  let trace=null
  function reset(){h=previous=confirmed=trace=null;finished=ready=skipped=false;lastDealer=lastNumber=null}
  function observe(frame){
   const {seats,dealer,board,n}=frame
   const names=seats.map(s=>s.name)
   const before=previous
   previous=frame
   if(seats.length<2||new Set(names).size!==names.length){
    reset()
    return {status:seats.length<2?'Waiting for players':'Duplicate seat names'}
   }
   // The button and hand number may disappear briefly between deals.
   const numbered=n&&lastNumber&&n!==lastNumber
   const moved=dealer&&lastDealer&&dealer!==lastDealer
   if(n)lastNumber=n
   if(dealer)lastDealer=dealer
   const blinds=seats.filter(s=>s.bet>0).sort((a,b)=>a.bet-b.bet)
   // A queued fold can arrive in the same paint as the blinds. Recover only
   // while both blinds are still live and no voluntary money has gone in.
   const standardBB=!board&&blinds.length===2&&blinds.every(s=>s.inBB&&!s.folded)&&
    blinds[0].bet===0.5&&blinds[1].bet===1&&!seats.some(s=>s.winner||['call','raise','bet'].includes(s.action))
   const repost=standardBB&&(!h||finished)&&before?.seats.some(s=>s.folded||s.winner||s.bet>1)&&
    blinds.some(b=>before.seats.find(s=>s.name===b.name)?.bet!==b.bet)
   const cleared=finished&&seats.every(s=>!s.bet&&!s.winner&&!s.folded)&&!board
   // A floating dealer chip can move between seats during a render. A
   // different nearest seat alone must not discard an in-progress hand.
   const opening=!board&&blinds.length===2&&blinds[0].bet<blinds[1].bet&&
    !seats.some(s=>s.folded||s.winner||['call','bet','raise'].includes(s.action))
   const rotated=opening&&h&&h.blindPair!==JSON.stringify(blinds.map(b=>b.name))
   const fresh=numbered||(moved&&(!h||finished||rotated))||(!board&&before?.board>=3)||cleared||repost
   if(fresh){
    trace=null
    // Some layouts clear the river without displaying a winner badge.
    const river=h&&!finished&&h.board===5&&[...h.rows.values()].every(r=>r.folded||(r.acted&&r.paid===h.high))
    const last=river?sample(h):confirmed
    confirmed=null
    h=null;finished=skipped=false;ready=true
    if(last){
     const next=observe(frame)
     return {...next,hand:last}
    }
   }
   function settle(){
    if(confirmed){
     if(!seats.some(s=>s.winner))return {status:'Stats ready · waiting for hand end'}
     const hand=confirmed
     confirmed=null;skipped=false
     return {status:'Hand counted',hand}
    }
    return {status:skipped?'Skipped incomplete hand · waiting for deal':'Hand counted · waiting for deal'}
   }
   if(finished)return settle()
   const skip=()=>{trace?.events.push([-1,null]);h=null;finished=skipped=true;return settle()}
   if(!h){
    if(!board&&!blinds.length)ready=true
    if(board||seats.some(s=>(s.folded&&!standardBB)||s.winner||!Number.isFinite(s.bet)||['call','raise','bet'].includes(s.action))||
       blinds.length!==2||blinds[0].bet>=blinds[1].bet||
       (!ready&&!standardBB&&!(seats.length===2&&dealer===blinds[0].name&&blinds[0].turn)))
     return {status:board?'Missed start · waiting for next deal':'Waiting for fresh blinds'}
    if(seats.length===2&&dealer&&dealer!==blinds[0].name)return {status:'Waiting for dealer'}
    ready=false
    trace={n,bb:blinds[1].bet,inBB:blinds.every(b=>b.inBB),names:names.slice(),events:blinds.map((b,i)=>[i?2:3,b.name,b.bet])}
    for(const s of seats)if(s.folded)trace.events.push([11,s.name])
    h={n,dealer,board:0,high:blinds[1].bet,raises:0,blindPair:JSON.stringify(blinds.map(b=>b.name)),
     rows:new Map(seats.map(s=>[s.name,{name:s.name,stats:[0,0,null,null,null],paid:s.bet,action:s.action,folded:!!s.folded,acted:!!s.folded}]))}
    return {status:'Tracking preflop'}
   }
   // A folded player can go away or leave, and a replacement is not in this deal.
   const participants=seats.filter(s=>h.rows.has(s.name))
   if([...h.rows.values()].some(r=>!r.folded&&!names.includes(r.name)))return skip()
   if(board!==h.board){
    if(board===1||board===2){previous=before;return {status:'Dealing flop'}}
    if(board!==(h.board?h.board+1:3))return skip()
    for(const r of h.rows.values()){
     const seat=participants.find(s=>s.name===r.name)
     if(seat?.folded&&!r.folded&&r.paid<h.high){
      trace.events.push([11,r.name])
      r.folded=true
      if(!h.board&&h.raises===1&&r.stats[2]===null)r.stats[2]=0
      if(h.board===3&&h.cbet&&r.stats[4]===null)r.stats[4]=1
     }
     if(!r.folded&&(!r.acted||r.paid!==h.high)){
      // A street change can remove the last player's check indicator.
      if(r.paid!==h.high)return skip()
      trace.events.push([0,r.name])
      if(h.board===3&&r.name===h.aggressor&&!h.flopBet)r.stats[3]=0
     }
     r.paid=0;r.acted=false
    }
    // No HUD statistic depends on turn or river actions. Keep a deep copy
    // so an ambiguous later paint cannot invalidate a completed street.
    if(h.board<=3)confirmed=sample(h)
    trace.events.push([9])
    h.board=board;h.high=0
   }
   const events=[]
   for(const s of participants){
    const r=h.rows.get(s.name)
    const old=before?.seats.find(x=>x.name===s.name)
    const label=s.action!==r.action?s.action:''
    r.action=s.action
    if(r.folded)continue
    let action
    if(s.folded)action='fold'
    else if(s.bet>r.paid&&board===before?.board)action=s.bet>h.high?'raise':'call'
    else if(label==='check'||(old?.turn&&!s.turn&&seats.some(x=>x.turn)&&r.paid===h.high&&!s.winner))action='check'
    if(action)events.push({r,s,action})
   }
   // Several queued folds may be painted together. Only their order is irrelevant.
   if(events.length>1&&events.some(e=>e.action==='raise'))return skip()
   for(const {r,s,action} of events){
    const raise=action==='raise',fold=action==='fold'
    if(action==='call'&&s.bet!==h.high)return skip()
    trace.events.push([fold?11:raise?8:action==='call'?7:0,s.name,raise||action==='call'?s.bet:undefined,!!s.allIn])
    if(!board){
     if(raise||action==='call')r.stats[0]=1
     if(h.raises===1&&h.aggressor!==s.name&&action!=='check')r.stats[2]=+raise
     if(raise){r.stats[1]=1;h.raises++;h.aggressor=s.name}
    }else if(board===3){
     if(h.cbet&&s.name!==h.aggressor&&r.stats[4]===null)r.stats[4]=+fold
     if(!h.flopBet&&s.name===h.aggressor&&r.stats[3]===null&&!fold){
      r.stats[3]=+raise;h.cbet=raise
     }
     if(raise){if(h.flopBet)h.cbet=false;h.flopBet=true}
    }
    if(raise)h.high=s.bet
    if(raise||action==='call')r.paid=s.bet
    r.acted=true;r.folded=fold
   }
   const active=[...h.rows.values()].filter(r=>!r.folded)
   if(active.length===1||seats.some(s=>s.winner)){
    if(active.length!==1&&(board!==5||active.some(r=>r.paid!==h.high||!r.acted)))return skip()
    finished=true;confirmed=null
    return {status:'Hand counted',hand:sample(h)}
   }
   return {status:'Tracking '+({0:'preflop',3:'flop',4:'turn',5:'river'}[board])}
  }
  function sample(hand){
   return {n:hand.n,players:[...hand.rows.values()].map(({name,stats})=>({name,stats:stats.slice()}))}
  }
  return {observe,reset,get trace(){return trace}}
 }
 return {create,read}
})()
if(typeof module!=='undefined')module.exports=LiveTable
