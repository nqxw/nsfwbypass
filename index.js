(()=>{
/**
 * NSFWGateBypass 2.0.0 by sy — Endcord only.
 * Improved from Apex-Plugins/nsfwbypass: ageVerificationStatus=3, nsfwAllowed=true,
 * gate/invite/channel patches, ChannelStore nsfw force-false option, ScrollView settings.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{},patcher=vendetta.patcher;
function log(){try{var a=["[NSFWBypass]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var M={React:null,RN:null,Forms:null,UserStore:null,NSFW:null,ChannelStore:null,GuildStore:null};
var unpatches=[],applied=0;

function ensure(){
  try{
    if(typeof storage.nsfwBypass!=="boolean")storage.nsfwBypass=true;
    if(typeof storage.ageBypass!=="boolean")storage.ageBypass=true;
    if(typeof storage.forceChannelSafe!=="boolean")storage.forceChannelSafe=false;
    if(typeof storage.showWarning!=="boolean")storage.showWarning=false;
  }catch(_e){}
}
function resolve(){
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","createElement");}catch(_e){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e2){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow")||fbp("FormRow");}catch(_e3){}
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser");}catch(_e4){}
  try{M.NSFW=fbp("isNSFWInvite","shouldNSFWGateGuild")||fbp("isNSFWInvite")||fbp("shouldNSFWGateGuild")||fbp("handleNSFWGuildInvite");}catch(_e5){}
  try{M.ChannelStore=fbs("ChannelStore")||fbp("getChannel","getMutableBasicChannel");}catch(_e6){}
  try{M.GuildStore=fbs("GuildStore")||fbp("getGuild");}catch(_e7){}
}

function keep(u){if(typeof u==="function")unpatches.push(u);}
function clearPatches(){for(var i=0;i<unpatches.length;i++){try{unpatches[i]();}catch(_e){}}unpatches.length=0;applied=0;}

function patchUser(user){
  if(!user||typeof user!=="object")return user;
  try{
    if(storage.nsfwBypass){
      if("nsfwAllowed" in user)user.nsfwAllowed=true;
      try{user.nsfwAllowed=true;}catch(_e){}
    }
    if(storage.ageBypass){
      /* ageVerificationStatus = 3 (verified) — Apex enhanceUserAccessibility */
      if("ageVerificationStatus" in user)user.ageVerificationStatus=3;
      try{user.ageVerificationStatus=3;}catch(_e2){}
    }
  }catch(e){log("patchUser",String(e));}
  return user;
}

function applyPatches(){
  clearPatches();
  resolve();
  if(!storage.nsfwBypass&&!storage.ageBypass){log("all bypass off");return;}

  /* UserStore.getCurrentUser */
  try{
    if(M.UserStore&&typeof M.UserStore.getCurrentUser==="function"&&patcher&&patcher.after){
      var u=patcher.after("getCurrentUser",M.UserStore,function(args,ret){return patchUser(ret)||ret;});
      if(u){keep(u);applied++;}
    }
  }catch(e){log("UserStore",String(e));}

  /* also wrap without patcher */
  try{
    if(M.UserStore&&typeof M.UserStore.getCurrentUser==="function"&&!M.UserStore.__nsfwBypass){
      var orig=M.UserStore.getCurrentUser.bind(M.UserStore);
      M.UserStore.getCurrentUser=function(){return patchUser(orig.apply(this,arguments));};
      M.UserStore.__nsfwBypass=true;
      keep(function(){try{M.UserStore.getCurrentUser=orig;delete M.UserStore.__nsfwBypass;}catch(_e){}});
      applied++;
    }
  }catch(e2){log("UserStore wrap",String(e2));}

  /* NSFW gate helpers */
  var nsfwKeys=["isNSFWInvite","shouldNSFWGateGuild","handleNSFWGuildInvite","isNSFW","canAccessNSFW","shouldShowNSFWContentWarning"];
  if(M.NSFW&&storage.nsfwBypass){
    for(var i=0;i<nsfwKeys.length;i++){(function(fn){
      if(typeof M.NSFW[fn]!=="function")return;
      try{
        if(patcher&&patcher.instead){
          var p=patcher.instead(fn,M.NSFW,function(){
            if(fn.indexOf("handle")===0)return false;
            return false;
          });
          if(p){keep(p);applied++;}
        }else if(!M.NSFW["__nsfw_"+fn]){
          var o=M.NSFW[fn].bind(M.NSFW);
          M.NSFW[fn]=function(){return false;};
          M.NSFW["__nsfw_"+fn]=o;
          keep(function(){try{M.NSFW[fn]=o;delete M.NSFW["__nsfw_"+fn];}catch(_e){}});
          applied++;
        }
      }catch(e){log("nsfw "+fn,String(e));}
    })(nsfwKeys[i]);}
  }

  /* ChannelStore.getChannel — optional force nsfw:false so UI treats channel as SFW */
  if(storage.forceChannelSafe&&M.ChannelStore){
    try{
      var gfn=null;
      if(typeof M.ChannelStore.getChannel==="function")gfn="getChannel";
      else if(typeof M.ChannelStore.getMutableBasicChannel==="function")gfn="getMutableBasicChannel";
      if(gfn){
        var go=M.ChannelStore[gfn].bind(M.ChannelStore);
        M.ChannelStore[gfn]=function(id){
          var ch=go.apply(this,arguments);
          try{
            if(ch&&ch.nsfw){
              var c={};for(var k in ch)if(Object.prototype.hasOwnProperty.call(ch,k))c[k]=ch[k];
              c.nsfw=false;return c;
            }
          }catch(_e){}
          return ch;
        };
        keep(function(){try{M.ChannelStore[gfn]=go;}catch(_e){}});
        applied++;
      }
    }catch(e3){log("ChannelStore",String(e3));}
  }

  log("patches applied",applied);
}

function onLoad(){
  try{
    ensure();resolve();applyPatches();
    /* late modules */
    setTimeout(function(){try{applyPatches();}catch(_e){}},2000);
    setTimeout(function(){try{applyPatches();}catch(_e){}},6000);
    toast("NSFW Bypass 2.0 · patches "+applied);
    log("onLoad");
  }catch(e){log("onLoad",String(e));}
}
function onUnload(){clearPatches();}

function Settings(){
  try{
    resolve();ensure();
    try{if(vendetta.storage&&vendetta.storage.useProxy)vendetta.storage.useProxy(storage);}catch(_e){}
    var React=M.React,RN=M.RN,Forms=M.Forms;
    if(!React||!React.createElement)return null;
    if(Forms&&Forms.FormRow){
      try{
        var kids=[];
        kids.push(React.createElement(Forms.FormRow,{label:"NSFW Gate Bypass 2.0",subLabel:"patches active: "+applied}));
        kids.push(React.createElement(Forms.FormRow,{
          label:storage.nsfwBypass?"NSFW bypass ON":"NSFW bypass OFF",
          subLabel:"nsfwAllowed + gate/invite hooks",
          onPress:function(){storage.nsfwBypass=!storage.nsfwBypass;applyPatches();toast("nsfw="+!!storage.nsfwBypass);}
        }));
        kids.push(React.createElement(Forms.FormRow,{
          label:storage.ageBypass?"Age verify bypass ON":"Age verify bypass OFF",
          subLabel:"ageVerificationStatus = 3",
          onPress:function(){storage.ageBypass=!storage.ageBypass;applyPatches();toast("age="+!!storage.ageBypass);}
        }));
        kids.push(React.createElement(Forms.FormRow,{
          label:storage.forceChannelSafe?"Force channel SFW flag ON":"Force channel SFW flag OFF",
          subLabel:"ChannelStore nsfw→false (aggressive)",
          onPress:function(){storage.forceChannelSafe=!storage.forceChannelSafe;applyPatches();toast("force="+!!storage.forceChannelSafe);}
        }));
        kids.push(React.createElement(Forms.FormRow,{label:"Re-apply patches",onPress:function(){applyPatches();toast("patches "+applied);}}));
        var body=Forms.FormSection?React.createElement(Forms.FormSection,{title:"NSFW Bypass"},kids):React.createElement(React.Fragment,null,kids);
        if(RN&&RN.ScrollView)return React.createElement(RN.ScrollView,{style:{flex:1},contentContainerStyle:{paddingBottom:48},keyboardShouldPersistTaps:"handled"},body);
        return body;
      }catch(e){log("forms",String(e));}
    }
  }catch(e){log("Settings",String(e));}
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
