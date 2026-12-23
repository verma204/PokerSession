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
   const value=clean(amount?.innerText).replace(/[$,\s]/g,'').replace(/BB$/i,'')
   const badge=first(el,'.table-player-decision, .player-decision, .last-action, .table-player-action')
   const text=clean(badge?.innerText||el.innerText?.split('\n').find(x=>clean(x)!==name&&/^(fold|check|call|raise|bet|win)s?$/i.test(clean(x))))
   const action=text.match(/^(fold|check|call|bet|raise|all[ -]?in|win)(?:s|ed)?\b/i)?.[1].toLowerCase()
   seats.push({name,bet:Number(value),action:action||'',folded:el.matches('.fold,.folded,.decision-fold,.decision-folded')||action==='fold',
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
  let h,previous,finished=false,ready=false
  function reset(){h=previous=null;finished=ready=false}
  function observe(frame){
   const {seats,dealer,board,n}=frame
   const names=seats.map(s=>s.name)
   const before=previous
   previous=frame
   if(seats.length<2||new Set(names).size!==names.length){
    h=null;finished=false
    return {status:seats.length<2?'Waiting for players':'Duplicate seat names'}
   }
   const changed=before&&((n&&before.n&&before.n!==n)||(dealer&&before.dealer&&dealer!==before.dealer))
   const cleared=finished&&seats.every(s=>!s.bet&&!s.winner&&!s.folded)&&!board
   const fresh=changed||(!board&&before?.board>=3)||cleared
   if(fresh){
    // Some layouts clear the river without displaying a winner badge.
    const river=h&&!finished&&h.board===5&&[...h.rows.values()].every(r=>r.folded||(r.acted&&r.paid===h.high))
    const last=river?sample(h):null
    h=null;finished=false;ready=true
    if(last){
     const next=observe(frame)
     return {...next,hand:last}
    }
   }
   if(finished)return {status:'Hand counted · waiting for deal'}
   const skip=()=>{h=null;finished=true;return {status:'Skipped incomplete hand'}}
   if(!h){
    const blinds=seats.filter(s=>s.bet>0).sort((a,b)=>a.bet-b.bet)
    if(!board&&!blinds.length)ready=true
    if(board||seats.some(s=>s.folded||s.winner||!Number.isFinite(s.bet)||['call','raise','bet'].includes(s.action))||
       blinds.length!==2||blinds[0].bet>=blinds[1].bet||
       (!ready&&!(seats.length===2&&dealer===blinds[0].name&&blinds[0].turn)))
     return {status:'Waiting for fresh blinds'}
    if(seats.length===2&&dealer&&dealer!==blinds[0].name)return {status:'Waiting for dealer'}
    ready=false
    h={n,dealer,board:0,high:blinds[1].bet,raises:0,
     rows:new Map(seats.map(s=>[s.name,{name:s.name,stats:[0,0,null,null,null],paid:s.bet,action:s.action,folded:false,acted:false}]))}
    return {status:'Tracking preflop'}
   }
   if(names.length!==h.rows.size||names.some(name=>!h.rows.has(name)))return skip()
   if(board!==h.board){
    if(board===1||board===2){previous=before;return {status:'Dealing flop'}}
    if(board!==(h.board?h.board+1:3))return skip()
    for(const r of h.rows.values()){
     if(!r.folded&&(!r.acted||r.paid!==h.high)){
      // A street change can remove the last player's check indicator.
      if(r.paid!==h.high||!before?.seats.find(x=>x.name===r.name)?.turn)return skip()
      if(h.board===3&&r.name===h.aggressor&&!h.flopBet)r.stats[3]=0
     }
     r.paid=0;r.acted=false
    }
    h.board=board;h.high=0
   }
   const events=[]
   for(const s of seats){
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
   if(events.length>1)return skip()
   for(const {r,s,action} of events){
    const raise=action==='raise',fold=action==='fold'
    if(action==='call'&&s.bet!==h.high)return skip()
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
    finished=true
    return {status:'Hand counted',hand:sample(h)}
   }
   return {status:'Tracking '+({0:'preflop',3:'flop',4:'turn',5:'river'}[board])}
  }
  function sample(hand){
   return {n:hand.n,players:[...hand.rows.values()].map(({name,stats})=>({name,stats}))}
  }
  return {observe,reset}
 }
 return {create,read}
})()
if(typeof module!=='undefined')module.exports=LiveTable
