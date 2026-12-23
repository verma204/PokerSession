/* Independent randomizer and decision-edge tracking. */
(function(root){
  "use strict";
  function roll(random=root.crypto){
    // Rejection sampling avoids modulo bias.
    const buf=new Uint32Array(1),limit=Math.floor(2**32/100)*100;
    do random.getRandomValues(buf);while(buf[0]>=limit);
    return (buf[0]%100)+1;
  }
  function advance(previous, view){
    const old=previous||{active:false,handId:"",cardsKey:"",street:null};
    if(!view || view.known!==true)return {state:old,fresh:false};
    if(!view.active)return {state:{active:false,handId:"",cardsKey:"",street:null},fresh:false};
    const fresh=!old.active ||
      (!!old.handId&&!!view.handId&&view.handId!==old.handId) ||
      (!!old.cardsKey&&!!view.cardsKey&&view.cardsKey!==old.cardsKey) ||
      (old.street!==null&&view.street!==null&&view.street!==old.street);
    return {fresh,state:{active:true,handId:view.handId||old.handId||"",
      cardsKey:view.cardsKey||old.cardsKey||"",
      street:view.street??old.street??null}};
  }
  const api={roll,advance};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.DecisionRng=api;
})(globalThis);
