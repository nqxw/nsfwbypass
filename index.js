(()=>{
/**
 * NSFWGateBypass 3.2.0 by sy — Endcord only.
 * Real client methods only (Vencord / Cogra / TrustMeBro / BypassNSFW):
 *   ageVerificationStatus = 3, nsfwAllowed = true continuous
 * Channel mark: Discord support says Age-Restricted Channel setup is desktop/browser only.
 * Mobile toggle can show ON and still fail the PATCH. Plugin adds Force channel NSFW via REST.
 * Server join: still API age-group — client cannot override.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var VERIFIED_ADULT=3;
var unpatches=[],unsubs=[],timer=null,fastTimer=null,patchedCount=0,guard=0,myId="";
var M={UserStore:null,React:null,RN:null,Forms:null,Dispatcher:null,ChannelStore:null,SelectedChannelStore:null,RestAPI:null,HTTP:null};
var lastSnap={nsfw:null,age:null};

function resolve(){
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e){}
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e2){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e3){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow")||fbp("FormRow");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("dispatch","subscribe")||fbp("subscribe","dispatch");}catch(_e5){}
  try{M.ChannelStore=fbs("ChannelStore")||fbp("getChannel","getMutableGuildChannelsForGuild");}catch(_e6){}
  try{M.SelectedChannelStore=fbs("SelectedChannelStore")||fbp("getChannelId","getLastSelectedChannelId");}catch(_e7){}
  try{M.RestAPI=fbp("get","put","patch","post")||fbp("getAPIBaseURL");}catch(_e8){}
  try{M.HTTP=fbp("get","post","patch","put","del");}catch(_e9){}
  try{
    if(!myId&&M.UserStore&&M.UserStore.getCurrentUser){
      var u=M.UserStore.getCurrentUser();if(u&&u.id)myId=String(u.id);
    }
  }catch(_e10){}
}

function setField(obj,key,val){
  if(!obj)return;
  try{if(obj[key]===val)return;obj[key]=val;}catch(_e){
    try{Object.defineProperty(obj,key,{configurable:true,enumerable:true,writable:true,value:val});}catch(_e2){}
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
    if(typeof M.UserStore.getCurrentUser==="function")forceUser(M.UserStore.getCurrentUser());
    if(myId&&typeof M.UserStore.getUser==="function"){try{forceUser(M.UserStore.getUser(myId));}catch(_e){}}
  }catch(e){log("apply",String(e));}
}

function forceChannelLocal(ch){
  if(!ch||typeof ch!=="object")return;
  try{
    setField(ch,"nsfw",true);
    setField(ch,"nsfw_",true);
  }catch(_e){}
}

function getSelectedChannelId(){
  try{
    if(M.SelectedChannelStore){
      if(typeof M.SelectedChannelStore.getChannelId==="function"){
        var id=M.SelectedChannelStore.getChannelId();
        if(id)return String(id);
      }
      if(typeof M.SelectedChannelStore.getLastSelectedChannelId==="function"){
        var id2=M.SelectedChannelStore.getLastSelectedChannelId();
        if(id2)return String(id2);
      }
    }
  }catch(_e){}
  return null;
}

function patchChannel(channelId){
  return new Promise(function(resolveP){
    try{
      applyUser();
      var body={nsfw:true};
      var path="/channels/"+channelId;
      function ok(r){
        try{
          if(M.ChannelStore&&typeof M.ChannelStore.getChannel==="function"){
            forceChannelLocal(M.ChannelStore.getChannel(channelId));
          }
        }catch(_e){}
        resolveP({ok:true,raw:r});
      }
      function fail(e){resolveP({ok:false,err:String(e&&e.message||e)});}
      if(M.RestAPI&&typeof M.RestAPI.patch==="function"){
        try{
          var p=M.RestAPI.patch({url:path,body:body});
          if(p&&typeof p.then==="function")p.then(ok).catch(fail);
          else ok(p);
          return;
        }catch(e1){log("rest patch",String(e1));}
      }
      if(M.HTTP&&typeof M.HTTP.patch==="function"){
        try{
          var p2=M.HTTP.patch({url:path,body:body});
          if(p2&&typeof p2.then==="function")p2.then(ok).catch(fail);
          else ok(p2);
          return;
        }catch(e2){log("http patch",String(e2));}
      }
      /* last resort: find ChannelActionCreators */
      try{
        var act=fbp("updateChannel","saveChannel")||fbp("updateChannel");
        if(act&&typeof act.updateChannel==="function"){
          var p3=act.updateChannel(channelId,body);
          if(p3&&typeof p3.then==="function")p3.then(ok).catch(fail);
          else ok(p3);
          return;
        }
      }catch(e3){log("act",String(e3));}
      fail("no REST/HTTP/updateChannel");
    }catch(e){resolveP({ok:false,err:String(e)});}
  });
}

function patchGetCurrentUser(){
  resolve();
  if(!M.UserStore||typeof M.UserStore.getCurrentUser!=="function")return false;
  if(M.UserStore.__nsfwBypass32)return true;
  try{
    var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
    M.UserStore.getCurrentUser=function(){var u=orig.apply(this,arguments);forceUser(u);return u;};
    M.UserStore.__nsfwBypass32=true;
    unpatches.push(function(){try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass32;}catch(_e){}});
    patchedCount++;
    if(typeof M.UserStore.getUser==="function"&&!M.UserStore.__nsfwGetUser32){
      var og=M.UserStore.getUser.bind(M.UserStore);
      M.UserStore.getUser=function(id){
        var u=og.apply(this,arguments);
        try{if(u&&myId&&String(u.id)===myId)forceUser(u);}catch(_e){}
        return u;
      };
      M.UserStore.__nsfwGetUser32=true;
      unpatches.push(function(){try{M.UserStore.getUser=og;delete M.UserStore.__nsfwGetUser32;}catch(_e){}});
      patchedCount++;
    }
    return true;
  }catch(e){log("patchGCU",String(e));return false;}
}

function wrapRet(mod,name,ret){
  if(!mod||typeof mod[name]!=="function"||mod["__nsfw32_"+name])return;
  try{
    var o=mod[name].bind(mod);
    mod[name]=function(){return ret;};
    mod["__nsfw32_"+name]=true;
    unpatches.push(function(){try{mod[name]=o;delete mod["__nsfw32_"+name];}catch(_e){}});
    patchedCount++;
  }catch(_e){}
}

function patchHelpers(){
  var yes=["canAccessNSFW","isNSFWAllowed","isNsfwAllowed","canViewNSFW","isAdult","isVerifiedAdult",
    "isAgeVerified","hasVerifiedAge","canJoinAgeRestricted","canJoinAgeRestrictedGuild","canJoinNSFW",
    "isEligibleForNSFW","eligibleForNSFW","canAccessAgeRestrictedContent","isAgeVerifiedAdult",
    "canAccessAgeRestrictedServers","canAccessAgeGatedSpaces","canAccessAgeRestrictedSettings",
    "canEnableNSFW","canToggleNSFW","isAllowedToViewNSFW"];
  for(var i=0;i<yes.length;i++){try{var m=fbp(yes[i]);if(m)wrapRet(m,yes[i],true);}catch(_e){}}
  var no=["isNSFWChannelBlocked","requiresAgeVerification","isTeen","isUnderage","isAgeGated",
    "needsAgeVerification","shouldShowAgeGate","shouldBlockNSFW","isAgeRestrictedBlocked"];
  for(var j=0;j<no.length;j++){try{var m2=fbp(no[j]);if(m2)wrapRet(m2,no[j],false);}catch(_e2){}}
}

function fullPass(reason){
  try{
    patchGetCurrentUser();
    applyUser();
    patchHelpers();
    log("fullPass",reason||"","p="+patchedCount,"nsfw="+lastSnap.nsfw,"age="+lastSnap.age);
  }catch(e){log("fullPass",String(e));}
}

function onLoad(){
  try{
    resolve();
    fullPass("load");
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
      }catch(_e3){}
    }
    toast("NSFWGateBypass 3.2 · age=3 nsfw=true");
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
    var selId=getSelectedChannelId();

    if(Forms&&Forms.FormRow){
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"NSFWGateBypass 3.2.0",subLabel:st}));
      kids.push(React.createElement(Forms.FormRow,{label:"Re-apply user flags",subLabel:"ageVerificationStatus=3 + nsfwAllowed=true",onPress:function(){
        fullPass("manual");
        try{var uu=M.UserStore.getCurrentUser();toast("nsfw="+!!(uu&&uu.nsfwAllowed)+" age="+(uu&&uu.ageVerificationStatus));}catch(_e){toast("done");}
      }}));
      kids.push(React.createElement(Forms.FormRow,{
        label:"Force NSFW on selected channel",
        subLabel:selId?("PATCH /channels/"+selId+" {nsfw:true}"):"open a channel first, then press",
        onPress:function(){
          var id=getSelectedChannelId();
          if(!id){toast("no selected channel");return;}
          fullPass("pre-patch");
          patchChannel(id).then(function(r){
            if(r.ok)toast("nsfw PATCH ok · "+id);
            else toast("PATCH failed: "+(r.err||"?")+" — API may reject if age group not Adult");
          });
        }
      }));
      kids.push(React.createElement(Forms.FormRow,{
        label:"Mobile note",
        subLabel:"Discord docs: Age-Restricted Channel setup is desktop/browser only. Mobile toggle can show ON and still not persist. Use Force NSFW above, or set on desktop."
      }));
      kids.push(React.createElement(Forms.FormRow,{
        label:"Server join",
        subLabel:"API age-group check. Confirm Adult in Settings → Account Status if join still fails."
      }));
      if(Forms.FormSection)return React.createElement(Forms.FormSection,{title:"NSFWGateBypass"},kids);
      return React.createElement(React.Fragment,null,kids);
    }
    if(RN&&RN.Text){
      return React.createElement(RN.View,{style:{padding:16}},
        React.createElement(RN.Text,{style:{color:"#fff"}},"NSFWGateBypass 3.2"),
        React.createElement(RN.Text,{style:{color:"#888",marginTop:8}},st)
      );
    }
  }catch(e){log("Settings",String(e));}
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
