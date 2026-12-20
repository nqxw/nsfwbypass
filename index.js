(()=>{
/**
 * NSFWGateBypass 3.1.0 by sy — Endcord only.
 * Real methods only:
 *   Vencord: nsfwAllowed=true, ageVerificationStatus=3 (VERIFIED_ADULT) at user construction
 *   CograAgeBypass / TrustMeBro: getCurrentUser().ageVerificationStatus = 3
 *   BypassNSFW (BD): getCurrentUser().nsfwAllowed = true (interval)
 * Continuous force + getCurrentUser wrap. Client channel/UI gates.
 * Age-restricted SERVER JOIN is decided by Discord API from account age group — client cannot override a 403/age-group reject.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var VERIFIED_ADULT=3;
var unpatches=[],unsubs=[],timer=null,fastTimer=null,patchedCount=0,guard=0,myId="";
var M={UserStore:null,React:null,RN:null,Forms:null,Dispatcher:null,ChannelStore:null,GuildStore:null};
var lastSnap={nsfw:null,age:null};

function resolve(){
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e){}
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e2){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e3){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow")||fbp("FormRow");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("dispatch","subscribe")||fbp("subscribe","dispatch");}catch(_e5){}
  try{M.ChannelStore=fbs("ChannelStore")||fbp("getChannel","getMutableGuildChannelsForGuild");}catch(_e6){}
  try{M.GuildStore=fbs("GuildStore")||fbp("getGuild","getGuilds");}catch(_e7){}
  try{
    if(!myId&&M.UserStore&&M.UserStore.getCurrentUser){
      var u=M.UserStore.getCurrentUser();if(u&&u.id)myId=String(u.id);
    }
  }catch(_e8){}
}

function setField(obj,key,val){
  if(!obj)return;
  try{
    if(obj[key]===val)return;
    obj[key]=val;
  }catch(_e){
    try{
      Object.defineProperty(obj,key,{configurable:true,enumerable:true,writable:true,value:val});
    }catch(_e2){}
  }
}

function forceUser(u){
  if(!u||typeof u!=="object")return;
  if(guard>0)return;
  guard++;
  try{
    setField(u,"ageVerificationStatus",VERIFIED_ADULT);
    setField(u,"age_verification_status",VERIFIED_ADULT);
    setField(u,"nsfwAllowed",true);
    setField(u,"nsfw_allowed",true);
    try{if("ageGroup" in u)setField(u,"ageGroup","adult");}catch(_e){}
    try{if("age_group" in u)setField(u,"age_group","adult");}catch(_e2){}
    lastSnap.nsfw=!!u.nsfwAllowed;
    lastSnap.age=u.ageVerificationStatus;
  }catch(e){log("force",String(e));}
  finally{guard--;}
}

function applyUser(){
  try{
    resolve();
    if(!M.UserStore)return;
    if(typeof M.UserStore.getCurrentUser==="function"){
      forceUser(M.UserStore.getCurrentUser());
    }
    if(myId&&typeof M.UserStore.getUser==="function"){
      try{forceUser(M.UserStore.getUser(myId));}catch(_e){}
    }
  }catch(e){log("apply",String(e));}
}

function patchGetCurrentUser(){
  resolve();
  if(!M.UserStore||typeof M.UserStore.getCurrentUser!=="function")return false;
  if(M.UserStore.__nsfwBypass31)return true;
  try{
    var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
    M.UserStore.getCurrentUser=function(){
      var u=orig.apply(this,arguments);
      forceUser(u);
      return u;
    };
    M.UserStore.__nsfwBypass31=true;
    unpatches.push(function(){
      try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass31;}catch(_e){}
    });
    patchedCount++;
    /* also wrap getUser for self */
    if(typeof M.UserStore.getUser==="function"&&!M.UserStore.__nsfwGetUser31){
      var og=M.UserStore.getUser.bind(M.UserStore);
      M.UserStore.getUser=function(id){
        var u=og.apply(this,arguments);
        try{if(u&&myId&&String(u.id)===myId)forceUser(u);}catch(_e){}
        return u;
      };
      M.UserStore.__nsfwGetUser31=true;
      unpatches.push(function(){try{M.UserStore.getUser=og;delete M.UserStore.__nsfwGetUser31;}catch(_e){}});
      patchedCount++;
    }
    return true;
  }catch(e){log("patchGCU",String(e));return false;}
}

function wrapRet(mod,name,ret){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw31_"+name])return;
  try{
    var o=mod[name].bind(mod);
    mod[name]=function(){return ret;};
    mod["__nsfw31_"+name]=true;
    unpatches.push(function(){try{mod[name]=o;delete mod["__nsfw31_"+name];}catch(_e){}});
    patchedCount++;
  }catch(_e){}
}

function patchHelpers(){
  var yes=[
    "canAccessNSFW","isNSFWAllowed","isNsfwAllowed","canViewNSFW","isAdult","isVerifiedAdult",
    "isAgeVerified","hasVerifiedAge","canJoinAgeRestricted","canJoinAgeRestrictedGuild","canJoinNSFW",
    "isEligibleForNSFW","eligibleForNSFW","canAccessAgeRestrictedContent","isAgeVerifiedAdult",
    "canAccessAgeRestrictedServers","canAccessAgeGatedSpaces","canAccessAgeRestrictedSettings",
    "canEnableNSFW","canToggleNSFW","isAllowedToViewNSFW"
  ];
  for(var i=0;i<yes.length;i++){
    try{var m=fbp(yes[i]);if(m)wrapRet(m,yes[i],true);}catch(_e){}
  }
  var no=["isNSFWChannelBlocked","requiresAgeVerification","isTeen","isUnderage","isAgeGated",
    "needsAgeVerification","shouldShowAgeGate","shouldBlockNSFW","isAgeRestrictedBlocked"];
  for(var j=0;j<no.length;j++){
    try{var m2=fbp(no[j]);if(m2)wrapRet(m2,no[j],false);}catch(_e2){}
  }
  try{
    var av=fbp("getAgeVerificationStatus");
    if(av&&typeof av.getAgeVerificationStatus==="function")wrapRet(av,"getAgeVerificationStatus",VERIFIED_ADULT);
  }catch(_e3){}
  try{
    var ag=fbp("getAgeGroup");
    if(ag&&typeof ag.getAgeGroup==="function")wrapRet(ag,"getAgeGroup","adult");
  }catch(_e4){}
}

function patchInviteClientGates(){
  try{
    var inv=fbp("acceptInvite","resolveInvite")||fbp("acceptInvite");
    if(!inv||inv.__nsfw31)return;
    ["acceptInvite","resolveInvite","acceptInviteAndTransitionToInviteChannel"].forEach(function(fn){
      if(typeof inv[fn]!=="function"||inv["__nsfw31_"+fn])return;
      try{
        var o=inv[fn].bind(inv);
        inv[fn]=function(){
          try{applyUser();}catch(_e){}
          return o.apply(this,arguments);
        };
        inv["__nsfw31_"+fn]=true;
        unpatches.push(function(){try{inv[fn]=o;delete inv["__nsfw31_"+fn];}catch(_e){}});
        patchedCount++;
      }catch(_e2){}
    });
    inv.__nsfw31=true;
  }catch(e){log("invite",String(e));}
}

function fullPass(reason){
  try{
    patchGetCurrentUser();
    applyUser();
    patchHelpers();
    patchInviteClientGates();
    log("fullPass",reason||"","p="+patchedCount,"nsfw="+lastSnap.nsfw,"age="+lastSnap.age);
  }catch(e){log("fullPass",String(e));}
}

function onLoad(){
  try{
    resolve();
    fullPass("load");
    /* BypassNSFW-style interval — keep nsfwAllowed true */
    timer=setInterval(function(){try{applyUser();}catch(_e){}},5000);
    fastTimer=setInterval(function(){try{applyUser();}catch(_e){}},1500);
    setTimeout(function(){fullPass("t1");},1000);
    setTimeout(function(){fullPass("t2");},3500);
    setTimeout(function(){fullPass("t3");},8000);
    if(M.Dispatcher&&typeof M.Dispatcher.subscribe==="function"){
      try{
        var onConn=function(){setTimeout(function(){fullPass("conn");},600);};
        var u=M.Dispatcher.subscribe("CONNECTION_OPEN",onConn);
        if(typeof u==="function")unsubs.push(u);
        else unsubs.push(function(){try{M.Dispatcher.unsubscribe("CONNECTION_OPEN",onConn);}catch(_e){}});
      }catch(_e2){}
      try{
        var onUser=function(){setTimeout(function(){try{applyUser();}catch(_e){}},30);};
        var u2=M.Dispatcher.subscribe("CURRENT_USER_UPDATE",onUser);
        if(typeof u2==="function")unsubs.push(u2);
        else unsubs.push(function(){try{M.Dispatcher.unsubscribe("CURRENT_USER_UPDATE",onUser);}catch(_e){}});
      }catch(_e3){}
      try{
        var onRes=function(){setTimeout(function(){fullPass("resume");},400);};
        var u3=M.Dispatcher.subscribe("CONNECTION_RESUMED",onRes);
        if(typeof u3==="function")unsubs.push(u3);
      }catch(_e4){}
    }
    toast("NSFWGateBypass 3.1 · age=3 nsfw=true");
  }catch(e){log("onLoad",String(e));}
}

function onUnload(){
  try{if(timer)clearInterval(timer);}catch(_e){}
  try{if(fastTimer)clearInterval(fastTimer);}catch(_e2){}
  timer=null;fastTimer=null;
  for(var i=0;i<unpatches.length;i++){try{unpatches[i]();}catch(_e3){}}
  unpatches.length=0;
  for(var j=0;j<unsubs.length;j++){try{unsubs[j]();}catch(_e4){}}
  unsubs.length=0;
}

function Settings(){
  try{
    resolve();applyUser();
    try{if(vendetta.storage&&vendetta.storage.useProxy)vendetta.storage.useProxy(storage);}catch(_e){}
    var React=M.React,RN=M.RN,Forms=M.Forms;
    if(!React||!React.createElement)return null;
    var u=null;
    try{u=M.UserStore&&M.UserStore.getCurrentUser&&M.UserStore.getCurrentUser();}catch(_e2){}
    var st="nsfw="+String(u?!!u.nsfwAllowed:"?")+" · age="+String(u&&u.ageVerificationStatus!=null?u.ageVerificationStatus:"?")+" · p="+patchedCount;

    if(Forms&&Forms.FormRow){
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"NSFWGateBypass 3.1.0",subLabel:st}));
      kids.push(React.createElement(Forms.FormRow,{label:"Re-apply now",subLabel:"force ageVerificationStatus=3 + nsfwAllowed=true",onPress:function(){
        fullPass("manual");
        try{
          var uu=M.UserStore.getCurrentUser();
          toast("nsfw="+!!(uu&&uu.nsfwAllowed)+" age="+(uu&&uu.ageVerificationStatus));
        }catch(_e){toast("done");}
      }}));
      kids.push(React.createElement(Forms.FormRow,{
        label:"Client gates (this plugin)",
        subLabel:"NSFW channel view + local age UI. Same fields as Vencord/Cogra/TrustMeBro."
      }));
      kids.push(React.createElement(Forms.FormRow,{
        label:"Server join",
        subLabel:"If invite still fails with age-group error, Discord API rejected the account age group. Confirm Adult under Settings → Account Status. No client plugin overrides that API check."
      }));
      if(Forms.FormSection)return React.createElement(Forms.FormSection,{title:"NSFWGateBypass"},kids);
      return React.createElement(React.Fragment,null,kids);
    }
    if(RN&&RN.Text){
      return React.createElement(RN.View,{style:{padding:16}},
        React.createElement(RN.Text,{style:{color:"#fff"}},"NSFWGateBypass 3.1"),
        React.createElement(RN.Text,{style:{color:"#888",marginTop:8}},st)
      );
    }
  }catch(e){log("Settings",String(e));}
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
