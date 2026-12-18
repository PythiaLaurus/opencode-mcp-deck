import {SIDEBAR_SECTIONS,SECTION_DEFINITIONS,PLUGIN_ID,DEFAULT_SEARCH_KEY
} from "./chunk-g1wvkbk3.js"
import {FirstRunWizard2,openToolbarManager2
} from "./chunk-m8nnk44g.js"
import {navigatorUpdateAction
} from "./chunk-tq2z58v5.js"
import {isNewerVersion
} from "./chunk-4rh7rb74.js"
import"./chunk-qmntexwm.js";
import {use as _$use5} from "@opentui/solid"
import {createComponent as _$createComponent11} from "@opentui/solid"
import {memo as _$memo4} from "@opentui/solid"
import {effect as _$effect10} from "@opentui/solid"
import {createTextNode as _$createTextNode9} from "@opentui/solid"
import {insertNode as _$insertNode9} from "@opentui/solid"
import {insert as _$insert7} from "@opentui/solid"
import {setProp as _$setProp10} from "@opentui/solid"
import {createElement as _$createElement10} from "@opentui/solid"
import {TextAttributes as TextAttributes3} from "@opentui/core"
import {For as For3,Show as Show5} from "solid-js"
import {DialogSurface as DialogSurface5,Tab} from "./tui.js"
import {createComponent as _$createComponent8} from "@opentui/solid"
import {useTerminalDimensions as useTerminalDimensions4} from "@opentui/solid"
import {createEffect as createEffect3,createMemo as createMemo3,onCleanup as onCleanup6} from "solid-js"
import {useDialogScroll as useDialogScroll2,useDialogState as useDialogState4,useDialogs as useDialogs4,useIcons as useIcons2} from "./tui.js"
import {use as _$use3} from "@opentui/solid"
import {effect as _$effect3} from "@opentui/solid"
import {insert as _$insert2} from "@opentui/solid"
import {setProp as _$setProp3} from "@opentui/solid"
import {createElement as _$createElement3} from "@opentui/solid"
import {createComponent as _$createComponent3} from "@opentui/solid"
import {useTerminalDimensions as useTerminalDimensions2} from "@opentui/solid"
import {For} from "solid-js"
import {DialogAction as DialogAction2,DialogHeader as DialogHeader2,DialogSurface as DialogSurface2} from "./tui.js"
import {createComponent as _$createComponent2} from "@opentui/solid"
import {createMemo,createSignal,onMount} from "solid-js"
import {useDialogState as useDialogState2,useDialogs} from "./tui.js"
import {use as _$use} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {insert as _$insert} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {mergeProps as _$mergeProps} from "@opentui/solid"
import {createComponent as _$createComponent} from "@opentui/solid"
import {useTerminalDimensions} from "@opentui/solid"
import {onCleanup} from "solid-js"
import {DialogAction,DialogHeader,DialogSurface,GuardedConfirmation,useDialogState} from "./tui.js"
var BUG_REPORT_REPOSITORY="St1ggy/opencode-navigator"
var BUG_REPORT_BASE=`https://github.com/${BUG_REPORT_REPOSITORY}/issues`
function bugReportBrowserTarget(draft){const target=new URL(`${BUG_REPORT_BASE}/new`)
target.searchParams.set("template","bug_report.yml")
target.searchParams.set("title",draft.title)
target.searchParams.set("report",draft.body)
const needsCopy=target.href.length>7000
if(needsCopy)
target.searchParams.delete("report")
const copyTitle=target.href.length>7000
if(copyTitle)
target.searchParams.delete("title")
return{url:target.href,needsCopy,copyText:copyTitle?`${draft.title}

${draft.body}`:draft.body}}
async function runProcessCommand(command,input="",signal,timeoutMs=15000,environment){if(signal?.aborted)
return{code:-1,stdout:"",timedOut:true}
let child
try{child=Bun.spawn([...command],{stdin:"pipe",stdout:"pipe",stderr:"ignore",env:environment?{...process.env,...environment}:undefined
})
} catch{return{code:-1,stdout:""}}
let timer
const chunks=[]
const output=()=>new TextDecoder().decode(Buffer.concat(chunks))
let cancel
const cancelled=new Promise((resolve)=>{cancel=()=>{try{child.kill("SIGKILL")
} catch{}
resolve({code:-1,stdout:output(),timedOut:true})
}
timer=setTimeout(cancel,timeoutMs)
signal?.addEventListener("abort",cancel,{once:true})
if(signal?.aborted)
cancel()
})
const read=async ()=>{const reader=child.stdout.getReader()
let size=0
try{while(true){const part=await reader.read()
if(part.done)
break
size += part.value.byteLength
if(size>65536){child.kill()
throw new Error("Command output exceeded its limit")
}
chunks.push(part.value)
}
return{code:await child.exited,stdout:output()}} finally{reader.releaseLock()
}}
const run=async ()=>{await child.stdin.write(input)
await child.stdin.end()
return read()
}
try{return await Promise.race([run(),cancelled])
} catch{return{code:-1,stdout:""}} finally{clearTimeout(timer)
signal?.removeEventListener("abort",cancel)
}}
async function openExternalUrl(url,signal){const target=new URL(url)
if(!["https:","http:"].includes(target.protocol)||target.username||target.password)
return false
const programs={darwin:["open",url],linux:["xdg-open",url],win32:["rundll32.exe","url.dll,FileProtocolHandler",url]
}
const command=programs[process.platform]
if(!command)
return false
const result=await runProcessCommand(command,"",signal,4000)
return result.code===0
}
function BugReportConfirmation(props){return _$createComponent(GuardedConfirmation,{get api(){return props.api
},title:"Send Bug report",get message(){return props.draft.title
},get current(){return props.current
},get onConfirm(){return props.onConfirm
},render:(actions)=>_$createComponent(BugReportReview,_$mergeProps({get api(){return props.api
},get draft(){return props.draft
}},actions))
})
}
function BugReportReview(props){const dimensions=useTerminalDimensions()
const [selected,setSelected]=useDialogState("confirm-report",0)
let body
const prefix="opencode-navigator.bug-report.confirm"
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1200,commands:[{name:`${prefix}.switch`,run:()=>setSelected((value)=>1-value)
},{name:`${prefix}.activate`,run:()=>selected()?props.confirm():props.cancel()
},{name:`${prefix}.up`,run:()=>body?.scrollBy(-1)
},{name:`${prefix}.down`,run:()=>body?.scrollBy(1)
}],bindings:[...["tab","shift+tab","left","right"].map((key)=>({key,cmd:`${prefix}.switch`
})),{key:"return",cmd:`${prefix}.activate`
},{key:"up",cmd:`${prefix}.up`
},{key:"down",cmd:`${prefix}.down`
}]
})
onCleanup(unregister)
return _$createComponent(DialogSurface,{get api(){return props.api
},lift:true,get children(){return [_$createComponent(DialogHeader,{get api(){return props.api
},title:"Send Bug report",icon:"bug",get onBack(){return props.cancel
}}),(()=>{var _el$=_$createElement("text"),_el$2=_$createTextNode(`Public issue in `),_el$3=_$createTextNode(` \xB7 Type: Bug`)
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$3)
_$setProp(_el$,"wrapMode","word")
_$insert(_el$,BUG_REPORT_REPOSITORY,_el$3)
_$effect((_$p)=>_$setProp(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})(),(()=>{var _el$4=_$createElement("scrollbox"),_el$5=_$createElement("text"),_el$6=_$createTextNode(`

`)
_$insertNode(_el$4,_el$5)
_$use((node)=>{body=node
},_el$4)
_$setProp(_el$4,"scrollX",false)
_$insertNode(_el$5,_el$6)
_$setProp(_el$5,"wrapMode","word")
_$insert(_el$5,()=>props.draft.title,_el$6)
_$insert(_el$5,()=>props.draft.body,null)
_$effect((_p$)=>{var _v$=Math.max(3,Math.min(12,dimensions().height-15)),_v$2=props.api.theme.current.text
_v$!==_p$.e&&(_p$.e=_$setProp(_el$4,"height",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$5,"fg",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$4
})(),(()=>{var _el$7=_$createElement("box")
_$setProp(_el$7,"flexDirection","row")
_$setProp(_el$7,"gap",1)
_$insert(_el$7,_$createComponent(DialogAction,{get api(){return props.api
},id:`${prefix}.cancel`,label:"Cancel",icon:"close",get selected(){return selected()===0
},onSelect:()=>setSelected(0),get onActivate(){return props.cancel
}}),null)
_$insert(_el$7,_$createComponent(DialogAction,{get api(){return props.api
},id:`${prefix}.send`,label:"Send report",icon:"export",get selected(){return selected()===1
},onSelect:()=>setSelected(1),get onActivate(){return props.confirm
}}),null)
return _el$7
})()]
}})
}
import {createEffect,onCleanup as onCleanup2} from "solid-js"
function registerBugReportNavigation(input){const prefix="opencode-navigator.bug-report"
createEffect(()=>{const actionsFocused=input.active()>=2
const unregister=input.api.keymap.registerLayer({mode:"modal",priority:1100,commands:[{name:`${prefix}.next`,run:()=>input.focus((input.active() + 1)%6)},{name:`${prefix}.previous`,run:()=>input.focus((input.active() + 5)%6)},{name:`${prefix}.send`,run:input.send},{name:`${prefix}.title-next`,run:()=>input.focus(1)},{name:`${prefix}.activate`,enabled:()=>input.active()>=2,run:()=>input.activate(input.active()-2)
},{name:`${prefix}.up`,enabled:()=>input.active()>=2,run:()=>input.focus(input.active()===2?5:input.active()-1)
},{name:`${prefix}.down`,enabled:()=>input.active()>=2,run:()=>input.focus(input.active()===5?2:input.active() + 1)
}],bindings:[{key:"tab",cmd:`${prefix}.next`},{key:"shift+tab",cmd:`${prefix}.previous`},{key:"ctrl+return",cmd:`${prefix}.send`},...input.active()===0?[{key:"return",cmd:`${prefix}.title-next`}]:[],...actionsFocused?[{key:"return",cmd:`${prefix}.activate`},{key:"up",cmd:`${prefix}.up`},{key:"down",cmd:`${prefix}.down`}]:[]]
})
onCleanup2(unregister)
})
}
function createBugReportDialogController(api,model){const dialogs=useDialogs(api)
const [active,setActive]=useDialogState2("report-field",0)
const [notice,setNotice]=useDialogState2("report-notice","")
const [copyLink,setCopyLink]=useDialogState2("browser-failed",false)
const [cursor,setCursor]=useDialogState2("report-cursor",0)
const [hovered,setHovered]=createSignal()
let title
let body
let actions
const focus=(index)=>{setActive(index)
setHovered(undefined)
if(index===0)
title?.focus()
else if(index===1)
body?.focus()
else
actions?.focus()
}
const send=()=>{if(!model.canSend())
return
const draft={...model.draft()
}
dialogs.open(()=>_$createComponent2(BugReportConfirmation,{api,draft,current:()=>model.canSend()&&JSON.stringify(draft)===JSON.stringify(model.draft()),onConfirm:()=>{dialogs.back()
model.send(draft).then(()=>{const result=model.result()
if(api.lifecycle.signal?.aborted||!result||api.ui.dialog.open)
return
api.ui.toast({variant:result.status==="created"?"success":"warning",title:"Bug report",message:result.url??result.message,duration:6000
})
})
}}))
}
const browse=async ()=>{if(!model.canBrowse())
return
const target=model.browser()
if(copyLink()){const copied=api.renderer.copyToClipboardOSC52(target.url)
setNotice(copied?"Browser link copied.":"Clipboard unavailable. The full draft remains in the editor.")
return
}
if(target.needsCopy&&!api.renderer.copyToClipboardOSC52(target.copyText)){setNotice("Clipboard unavailable. Shorten the report URL or copy the draft manually.")
return
}
setCopyLink(!await model.open(target.url))
}
function browserLabel(){if(copyLink())
return "Copy browser link"
if(model.result()?.status==="uncertain")
return "Check GitHub issues in browser"
return model.browser().needsCopy?"Copy report & open browser":"Open in browser"
}
function maintenanceLabel(){const status=model.result()?.status
if(status==="uncertain")
return "Retry after checking GitHub"
return status==="created"||status==="partial"?"New report":"Check GitHub CLI"
}
function maintain(){const status=model.result()?.status
setNotice("")
setCopyLink(false)
if(status==="uncertain")
model.retryAfterReview()
else if(status==="created"||status==="partial"){model.newReport()
body?.setText(model.draft().body)
setCursor(0)
focus(0)
} else
model.probe(true)
}
const options=createMemo(()=>[{label:model.busy()?"Sending\u2026":"Send to GitHub\u2026",icon:"export",disabled:!model.canSend(),run:send
},{label:browserLabel(),icon:"right",disabled:!model.canBrowse(),run:()=>void browse()
},{label:maintenanceLabel(),icon:"retry",disabled:model.busy()||model.readiness().status==="checking",run:maintain
},{label:model.busy()?"Back (sending continues)":"Cancel",icon:"close",disabled:false,run:dialogs.back
}])
function activate(index){const option=options()[index]
if(option&&!option.disabled)
option.run()
}
registerBugReportNavigation({api,active,focus,activate,send
})
onMount(()=>{model.probe()
queueMicrotask(()=>focus(active()))
})
return{dialogs,options,setHovered,setCursor,status:()=>notice()||model.result()?.message||model.message()||model.readiness().message,selected:(index)=>(hovered()??active()-2)===index,activate(index){focus(index + 2)
activate(index)
},editorFocus(index){setActive(index)
setHovered(undefined)
},titleSubmit:()=>focus(1),titleRef(node){title=node
},bodyRef(node){body=node
body.cursorOffset=cursor()
},actionsRef(node){actions=node
}}}
import {effect as _$effect2} from "@opentui/solid"
import {use as _$use2} from "@opentui/solid"
import {setProp as _$setProp2} from "@opentui/solid"
import {createTextNode as _$createTextNode2} from "@opentui/solid"
import {insertNode as _$insertNode2} from "@opentui/solid"
import {createElement as _$createElement2} from "@opentui/solid"
import {untrack} from "solid-js"
function BugReportEditor(props){let body
const initialBody=untrack(()=>props.draft.body)
const theme=()=>props.api.theme.current
return [(()=>{var _el$=_$createElement2("box"),_el$2=_$createElement2("text"),_el$4=_$createElement2("input")
_$insertNode2(_el$,_el$2)
_$insertNode2(_el$,_el$4)
_$insertNode2(_el$2,_$createTextNode2(`Issue title`))
var _ref$=props.titleRef
typeof _ref$==="function"?_$use2(_ref$,_el$4):props.titleRef=_el$4
_$setProp2(_el$4,"id","opencode-navigator.bug-report.title")
_$setProp2(_el$4,"placeholder","Describe the problem briefly")
_$setProp2(_el$4,"on:focused",()=>props.focus(0))
_$setProp2(_el$4,"onInput",(title)=>props.change({title
}))
_$effect2((_p$)=>{var _v$=theme().textMuted,_v$2=props.draft.title,_v$3=theme().text,_v$4=theme().text,_v$5=theme().backgroundPanel,_v$6=theme().backgroundElement,_v$7=theme().textMuted,_v$8=theme().primary,_v$9=props.titleSubmit
_v$!==_p$.e&&(_p$.e=_$setProp2(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp2(_el$4,"value",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp2(_el$4,"textColor",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp2(_el$4,"focusedTextColor",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp2(_el$4,"backgroundColor",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp2(_el$4,"focusedBackgroundColor",_v$6,_p$.n))
_v$7!==_p$.s&&(_p$.s=_$setProp2(_el$4,"placeholderColor",_v$7,_p$.s))
_v$8!==_p$.h&&(_p$.h=_$setProp2(_el$4,"cursorColor",_v$8,_p$.h))
_v$9!==_p$.r&&(_p$.r=_$setProp2(_el$4,"onSubmit",_v$9,_p$.r))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined,h:undefined,r:undefined
})
return _el$
})(),(()=>{var _el$5=_$createElement2("box"),_el$6=_$createElement2("text"),_el$8=_$createElement2("textarea")
_$insertNode2(_el$5,_el$6)
_$insertNode2(_el$5,_el$8)
_$insertNode2(_el$6,_$createTextNode2(`Description, reproduction, and expected behavior`))
_$use2((node)=>{body=node
untrack(()=>props.bodyRef(node))
},_el$8)
_$setProp2(_el$8,"id","opencode-navigator.bug-report.body")
_$setProp2(_el$8,"initialValue",initialBody)
_$setProp2(_el$8,"wrapMode","word")
_$setProp2(_el$8,"on:focused",()=>props.focus(1))
_$setProp2(_el$8,"onContentChange",()=>{if(body)
props.change({body:body.plainText
})
})
_$setProp2(_el$8,"onCursorChange",()=>{if(body)
props.cursor(body.cursorOffset)
})
_$effect2((_p$)=>{var _v$0=theme().textMuted,_v$1=props.height,_v$10=theme().text,_v$11=theme().text,_v$12=theme().backgroundPanel,_v$13=theme().backgroundElement,_v$14=theme().primary
_v$0!==_p$.e&&(_p$.e=_$setProp2(_el$6,"fg",_v$0,_p$.e))
_v$1!==_p$.t&&(_p$.t=_$setProp2(_el$8,"height",_v$1,_p$.t))
_v$10!==_p$.a&&(_p$.a=_$setProp2(_el$8,"textColor",_v$10,_p$.a))
_v$11!==_p$.o&&(_p$.o=_$setProp2(_el$8,"focusedTextColor",_v$11,_p$.o))
_v$12!==_p$.i&&(_p$.i=_$setProp2(_el$8,"backgroundColor",_v$12,_p$.i))
_v$13!==_p$.n&&(_p$.n=_$setProp2(_el$8,"focusedBackgroundColor",_v$13,_p$.n))
_v$14!==_p$.s&&(_p$.s=_$setProp2(_el$8,"cursorColor",_v$14,_p$.s))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined
})
return _el$5
})()]
}
function BugReportDialog(props){const model=createBugReportDialogController(props.api,props.controller)
const dimensions=useTerminalDimensions2()
return _$createComponent3(DialogSurface2,{get api(){return props.api
},lift:true,get children(){return [_$createComponent3(DialogHeader2,{get api(){return props.api
},title:"Report a bug",icon:"bug",get onBack(){return model.dialogs.back
}}),_$createComponent3(BugReportEditor,{get api(){return props.api
},get draft(){return props.controller.draft()
},get height(){return Math.max(3,Math.min(8,dimensions().height-21))
},get titleRef(){return model.titleRef
},get bodyRef(){return model.bodyRef
},get change(){return props.controller.change
},get cursor(){return model.setCursor
},get focus(){return model.editorFocus
},get titleSubmit(){return model.titleSubmit
}}),(()=>{var _el$=_$createElement3("text")
_$setProp3(_el$,"height",1)
_$setProp3(_el$,"truncate",true)
_$setProp3(_el$,"wrapMode","none")
_$insert2(_el$,()=>model.status())
_$effect3((_$p)=>_$setProp3(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})(),(()=>{var _el$2=_$createElement3("box")
var _ref$=model.actionsRef
typeof _ref$==="function"?_$use3(_ref$,_el$2):model.actionsRef=_el$2
_$setProp3(_el$2,"id","opencode-navigator.bug-report.actions")
_$setProp3(_el$2,"focusable",true)
_$insert2(_el$2,_$createComponent3(For,{each:[0,1,2,3],children:(index)=>_$createComponent3(DialogAction2,{get api(){return props.api
},id:`opencode-navigator.bug-report.action.${index}`,get label(){return model.options()[index].label
},get icon(){return model.options()[index].icon
},get disabled(){return model.options()[index].disabled
},get selected(){return model.selected(index)
},onSelect:()=>model.setHovered(index),onActivate:()=>model.activate(index)
})
}))
return _el$2
})()]
}})
}
import {getNavigatorAboutServices as getNavigatorAboutServices3} from "./tui.js"
import {createSignal as createSignal2} from "solid-js"
function initialBugReport(environment){return{title:"",body:`## What happened

## Steps to reproduce

## Expected behavior

## Environment
- Navigator: ${environment.navigatorVersion}
- OpenCode: ${environment.openCodeVersion}
- Platform: ${environment.platform}
- Runtime: ${environment.runtime}
`
}}
function validBugReport(draft){return Boolean(draft.title.trim()&&draft.body.trim())
}
function createBugReportModel(environment,transport,signal){const [draft,setDraft]=createSignal2(initialBugReport(environment))
const [readiness,setReadiness]=createSignal2({status:"checking",message:"Checking GitHub CLI\u2026"
})
const [busy,setBusy]=createSignal2(false)
const [result,setResult]=createSignal2()
const [message,setMessage]=createSignal2("")
let probing
let checked=false
const locked=()=>busy()||result()&&result().status!=="failed"
function probe(force=false){if(probing)
return probing
if(checked&&!force)
return Promise.resolve()
setReadiness({status:"checking",message:"Checking GitHub CLI\u2026"})
probing=transport.probe(signal).then(setReadiness).catch(()=>setReadiness({status:"missing",message:"Could not check gh. The browser remains available."})).then(()=>{checked=true
}).finally(()=>{probing=undefined
})
return probing
}
return{draft,readiness,busy,result,message,probe,change(value){setDraft((previous)=>({...previous,...value}))
},canSend:()=>readiness().status==="ready"&&validBugReport(draft())&&!locked(),canBrowse:()=>result()?.status==="uncertain"||Boolean(result()?.url)||validBugReport(draft()),browser:()=>{if(result()?.url)
return{url:result().url,needsCopy:false,copyText:""}
if(result()?.status==="uncertain")
return{url:BUG_REPORT_BASE,needsCopy:false,copyText:""}
return bugReportBrowserTarget(draft())
},retryAfterReview(){if(busy()||result()?.status!=="uncertain")
return
setResult(undefined)
setMessage("Review your report, then confirm another send.")
},newReport(){if(busy())
return
setResult(undefined)
setMessage("")
setDraft(initialBugReport(environment))
},async send(confirmed){if(readiness().status!=="ready"||!validBugReport(confirmed)||locked()||JSON.stringify(confirmed)!==JSON.stringify(draft()))
return
setBusy(true)
setResult(undefined)
setMessage("Sending your Bug report\u2026")
try{setResult(await transport.send({...confirmed},signal))
} catch{setResult({status:"uncertain",message:"Outcome unknown. Check GitHub before sending again."})
} finally{setBusy(false)
}},async open(url){if(url!==BUG_REPORT_BASE&&!url.startsWith(`${BUG_REPORT_BASE}/`))
return false
try{const opened=await transport.open(url,signal)
setMessage(opened?"Opened in your browser.":`Browser unavailable. Copy this URL: ${url}`)
return opened
} catch{setMessage(`Browser unavailable. Copy this URL: ${url}`)
return false
}}}}
function createGitHubBugReportTransport(open,run){return{open,async probe(signal){const version=await run(["gh","--version"],"",signal)
if(version.code!==0)
return{status:"missing",message:"Install GitHub CLI for direct sending, or open the browser."}
const auth=await run(["gh","auth","status","--active","--hostname","github.com"],"",signal)
if(auth.code!==0)
return{status:"unauthenticated",message:"Sign in with gh auth login, or open the browser."}
const help=await run(["gh","issue","create","--help"],"",signal)
return help.code===0&&help.stdout.includes("--type")?{status:"ready",message:"Ready to send through your authenticated GitHub CLI."}:{status:"unsupported",message:"Update gh to support the Bug issue type, or use the browser."}},async send(draft,signal){const result=await run(["gh","issue","create","--repo",`github.com/${BUG_REPORT_REPOSITORY}`,"--type","Bug",`--title=${draft.title.trim()}`,"--body-file","-"],draft.body,signal)
const url=/^https:\/\/github\.com\/St1ggy\/opencode-navigator\/issues\/\d+\s*$/m.exec(result.stdout)?.[0].trim()
if(url)
return result.code===0?{status:"created",message:"Bug report created.",url}:{status:"partial",message:"Issue created; open it to review the Bug type.",url}
if(result.timedOut||![-1,4,127].includes(result.code))
return{status:"uncertain",message:"Outcome unknown. Check GitHub before sending again."}
return{status:"failed",message:"Could not send. Check GitHub access, then retry."}}}}
var runGitHubCommand=(command,input,signal)=>runProcessCommand(command,input,signal,15000,{GH_PROMPT_DISABLED:"1",GH_HOST:"github.com",GH_PAGER:"cat"
})
function createGitHubBugReportTransport2(open,run=runGitHubCommand){return createGitHubBugReportTransport(open,run)
}
function createBugReportController(environment,transport=createGitHubBugReportTransport2(openExternalUrl),signal){return createBugReportModel(environment,transport,signal)
}
import {createMemo as createMemo2} from "solid-js"
import {supportsSidebarSection} from "./tui.js"
import {getNavigatorAboutServices} from "./tui.js"
function aboutSettingsOptions(api,icons){const service=getNavigatorAboutServices(api)
const state=service?.checkState()
const action=navigatorUpdateAction({checking:service?.checking()??false,busy:!service||service.updating(),available:state?.status==="available",latest:state?.latest,restart:service?.installed?.(),progress:service?.installation?.navigatorProgress()
})
const icon=action.kind==="update"?"update":"retry"
return [{title:`${icons.icon(icon)} ${action.label}`,value:"about:check",description:action.detail,disabled:action.kind==="waiting"||action.kind==="restart"
},{title:`${icons.icon("history")} Changelog by version\u2026`,value:"about:changelog",description:"Browse the bundled release history",disabled:!service
},{title:`${icons.icon("bug")} Report a bug\u2026`,value:"about:bug-report",description:"Edit a Bug report; send with gh or open your browser",disabled:!service
}]
}
import {supportsPermissionMode} from "./tui.js"
function behaviorSettingsOptions(api,preferences,icons){const permission=preferences.autoApprovePermissions()
const permissionDescription=permission?"on for new sessions":"off for new sessions"
return [...supportsPermissionMode(api)?[{title:`${icons.icon(permission === true ? "checked" : "unchecked")} Default auto-approve permissions`,value:"auto_approve_permissions",description:permission===undefined?"follow OpenCode startup mode":permissionDescription
}]:[],{title:`${icons.icon(preferences.selectedStartInChat() ? "checked" : "unchecked")} Start new sessions in chat`,value:"start_in_chat",description:preferences.selectedStartInChat()?"skip Home \xB7 on":"show Home \xB7 off"
},{title:`${icons.icon(preferences.selectedPersistMcp() ? "checked" : "unchecked")} Remember MCP states`,value:"persist_mcp",description:preferences.selectedPersistMcp()?"on":"off"
},{title:`${icons.icon("settings")} Icon style`,value:"lsp_icon_style",description:preferences.selectedLspIconStyle()==="nerd"?"Nerd Font":"Text fallback"
},{title:`${icons.icon(preferences.selectedCornerFont() ? "checked" : "unchecked")} Multiline corner font`,value:"corner_font",description:preferences.selectedCornerFont()?"Installed":"Not installed \xB7 rectangular highlights"
},{title:`${icons.icon("sections")} Row density`,value:"row_density",description:preferences.selectedRowDensity()==="compact"?"Compact":"Comfortable"
},{title:`${icons.icon("sections")} Sidebar shortcut`,value:"toggle_key",description:preferences.selectedToggleKey()
},{title:`${icons.icon("selected")} Focus shortcut`,value:"focus_key",description:preferences.selectedFocusKey()
},{title:`${icons.icon("search")} Search Everything shortcut`,value:"search_key",description:preferences.selectedSearchKey?.()??DEFAULT_SEARCH_KEY
},{title:`${icons.icon("retry")} Limits refresh interval`,value:"limits_refresh",description:`${preferences.selectedLimitsRefreshMinutes()} min \xB7 minimum 1 min`
},{title:`${icons.icon("sections")} Toolbar overflow`,value:"toolbar_overflow",description:preferences.selectedToolbarOverflow?.()==="wrap"?"Wrap into rows":"Single row with More menu"
},{title:`${icons.icon("edit")} Pinned toolbar\u2026`,value:"toolbar_manager",description:"Add, reorder, or configure action and Skill buttons"
},{title:`${icons.icon("mcp")} Code Mode activity`,value:"code_mode_placement",description:preferences.selectedCodeModePlacement()==="mcp"?"Inside MCP":"Separate section"
}]
}
import {supportsTitleVisibility} from "./tui.js"
function titleVisibilityOptions(api,preferences,icons){if(!supportsTitleVisibility(api))
return []
const title=preferences.selectedShowSessionTitle()
const date=preferences.selectedShowSessionDate()
return [{title:`${icons.icon(title ? "checked" : "unchecked")} Session title`,value:"session_title",description:title?"visible":"hidden"
},{title:`${icons.icon(date ? "checked" : "unchecked")} Creation date`,value:"session_date",description:date?"visible":"hidden"
}]
}
function createSettingsGroups(api,preferences,icons){const supportedSections=()=>SIDEBAR_SECTIONS.filter((name)=>supportsSidebarSection(api,name))
const groups=createMemo2(()=>[{id:"about",tab:"About",title:"About Navigator",options:aboutSettingsOptions(api,icons)},{id:"scope",tab:"Scope",title:"Preference scope",options:[{title:`${icons.icon(preferences.preferenceScope() === "global" ? "radioOn" : "radioOff")} Global`,value:"scope:global",description:"applies to every worktree"
},{title:`${icons.icon(preferences.preferenceScope() === "worktree" ? "radioOn" : "radioOff")} Current worktree`,value:"scope:worktree",description:preferences.canUseWorktreeScope()?preferences.preferenceScopeLabel():"unavailable outside a worktree"
}]
},{id:"presets",tab:"Presets",title:"Layout presets",options:[...Object.keys(preferences.layoutPresets()).sort((left,right)=>left.localeCompare(right)).map((name)=>({title:`${icons.icon("presets")} ${name}`,value:`preset:custom:${encodeURIComponent(name)}`,description:preferences.workspaceProfiles?.()[name]?`profile \xB7 ${preferences.workspaceProfiles()[name]}`:"enter to apply or edit"
})),{title:`${icons.icon("add")} Save as\u2026`,value:"save_preset",description:"create a preset from the current layout"
}]
},{id:"sections",tab:"Sections",title:"Sections & order",options:[...titleVisibilityOptions(api,preferences,icons),...preferences.selectedSectionOrder().filter((name)=>supportsSidebarSection(api,name)).map((name,index)=>{const section=SECTION_DEFINITIONS.find((candidate)=>candidate.name===name)
return{title:`${icons.icon(preferences.selectedSections()[section.name] ? "checked" : "unchecked")} ${index + 1}. ${icons.section(section.name)} ${section.label}`,value:section.name,description:preferences.selectedSections()[section.name]?"visible":"hidden"
}})]
},{id:"behavior",tab:"Behavior",title:"Behavior",options:behaviorSettingsOptions(api,preferences,icons)
},{id:"defaults",tab:"Defaults",title:"Defaults & help",options:[{title:`${icons.icon("save")} Save current layout as default`,value:"save_layout",description:`${supportedSections().filter((name) => preferences.selectedSections()[name]).length} visible \xB7 ${supportedSections().filter((name) => preferences.selectedExpanded()[name]).length} expanded`
},{title:`${icons.icon("export")} Copy portable settings`,value:"export_settings",description:"versioned layout and MCP JSON"
},{title:`${icons.icon("add")} Import portable settings\u2026`,value:"import_settings",description:"preview pasted JSON before applying"
},{title:`${icons.icon("retry")} Reload settings from file`,value:"reload_settings",description:"sync saved changes from other OpenCode sessions"
},{title:`${icons.icon("reset")} Restore configured layout`,value:"reset_sections",description:"visibility and expansion"
},{title:`${icons.icon("reset")} Restore configured behavior`,value:"reset_settings",description:"startup, MCP memory, icons, shortcuts, limits, actions"
},{title:`${icons.icon("reset")} Clear remembered MCP states`,value:"reset_mcp",description:`scope: ${preferences.preferenceScopeLabel()}`
},{title:`${icons.section("skills")} Manage trusted skills`,value:"trusted_skills",description:`${preferences.skippedSkillCount()} trusted`
},{title:`${icons.icon("help")} Open quick setup guide`,value:"wizard",description:"tips and section settings"
}]
}])
const orderedGroups=createMemo2(()=>["sections","scope","presets","behavior","defaults","about"].map((id)=>groups().find((group)=>group.id===id)))
return orderedGroups
}
function registerSettingsKeymap(input){return input.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${PLUGIN_ID}.settings.previous`,run:()=>input.move(-1)},{name:`${PLUGIN_ID}.settings.next`,run:()=>input.move(1)},{name:`${PLUGIN_ID}.settings.select`,run:()=>input.select()},{name:`${PLUGIN_ID}.settings.groups`,run:()=>{if(input.activeGroup()!=="sections")
return
if(input.options()[input.active()]?.value==="mcp")
input.openMcpGroups()
if(input.options()[input.active()]?.value==="skills")
input.openSkillGroups()
}},{name:`${PLUGIN_ID}.settings.quick-actions`,run:()=>{if(input.activeGroup()==="sections"&&input.options()[input.active()]?.value==="quick_actions")
input.openQuickActions()
}},{name:`${PLUGIN_ID}.settings.item-limit`,run:()=>{const section=input.options()[input.active()]?.value
if(input.activeGroup()==="sections"&&SIDEBAR_SECTIONS.includes(section))
input.openLimitPrompt(section)
}},{name:`${PLUGIN_ID}.settings.previous-tab`,run:()=>input.switchGroup(-1)},{name:`${PLUGIN_ID}.settings.next-tab`,run:()=>input.switchGroup(1)},{name:`${PLUGIN_ID}.settings.move-up`,run:()=>input.reorder(input.options()[input.active()]?.value,-1)},{name:`${PLUGIN_ID}.settings.move-down`,run:()=>input.reorder(input.options()[input.active()]?.value,1)}],bindings:[{key:"up",cmd:`${PLUGIN_ID}.settings.previous`},{key:"down",cmd:`${PLUGIN_ID}.settings.next`},{key:"tab",cmd:`${PLUGIN_ID}.settings.next-tab`},{key:"shift+tab",cmd:`${PLUGIN_ID}.settings.previous-tab`},{key:"space",cmd:`${PLUGIN_ID}.settings.select`},{key:"return",cmd:`${PLUGIN_ID}.settings.select`},{key:"l",cmd:`${PLUGIN_ID}.settings.item-limit`},{key:"a",cmd:`${PLUGIN_ID}.settings.quick-actions`},{key:"g",cmd:`${PLUGIN_ID}.settings.groups`},{key:"left",cmd:`${PLUGIN_ID}.settings.move-up`},{key:"right",cmd:`${PLUGIN_ID}.settings.move-down`},{key:"shift+up",cmd:`${PLUGIN_ID}.settings.move-up`},{key:"shift+down",cmd:`${PLUGIN_ID}.settings.move-down`}]
})
}
import {useRenderer} from "@opentui/solid"
import {createEffect as createEffect2,onCleanup as onCleanup3} from "solid-js"
function useSettingsReveal(input){const renderer=useRenderer()
let pending=true
createEffect2(()=>{input.active()
input.group()
pending=true
})
const reveal=()=>{if(!pending)
return
const body=input.body()
const option=input.options()[input.active()]
if(!body||body.isDestroyed||body.scrollHeight===0||!option)
return
pending=false
body.scrollChildIntoView(input.optionId(option.value))
}
renderer.on("frame",reveal)
onCleanup3(()=>renderer.off("frame",reveal))
}
import {createComponent as _$createComponent7} from "@opentui/solid"
import {setProp as _$setProp7} from "@opentui/solid"
import {effect as _$effect7} from "@opentui/solid"
import {createTextNode as _$createTextNode6} from "@opentui/solid"
import {insertNode as _$insertNode6} from "@opentui/solid"
import {createElement as _$createElement7} from "@opentui/solid"
import {createComponent as _$createComponent6} from "@opentui/solid"
import {createTextNode as _$createTextNode4} from "@opentui/solid"
import {insertNode as _$insertNode4} from "@opentui/solid"
import {effect as _$effect5} from "@opentui/solid"
import {insert as _$insert4} from "@opentui/solid"
import {memo as _$memo} from "@opentui/solid"
import {setProp as _$setProp5} from "@opentui/solid"
import {createElement as _$createElement5} from "@opentui/solid"
import {createComponent as _$createComponent5} from "@opentui/solid"
import {Show as Show2,onCleanup as onCleanup5,onMount as onMount2} from "solid-js"
import {DialogAction as DialogAction3,DialogHeader as DialogHeader4,DialogSurface as DialogSurface4,SelectionMenu,useDialogState as useDialogState3,useDialogs as useDialogs3} from "./tui.js"
import {insert as _$insert3} from "@opentui/solid"
import {use as _$use4} from "@opentui/solid"
import {setProp as _$setProp4} from "@opentui/solid"
import {effect as _$effect4} from "@opentui/solid"
import {createTextNode as _$createTextNode3} from "@opentui/solid"
import {insertNode as _$insertNode3} from "@opentui/solid"
import {createElement as _$createElement4} from "@opentui/solid"
import {createComponent as _$createComponent4} from "@opentui/solid"
import {useTerminalDimensions as useTerminalDimensions3} from "@opentui/solid"
import {For as For2,Show,onCleanup as onCleanup4} from "solid-js"
import {DialogHeader as DialogHeader3,DialogSurface as DialogSurface3,useDialogScroll,useDialogs as useDialogs2,useIcons} from "./tui.js"
function ChangelogVersionDialog(props){const dialogs=useDialogs2(props.api)
const icons=useIcons()
const dimensions=useTerminalDimensions3()
const scroll=useDialogScroll()
let body
const keys=["up","down","pageup","pagedown"]
const unregister=props.api.keymap.registerLayer({mode:"modal",commands:keys.map((_key,index)=>({name:`opencode-navigator.changelog.scroll.${index}`,run:()=>body?.scrollBy([-1,1,-8,8][index])
})),bindings:keys.map((key,index)=>({key,cmd:`opencode-navigator.changelog.scroll.${index}`
}))
})
onCleanup4(unregister)
return _$createComponent4(DialogSurface3,{get api(){return props.api
},lift:true,get children(){return [_$createComponent4(DialogHeader3,{get api(){return props.api
},get title(){return `Navigator ${props.entry.version}`
},get onBack(){return dialogs.back
}}),(()=>{var _el$=_$createElement4("text")
_$insertNode3(_el$,_$createTextNode3(`Release notes`))
_$effect4((_$p)=>_$setProp4(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})(),(()=>{var _el$3=_$createElement4("scrollbox"),_el$4=_$createElement4("box")
_$insertNode3(_el$3,_el$4)
_$use4((node)=>{body=node
scroll.ref(node)
},_el$3)
_$setProp4(_el$3,"id","opencode-navigator.changelog.body")
_$setProp4(_el$3,"scrollX",false)
_$setProp4(_el$4,"gap",1)
_$setProp4(_el$4,"paddingRight",1)
_$insert3(_el$4,_$createComponent4(Show,{get when(){return props.entry.changes.length>0
},get fallback(){return(()=>{var _el$8=_$createElement4("text")
_$insertNode3(_el$8,_$createTextNode3(`No user-facing changes in this version.`))
_$effect4((_$p)=>_$setProp4(_el$8,"fg",props.api.theme.current.textMuted,_$p))
return _el$8
})()
},get children(){return _$createComponent4(For2,{get each(){return props.entry.changes
},children:(change)=>(()=>{var _el$0=_$createElement4("text"),_el$1=_$createTextNode3(` `)
_$insertNode3(_el$0,_el$1)
_$setProp4(_el$0,"wrapMode","word")
_$insert3(_el$0,()=>icons.icon("selected"),_el$1)
_$insert3(_el$0,change,null)
_$effect4((_$p)=>_$setProp4(_el$0,"fg",props.api.theme.current.text,_$p))
return _el$0
})()
})
}}))
_$effect4((_$p)=>_$setProp4(_el$3,"height",Math.max(3,Math.min(16,dimensions().height-13)),_$p))
return _el$3
})(),(()=>{var _el$5=_$createElement4("text"),_el$6=_$createTextNode3(` scroll \xB7 `),_el$7=_$createTextNode3(` back`)
_$insertNode3(_el$5,_el$6)
_$insertNode3(_el$5,_el$7)
_$insert3(_el$5,()=>icons.key("up/down"),_el$6)
_$insert3(_el$5,()=>icons.key("esc"),_el$7)
_$effect4((_$p)=>_$setProp4(_el$5,"fg",props.api.theme.current.textMuted,_$p))
return _el$5
})()]
}})
}
function ChangelogVersionsDialog(props){const dialogs=useDialogs3(props.api)
const [entries,setEntries]=useDialogState3("releases",undefined)
const [error,setError]=useDialogState3("read-error","")
let disposed=false
const load=async ()=>{setError("")
try{const result=await props.service.changelog()
if(!disposed)
setEntries(result.filter((entry)=>!isNewerVersion(entry.version,props.service.navigatorVersion)))
} catch{if(!disposed)
setError("Could not read the bundled changelog. Retry to read it again.")
}}
onMount2(()=>{if(!entries())
load()
})
onCleanup5(()=>{disposed=true
})
const unregister=props.api.keymap.registerLayer({mode:"modal",commands:[{name:"opencode-navigator.changelog.retry",enabled:()=>Boolean(error())&&!entries(),run:()=>void load()
}],bindings:[{key:"return",cmd:"opencode-navigator.changelog.retry"
}]
})
onCleanup5(unregister)
return _$createComponent5(Show2,{get when(){return entries()
},get fallback(){return _$createComponent5(DialogSurface4,{get api(){return props.api
},lift:true,get children(){return [_$createComponent5(DialogHeader4,{get api(){return props.api
},title:"Navigator changelog",get onBack(){return dialogs.back
}}),(()=>{var _el$=_$createElement5("text")
_$setProp5(_el$,"wrapMode","word")
_$insert4(_el$,()=>error()||"Loading bundled release notes\u2026")
_$effect5((_$p)=>_$setProp5(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})(),_$createComponent5(Show2,{get when(){return error()
},get children(){return _$createComponent5(DialogAction3,{get api(){return props.api
},id:"opencode-navigator.changelog.retry",label:"Retry",icon:"retry",selected:true,onSelect:()=>{},onActivate:()=>void load()
})
}})]
}})
},children:(versions)=>_$createComponent5(Show2,{get when(){return versions().length>0
},get fallback(){return _$createComponent5(DialogSurface4,{get api(){return props.api
},lift:true,get children(){return [_$createComponent5(DialogHeader4,{get api(){return props.api
},title:"Navigator changelog",get onBack(){return dialogs.back
}}),(()=>{var _el$2=_$createElement5("text")
_$insertNode4(_el$2,_$createTextNode4(`No release notes are bundled with this installation.`))
_$effect5((_$p)=>_$setProp5(_el$2,"fg",props.api.theme.current.textMuted,_$p))
return _el$2
})()]
}})
},get children(){return _$createComponent5(SelectionMenu,{get api(){return props.api
},title:"Navigator changelog",get options(){return versions().map((entry)=>({title:`Navigator ${entry.version}`,value:entry.version,description:entry.changes.length>0?`${entry.changes.length} changes`:"No user-facing changes"
}))
},onSelect:(option)=>{const entry=versions().find((item)=>item.version===option.value)
if(entry)
dialogs.open(()=>_$createComponent5(ChangelogVersionDialog,{get api(){return props.api
},entry
}))
}})
}})
})
}
import {getNavigatorAboutServices as getNavigatorAboutServices2} from "./tui.js"
function selectAboutAction(api,dialogs,value,openBugReport){const service=getNavigatorAboutServices2(api)
if(!service)
return
switch(value){case "about:check":{if(!service.checking()&&!service.updating()&&!service.installed?.()){if(service.checkState().status==="available")
service.update(dialogs)
else
service.check()
}
break
}
case "about:update":{if(service.checkState().status==="available"&&!service.updating())
service.update(dialogs)
break
}
case "about:changelog":{dialogs.open(()=>_$createComponent6(ChangelogVersionsDialog,{api,service
}))
break
}
case "about:bug-report":{openBugReport()
break
}}}
import {setProp as _$setProp6} from "@opentui/solid"
import {effect as _$effect6} from "@opentui/solid"
import {createTextNode as _$createTextNode5} from "@opentui/solid"
import {insertNode as _$insertNode5} from "@opentui/solid"
import {createElement as _$createElement6} from "@opentui/solid"
function openLimitsRefreshPrompt(api,preferences,dialogs){const scope=preferences.preferenceScopeLabel()
dialogs.prompt({title:"Limits refresh interval",description:()=>(()=>{var _el$=_$createElement6("text")
_$insertNode5(_el$,_$createTextNode5(`Automatic refresh in minutes (minimum 1; default 5). Manual Refresh stays immediate.`))
_$effect6((_$p)=>_$setProp6(_el$,"fg",api.theme.current.textMuted,_$p))
return _el$
})(),value:String(preferences.selectedLimitsRefreshMinutes()),onConfirm(value){if(preferences.preferenceScopeLabel()!==scope)
throw new Error("Preference scope changed; reopen this setting")
if(!/^\d+$/.test(value.trim()))
throw new Error("Enter whole minutes (at least 1 minute)")
preferences.setLimitsRefreshMinutes(Number(value))
dialogs.back()
}})
}
function createSettingsSelection(input){const dialogClosed=()=>("open" in input.api.ui.dialog)&&!input.api.ui.dialog.open
function openLimitPrompt(section){const index=input.options().findIndex((option)=>option.value===section)
if(index!==-1)
input.setActive(index)
input.dialogs.prompt({title:`${SECTION_DEFINITIONS.find((item) => item.name === section).label} item limit`,description:()=>(()=>{var _el$=_$createElement7("text")
_$insertNode6(_el$,_$createTextNode6(`Visible items before Show all. Enter 0 for All.`))
_$effect7((_$p)=>_$setProp7(_el$,"fg",input.api.theme.current.textMuted,_$p))
return _el$
})(),value:String(input.preferences.selectedSectionItemLimit(section)),onConfirm(value){if(!/^\d+$/.test(value.trim()))
throw new Error("Enter a non-negative whole number (0 for All)")
input.preferences.setSectionItemLimit(section,Number(value))
input.dialogs.back()
}})
}
function openShortcut(value){const bindings={toggle_key:{title:"Sidebar shortcut",get:input.preferences.selectedToggleKey,set:input.preferences.setToggleKey
},focus_key:{title:"Focus shortcut",get:input.preferences.selectedFocusKey,set:input.preferences.setFocusKey
},search_key:{title:"Search Everything shortcut",get:input.preferences.selectedSearchKey,set:input.preferences.setSearchKey
}}
const binding=bindings[value]
input.dialogs.prompt({title:binding.title,description:()=>(()=>{var _el$3=_$createElement7("text")
_$insertNode6(_el$3,_$createTextNode6(`Use OpenCode key syntax, for example alt+s.`))
_$effect7((_$p)=>_$setProp7(_el$3,"fg",input.api.theme.current.textMuted,_$p))
return _el$3
})(),value:binding.get(),onConfirm(key){binding.set(key)
input.dialogs.back()
}})
}
function saveLayout(){input.preferences.saveLayoutAsDefault().then(()=>input.api.ui.toast({variant:"success",title:"Navigator settings",message:"Current layout saved as default",duration:3000
})).catch((error)=>input.api.ui.toast({variant:"error",title:"Navigator settings",message:error instanceof Error?error.message:"Failed to save the default layout",duration:5000
}))
}
function exportSettings(){const copied=input.api.renderer.copyToClipboardOSC52(input.preferences.exportPortableSettings())
input.api.ui.toast({variant:copied?"success":"warning",title:"Portable settings",message:copied?"Layout, MCP, and toolbar overflow copied as JSON":"Terminal clipboard is unavailable",duration:4000
})
}
function importSettings(){const path=import.meta.url.includes("/dist/")?"./settings-import.js":"../ui/settings-import-dialog"
import(path).then((module)=>{if(!dialogClosed())
module.openSettingsImport(input)
}).catch((error)=>input.api.ui.toast({variant:"error",title:"Portable settings",message:String(error)
}))
}
function select(value=input.options()[input.active()]?.value){if(!value)
return
if(input.options().find((option)=>option.value===value)?.disabled)
return
if(value.startsWith("about:")){selectAboutAction(input.api,input.dialogs,value,input.openBugReport)
return
}
const index=input.options().findIndex((option)=>option.value===value)
if(index!==-1)
input.setActive(index)
if(value==="scope:global"||value==="scope:worktree")
input.preferences.setPreferenceScope(value==="scope:global"?"global":"worktree")
else if(value.startsWith("preset:custom:"))
input.openPreset(decodeURIComponent(value.slice("preset:custom:".length)))
else
switch(value){case "toolbar_manager":{openToolbarManager2(input)
break
}
case "toolbar_overflow":{input.preferences.toggleToolbarOverflow()
break
}
case "code_mode_placement":{input.preferences.toggleCodeModePlacement()
break
}
case "save_preset":{input.promptPreset()
break
}
case "save_layout":{saveLayout()
break
}
case "export_settings":{exportSettings()
break
}
case "import_settings":{importSettings()
break
}
case "reload_settings":{input.preferences.reloadFromFile().then(()=>input.api.ui.toast({variant:"success",title:"Navigator settings",message:"Saved settings reloaded",duration:3000
})).catch((error)=>input.api.ui.toast({variant:"error",title:"Navigator settings",message:error instanceof Error?error.message:"Could not reload saved settings",duration:5000
}))
break
}
case "reset_sections":{input.preferences.resetSections()
break
}
case "session_title":{input.preferences.toggleSessionTitleVisibility()
break
}
case "session_date":{input.preferences.toggleSessionDateVisibility()
break
}
case "persist_mcp":{input.preferences.toggleMcpPersistence()
break
}
case "limits_refresh":{openLimitsRefreshPrompt(input.api,input.preferences,input.dialogs)
break
}
case "start_in_chat":{input.preferences.toggleStartInChat()
break
}
case "auto_approve_permissions":{input.preferences.setAutoApprovePermissions(input.preferences.autoApprovePermissions()!==true)
break
}
case "lsp_icon_style":{input.preferences.toggleLspIconStyle()
break
}
case "corner_font":{input.preferences.toggleCornerFont()
break
}
case "row_density":{input.preferences.toggleRowDensity()
break
}
case "toggle_key":{openShortcut("toggle_key")
break
}
case "focus_key":{openShortcut("focus_key")
break
}
case "search_key":{openShortcut("search_key")
break
}
case "reset_settings":{input.preferences.resetPluginSettings()
break
}
case "reset_mcp":{input.preferences.resetMcpStates()
break
}
case "trusted_skills":{const path=import.meta.url.includes("/dist/")?"./trusted-skills.js":"../ui/trusted-skills-dialog"
import(path).then((module)=>{if(dialogClosed())
return
const{TrustedSkillsDialog
}=module
input.dialogs.open(()=>_$createComponent7(TrustedSkillsDialog,{get api(){return input.api
},get preferences(){return input.preferences
}}))
}).catch((error)=>input.api.ui.toast({variant:"error",title:"Trusted skills",message:String(error)
}))
break
}
case "wizard":{input.dialogs.open(()=>_$createComponent7(FirstRunWizard2,{get api(){return input.api
},get preferences(){return input.preferences
}}))
break
}
default:{input.preferences.toggleSelectedSection(value)
}}}
function openQuickActions(){input.setActive(input.options().findIndex((option)=>option.value==="quick_actions"))
const path=import.meta.url.includes("/dist/")?"./quick-actions-settings.js":"../ui/quick-actions-dialog"
import(path).then((module)=>{if(dialogClosed())
return
const{QuickActionsDialog
}=module
input.dialogs.open(()=>_$createComponent7(QuickActionsDialog,{get api(){return input.api
},get preferences(){return input.preferences
}}))
}).catch((error)=>{input.api.ui.toast({variant:"error",title:"Quick actions",message:String(error),duration:4000
})
})
}
function openMcpGroups(){if(!input.mcp)
return
input.setActive(input.options().findIndex((option)=>option.value==="mcp"))
const path=import.meta.url.includes("/dist/")?"./mcp-groups.js":"../ui/mcp-groups-dialog"
import(path).then((module)=>{if(dialogClosed())
return
const{McpGroupsDialog
}=module
input.dialogs.open(()=>_$createComponent7(McpGroupsDialog,{get api(){return input.api
},get preferences(){return input.preferences
},get mcp(){return input.mcp
}}))
}).catch((error)=>{input.api.ui.toast({variant:"error",title:"MCP groups",message:String(error),duration:4000
})
})
}
function openSkillGroups(){if(!input.skills)
return
input.setActive(input.options().findIndex((option)=>option.value==="skills"))
const path=import.meta.url.includes("/dist/")?"./skill-groups.js":"../ui/skill-groups-dialog"
import(path).then((module)=>{if(dialogClosed())
return
const{SkillGroupsDialog
}=module
input.dialogs.open(()=>_$createComponent7(SkillGroupsDialog,{get api(){return input.api
},get preferences(){return input.preferences
},get skills(){return input.skills
}}))
}).catch((error)=>{input.api.ui.toast({variant:"error",title:"Skill groups",message:String(error),duration:4000
})
})
}
return{openLimitPrompt,openMcpGroups,openSkillGroups,openQuickActions,select
}}
function createSettingsDialogController(props){let body
const theme=()=>props.api.theme.current
const icons=useIcons2()
const dialogs=useDialogs4(props.api)
const [report,setReport]=useDialogState4("bug-report",undefined)
const scroll=useDialogScroll2()
const dimensions=useTerminalDimensions4()
const bodyHeight=createMemo3(()=>Math.max(4,Math.floor(dimensions().height*0.75)-10))
const orderedGroups=createSettingsGroups(props.api,props.preferences,icons)
const initialGroup=orderedGroups().find((group)=>group.options.some((option)=>option.value===props.activeValue))
const [activeGroup,setActiveGroup]=useDialogState4("tab",initialGroup?.id??orderedGroups()[0].id)
const options=createMemo3(()=>orderedGroups().find((group)=>group.id===activeGroup())?.options??[])
const optionId=(value)=>`${PLUGIN_ID}.settings.${value}`
const initialActive=options().findIndex((option)=>option.value===props.activeValue)
const [active,setActive]=useDialogState4("selection",Math.max(0,initialActive))
useSettingsReveal({body:()=>body,options,active,group:activeGroup,optionId
})
createEffect3(()=>{if(active()>=options().length)
setActive(Math.max(0,options().length-1))
})
const contentHeight=createMemo3(()=>Math.min(bodyHeight(),Math.max(1,options().length*2-1 + (activeGroup()==="about"?5:0))))
const footerHint=createMemo3(()=>{const common=`${icons.key("tab")} switch \xB7 ${icons.key("up/down")} navigate`
if(activeGroup()==="sections")
return `${common} \xB7 ${icons.key("enter")} toggle \xB7 l item limit${options()[active()]?.value === "quick_actions" ? " \xB7 a actions" : ""}${["mcp", "skills"].includes(options()[active()]?.value ?? "") ? " \xB7 g groups" : ""} \xB7 ${icons.key("left/right")} or ${icons.key("shift+up/down")} reorder`
if(activeGroup()==="presets")
return `${common} \xB7 ${icons.key("enter")} manage`
if(activeGroup()==="behavior")
return `${common} \xB7 ${icons.key("enter")} change`
if(activeGroup()==="defaults")
return `${common} \xB7 ${icons.key("enter")} run`
return `${common} \xB7 ${icons.key("enter")} select`
})
function move(offset){const next=(active() + offset + options().length)%options().length
setActive(next)
const option=options()[next]
if(option)
body?.scrollChildIntoView(optionId(option.value))
}
function switchGroup(offset){const index=orderedGroups().findIndex((group)=>group.id===activeGroup())
const group=orderedGroups()[(index + offset + orderedGroups().length)%orderedGroups().length]
setActiveGroup(group.id)
setActive(0)
queueMicrotask(()=>{const option=options()[0]
if(option)
body?.scrollChildIntoView(optionId(option.value))
})
}
function reorder(value,direction){if(!value||!SIDEBAR_SECTIONS.includes(value))
return
props.preferences.moveSelectedSection(value,direction)
queueMicrotask(()=>{const next=options().findIndex((candidate)=>candidate.value===value)
if(next===-1)
return
setActive(next)
body?.scrollChildIntoView(optionId(value))
})
}
function runPresetAction(action,name){const path=import.meta.url.includes("/dist/")?"./layout-preset-actions.js":"./layout-preset-actions"
import(path).then((module)=>{if("open" in props.api.ui.dialog&&!props.api.ui.dialog.open)
return
const factory=module.createLayoutPresetActions
const actions=factory({api:props.api,preferences:props.preferences,mcp:props.mcp,dialogs
})
if(action==="open"&&name)
actions.open(name)
else
actions.prompt()
}).catch((error)=>props.api.ui.toast({variant:"error",title:"Layout presets",message:String(error)
}))
}
const selection=createSettingsSelection({api:props.api,preferences:props.preferences,mcp:props.mcp,skills:props.skills,dialogs,options,active,setActive,openPreset:(name)=>runPresetAction("open",name),promptPreset:()=>runPresetAction("prompt"),openBugReport(){let controller=report()
if(!controller){const service=getNavigatorAboutServices3(props.api)
if(!service)
return
controller=createBugReportController({navigatorVersion:service.navigatorVersion,openCodeVersion:service.openCodeVersion,platform:process.platform,runtime:`Bun ${Bun.version}`
},service.bugReportTransport,props.api.lifecycle.signal)
setReport(controller)
}
const selected=controller
dialogs.open(()=>_$createComponent8(BugReportDialog,{get api(){return props.api
},controller:selected
}))
}})
const unregister=registerSettingsKeymap({api:props.api,active,activeGroup,options,move,switchGroup,reorder,select:selection.select,openQuickActions:selection.openQuickActions,openMcpGroups:selection.openMcpGroups,openSkillGroups:selection.openSkillGroups,openLimitPrompt:selection.openLimitPrompt
})
onCleanup6(unregister)
return{active,activeGroup,contentHeight,dialogs,footerHint,icons,openLimitPrompt:selection.openLimitPrompt,openQuickActions:selection.openQuickActions,openMcpGroups:selection.openMcpGroups,openSkillGroups:selection.openSkillGroups,options,optionId,orderedGroups,reorder,select:selection.select,setActive,setActiveGroup,setBody(node){body=node
scroll.ref(node)
},restoreScroll:scroll.restore,saveScroll:scroll.save,theme
}}
import {effect as _$effect8} from "@opentui/solid"
import {createComponent as _$createComponent9} from "@opentui/solid"
import {insert as _$insert5} from "@opentui/solid"
import {createTextNode as _$createTextNode7} from "@opentui/solid"
import {insertNode as _$insertNode7} from "@opentui/solid"
import {memo as _$memo2} from "@opentui/solid"
import {setProp as _$setProp8} from "@opentui/solid"
import {createElement as _$createElement8} from "@opentui/solid"
import {TextAttributes} from "@opentui/core"
import {Show as Show3} from "solid-js"
import {getNavigatorAboutServices as getNavigatorAboutServices4} from "./tui.js"
function AboutVersionStatus(props){const service=()=>getNavigatorAboutServices4(props.api)
const status=()=>{const state=service()?.checkState()
if(!state)
return "Version information is loading\u2026"
switch(state.status){case "checking":{return "Checking for Navigator updates\u2026"
}
case "current":{return "Navigator is up to date."
}
case "available":{return `Navigator ${state.latest} is available.`
}
case "error":{return "Could not check updates. Check again to retry."
}
case "idle":{return "Updates have not been checked yet."
}}}
return(()=>{var _el$=_$createElement8("box"),_el$2=_$createElement8("text"),_el$3=_$createTextNode7(`Navigator `),_el$4=_$createElement8("text"),_el$5=_$createTextNode7(`OpenCode `),_el$6=_$createElement8("text"),_el$7=_$createElement8("text")
_$insertNode7(_el$,_el$2)
_$insertNode7(_el$,_el$4)
_$insertNode7(_el$,_el$6)
_$insertNode7(_el$,_el$7)
_$setProp8(_el$,"width","100%")
_$setProp8(_el$,"minWidth",0)
_$setProp8(_el$,"gap",0)
_$insertNode7(_el$2,_el$3)
_$setProp8(_el$2,"height",1)
_$setProp8(_el$2,"truncate",true)
_$setProp8(_el$2,"wrapMode","none")
_$insert5(_el$2,()=>service()?.navigatorVersion??"version unavailable",null)
_$insertNode7(_el$4,_el$5)
_$setProp8(_el$4,"height",1)
_$setProp8(_el$4,"truncate",true)
_$setProp8(_el$4,"wrapMode","none")
_$insert5(_el$4,()=>service()?.openCodeVersion??props.api.app?.version??"version unavailable",null)
_$setProp8(_el$6,"height",1)
_$setProp8(_el$6,"truncate",true)
_$setProp8(_el$6,"wrapMode","none")
_$insert5(_el$6,()=>service()?.installation?.navigatorError()||(service()?.updating()?"Keep OpenCode open while Navigator updates.":status()))
_$setProp8(_el$7,"height",1)
_$setProp8(_el$7,"truncate",true)
_$setProp8(_el$7,"wrapMode","none")
_$insert5(_el$7,(()=>{var _c$=_$memo2(()=>!!service()?.checkState().checkedAt)
return()=>_c$()?`Last check: ${new Date(service().checkState().checkedAt).toLocaleTimeString()}`:"Check manually when needed."
})())
_$insert5(_el$,_$createComponent9(Show3,{get when(){return service()?.installed?.()
},children:(version)=>(()=>{var _el$8=_$createElement8("text"),_el$9=_$createTextNode7(`Restart OpenCode to use Navigator `),_el$0=_$createTextNode7(`.`)
_$insertNode7(_el$8,_el$9)
_$insertNode7(_el$8,_el$0)
_$setProp8(_el$8,"height",1)
_$setProp8(_el$8,"truncate",true)
_$setProp8(_el$8,"wrapMode","none")
_$insert5(_el$8,version,_el$0)
_$effect8((_$p)=>_$setProp8(_el$8,"fg",props.api.theme.current.textMuted,_$p))
return _el$8
})()
}),null)
_$effect8((_p$)=>{var _v$=TextAttributes.BOLD,_v$2=props.api.theme.current.text,_v$3=props.api.theme.current.textMuted,_v$4=service()?.checkState().status==="error"?props.api.theme.current.warning:props.api.theme.current.textMuted,_v$5=props.api.theme.current.textMuted
_v$!==_p$.e&&(_p$.e=_$setProp8(_el$2,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp8(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp8(_el$4,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp8(_el$6,"fg",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp8(_el$7,"fg",_v$5,_p$.i))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined
})
return _el$
})()
}
import {createComponent as _$createComponent10} from "@opentui/solid"
import {createTextNode as _$createTextNode8} from "@opentui/solid"
import {insertNode as _$insertNode8} from "@opentui/solid"
import {effect as _$effect9} from "@opentui/solid"
import {insert as _$insert6} from "@opentui/solid"
import {setProp as _$setProp9} from "@opentui/solid"
import {createElement as _$createElement9} from "@opentui/solid"
import {memo as _$memo3} from "@opentui/solid"
import {TextAttributes as TextAttributes2} from "@opentui/core"
import {Show as Show4} from "solid-js"
import {SelectionBox} from "./tui.js"
function SettingsOptionRow(props){const model=props.controller
const index=()=>model.options().findIndex((candidate)=>candidate.value===props.option.value)
const selected=()=>model.active()===index()
const section=()=>props.option.value
return _$createComponent10(SelectionBox,{get id(){return model.optionId(props.option.value)
},flexDirection:"row",gap:2,paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo3(()=>!!selected())()?model.theme().backgroundElement:undefined
},onMouseOver:()=>model.setActive(index()),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
if(!props.option.disabled)
model.select(props.option.value)
},get children(){return [(()=>{var _el$=_$createElement9("text")
_$setProp9(_el$,"flexShrink",0)
_$insert6(_el$,()=>props.option.title)
_$effect9((_p$)=>{var _v$=selected()?TextAttributes2.BOLD:undefined,_v$2=props.option.disabled?model.theme().textMuted:model.theme().text
_v$!==_p$.e&&(_p$.e=_$setProp9(_el$,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp9(_el$,"fg",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$
})(),(()=>{var _el$2=_$createElement9("text")
_$setProp9(_el$2,"flexGrow",1)
_$setProp9(_el$2,"minWidth",0)
_$setProp9(_el$2,"truncate",true)
_$setProp9(_el$2,"wrapMode","none")
_$insert6(_el$2,()=>props.option.description)
_$effect9((_$p)=>_$setProp9(_el$2,"fg",model.theme().borderSubtle,_$p))
return _el$2
})(),_$createComponent10(Show4,{get when(){return SIDEBAR_SECTIONS.includes(section())
},get children(){var _el$3=_$createElement9("box"),_el$8=_$createElement9("text"),_el$9=_$createTextNode8(` Items: `),_el$0=_$createElement9("text"),_el$1=_$createElement9("text")
_$insertNode8(_el$3,_el$8)
_$insertNode8(_el$3,_el$0)
_$insertNode8(_el$3,_el$1)
_$setProp9(_el$3,"flexDirection","row")
_$setProp9(_el$3,"flexShrink",0)
_$setProp9(_el$3,"gap",1)
_$insert6(_el$3,_$createComponent10(Show4,{get when(){return props.option.value==="quick_actions"
},get children(){var _el$4=_$createElement9("text"),_el$5=_$createTextNode8(` Actions`)
_$insertNode8(_el$4,_el$5)
_$setProp9(_el$4,"onMouseDown",(event)=>event.stopPropagation())
_$setProp9(_el$4,"onMouseUp",(event)=>{event.stopPropagation()
model.openQuickActions()
})
_$insert6(_el$4,()=>model.icons.icon("actions"),_el$5)
_$effect9((_$p)=>_$setProp9(_el$4,"fg",model.theme().accent,_$p))
return _el$4
}}),_el$8)
_$insert6(_el$3,_$createComponent10(Show4,{get when(){return props.option.value==="mcp"||props.option.value==="skills"
},get children(){var _el$6=_$createElement9("text"),_el$7=_$createTextNode8(` Groups`)
_$insertNode8(_el$6,_el$7)
_$setProp9(_el$6,"onMouseDown",(event)=>event.stopPropagation())
_$setProp9(_el$6,"onMouseUp",(event)=>{event.stopPropagation()
if(props.option.value==="skills")
model.openSkillGroups()
else
model.openMcpGroups()
})
_$insert6(_el$6,()=>model.icons.icon("sections"),_el$7)
_$effect9((_$p)=>_$setProp9(_el$6,"fg",model.theme().accent,_$p))
return _el$6
}}),_el$8)
_$insertNode8(_el$8,_el$9)
_$setProp9(_el$8,"onMouseDown",(event)=>event.stopPropagation())
_$setProp9(_el$8,"onMouseUp",(event)=>{event.stopPropagation()
model.openLimitPrompt(section())
})
_$insert6(_el$8,()=>model.icons.icon("todo"),_el$9)
_$insert6(_el$8,()=>props.preferences.selectedSectionItemLimit?.(section())||"All",null)
_$setProp9(_el$0,"onMouseDown",(event)=>{event.stopPropagation()
model.reorder(props.option.value,-1)
})
_$insert6(_el$0,()=>model.icons.icon("up"))
_$setProp9(_el$1,"onMouseDown",(event)=>{event.stopPropagation()
model.reorder(props.option.value,1)
})
_$insert6(_el$1,()=>model.icons.icon("down"))
_$effect9((_p$)=>{var _v$3=model.theme().accent,_v$4=model.theme().accent,_v$5=model.theme().accent
_v$3!==_p$.e&&(_p$.e=_$setProp9(_el$8,"fg",_v$3,_p$.e))
_v$4!==_p$.t&&(_p$.t=_$setProp9(_el$0,"fg",_v$4,_p$.t))
_v$5!==_p$.a&&(_p$.a=_$setProp9(_el$1,"fg",_v$5,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$3
}})]
}})
}
function SettingsDialog(props){const model=createSettingsDialogController(props)
return _$createComponent11(DialogSurface5,{get api(){return props.api
},get children(){return [(()=>{var _el$=_$createElement10("box"),_el$2=_$createElement10("text"),_el$3=_$createTextNode9(` Navigator settings`),_el$4=_$createElement10("text")
_$insertNode9(_el$,_el$2)
_$insertNode9(_el$,_el$4)
_$setProp10(_el$,"flexDirection","row")
_$setProp10(_el$,"justifyContent","space-between")
_$insertNode9(_el$2,_el$3)
_$insert7(_el$2,()=>model.icons.icon("settings"),_el$3)
_$setProp10(_el$4,"onMouseDown",(event)=>event.stopPropagation())
_$setProp10(_el$4,"onMouseUp",(event)=>{event.stopPropagation()
model.dialogs.back()
})
_$insert7(_el$4,()=>model.icons.key("esc"))
_$effect10((_p$)=>{var _v$=TextAttributes3.BOLD,_v$2=model.theme().text,_v$3=model.theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp10(_el$2,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp10(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp10(_el$4,"fg",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})(),(()=>{var _el$5=_$createElement10("text")
_$insert7(_el$5,()=>model.activeGroup()==="about"?"Version, updates, release history, and support.":"Adjust sections and behavior. Changes apply immediately.")
_$effect10((_$p)=>_$setProp10(_el$5,"fg",model.theme().textMuted,_$p))
return _el$5
})(),(()=>{var _el$6=_$createElement10("box")
_$setProp10(_el$6,"flexDirection","row")
_$setProp10(_el$6,"flexWrap","wrap")
_$setProp10(_el$6,"columnGap",1)
_$setProp10(_el$6,"rowGap",0)
_$insert7(_el$6,_$createComponent11(For3,{get each(){return model.orderedGroups().map((group)=>group.id)
},children:(id)=>_$createComponent11(Tab,{get api(){return props.api
},get selected(){return model.activeGroup()===id
},paddingLeft:1,paddingRight:1,onMouseDown:()=>{model.setActiveGroup(id)
model.setActive(0)
},get children(){return [_$memo4(()=>model.icons.tab(id))," ",_$memo4(()=>model.orderedGroups().find((group)=>group.id===id)?.tab)]
}})
}))
return _el$6
})(),(()=>{var _el$7=_$createElement10("scrollbox"),_el$8=_$createElement10("box")
_$insertNode9(_el$7,_el$8)
var _ref$=model.setBody
typeof _ref$==="function"?_$use5(_ref$,_el$7):model.setBody=_el$7
_$setProp10(_el$7,"id",`${PLUGIN_ID}.settings.body`)
_$setProp10(_el$7,"scrollX",false)
_$setProp10(_el$7,"verticalScrollbarOptions",{visible:true
})
_$setProp10(_el$7,"horizontalScrollbarOptions",{visible:false
})
_$setProp10(_el$8,"gap",1)
_$insert7(_el$8,_$createComponent11(Show5,{get when(){return model.activeGroup()==="about"
},get children(){return _$createComponent11(AboutVersionStatus,{get api(){return props.api
}})
}}),null)
_$insert7(_el$8,_$createComponent11(For3,{get each(){return model.options().map((option)=>option.value)
},children:(value)=>_$createComponent11(SettingsOptionRow,{get preferences(){return props.preferences
},controller:model,get option(){return model.options().find((option)=>option.value===value)
}})
}),null)
_$effect10((_$p)=>_$setProp10(_el$7,"height",model.contentHeight(),_$p))
return _el$7
})(),(()=>{var _el$9=_$createElement10("text")
_$insert7(_el$9,()=>model.footerHint())
_$effect10((_$p)=>_$setProp10(_el$9,"fg",model.theme().textMuted,_$p))
return _el$9
})()]
}})
}
export{SettingsDialog
}