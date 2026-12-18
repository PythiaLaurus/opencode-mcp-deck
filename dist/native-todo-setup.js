import {parseTree,findNodeAtLocation,modify,applyEdits
} from "./chunk-v6qckzat.js"
import {configurationFileCapabilities
} from "./chunk-wpg75aah.js";
import {createComponent as _$createComponent4} from "@opentui/solid"
import {createSignal} from "solid-js"
function todoConfig(entries){let owner=-1
for(const [index,entry] of entries.entries()){if(entry.experimental!==undefined)
owner=index
}
const enabled=owner>=0&&entries[owner].experimental?.todo===true
const candidates=owner>=0?[entries[owner]]:entries
const files=[...new Set(candidates.flatMap((entry)=>entry.path&&/\.jsonc?$/iu.test(entry.path)?[entry.path]:[]))]
return{enabled,files,signature:JSON.stringify(entries),unavailable:files.length===0?"OpenCode did not expose an editable JSON/JSONC source for its effective experimental settings.":undefined
}}
function unique(node,key){const matches=node.children?.filter((property)=>property.children?.[0].value===key)??[]
if(matches.length>1)
throw new Error(`Duplicate ${key} fields; edit this configuration manually.`)
}
function enableTodoConfig(source){if(source.length>1e6)
throw new Error("The configuration is too large to edit safely.")
const prefix=source.startsWith("\uFEFF")?"\uFEFF":""
const text=source.slice(prefix.length)
const errors=[]
const root=parseTree(text,errors,{allowTrailingComma:true})
if(errors.length>0||root?.type!=="object")
throw new Error("The configuration is not a valid JSON/JSONC object.")
unique(root,"experimental")
const experimental=findNodeAtLocation(root,["experimental"])
if(experimental&&experimental.type!=="object")
throw new Error("experimental must be an object.")
if(experimental)
unique(experimental,"todo")
const todo=findNodeAtLocation(root,["experimental","todo"])
if(todo&&todo.type!=="boolean")
throw new Error("experimental.todo must be a boolean.")
const edits=modify(text,["experimental","todo"],true,{formattingOptions:{insertSpaces:!/^\t/mu.test(source),tabSize:2,eol:source.includes(`\r
`)?`\r
`:`
`
}})
return prefix + applyEdits(text,edits)
}
function createTodoSetupController(input){const [states,setStates]=createSignal({})
const [files,setFiles]=createSignal({})
const revisions=new Map
const writes=new Set
let active
const state=(sessionID)=>{const target=input.target(sessionID)
const value=states()[target.key]??{status:"idle"}
const capabilities=input.source.capabilities?.(target)
if(capabilities?.read===false)
return{status:"idle",configurationUnavailable:"This OpenCode server does not expose the effective Todo configuration.",enableUnavailable:"This OpenCode server does not expose Todo configuration editing."
}
return capabilities?.edit===false?{...value,enableUnavailable:"This OpenCode server does not expose Todo configuration editing."}:value
}
const set=(key,value)=>setStates((previous)=>({...previous,[key]:value}))
const signal=()=>AbortSignal.any([input.signal,AbortSignal.timeout(1e4)])
const current=(preview)=>!input.signal.aborted&&input.route()===preview.route&&input.target(preview.target.sessionID).key===preview.target.key
const requireCurrent=(preview)=>{if(!current(preview))
throw new Error("Session or workspace changed; reopen Todo setup.")
}
const requireEditing=(sessionID)=>{const reason=state(sessionID).enableUnavailable
if(reason)
throw new Error(reason)
}
async function refresh(sessionID){const target=input.target(sessionID)
const revision=(revisions.get(target.key)??0) + 1
active=target
revisions.set(target.key,revision)
if(state(sessionID).configurationUnavailable)
return
set(target.key,{...states()[target.key],status:"loading",error:undefined})
try{const config=todoConfig(await input.source.entries(target,signal()))
if(input.signal.aborted||revisions.get(target.key)!==revision)
return
setFiles((previous)=>({...previous,[target.key]:config.files}))
set(target.key,{status:"ready",enabled:config.enabled,error:config.unavailable})
} catch{if(!input.signal.aborted&&revisions.get(target.key)===revision)
set(target.key,{...states()[target.key],status:"error",error:"Could not read OpenCode Todo configuration. Retry."
})
}}
const unsubscribe=input.source.subscribe((directory)=>{if(active&&(!directory||directory===active.routing.directory))
refresh(active.sessionID)
})
input.signal.addEventListener("abort",unsubscribe,{once:true})
async function prepare(sessionID,path){requireEditing(sessionID)
const target=input.target(sessionID)
const route=input.route()
const config=todoConfig(await input.source.entries(target,signal()))
requireCurrent({target,route})
if(config.enabled)
throw new Error("Native Todo is already enabled. Refresh the section.")
if(!config.files.includes(path))
throw new Error("The configuration source changed; choose its current file.")
const original=await input.source.read(target,path,signal())
requireCurrent({target,route})
return{target,route,path,original,updated:enableTodoConfig(original),sources:config.signature}}
async function apply(preview){requireCurrent(preview)
requireEditing(preview.target.sessionID)
if(writes.has(preview.path))
throw new Error("This configuration is already being saved.")
writes.add(preview.path)
set(preview.target.key,{status:"saving",enabled:false})
try{const config=todoConfig(await input.source.entries(preview.target,signal()))
if(config.signature!==preview.sources||!config.files.includes(preview.path))
throw new Error("Configuration sources changed; reopen the preview.")
const original=await input.source.read(preview.target,preview.path,signal())
requireCurrent(preview)
requireEditing(preview.target.sessionID)
if(original!==preview.original)
throw new Error("The configuration file changed; reopen the preview.")
await input.source.write(preview.target,preview.path,preview.updated,signal())
const saved=await input.source.read(preview.target,preview.path,signal())
if(saved!==preview.updated)
throw new Error("The file changed while saving. Review it before trying again.")
for(let attempt=0;attempt<6; attempt++){await new Promise((resolve)=>setTimeout(resolve,150))
const effective=todoConfig(await input.source.entries(preview.target,signal()))
if(effective.enabled){set(preview.target.key,{status:"ready",enabled:true})
return
}}
throw new Error("Saved experimental.todo=true, but the host has not enabled it. Refresh or restart OpenCode.")
} catch(error){set(preview.target.key,{status:"error",error:error instanceof Error?error.message:"Could not enable Todo. Refresh to check the current configuration before retrying."
})
throw error
} finally{writes.delete(preview.path)
}}
return{state,files:(sessionID)=>files()[input.target(sessionID).key]??[],refresh,prepare,apply,current
}}
import {insert as _$insert3} from "@opentui/solid"
import {memo as _$memo2} from "@opentui/solid"
import {createElement as _$createElement3} from "@opentui/solid"
import {createComponent as _$createComponent3} from "@opentui/solid"
import {Show,createSignal as createSignal3,onCleanup as onCleanup3,onMount} from "solid-js"
import {SelectionMenu,useDialogs as useDialogs3} from "./tui.js"
import {memo as _$memo} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {use as _$use} from "@opentui/solid"
import {insert as _$insert} from "@opentui/solid"
import {createComponent as _$createComponent} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {useTerminalDimensions} from "@opentui/solid"
import {createSignal as createSignal2,onCleanup} from "solid-js"
import {DialogAction,DialogHeader,DialogSurface,GuardedConfirmation,useDialogs} from "./tui.js"
function EnableTodoConfirmation(props){const dialogs=useDialogs(props.api)
const dimensions=useTerminalDimensions()
let body
const [busy,setBusy]=createSignal2(false)
const [error,setError]=createSignal2("")
const [selected,setSelected]=createSignal2(false)
let disposed=false
const confirm=async ()=>{if(busy()||error())
return
setBusy(true)
try{await props.model.apply(props.preview)
if(!disposed&&props.model.current(props.preview)){dialogs.close()
props.api.ui.toast({variant:"success",title:"Native Todo enabled",message:"Use chat and todowrite to manage tasks."
})
}} catch(error_){if(!disposed)
setError(error_ instanceof Error?error_.message:"Could not enable Todo. Go back and refresh before retrying.")
} finally{if(!disposed)
setBusy(false)
}}
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1100,commands:[{name:"opencode-navigator.todo.enable.switch",run:()=>setSelected(!selected())
},{name:"opencode-navigator.todo.enable.confirm",run:()=>selected()?void confirm():dialogs.back()
},{name:"opencode-navigator.todo.enable.page-up",run:()=>body?.scrollBy(-5)
},{name:"opencode-navigator.todo.enable.page-down",run:()=>body?.scrollBy(5)
}],bindings:[{key:"left",cmd:"opencode-navigator.todo.enable.switch"
},{key:"right",cmd:"opencode-navigator.todo.enable.switch"
},{key:"return",cmd:"opencode-navigator.todo.enable.confirm"
},{key:"tab",cmd:"opencode-navigator.todo.enable.switch"
},{key:"pageup",cmd:"opencode-navigator.todo.enable.page-up"
},{key:"pagedown",cmd:"opencode-navigator.todo.enable.page-down"
}]
})
onCleanup(()=>{disposed=true
unregister()
})
return(()=>{var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(GuardedConfirmation,{get api(){return props.api
},title:"Enable native Todo",message:"Set experimental.todo to true",current:()=>props.model.current(props.preview),onConfirm:()=>void confirm(),render:()=>_$createComponent(DialogSurface,{get api(){return props.api
},lift:true,get children(){return [_$createComponent(DialogHeader,{get api(){return props.api
},title:"Enable native Todo",icon:"todo",get onBack(){return dialogs.back
}}),(()=>{var _el$2=_$createElement("scrollbox"),_el$3=_$createElement("box"),_el$4=_$createElement("text"),_el$6=_$createElement("text"),_el$7=_$createElement("text"),_el$9=_$createElement("text"),_el$1=_$createElement("text")
_$insertNode(_el$2,_el$3)
_$use((node)=>{body=node
},_el$2)
_$setProp(_el$2,"flexShrink",0)
_$setProp(_el$2,"scrollX",false)
_$setProp(_el$2,"horizontalScrollbarOptions",{visible:false
})
_$insertNode(_el$3,_el$4)
_$insertNode(_el$3,_el$6)
_$insertNode(_el$3,_el$7)
_$insertNode(_el$3,_el$9)
_$insertNode(_el$3,_el$1)
_$setProp(_el$3,"gap",1)
_$insertNode(_el$4,_$createTextNode(`OpenCode server configuration`))
_$setProp(_el$4,"wrapMode","word")
_$setProp(_el$6,"wrapMode","word")
_$insert(_el$6,()=>props.preview.path)
_$insertNode(_el$7,_$createTextNode(`experimental.todo \u2192 true`))
_$insertNode(_el$9,_$createTextNode(`Preserve other settings and JSONC comments. This enables the built-in tool; it does not invoke a model or edit tasks.`))
_$setProp(_el$9,"wrapMode","word")
_$setProp(_el$1,"wrapMode","word")
_$insert(_el$1,error)
_$effect((_p$)=>{var _v$=Math.min(10,Math.max(3,dimensions().height-10)),_v$2=props.api.theme.current.textMuted,_v$3=props.api.theme.current.text,_v$4=props.api.theme.current.accent,_v$5=props.api.theme.current.textMuted,_v$6=props.api.theme.current.error
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"height",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$4,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$6,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$7,"fg",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$9,"fg",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp(_el$1,"fg",_v$6,_p$.n))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined
})
return _el$2
})(),(()=>{var _el$10=_$createElement("box")
_$setProp(_el$10,"id","opencode-navigator.todo.enable.actions")
_$setProp(_el$10,"flexDirection","row")
_$setProp(_el$10,"gap",1)
_$setProp(_el$10,"flexShrink",0)
_$insert(_el$10,_$createComponent(DialogAction,{get api(){return props.api
},id:"opencode-navigator.todo.enable.cancel",get label(){return error()?"Back and refresh":"Cancel"
},icon:"close",get selected(){return !selected()
},onSelect:()=>setSelected(false),get onActivate(){return dialogs.back
}}),null)
_$insert(_el$10,_$createComponent(DialogAction,{get api(){return props.api
},id:"opencode-navigator.todo.enable.apply",get label(){return busy()?"Enabling\u2026":"Enable Todo"
},icon:"add",get selected(){return selected()
},onSelect:()=>setSelected(true),onActivate:()=>void confirm()
}),null)
return _el$10
})()]
}})
}))
return _el$
})()
}
import {effect as _$effect2} from "@opentui/solid"
import {insert as _$insert2} from "@opentui/solid"
import {setProp as _$setProp2} from "@opentui/solid"
import {createElement as _$createElement2} from "@opentui/solid"
import {createComponent as _$createComponent2} from "@opentui/solid"
import {onCleanup as onCleanup2} from "solid-js"
import {DialogAction as DialogAction2,DialogHeader as DialogHeader2,DialogSurface as DialogSurface2,useDialogs as useDialogs2} from "./tui.js"
function TodoSetupReadNotice(props){const dialogs=useDialogs2(props.api)
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1100,commands:[{name:"opencode-navigator.todo.setup.retry",run:props.refresh
}],bindings:[{key:"return",cmd:"opencode-navigator.todo.setup.retry"
}]
})
onCleanup2(unregister)
return _$createComponent2(DialogSurface2,{get api(){return props.api
},lift:true,get children(){return [_$createComponent2(DialogHeader2,{get api(){return props.api
},title:"Enable native Todo",icon:"todo",get onBack(){return dialogs.back
}}),(()=>{var _el$=_$createElement2("text")
_$setProp2(_el$,"wrapMode","word")
_$insert2(_el$,()=>props.message)
_$effect2((_$p)=>_$setProp2(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})(),_$createComponent2(DialogAction2,{get api(){return props.api
},id:"opencode-navigator.todo.setup.retry",label:"Refresh configuration",icon:"retry",selected:true,onSelect:()=>{},get onActivate(){return props.refresh
}})]
}})
}
function NativeTodoSetupDialog(props){const dialogs=useDialogs3(props.api)
const [error,setError]=createSignal3("")
const [preparing,setPreparing]=createSignal3(false)
let disposed=false
const state=()=>props.model.state(props.sessionID)
const refresh=()=>void props.model.refresh(props.sessionID)
onMount(refresh)
onCleanup3(()=>{disposed=true
})
const select=async (path)=>{if(preparing())
return
setPreparing(true)
setError("")
try{const preview=await props.model.prepare(props.sessionID,path)
if(!disposed&&props.model.current(preview))
dialogs.open(()=>_$createComponent3(EnableTodoConfirmation,{get api(){return props.api
},get model(){return props.model
},preview
}))
} catch(error_){if(!disposed)
setError(error_ instanceof Error?error_.message:"Could not prepare this configuration. Retry.")
} finally{if(!disposed)
setPreparing(false)
}}
return(()=>{var _el$=_$createElement3("box")
_$insert3(_el$,_$createComponent3(Show,{get when(){return _$memo2(()=>!!(state().status==="ready"&&!error()&&!preparing()))()&&props.model.files(props.sessionID).length>0
},get fallback(){return _$createComponent3(TodoSetupReadNotice,{get api(){return props.api
},get message(){return _$memo2(()=>!!preparing())()?"Preparing configuration preview\u2026":error()||state().error||"Reading the current OpenCode configuration\u2026"
},refresh:()=>{setError("")
refresh()
}})
},get children(){return _$createComponent3(SelectionMenu,{get api(){return props.api
},title:"Choose Todo configuration",adaptive:true,lift:true,get options(){return [...props.model.files(props.sessionID).map((path)=>({title:path,value:path,description:"Existing server file. Preview the change before enabling Todo.",icon:"settings"
})),{title:"Cancel",value:"",description:"Keep the configuration unchanged",icon:"close"
}]
},onSelect:(option)=>option.value?void select(option.value):dialogs.back()
})
}}))
return _el$
})()
}
import {createDialogStack} from "./tui.js"
import {posix,win32} from "path"
var location=(directory)=>({directory})
function configFile(path){const paths=/^[a-z]:[\\/]|^\\\\/iu.test(path)?win32:posix
if(!paths.isAbsolute(path))
throw new Error("OpenCode returned a non-absolute configuration path.")
return{location:location(paths.dirname(path)),path:paths.basename(path)}}
function createTodoSetupSource(context){return{capabilities:()=>configurationFileCapabilities(context.client),async entries(target,signal){const entries=await context.client.config.get({location:location(target.routing.directory)},{signal})
return entries.flatMap((entry)=>entry.type==="document"?[{path:entry.path,experimental:entry.info.experimental===undefined?undefined:{todo:entry.info.experimental.todo}}]:[])
},async read(_target,path,signal){const bytes=await context.client.file.read(configFile(path),{signal})
return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)
},async write(_target,path,text,signal){await context.client.experimental.file.write({...configFile(path),payload:new TextEncoder().encode(text)},{signal})
},subscribe(refresh){const changed=context.data.on("config.updated",(event)=>refresh(event.location?.directory))
const connected=context.data.on("server.connected",()=>refresh())
return()=>{changed()
connected()
}}}}
function createOpenCodeV2TodoSetup(context,api,preferences,target){const model=createTodoSetupController({source:createTodoSetupSource(context),target,route:()=>JSON.stringify(api.route.current),signal:api.lifecycle.signal
})
const setup={state:model.state,refresh:model.refresh,configure(sessionID){if(model.state(sessionID).enableUnavailable)
return
const current={target:target(sessionID),route:JSON.stringify(api.route.current)
}
createDialogStack(api,preferences.lspIconStyle,()=>model.current(current),preferences.cornerFont).open(()=>_$createComponent4(NativeTodoSetupDialog,{api,sessionID,model
}))
}}
const sessionID=()=>{const route=api.route.current
if(route.name!=="session")
return
const id=route.params?.sessionID
return typeof id==="string"?id:undefined
}
context.keymap.layer(()=>({mode:"global",commands:[{id:"opencode-navigator.todo.enable",title:"Enable native Todo",group:"Navigator",palette:true,enabled:()=>{const id=sessionID()
const state=id?model.state(id):undefined
return Boolean(state&&state.enabled!==true&&!state.enableUnavailable)
},run:()=>{const id=sessionID()
if(id)
setup.configure(id)
}}]
}))
return setup
}
export{NativeTodoSetupDialog,createOpenCodeV2TodoSetup,createTodoSetupController
}