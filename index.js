(()=>{
/**
 * NSFWGateBypass 2.2.0 by sy — Endcord only. Stack-safe.
 * Max client-side age/NSFW gates. Server age-group is authoritative for joins.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var unpatches=[],timer=null,unsubs=[],patchedCount=0,applying=false,guard=0;
var M={UserStore:null,React:null,RN:null,Forms:null,Dispatcher:null,InviteActions:null};
var VERIFIED_ADULT=3;

function ensure(){try{if(typeof storage.aggressive!=="boolean")storage.aggressive=true;}catch(_e){}}
function resolve(){
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e){}
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e2){}
  try{M.RN=(ui.components&&ui.components.General)||fbp("View","Text","ScrollView");}catch(_e3){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormRow");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("subscribe","dispatch");}catch(_e5){}
  try{M.InviteActions=fbp("acceptInvite","resolveInvite")||fbp("acceptInvite");}catch(_e6){}
}
function setIfDiff(obj,key,val){try{if(obj[key]!==val)obj[key]=val;}catch(_e){}}
function forceUser(u){
  if(!u||typeof u!=="object"||guard>0)return;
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
  if(M.UserStore.__nsfwBypass22)return true;
  try{
    var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
    M.UserStore.getCurrentUser=function(){
      var u=orig.apply(this,arguments);
      if(!applying&&guard===0){try{forceUser(u);}catch(_e){}}
      return u;
    };
    M.UserStore.__nsfwBypass22=true;
    unpatches.push(function(){try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass22;}catch(_e){}});
    patchedCount++;
    return true;
  }catch(e){return false;}
}
function wrapTrue(mod,name){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw_"+name])return;
  try{
    var o=mod[name].bind(mod);
    mod[name]=function(){return true;};
    mod["__nsfw_"+name]=true;
    unpatches.push(function(){try{mod[name]=o;delete mod["__nsfw_"+name];}catch(_e){}});
    patchedCount++;
  }catch(_e){}
}
function wrapFalse(mod,name){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw_"+name])return;
  try{
    var o=mod[name].bind(mod);
    mod[name]=function(){return false;};
    mod["__nsfw_"+name]=true;
    unpatches.push(function(){try{mod[name]=o;delete mod["__nsfw_"+name];}catch(_e){}});
    patchedCount++;
  }catch(_e){}
}
function patchGates(){
  var yes=["canAccessNSFW","isNSFWAllowed","isNsfwAllowed","canViewNSFW","isAdult","isVerifiedAdult","isAgeVerified","hasVerifiedAge","canJoinAgeRestricted","canJoinAgeRestrictedGuild","canJoinNSFW","isEligibleForNSFW","eligibleForNSFW","canAccessAgeRestrictedContent","isAgeVerifiedAdult"];
  for(var i=0;i<yes.length;i++){try{var m=fbp(yes[i]);if(m)wrapTrue(m,yes[i]);}catch(_e){}}
  var no=["isNSFWChannelBlocked","isAgeRestricted","requiresAgeVerification","isTeen","isUnderage","isAgeGated","isCommunicationDisabled"];
  for(var j=0;j<no.length;j++){try{var m2=fbp(no[j]);if(m2)wrapFalse(m2,no[j]);}catch(_e2){}}
  try{var ch=fbp("isNSFWChannel","getChannel");if(ch)wrapFalse(ch,"isNSFWChannel");}catch(_e3){}
  try{
    var av=fbp("getAgeVerificationStatus");
    if(av&&typeof av.getAgeVerificationStatus==="function"&&!av.__nsfw_av){
      var o=av.getAgeVerificationStatus.bind(av);
      av.getAgeVerificationStatus=function(){return VERIFIED_ADULT;};
      av.__nsfw_av=true;
      unpatches.push(function(){try{av.getAgeVerificationStatus=o;}catch(_e){}});
      patchedCount++;
    }
  }catch(_e4){}
  try{
    var ag=fbp("getAgeGroup");
    if(ag&&typeof ag.getAgeGroup==="function"&&!ag.__nsfw_ag){
      var o2=ag.getAgeGroup.bind(ag);
      ag.getAgeGroup=function(){return "adult";};
      ag.__nsfw_ag=true;
      unpatches.push(function(){try{ag.getAgeGroup=o2;}catch(_e){}});
      patchedCount++;
    }
  }catch(_e5){}
  /* Experiment / gate stores that expose age flags */
  try{
    var exp=fbp("hasAgeGate","ageGate")||fbp("shouldShowAgeGate");
    if(exp){
      wrapFalse(exp,"hasAgeGate");
      wrapFalse(exp,"shouldShowAgeGate");
      wrapFalse(exp,"ageGate");
    }
  }catch(_e6){}
}
function patchInvite(){
  resolve();
  try{
    var inv=M.InviteActions||fbp("acceptInvite");
    if(!inv)return;
    ["acceptInvite","acceptInviteAndTransitionToInviteChannel","resolveInvite"].forEach(function(fn){
      if(typeof inv[fn]!=="function"||inv["__nsfw_"+fn])return;
      try{
        var orig=inv[fn].bind(inv);
        inv[fn]=function(){
          try{applyUser();patchGates();}catch(_e){}
          var ret=orig.apply(inv,arguments);
          /* if promise, soft-touch */
          try{if(ret&&typeof ret.then==="function")ret.then(function(){applyUser();});}catch(_e2){}
          return ret;
        };
        inv["__nsfw_"+fn]=true;
        unpatches.push(function(){try{inv[fn]=orig;delete inv["__nsfw_"+fn];}catch(_e){}});
        patchedCount++;
      }catch(_e){}
    });
  }catch(e){log("invite",String(e));}
}
function fullPass(reason){
  if(applying)return;
  patchUserStore();applyUser();patchGates();patchInvite();
  log("fullPass",reason||"","p="+patchedCount);
}
function onLoad(){
  try{
    ensure();fullPass("load");
    timer=setInterval(function(){if(!applying)applyUser();},20000);
    setTimeout(function(){fullPass("t1");},1500);
    setTimeout(function(){fullPass("t2");},5000);
    resolve();
    if(M.Dispatcher&&typeof M.Dispatcher.subscribe==="function"){
      try{var u=M.Dispatcher.subscribe("CONNECTION_OPEN",function(){setTimeout(function(){fullPass("conn");},1000);});if(typeof u==="function")unsubs.push(u);}catch(_e){}
    }
    toast("NSFWGateBypass 2.2");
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
    var st="nsfw="+!!(u&&u.nsfwAllowed)+" · age="+(u&&u.ageVerificationStatus!=null?u.ageVerificationStatus:"?")+" · p="+patchedCount;
    if(Forms&&Forms.FormRow){
      var kids=[
        React.createElement(Forms.FormRow,{label:"NSFWGateBypass 2.2",subLabel:st}),
        React.createElement(Forms.FormRow,{label:"Re-apply",onPress:function(){fullPass("manual");toast("p="+patchedCount);}}),
        React.createElement(Forms.FormRow,{label:"Hard limit",subLabel:"Server age-group is authoritative. Confirm Adult in User Settings → Account Status if join still fails."})
      ];
      var body=Forms.FormSection?React.createElement(Forms.FormSection,{title:"NSFWGateBypass"},kids):React.createElement(React.Fragment,null,kids);
      if(RN&&RN.ScrollView)return React.createElement(RN.ScrollView,{style:{flex:1},contentContainerStyle:{paddingBottom:64,flexGrow:1},keyboardShouldPersistTaps:"handled"},body);
      return body;
    }
  }catch(e){log("Settings",String(e));}
  return null;
}
return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
