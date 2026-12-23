/* Experimental DOM adapter. Only invoked after the user confirms authorization.
   It reads the hero's visibly rendered cards, never opponents' card values,
   logs, private application state, or network messages. */
(function(root){
  "use strict";
  const E=root.RangeEngine;
  const S={
    table:"#table, .table",
    player:".table-player",
    hero:".you-player",
    cards:".table-player-cards, .player-cards, .hole-cards",
    dealer:".dealer-button, .dealer-button-ctn, .table-player-dealer, .table-player-dealer-button, .player-dealer, .dealer-marker, [data-dealer='true'], [aria-label='Dealer button']",
    handNumber:"[data-hand-number], .hand-number",
    decision:".decision-current",
    inactive:".away, .sitting-out, .sit-out, .empty, .seat-empty, .not-in-game"
  };
  function visible(el){
    if(!el || !el.isConnected || el.closest(".hide, .hidden, [hidden], [aria-hidden='true']"))return false;
    for(let p=el;p&&p.nodeType===1;p=p.parentElement){
      const style=getComputedStyle(p);
      if(style.display==="none"||style.visibility==="hidden"||Number(style.opacity)===0)return false;
    }
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0;
  }
  const BACK=".face-down, .facedown, .card-back, .back, .card-placeholder, .placeholder, .empty, .hidden, .hide";
  const rankWords={ace:"A",king:"K",queen:"Q",jack:"J",ten:"T"};
  const suitWords={spades:"s",spade:"s",hearts:"h",heart:"h",diamonds:"d",diamond:"d",clubs:"c",club:"c",s:"s",h:"h",d:"d",c:"c","♠":"s","♥":"h","♦":"d","♣":"c","♤":"s","♡":"h","♢":"d","♧":"c"};
  function shownText(el){return String(el?.innerText??el?.textContent??"").trim();}
  function rankCode(raw){
    const t=String(raw||"").trim().toLowerCase();
    return rankWords[t]||(/^(a|k|q|j|t|10|[2-9])$/.test(t)?t.replace("10","t").toUpperCase():null);
  }
  function suitCode(raw){
    const t=String(raw||"").trim().toLowerCase().replace(/^card[-_]/,"").replace(/^suit[-_]/,"");
    return suitWords[t]||null;
  }
  function parseCardText(raw){
    const t=String(raw||"").trim().replace(/\s+/g," ");
    const m=t.match(/^(ace|king|queen|jack|ten|10|[AKQJT2-9])\s*(?:of\s+)?(spades?|hearts?|diamonds?|clubs?|[shdc♠♥♦♣♤♡♢♧])$/i);
    if(!m)return null;
    return E.cardCode(rankCode(m[1])+suitCode(m[2]));
  }
  function faceCard(el){
    if(!visible(el)||el.matches(BACK)||el.closest(BACK))return null;
    // Read the visible face text first (e.g. A♠), or semantic rank/suit spans.
    // Never use hidden children or data from the game's application state.
    const fromText=parseCardText(shownText(el));
    if(fromText)return fromText;
    const rankEl=[...el.querySelectorAll(".value, .rank, .card-value, .card-rank")].find(visible);
    const suitEl=[...el.querySelectorAll(".suit, .card-suit")].find(visible);
    const rank=rankCode(shownText(rankEl))||rankCode(shownText(el));
    const classTokens=node=>node?.classList?.[Symbol.iterator]?[...node.classList]:["s","h","d","c","spades","hearts","diamonds","clubs","suit-s","suit-h","suit-d","suit-c"].filter(c=>node?.classList?.contains(c));
    const classes=[...classTokens(suitEl),...classTokens(el)];
    const suit=suitCode(shownText(suitEl))||classes.map(suitCode).find(Boolean);
    if(rank&&suit)return E.cardCode(rank+suit);
    // A visible card may expose its face via accessibility markup instead of text.
    return parseCardText(el.getAttribute?.("aria-label"));
  }
  function heroCards(hero){
    if(!hero)return [];
    const wrapper=hero.querySelector(S.cards);
    // Only card elements that are themselves visible; some layouts use
    // display:contents on the wrapper and therefore have zero wrapper size.
    const nodes=[...(wrapper||hero).querySelectorAll(".card")].filter(el=>visible(el)&&!el.matches(BACK));
    if(nodes.length!==2)return [];
    const cards=nodes.map(faceCard);
    return cards.every(Boolean)&&cards[0]!==cards[1]?cards:[];
  }
  function center(el){const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};}
  // The actual clockwise visual arrangement is independent of the starting seat.
  function clockwise(table,players){
    const c=center(table);
    const pts=players.map(el=>{const p=center(el);return {el,a:Math.atan2(p.y-c.y,p.x-c.x),radius:Math.hypot(p.x-c.x,p.y-c.y)};});
    if(pts.some(p=>p.radius<20))return null;
    pts.sort((a,b)=>a.a-b.a);
    if(pts.some((p,i)=>i>0&&Math.abs(p.a-pts[i-1].a)<0.07) ||
      (pts.length>1&&Math.abs(pts[0].a+2*Math.PI-pts.at(-1).a)<0.07))return null;
    return pts.map(p=>p.el);
  }
  function findTable(){return [...document.querySelectorAll(S.table)].find(t=>t.querySelector(S.hero));}
  function boardCount(table){return [...table.querySelectorAll(".card")].filter(el=>!el.closest(S.player)&&!el.closest(S.hero)&&visible(el)&&!el.matches(BACK)).length;}
  function handNumber(table){const el=table.querySelector(S.handNumber)||document.querySelector(S.handNumber);return el&&visible(el)?String(el.dataset.handNumber||el.textContent.trim()):"";}
  // Turn detection must not depend on parsing hole-card ranks or suits.
  // A live decision can be recognized even while the table/card parser fails.
  const CONTROL_SELECTOR="button, [role='button'], input[type='button'], input[type='submit']";
  const PREACTION_SELECTOR="label, [role='checkbox'], [role='switch'], [aria-checked], [class*='pre-action'], [class*='pre-decision'], [class*='preaction'], [class*='predecision'], [class*='auto-action'], [class*='auto-decision'], [class*='autofold'], [class*='auto-fold'], [class*='auto-check'], [role='dialog'], [role='menu'], [contenteditable='true'], #pra-extension-root";
  function actionLabel(text){
    const label=String(text||"").trim().toLowerCase().replace(/\s+/g," ").replace(/\s*\([fcbra]\)$/,"").trim();
    // Only accept imperative action labels, not check/fold or call-any presets.
    // Suffix can be a numeric chip amount, possibly with currency or BB units.
    const m=label.match(/^(fold|check|call|bet|raise|all[ -]?in)(?:\s*(?:(?:to|by|for)\s+)?(?:[$€£]?\s*[0-9][0-9., ]*(?:\s*(?:bb|chips|k|m))?|\(\s*[$€£]?\s*[0-9][0-9., ]*(?:\s*(?:bb|chips))?\s*\)))?$/);
    return m ? m[1].replace(/ /g,"-") : null;
  }
  function controlAction(el){
    if(!visible(el)||el.disabled||el.matches(":disabled, [aria-disabled='true']")||el.closest(PREACTION_SELECTOR)||el.closest("[inert], [aria-disabled='true']"))return null;
    if(getComputedStyle(el).pointerEvents==="none")return null;
    // The visible text takes priority; aria-label/value are fallbacks for icon inputs.
    return actionLabel(el.textContent)||actionLabel(el.getAttribute?.("aria-label"))||actionLabel(el.value);
  }
  function actionControls(){
    const found=[...document.querySelectorAll(CONTROL_SELECTOR)].map(el=>({el,action:controlAction(el)})).filter(x=>x.action);
    const actions=[...new Set(found.map(x=>x.action))];
    const passive=actions.some(a=>a==="fold"||a==="check"||a==="call");
    // Require two distinct actions and one fold/check/call. A lone "Fold" or
    // sizing button is insufficient, as are passive presets/checkboxes.
    return {recognized:actions.length>=2&&passive,actions};
  }
  function readTurn(){
    const table=findTable()||document.querySelector(S.table);
    const rawHero=table?.querySelector(S.hero)||document.querySelector(S.hero);
    const hero=rawHero?.closest(S.player)||rawHero;
    const heroFound=!!hero&&visible(hero);
    const buttons=actionControls();
    const marker=heroFound&&(hero.matches(S.decision)||rawHero.matches(S.decision)||[...hero.querySelectorAll(S.decision)].some(visible));
    const otherMarker=[...document.querySelectorAll(S.player)].some(p=>p!==hero&&visible(p)&&(p.matches(S.decision)||[...p.querySelectorAll(S.decision)].some(visible)));
    // The player turn indicator takes precedence over pre-action buttons.
    // Enabled betting controls are a second independent signal if markup differs.
    const active=!!marker||(!otherMarker&&buttons.recognized);
    const source=marker?"hero-marker":otherMarker?"other-player":buttons.recognized?"action-controls":"waiting";
    const cards=heroFound?heroCards(hero):[];
    const n=table?boardCount(table):null;
    const street=[0,3,4,5].includes(n)?n:null;
    return {known:true,active,source,heroFound,
      marker:!!marker,otherMarker,actions:buttons.actions,
      handId:table?handNumber(table):"",cardsKey:cards.sort().join("-"),street};
  }
  function read(){
    const table=findTable();
    if(!table)return {status:"Waiting for your PokerNow seat",reason:"table-or-hero-not-found",cardsRead:0};
    const rawHero=table.querySelector(S.hero);
    const hero=rawHero?.closest(S.player)||rawHero;
    if(!visible(hero))return {status:"Waiting for your seat",reason:"hero-not-visible",cardsRead:0};
    const cards=heroCards(hero);
    if(!cards.length)return {status:"Waiting for two visible Hold’em cards",reason:"cards-not-recognized",cardsRead:0,noCards:true};
    const board=boardCount(table);
    if(board)return {status:"Postflop · waiting for next deal",reason:"postflop",cardsRead:2,postflop:true};
    const players=[...table.querySelectorAll(S.player)].filter(p=>visible(p)&&!p.matches(S.inactive)&&
      (p===hero || p.querySelector(".table-player-stack") || p.querySelector(S.cards)));
    // Do not infer position if the dealer is absent, the button is external,
    // or the hero isn't a normal occupied seat.
    let dealers=players.filter(p=>p.matches(S.dealer)||[...p.querySelectorAll(S.dealer)].some(visible));
    if(dealers.length===0){
      // A dealer chip can be a sibling of the seats. Map a single visible chip
      // to a clearly nearest seat only, rather than selecting ambiguously.
      const markers=[...table.querySelectorAll(S.dealer)].filter(m=>visible(m)&&!m.closest(S.player));
      const outer=markers.filter(m=>!markers.some(other=>other!==m&&m.parentElement?.closest(S.dealer)===other));
      if(outer.length===1&&players.length>=2){
        const c=center(outer[0]),ranked=players.map(p=>{const q=center(p);return {p,d:Math.hypot(c.x-q.x,c.y-q.y)};}).sort((a,b)=>a.d-b.d);
        const r=ranked[0].p.getBoundingClientRect();
        if(ranked[0].d<Math.max(r.width,r.height)*1.8&&ranked[1].d>ranked[0].d*1.4+10)dealers=[ranked[0].p];
      }
    }
    if(!players.includes(hero)||dealers.length!==1||players.length<2||players.length>10)
      return {status:"Position unavailable · dealer/seat markers not recognized",reason:"position-not-recognized",cardsRead:2,count:players.length,dealerMarkers:dealers.length,cards};
    const ordered=clockwise(table,players);
    if(!ordered)return {status:"Position unavailable · ambiguous seat layout",reason:"seat-layout",cardsRead:2,count:players.length,cards};
    const pos=E.position(ordered.length,ordered.indexOf(dealers[0]),ordered.indexOf(hero));
    const handId=handNumber(table);
    return {status:"Ready",reason:"ready",cardsRead:2,cards,position:pos,count:ordered.length,handId};
  }
  root.PokerTableAdapter={read,readTurn,visible,clockwise,actionLabel,parseCardText,faceCard};
})(globalThis);
