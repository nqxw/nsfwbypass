(()=>{
/**
 * NSFWGateBypass 2.1.0 by sy — Endcord only.
 * Fix: RangeError Maximum call stack — never mutate user inside USER_UPDATE /
 * getCurrentUser paths without a re-entrancy guard. No defineProperty getters
 * that can re-enter Flux. Soft property writes only when value differs.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var unpatches=[],timer=null,unsubs=[],patchedCount=0,applying=false,guard=0;
var M={UserStore:null,React:null,RN:null,Forms:null,Dispatcher:null,InviteActions:null};
var VERIFIED_ADULT=3;

function ensure(){
  try{if(typeof storage.aggressive!=="boolean")storage.aggressive=true;}catch(_e){}
}

function resolve(){
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e){}
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e2){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e3){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow")||fbp("FormRow");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("subscribe","dispatch");}catch(_e5){}
  try{M.InviteActions=fbp("acceptInvite","resolveInvite")||fbp("acceptInvite");}catch(_e6){}
}

function setIfDiff(obj,key,val){
  try{
    if(obj[key]!==val)obj[key]=val;
  }catch(_e){}
}

function forceUser(u){
  if(!u||typeof u!=="object")return;
  if(guard>0)return;
  guard++;
  try{
    setIfDiff(u,"nsfwAllowed",true);
    setIfDiff(u,"nsfw_allowed",true);
    setIfDiff(u,"ageVerificationStatus",VERIFIED_ADULT);
    setIfDiff(u,"age_verification_status",VERIFIED_ADULT);
    setIfDiff(u,"ageGroup","adult");
    setIfDiff(u,"age_group","adult");
  }catch(_e){}
  finally{guard--;}
}

function applyUser(){
  if(applying)return;
  applying=true;
  try{
    resolve();
    if(M.UserStore&&typeof M.UserStore.getCurrentUser==="function"){
      try{forceUser(M.UserStore.getCurrentUser());}catch(_e){}
    }
  }catch(e){log("applyUser",String(e));}
  finally{applying=false;}
}

function patchUserStore(){
  resolve();
  if(!M.UserStore||typeof M.UserStore.getCurrentUser!=="function")return false;
  if(M.UserStore.__nsfwBypass21)return true;
  try{
    var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
    M.UserStore.getCurrentUser=function(){
      var u=orig.apply(this,arguments);
      /* only soft-force when not already mid-apply; never dispatch */
      if(!applying&&guard===0){
        try{forceUser(u);}catch(_e){}
      }
      return u;
    };
    M.UserStore.__nsfwBypass21=true;
    unpatches.push(function(){
      try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass21;}catch(_e){}
    });
    patchedCount++;
    log("UserStore patched (safe)");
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
    return true;
  }catch(e){return false;}
}

function patchKnownGates(){
  try{
    var yes=["canAccessNSFW","isNSFWAllowed","isNsfwAllowed","canViewNSFW","canViewNsfw","isAdult","isVerifiedAdult","isAgeVerified","hasVerifiedAge","canJoinAgeRestricted","canJoinAgeRestrictedGuild","canJoinNSFW","canJoinNsfw","isEligibleForNSFW","eligibleForNSFW"];
    for(var i=0;i<yes.length;i++){
      try{var mod=fbp(yes[i]);if(mod)wrapAlwaysTrue(mod,yes[i]);}catch(_e){}
    }
  }catch(_e){}
  try{
    var no=["isNSFWChannelBlocked","isAgeRestricted","requiresAgeVerification","isTeen","isUnderage","isAgeGated"];
    for(var j=0;j<no.length;j++){
      try{var mod2=fbp(no[j]);if(mod2)wrapAlwaysFalse(mod2,no[j]);}catch(_e2){}
    }
  }catch(_e3){}
  try{
    var ch=fbp("isNSFWChannel","getChannel");
    if(ch)wrapAlwaysFalse(ch,"isNSFWChannel");
  }catch(_e4){}
  try{
    var av=fbp("getAgeVerificationStatus");
    if(av&&typeof av.getAgeVerificationStatus==="function"&&!av.__nsfw_getAVS){
      var o=av.getAgeVerificationStatus.bind(av);
      av.getAgeVerificationStatus=function(){return VERIFIED_ADULT;};
      av.__nsfw_getAVS=true;
      unpatches.push(function(){try{av.getAgeVerificationStatus=o;delete av.__nsfw_getAVS;}catch(_e){}});
      patchedCount++;
    }
  }catch(_e5){}
  try{
    var ag=fbp("getAgeGroup");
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
  try{
    var inv=M.InviteActions||fbp("acceptInvite")||fbp("acceptInviteAndTransitionToInviteChannel");
    if(!inv)return;
    ["acceptInvite","acceptInviteAndTransitionToInviteChannel","resolveInvite"].forEach(function(fn){
      if(typeof inv[fn]!=="function"||inv["__nsfw_"+fn])return;
      try{
        var orig=inv[fn].bind(inv);
        inv[fn]=function(){
          try{applyUser();}catch(_e){}
          return orig.apply(inv,arguments);
        };
        inv["__nsfw_"+fn]=true;
        unpatches.push(function(){try{inv[fn]=orig;delete inv["__nsfw_"+fn];}catch(_e){}});
        patchedCount++;
      }catch(_e){}
    });
  }catch(e){log("patchInvite",String(e));}
}

function scanMetroAggressive(){
  if(!storage.aggressive)return;
  try{
    if(!metro.findByProps)return;
    var combos=[
      ["canAccessNSFW","getCurrentUser"],
      ["acceptInvite","resolveInvite"],
      ["getAgeGroup"],
      ["getAgeVerificationStatus"]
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
        if(typeof m.getAgeGroup==="function"&&!m.__nsfw_getAG){
          var o2=m.getAgeGroup.bind(m);
          m.getAgeGroup=function(){return "adult";};
          m.__nsfw_getAG=true;
          unpatches.push(function(){try{m.getAgeGroup=o2;}catch(_e){}});
          patchedCount++;
        }
      }catch(_e){}
    }
  }catch(e){log("scan",String(e));}
}

function fullPass(reason){
  if(applying)return;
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
    /* periodic soft apply — no USER_UPDATE subscription (that caused the stack overflow) */
    timer=setInterval(function(){
      try{if(!applying)applyUser();}catch(_e){}
    },15000);
    setTimeout(function(){fullPass("t1");},1500);
    setTimeout(function(){fullPass("t2");},5000);
    resolve();
    if(M.Dispatcher&&typeof M.Dispatcher.subscribe==="function"){
      try{
        var u=M.Dispatcher.subscribe("CONNECTION_OPEN",function(){
          setTimeout(function(){try{fullPass("conn");}catch(_e){}},1000);
        });
        if(typeof u==="function")unsubs.push(u);
      }catch(_e){}
      /* intentionally NO USER_UPDATE / CURRENT_USER_UPDATE listeners —
         mutating user there re-entered getCurrentUser forever via Flux */
    }
    toast("NSFWGateBypass 2.1");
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
    var u=null;
    try{u=M.UserStore&&M.UserStore.getCurrentUser&&M.UserStore.getCurrentUser();}catch(_e2){}
    var st="nsfw="+!!(u&&u.nsfwAllowed)+" · age="+(u&&u.ageVerificationStatus!=null?u.ageVerificationStatus:"?")+" · p="+patchedCount;
    if(Forms&&Forms.FormRow){
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"NSFWGateBypass 2.1",subLabel:st}));
      kids.push(React.createElement(Forms.FormRow,{label:"Re-apply",onPress:function(){fullPass("manual");toast("ok · "+patchedCount);}}));
      kids.push(React.createElement(Forms.FormRow,{
        label:storage.aggressive?"Aggressive ON":"Aggressive OFF",
        onPress:function(){storage.aggressive=!storage.aggressive;toast("agg="+!!storage.aggressive);}
      }));
      kids.push(React.createElement(Forms.FormRow,{label:"Stack-safe",subLabel:"no USER_UPDATE mutate loop"}));
      var body=Forms.FormSection?React.createElement(Forms.FormSection,{title:"NSFWGateBypass"},kids):React.createElement(React.Fragment,null,kids);
      if(RN&&RN.ScrollView)return React.createElement(RN.ScrollView,{style:{flex:1},contentContainerStyle:{paddingBottom:48},keyboardShouldPersistTaps:"handled"},body);
      return body;
    }
  }catch(e){log("Settings",String(e));}
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
