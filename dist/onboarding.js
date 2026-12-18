import {SECTION_DEFINITIONS,PLUGIN_ID
} from "./chunk-g1wvkbk3.js"
import"./chunk-qmntexwm.js";
import {createComponent as _$createComponent3} from "@opentui/solid"
import {effect as _$effect4} from "@opentui/solid"
import {createTextNode as _$createTextNode3} from "@opentui/solid"
import {insertNode as _$insertNode3} from "@opentui/solid"
import {insert as _$insert4} from "@opentui/solid"
import {setProp as _$setProp4} from "@opentui/solid"
import {createElement as _$createElement4} from "@opentui/solid"
import {TextAttributes as TextAttributes3} from "@opentui/core"
import {Show,createSignal as createSignal2,onCleanup as onCleanup3} from "solid-js"
import {supportsSidebarSection as supportsSidebarSection2} from "./tui.js"
import {DialogSurface,useDialogs,useIcons as useIcons3} from "./tui.js"
import {hostCapabilities} from "./tui.js"
var ONBOARDING_STEPS=[{title:"A control center that stays compact",summary:"Navigator brings session state, search, and controls into OpenCode's existing sidebar.",icon:"help",features:[{icon:"sections",title:"Progressive disclosure",description:"Expand only the context you need right now."},{icon:"scope",title:"Current context",description:"Follow the active session, workspace, and worktree."},{icon:"actions",title:"Mouse and keyboard",description:"Use the same controls with either input method."}]
},{title:"Stay oriented while agents work",summary:"Keep current work visible without turning the sidebar into another dashboard.",icon:"todo",features:[{icon:"todo",title:"Todo filters",description:"Track active, finished, and cancelled tasks. Edit through chat and the built-in Todo tool."
},{icon:"subagents",title:"Live subagents",description:"See running, retrying, recent, and failed child sessions; open them directly."
},{icon:"info",title:"Provider limits",description:"Follow the selected provider and account allowance. Codex linking and banked resets require confirmation."
}]
},{title:"Find anything and launch Skills safely",summary:"Search complete source lists without expanding every sidebar section.",icon:"search",features:[{icon:"search",title:"Search Everything",description:"Search Skills, Subagents, MCP, and Actions in shared tabs."
},{icon:"search",title:"Full source lists",description:"Search beyond sidebar visibility and item limits."},{icon:"skills",title:"Skill confirmation",description:"Review a skill and its source before inserting its command."
}]
},{title:"Run actions and check language tools",summary:"Keep frequent commands and private toolbar shortcuts nearby; show only host-supported language-server status.",icon:"actions",features:[{icon:"actions",title:"Quick Actions",description:"Choose visibility and order for rename, timeline, copy, export, compaction and other available commands."
},{icon:"lsp",title:"Compact LSP status",description:"Spot connected and failed language servers at a glance."
},{icon:"settings",title:"Private pinned toolbar",description:"Pin Actions or Skills separately from favorites: zero to three icons, optional text, observed-state icons, More or wrapping."
},{icon:"settings",title:"Session permissions",description:"Toggle auto-approve with the supported OpenCode 1.x command."
}]
},{title:"Control MCP without losing context",summary:"Manage individual servers or entire working sets directly from Navigator.",icon:"mcp",features:[{icon:"mcp",title:"Live server controls",description:"Connect, disconnect, filter, and favorite servers."},{icon:"actions",title:"Bulk operations",description:"Activate a group heading to connect or disconnect its full eligible bucket; retry failures in place."
},{icon:"presets",title:"Safe presets",description:"Preview connections and disconnections before Apply."}]
},{title:"Make Navigator fit each workspace",summary:"Use the same controls with mouse or keyboard and keep only the context you need.",icon:"settings",features:[{icon:"sections",title:"Flexible layout",description:"Choose section visibility, order, expansion, and item limits."
},{icon:"presets",title:"Scoped presets",description:"Preview layouts globally or for a worktree. Reload private preferences across running sessions."
},{icon:"settings",title:"About and changelog",description:"Check versions and updates, reopen notes by version, and prepare an editable Bug report for gh or your browser."
},{icon:"info",title:"Readable controls",description:"Use Nerd Font icons with the corner font, disable multiline masks, or choose Text fallback. Open Settings with Ctrl+,."
}]
}]
function createOnboardingSteps(capabilities){return ONBOARDING_STEPS.map((step,index)=>{if(index===1&&capabilities.nativeTodo)
return{...step,features:[{icon:"todo",title:"Todo filters and enablement",description:"If native Todo is off, use Enable Todo and confirm its server-config change. Edit tasks through chat and todowrite."
},...step.features.slice(1)]
}
if(index===3)
return{...step,features:step.features.map((feature)=>{if(feature.icon==="lsp"&&!capabilities.lsp)
return{...feature,title:"Language tools on this host",description:"OpenCode 2.x does not expose LSP status or actions. Use project lint and compiler commands instead."
}
if(feature.title==="Session permissions"&&!capabilities.permissionMode)
return{...feature,description:"The Permissions action opens host Settings; choose Session \u2192 Permissions there."
}
return feature
})
}
if(index===5&&capabilities.desktop)
return{...step,features:step.features.map((feature)=>feature.title==="Readable controls"?{...feature,title:"Native Desktop controls",description:"Use the native panel or an opt-in in-app mini-window. Theme, typography and keyboard focus follow Desktop; terminal fonts are not required."
}:feature)
}
return step
})
}
function onboardingSteps(api){const capabilities=hostCapabilities(api)
return createOnboardingSteps({nativeTodo:capabilities.nativeTodo===true,lsp:capabilities.lsp,permissionMode:capabilities.permissionMode!==false
})
}
import {effect as _$effect2} from "@opentui/solid"
import {memo as _$memo} from "@opentui/solid"
import {createComponent as _$createComponent} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {insert as _$insert2} from "@opentui/solid"
import {setProp as _$setProp2} from "@opentui/solid"
import {createElement as _$createElement2} from "@opentui/solid"
import {TextAttributes} from "@opentui/core"
import {For} from "solid-js"
import {SelectionBox,useIcons} from "./tui.js"
import {useRenderer} from "@opentui/solid"
import {createSignal,onCleanup} from "solid-js"
function useWizardHeight(api){const renderer=api.renderer??useRenderer()
const [height,setHeight]=createSignal(renderer.height)
const resize=()=>setHeight(renderer.height)
renderer.on("resize",resize)
onCleanup(()=>renderer.off("resize",resize))
return height
}
import {effect as _$effect} from "@opentui/solid"
import {insert as _$insert} from "@opentui/solid"
import {use as _$use} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {useRenderer as useRenderer2} from "@opentui/solid"
import {createEffect,onCleanup as onCleanup2} from "solid-js"
function WizardScrollBody(props){const renderer=useRenderer2()
let body
let pending=true
createEffect(()=>{pending=props.active!==undefined||props.resetKey!==undefined
})
const reveal=()=>{if(!pending||!body||body.isDestroyed||body.scrollHeight===0)
return
pending=false
if(props.active)
body.scrollChildIntoView(props.active)
else if(props.resetKey)
body.scrollTo(0)
}
renderer.on("frame",reveal)
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1001,commands:[{name:"opencode-navigator.wizard.body.up",run:()=>body?.scrollBy(-Math.max(1,props.height-1))
},{name:"opencode-navigator.wizard.body.down",run:()=>body?.scrollBy(Math.max(1,props.height-1))
}],bindings:[{key:"pageup",cmd:"opencode-navigator.wizard.body.up"
},{key:"pagedown",cmd:"opencode-navigator.wizard.body.down"
}]
})
onCleanup2(()=>{unregister()
renderer.off("frame",reveal)
})
return(()=>{var _el$=_$createElement("scrollbox")
_$use((node)=>{body=node
},_el$)
_$setProp(_el$,"id","opencode-navigator.wizard.body")
_$setProp(_el$,"flexShrink",0)
_$setProp(_el$,"scrollX",false)
_$setProp(_el$,"horizontalScrollbarOptions",{visible:false
})
_$insert(_el$,()=>props.children)
_$effect((_$p)=>_$setProp(_el$,"height",props.height,_$p))
return _el$
})()
}
function OnboardingStep(props){const icons=useIcons()
const theme=()=>props.api.theme.current
const height=useWizardHeight(props.api)
return(()=>{var _el$=_$createElement2("box"),_el$1=_$createElement2("box")
_$insertNode(_el$,_el$1)
_$setProp2(_el$,"gap",1)
_$insert2(_el$,_$createComponent(WizardScrollBody,{get api(){return props.api
},get height(){return Math.min(16,Math.max(3,height()-11))
},get resetKey(){return props.step.title
},get children(){var _el$2=_$createElement2("box"),_el$3=_$createElement2("text"),_el$4=_$createTextNode(` `),_el$5=_$createElement2("text"),_el$6=_$createElement2("box"),_el$7=_$createElement2("text"),_el$8=_$createTextNode(`Navigator: `),_el$9=_$createTextNode(` \xB7 Focus: `),_el$0=_$createTextNode(` \xB7 Settings: Ctrl+, \xB7 Icons: `)
_$insertNode(_el$2,_el$3)
_$insertNode(_el$2,_el$5)
_$insertNode(_el$2,_el$6)
_$insertNode(_el$2,_el$7)
_$setProp2(_el$2,"gap",1)
_$insertNode(_el$3,_el$4)
_$insert2(_el$3,()=>icons.icon(props.step.icon),_el$4)
_$insert2(_el$3,()=>props.step.title,null)
_$setProp2(_el$5,"wrapMode","word")
_$insert2(_el$5,()=>props.step.summary)
_$setProp2(_el$6,"border",["top","bottom"])
_$setProp2(_el$6,"paddingTop",1)
_$setProp2(_el$6,"paddingBottom",1)
_$setProp2(_el$6,"gap",1)
_$insert2(_el$6,_$createComponent(For,{get each(){return props.step.features
},children:(feature)=>(()=>{var _el$14=_$createElement2("box"),_el$15=_$createElement2("text"),_el$16=_$createElement2("text"),_el$17=_$createElement2("b"),_el$18=_$createTextNode(` \xB7 `)
_$insertNode(_el$14,_el$15)
_$insertNode(_el$14,_el$16)
_$setProp2(_el$14,"flexDirection","row")
_$setProp2(_el$14,"gap",1)
_$setProp2(_el$15,"flexShrink",0)
_$insert2(_el$15,()=>icons.icon(feature.icon))
_$insertNode(_el$16,_el$17)
_$insertNode(_el$16,_el$18)
_$setProp2(_el$16,"flexGrow",1)
_$setProp2(_el$16,"minWidth",0)
_$setProp2(_el$16,"wrapMode","word")
_$insert2(_el$17,()=>feature.title)
_$insert2(_el$16,()=>feature.description,null)
_$effect2((_p$)=>{var _v$6=theme().accent,_v$7=theme().textMuted
_v$6!==_p$.e&&(_p$.e=_$setProp2(_el$15,"fg",_v$6,_p$.e))
_v$7!==_p$.t&&(_p$.t=_$setProp2(_el$16,"fg",_v$7,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$14
})()
}))
_$insertNode(_el$7,_el$8)
_$insertNode(_el$7,_el$9)
_$insertNode(_el$7,_el$0)
_$setProp2(_el$7,"wrapMode","word")
_$insert2(_el$7,()=>props.preferences.toggleKey(),_el$9)
_$insert2(_el$7,()=>props.preferences.focusKey(),_el$0)
_$insert2(_el$7,()=>icons.style()==="text"?"Text fallback":"Nerd Font",null)
_$effect2((_p$)=>{var _v$=theme().accent,_v$2=TextAttributes.BOLD,_v$3=theme().textMuted,_v$4=theme().borderSubtle,_v$5=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp2(_el$3,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp2(_el$3,"attributes",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp2(_el$5,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp2(_el$6,"borderColor",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp2(_el$7,"fg",_v$5,_p$.i))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined
})
return _el$2
}}),_el$1)
_$setProp2(_el$1,"flexDirection","row")
_$setProp2(_el$1,"justifyContent","space-between")
_$insert2(_el$1,_$createComponent(SelectionBox,{id:"opencode-navigator.wizard.back",paddingLeft:1,paddingRight:1,onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onBack()
},get children(){var _el$10=_$createElement2("text"),_el$11=_$createTextNode(` Back`)
_$insertNode(_el$10,_el$11)
_$insert2(_el$10,()=>icons.icon("left"),_el$11)
_$effect2((_$p)=>_$setProp2(_el$10,"fg",theme().textMuted,_$p))
return _el$10
}}),null)
_$insert2(_el$1,_$createComponent(SelectionBox,{id:"opencode-navigator.wizard.next",paddingLeft:1,paddingRight:1,get backgroundColor(){return theme().primary
},onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onAdvance()
},get children(){var _el$12=_$createElement2("text"),_el$13=_$createTextNode(` `)
_$insertNode(_el$12,_el$13)
_$insert2(_el$12,()=>props.final?"Configure sidebar":"Next",_el$13)
_$insert2(_el$12,()=>icons.icon("right"),null)
_$effect2((_$p)=>_$setProp2(_el$12,"fg",theme().selectedListItemText,_$p))
return _el$12
}}),null)
return _el$
})()
}
import {effect as _$effect3} from "@opentui/solid"
import {createComponent as _$createComponent2} from "@opentui/solid"
import {memo as _$memo2} from "@opentui/solid"
import {createTextNode as _$createTextNode2} from "@opentui/solid"
import {insertNode as _$insertNode2} from "@opentui/solid"
import {insert as _$insert3} from "@opentui/solid"
import {setProp as _$setProp3} from "@opentui/solid"
import {createElement as _$createElement3} from "@opentui/solid"
import {TextAttributes as TextAttributes2} from "@opentui/core"
import {For as For2} from "solid-js"
import {supportsSidebarSection} from "./tui.js"
import {SelectionBox as SelectionBox2,useIcons as useIcons2} from "./tui.js"
function SectionConfig(props){const icons=useIcons2()
const theme=()=>props.api.theme.current
const sections=SECTION_DEFINITIONS.filter((section)=>supportsSidebarSection(props.api,section.name))
const finishIndex=sections.length
const height=useWizardHeight(props.api)
return(()=>{var _el$=_$createElement3("box"),_el$2=_$createElement3("text"),_el$3=_$createTextNode2(` Choose your sidebar sections`),_el$4=_$createElement3("text"),_el$7=_$createElement3("box")
_$insertNode2(_el$,_el$2)
_$insertNode2(_el$,_el$4)
_$insertNode2(_el$,_el$7)
_$setProp3(_el$,"gap",1)
_$insertNode2(_el$2,_el$3)
_$setProp3(_el$2,"flexShrink",0)
_$insert3(_el$2,()=>icons.icon("sections"),_el$3)
_$insertNode2(_el$4,_$createTextNode2(`Select what appears now. You can change visibility, order, limits, scope, and presets later with the gear button.`))
_$setProp3(_el$4,"wrapMode","word")
_$setProp3(_el$4,"flexShrink",0)
_$insert3(_el$,_$createComponent2(WizardScrollBody,{get api(){return props.api
},get height(){return Math.min(sections.length*2-1,Math.max(3,height()-15))
},get active(){return _$memo2(()=>props.active<sections.length)()?`opencode-navigator.wizard.section.${props.active}`:undefined
},get children(){var _el$6=_$createElement3("box")
_$setProp3(_el$6,"gap",1)
_$insert3(_el$6,_$createComponent2(For2,{each:sections,children:(section,index)=>_$createComponent2(SelectionBox2,{get id(){return `opencode-navigator.wizard.section.${index()}`
},height:1,flexShrink:0,flexDirection:"row",gap:1,paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo2(()=>props.active===index())()?theme().backgroundElement:undefined
},onMouseOver:()=>props.onActive(index()),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.preferences.toggleSection(section.name)
},get children(){return [(()=>{var _el$10=_$createElement3("text")
_$setProp3(_el$10,"flexShrink",0)
_$insert3(_el$10,()=>icons.icon(props.preferences.sections()[section.name]?"checked":"unchecked"))
_$effect3((_$p)=>_$setProp3(_el$10,"fg",props.preferences.sections()[section.name]?theme().accent:theme().textMuted,_$p))
return _el$10
})(),(()=>{var _el$11=_$createElement3("text"),_el$12=_$createTextNode2(` `)
_$insertNode2(_el$11,_el$12)
_$insert3(_el$11,()=>icons.section(section.name),_el$12)
_$insert3(_el$11,()=>section.label,null)
_$effect3((_$p)=>_$setProp3(_el$11,"fg",props.active===index()?theme().text:theme().textMuted,_$p))
return _el$11
})()]
}})
}))
return _el$6
}}),_el$7)
_$setProp3(_el$7,"flexDirection","row")
_$setProp3(_el$7,"justifyContent","space-between")
_$setProp3(_el$7,"flexShrink",0)
_$insert3(_el$7,_$createComponent2(SelectionBox2,{id:"opencode-navigator.wizard.back",paddingLeft:1,paddingRight:1,onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onBack()
},get children(){var _el$8=_$createElement3("text"),_el$9=_$createTextNode2(` Back`)
_$insertNode2(_el$8,_el$9)
_$insert3(_el$8,()=>icons.icon("left"),_el$9)
_$effect3((_$p)=>_$setProp3(_el$8,"fg",theme().textMuted,_$p))
return _el$8
}}),null)
_$insert3(_el$7,_$createComponent2(SelectionBox2,{id:"opencode-navigator.wizard.finish",paddingLeft:2,paddingRight:2,get backgroundColor(){return _$memo2(()=>props.active===finishIndex)()?theme().primary:undefined
},onMouseOver:()=>props.onActive(finishIndex),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onFinish()
},get children(){var _el$0=_$createElement3("text"),_el$1=_$createTextNode2(` Finish`)
_$insertNode2(_el$0,_el$1)
_$insert3(_el$0,()=>icons.icon("done"),_el$1)
_$effect3((_$p)=>_$setProp3(_el$0,"fg",props.active===finishIndex?theme().selectedListItemText:theme().textMuted,_$p))
return _el$0
}}),null)
_$effect3((_p$)=>{var _v$=theme().accent,_v$2=TextAttributes2.BOLD,_v$3=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp3(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp3(_el$2,"attributes",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp3(_el$4,"fg",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})()
}
function FirstRunWizard(props){const icons=useIcons3()
const dialogs=useDialogs(props.api)
const [active,setActive]=createSignal2(0)
const [step,setStep]=createSignal2(0)
const theme=()=>props.api.theme.current
const sections=SECTION_DEFINITIONS.filter((section)=>supportsSidebarSection2(props.api,section.name))
const steps=onboardingSteps(props.api)
const finishIndex=sections.length
const stepCount=steps.length + 1
const configuring=()=>step()===steps.length
function finish(){dialogs.back()
}
function move(offset){if(configuring())
setActive((value)=>(value + offset + finishIndex + 1)%(finishIndex + 1))
else
setStep((value)=>Math.max(0,Math.min(steps.length,value + offset)))
}
function back(){setStep((value)=>Math.max(0,value-1))
}
function advance(){if(!configuring())
setStep((value)=>Math.min(steps.length,value + 1))
}
function select(){if(!configuring()){advance()
return
}
const index=active()
if(index===finishIndex)
finish()
else
props.preferences.toggleSection(sections[index].name)
}
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${PLUGIN_ID}.wizard.previous`,run(){move(-1)
}},{name:`${PLUGIN_ID}.wizard.next`,run(){move(1)
}},{name:`${PLUGIN_ID}.wizard.select`,run:select
},{name:`${PLUGIN_ID}.wizard.back`,run:back
},{name:`${PLUGIN_ID}.wizard.forward`,run:advance
}],bindings:[{key:"up",cmd:`${PLUGIN_ID}.wizard.previous`
},{key:"down",cmd:`${PLUGIN_ID}.wizard.next`
},{key:"tab",cmd:`${PLUGIN_ID}.wizard.next`
},{key:"left",cmd:`${PLUGIN_ID}.wizard.back`
},{key:"right",cmd:`${PLUGIN_ID}.wizard.forward`
},{key:"space",cmd:`${PLUGIN_ID}.wizard.select`
},{key:"return",cmd:`${PLUGIN_ID}.wizard.select`
}]
})
onCleanup3(unregister)
return _$createComponent3(DialogSurface,{get api(){return props.api
},lift:true,get children(){return [(()=>{var _el$=_$createElement4("box"),_el$2=_$createElement4("text"),_el$3=_$createTextNode3(` Navigator setup`),_el$4=_$createElement4("text"),_el$5=_$createTextNode3(`Step `),_el$6=_$createTextNode3(`/`),_el$7=_$createTextNode3(` \xB7 `)
_$insertNode3(_el$,_el$2)
_$insertNode3(_el$,_el$4)
_$setProp4(_el$,"id","opencode-navigator.wizard.header")
_$setProp4(_el$,"flexDirection","row")
_$setProp4(_el$,"justifyContent","space-between")
_$insertNode3(_el$2,_el$3)
_$insert4(_el$2,()=>icons.icon("help"),_el$3)
_$insertNode3(_el$4,_el$5)
_$insertNode3(_el$4,_el$6)
_$insertNode3(_el$4,_el$7)
_$setProp4(_el$4,"onMouseDown",(event)=>event.stopPropagation())
_$setProp4(_el$4,"onMouseUp",(event)=>{event.stopPropagation()
finish()
})
_$insert4(_el$4,()=>step() + 1,_el$6)
_$insert4(_el$4,stepCount,_el$7)
_$insert4(_el$4,()=>icons.key("esc"),null)
_$effect4((_p$)=>{var _v$=TextAttributes3.BOLD,_v$2=theme().text,_v$3=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp4(_el$2,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp4(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp4(_el$4,"fg",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})(),_$createComponent3(Show,{get when(){return configuring()
},get fallback(){return _$createComponent3(OnboardingStep,{get api(){return props.api
},get preferences(){return props.preferences
},get step(){return steps[step()]
},get final(){return step()===steps.length-1
},onBack:back,onAdvance:advance
})
},get children(){return _$createComponent3(SectionConfig,{get api(){return props.api
},get preferences(){return props.preferences
},get active(){return active()
},onActive:setActive,onBack:back,onFinish:finish
})
}})]
}})
}
export{FirstRunWizard
}