(()=>{
/**
 * NSFWGateBypass 2.0.0 by sy — Endcord only.
 * Stronger port of Vencord/Apex BetterNSFWGateBypass for the NEW Discord age-group system.
 * Targets:
 *  - user.nsfwAllowed = true
 *  - user.ageVerificationStatus = 3 (VERIFIED_ADULT)
 *  - age group / adult eligibility helpers
 *  - invite accept / join server client gates
 *  - channel NSFW access helpers
 * Note: pure server-side age-group rejects still need Discord Account Status = Adult.
 * This plugin removes every client-side gate it can find so the join attempt is not blocked locally.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{},patcher=vendetta.patcher;
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var unpatches=[],timer=null,unsubs=[],patchedCount=0;
var M={UserStore:null,React:null,RN:null,Forms:null,Dispatcher:null,InviteActions:null};
var VERIFIED_ADULT=3;
var ADULT_GROUP=2; /* common enum; we also force string "adult" */

function ensure(){
  try{if(typeof storage.aggressive!=="boolean")storage.aggressive=true;}catch(_e){}
}

function resolve(){
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e){}
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e2){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e3){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow")||fbp("FormRow");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("subscribe","dispatch");}catch(_e5){}
  try{M.InviteActions=fbp("acceptInvite","resolveInvite")||fbp("acceptInvite")||fbp("openInvite");}catch(_e6){}
}

function defineTrue(obj,key){
  try{
    Object.defineProperty(obj,key,{
      configurable:true,enumerable:true,
      get:function(){return true;},
      set:function(){}
    });
    return true;
  }catch(_e){
    try{obj[key]=true;return true;}catch(_e2){return false;}
  }
}
function defineVal(obj,key,val){
  try{
    Object.defineProperty(obj,key,{
      configurable:true,enumerable:true,
      get:function(){return val;},
      set:function(){}
    });
    return true;
  }catch(_e){
    try{obj[key]=val;return true;}catch(_e2){return false;}
  }
}

function forceUser(u){
  if(!u||typeof u!=="object")return;
  try{u.nsfwAllowed=true;}catch(_e){}
  try{u.nsfw_allowed=true;}catch(_e2){}
  try{u.ageVerificationStatus=VERIFIED_ADULT;}catch(_e3){}
  try{u.age_verification_status=VERIFIED_ADULT;}catch(_e4){}
  /* age group fields — Discord 2025/2026 */
  try{u.ageGroup="adult";}catch(_e5){}
  try{u.age_group="adult";}catch(_e6){}
  try{u.ageGroupStatus="adult";}catch(_e7){}
  try{u.age_group_status="adult";}catch(_e8){}
  try{if(typeof u.ageGroup==="number")u.ageGroup=ADULT_GROUP;}catch(_e9){}
  try{defineTrue(u,"nsfwAllowed");}catch(_e10){}
  try{defineVal(u,"ageVerificationStatus",VERIFIED_ADULT);}catch(_e11){}
}

function applyUser(){
  try{
    resolve();
    if(M.UserStore&&typeof M.UserStore.getCurrentUser==="function"){
      forceUser(M.UserStore.getCurrentUser());
    }
    try{
      var m=fbp("getCurrentUser");
      if(m&&typeof m.getCurrentUser==="function")forceUser(m.getCurrentUser());
    }catch(_e){}
  }catch(e){log("applyUser",String(e));}
}

function once(fn){
  var done=false;
  return function(){
    if(done)return;
    done=true;
    try{fn();}catch(_e){}
  };
}

function patchUserStore(){
  resolve();
  if(!M.UserStore||typeof M.UserStore.getCurrentUser!=="function")return false;
  if(M.UserStore.__nsfwBypass2)return true;
  try{
    var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
    M.UserStore.getCurrentUser=function(){
      var u=orig();
      forceUser(u);
      return u;
    };
    M.UserStore.__nsfwBypass2=true;
    unpatches.push(function(){try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass2;}catch(_e){}});
    patchedCount++;
    log("UserStore.getCurrentUser patched");
    return true;
  }catch(e){log("patchUserStore",String(e));return false;}
}

function wrapAlwaysTrue(mod,name){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw_"+name])return false;
  try{
    var orig=mod[name].bind(mod);
    mod[name]=function(){return true;};
    mod["__nsfw_"+name]=true;
    unpatches.push(function(){try{mod[name]=orig;delete mod["__nsfw_"+name];}catch(_e){}});
    patchedCount++;
    log("wrap true",name);
    return true;
  }catch(e){return false;}
}
function wrapAlwaysFalse(mod,name){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw_"+name])return false;
  try{
    var orig=mod[name].bind(mod);
    mod[name]=function(){return false;};
    mod["__nsfw_"+name]=true;
    unpatches.push(function(){try{mod[name]=orig;delete mod["__nsfw_"+name];}catch(_e){}});
    patchedCount++;
    log("wrap false",name);
    return true;
  }catch(e){return false;}
}

function patchKnownGates(){
  /* NSFW channel access */
  try{
    var names=["canAccessNSFW","isNSFWAllowed","isNsfwAllowed","canViewNSFW","canViewNsfw","isAdult","isVerifiedAdult","isAgeVerified","hasVerifiedAge","canJoinAgeRestricted","canJoinAgeRestrictedGuild","canJoinNSFW","canJoinNsfw","isEligibleForNSFW","eligibleForNSFW"];
    for(var i=0;i<names.length;i++){
      try{
        var mod=fbp(names[i]);
        if(mod)wrapAlwaysTrue(mod,names[i]);
      }catch(_e){}
    }
  }catch(_e){}

  /* treat as not blocked */
  try{
    var neg=["isNSFWChannelBlocked","isAgeRestricted","requiresAgeVerification","isTeen","isUnderage","isAgeGated"];
    for(var j=0;j<neg.length;j++){
      try{
        var mod2=fbp(neg[j]);
        if(mod2)wrapAlwaysFalse(mod2,neg[j]);
      }catch(_e2){}
    }
  }catch(_e3){}

  try{
    var ch=fbp("isNSFWChannel","getChannel");
    if(ch)wrapAlwaysFalse(ch,"isNSFWChannel");
  }catch(_e4){}

  /* Age verification status helpers */
  try{
    var av=fbp("getAgeVerificationStatus","ageVerificationStatus")||fbp("getAgeVerificationStatus");
    if(av&&typeof av.getAgeVerificationStatus==="function"&&!av.__nsfw_getAVS){
      var o=av.getAgeVerificationStatus.bind(av);
      av.getAgeVerificationStatus=function(){return VERIFIED_ADULT;};
      av.__nsfw_getAVS=true;
      unpatches.push(function(){try{av.getAgeVerificationStatus=o;delete av.__nsfw_getAVS;}catch(_e){}});
      patchedCount++;
    }
  }catch(_e5){}

  try{
    var ag=fbp("getAgeGroup","ageGroup")||fbp("getAgeGroup");
    if(ag&&typeof ag.getAgeGroup==="function"&&!ag.__nsfw_getAG){
      var o2=ag.getAgeGroup.bind(ag);
      ag.getAgeGroup=function(){return "adult";};
      ag.__nsfw_getAG=true;
      unpatches.push(function(){try{ag.getAgeGroup=o2;delete ag.__nsfw_getAG;}catch(_e){}});
      patchedCount++;
    }
  }catch(_e6){}
}

function patchInvitePath(){
  resolve();
  /* soft: ensure user forced before acceptInvite runs */
  try{
    var inv=M.InviteActions||fbp("acceptInvite")||fbp("acceptInviteAndTransitionToInviteChannel");
    if(!inv)return;
    ["acceptInvite","acceptInviteAndTransitionToInviteChannel","resolveInvite"].forEach(function(fn){
      if(typeof inv[fn]!=="function"||inv["__nsfw_"+fn])return;
      try{
        var orig=inv[fn].bind(inv);
        inv[fn]=function(){
          applyUser();
          patchKnownGates();
          return orig.apply(inv,arguments);
        };
        inv["__nsfw_"+fn]=true;
        unpatches.push(function(){try{inv[fn]=orig;delete inv["__nsfw_"+fn];}catch(_e){}});
        patchedCount++;
        log("invite wrap",fn);
      }catch(_e){}
    });
  }catch(e){log("patchInvite",String(e));}
}

function scanMetroAggressive(){
  if(!storage.aggressive)return;
  try{
    if(!metro.findByProps)return;
    /* light keyword scan via known prop combos only — avoid full module dump */
    var combos=[
      ["nsfwAllowed","getCurrentUser"],
      ["ageVerificationStatus","nsfwAllowed"],
      ["canAccessNSFW","getCurrentUser"],
      ["acceptInvite","resolveInvite"],
      ["isNSFW","nsfw"],
      ["ageGroup","getAgeGroup"],
      ["AGE_VERIFICATION","nsfwAllowed"]
    ];
    for(var i=0;i<combos.length;i++){
      try{
        var m=metro.findByProps.apply(metro,combos[i]);
        if(!m)continue;
        if(typeof m.canAccessNSFW==="function")wrapAlwaysTrue(m,"canAccessNSFW");
        if(typeof m.isAdult==="function")wrapAlwaysTrue(m,"isAdult");
        if(typeof m.isAgeVerified==="function")wrapAlwaysTrue(m,"isAgeVerified");
        if(typeof m.isNSFWChannel==="function")wrapAlwaysFalse(m,"isNSFWChannel");
        if(typeof m.getAgeVerificationStatus==="function"&&!m.__nsfw_getAVS){
          var o=m.getAgeVerificationStatus.bind(m);
          m.getAgeVerificationStatus=function(){return VERIFIED_ADULT;};
          m.__nsfw_getAVS=true;
          unpatches.push(function(){try{m.getAgeVerificationStatus=o;}catch(_e){}});
          patchedCount++;
        }
      }catch(_e){}
    }
  }catch(e){log("scan",String(e));}
}

function fullPass(reason){
  patchUserStore();
  applyUser();
  patchKnownGates();
  patchInvitePath();
  scanMetroAggressive();
  log("fullPass",reason||"","patches="+patchedCount);
}

function onLoad(){
  try{
    ensure();
    fullPass("load");
    timer=setInterval(function(){try{applyUser();}catch(_e){}},6000);
    setTimeout(function(){fullPass("t1");},1200);
    setTimeout(function(){fullPass("t2");},3500);
    setTimeout(function(){fullPass("t3");},8000);
    resolve();
    if(M.Dispatcher&&typeof M.Dispatcher.subscribe==="function"){
      try{
        var u=M.Dispatcher.subscribe("CONNECTION_OPEN",function(){setTimeout(function(){fullPass("conn");},800);});
        if(typeof u==="function")unsubs.push(u);
      }catch(_e){}
      try{
        var u2=M.Dispatcher.subscribe("USER_UPDATE",function(){applyUser();});
        if(typeof u2==="function")unsubs.push(u2);
      }catch(_e2){}
      try{
        var u3=M.Dispatcher.subscribe("CURRENT_USER_UPDATE",function(){applyUser();});
        if(typeof u3==="function")unsubs.push(u3);
      }catch(_e3){}
      try{
        var u4=M.Dispatcher.subscribe("INVITE_MODAL_OPEN",function(){fullPass("invite");});
        if(typeof u4==="function")unsubs.push(u4);
      }catch(_e4){}
    }
    toast("NSFWGateBypass 2.0 · patches "+patchedCount);
  }catch(e){log("onLoad",String(e));}
}
function onUnload(){
  try{if(timer)clearInterval(timer);}catch(_e){}
  for(var i=0;i<unpatches.length;i++){try{unpatches[i]();}catch(_e2){}}
  unpatches.length=0;
  for(var j=0;j<unsubs.length;j++){try{unsubs[j]();}catch(_e3){}}
  unsubs.length=0;
}

function Settings(){
  try{
    resolve();ensure();
    try{if(vendetta.storage&&vendetta.storage.useProxy)vendetta.storage.useProxy(storage);}catch(_e){}
    var React=M.React,RN=M.RN,Forms=M.Forms;
    if(!React||!React.createElement)return null;
    var u=null;try{u=M.UserStore&&M.UserStore.getCurrentUser&&M.UserStore.getCurrentUser();}catch(_e2){}
    var st="nsfw="+!!(u&&u.nsfwAllowed)+" · ageStatus="+(u&&u.ageVerificationStatus!=null?u.ageVerificationStatus:"?")+" · patches="+patchedCount;
    if(Forms&&Forms.FormRow){
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"NSFWGateBypass 2.0",subLabel:st}));
      kids.push(React.createElement(Forms.FormRow,{label:"Re-apply full pass",subLabel:"user + gates + invite wraps",onPress:function(){fullPass("manual");toast("patches "+patchedCount);}}));
      kids.push(React.createElement(Forms.FormRow,{
        label:storage.aggressive?"Aggressive scan ON":"Aggressive scan OFF",
        onPress:function(){storage.aggressive=!storage.aggressive;toast("agg="+!!storage.aggressive);if(storage.aggressive)fullPass("agg");}
      }));
      kids.push(React.createElement(Forms.FormRow,{label:"Note",subLabel:"If Discord Account Status is Teen, server may still reject join server-side. Confirm Adult in User Settings → Account Status when possible."}));
      var body=Forms.FormSection?React.createElement(Forms.FormSection,{title:"NSFWGateBypass"},kids):React.createElement(React.Fragment,null,kids);
      if(RN&&RN.ScrollView)return React.createElement(RN.ScrollView,{style:{flex:1},contentContainerStyle:{paddingBottom:48},keyboardShouldPersistTaps:"handled"},body);
      return body;
    }
  }catch(e){log("Settings",String(e));}
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
