import {use as _$use} from "@opentui/solid"
import {effect as _$effect3} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {insert as _$insert3} from "@opentui/solid"
import {memo as _$memo3} from "@opentui/solid"
import {setProp as _$setProp3} from "@opentui/solid"
import {createElement as _$createElement3} from "@opentui/solid"
import {createComponent as _$createComponent3} from "@opentui/solid"
import {useTerminalDimensions} from "@opentui/solid"
import {For,createEffect,createMemo,createSignal as createSignal2,onCleanup} from "solid-js"
import {DialogHeader,DialogSurface,SelectionBox as SelectionBox3,terminalIcon as terminalIcon2,terminalIconIDs,terminalIconLabel as terminalIconLabel2,useDialogState,useDialogs,useIcons as useIcons3} from "./tui.js"
import {createComponent as _$createComponent} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {insert as _$insert} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {memo as _$memo} from "@opentui/solid"
import {SelectionBox,terminalIcon,terminalIconLabel,useIcons} from "./tui.js"
function IconPickerItem(props){const icons=useIcons()
const theme=()=>props.api.theme.current
return _$createComponent(SelectionBox,{get id(){return `icon-picker.${props.id}`
},width:9,height:2,paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo(()=>!!props.active)()?theme().backgroundElement:undefined
},get onMouseOver(){return props.onHover
},onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onSelect()
},get children(){return [(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"truncate",true)
_$setProp(_el$,"wrapMode","none")
_$insert(_el$,()=>terminalIcon(props.id,icons.style()),null)
_$insert(_el$,()=>props.selected?" *":"",null)
_$effect((_$p)=>_$setProp(_el$,"fg",props.active||props.selected?theme().accent:theme().text,_$p))
return _el$
})(),(()=>{var _el$2=_$createElement("text")
_$setProp(_el$2,"truncate",true)
_$setProp(_el$2,"wrapMode","none")
_$insert(_el$2,()=>terminalIconLabel(props.id))
_$effect((_$p)=>_$setProp(_el$2,"fg",theme().textMuted,_$p))
return _el$2
})()]
}})
}
import {createComponent as _$createComponent2} from "@opentui/solid"
import {setProp as _$setProp2} from "@opentui/solid"
import {effect as _$effect2} from "@opentui/solid"
import {insert as _$insert2} from "@opentui/solid"
import {createElement as _$createElement2} from "@opentui/solid"
import {memo as _$memo2} from "@opentui/solid"
import {createSignal} from "solid-js"
import {SelectionBox as SelectionBox2,useIcons as useIcons2} from "./tui.js"
function IconPickerSearch(props){const icons=useIcons2()
const [focused,setFocused]=createSignal(true)
const theme=()=>props.api.theme.current
const fg=()=>focused()?theme().selectedListItemText:theme().text
return _$createComponent2(SelectionBox2,{paddingLeft:1,paddingRight:1,flexDirection:"row",gap:1,get backgroundColor(){return _$memo2(()=>!!focused())()?theme().primary:theme().backgroundElement
},get children(){return [(()=>{var _el$=_$createElement2("text")
_$insert2(_el$,()=>icons.icon("search"))
_$effect2((_$p)=>_$setProp2(_el$,"fg",fg(),_$p))
return _el$
})(),(()=>{var _el$2=_$createElement2("input")
_$setProp2(_el$2,"id","icon-picker.search")
_$setProp2(_el$2,"flexGrow",1)
_$setProp2(_el$2,"focused",true)
_$setProp2(_el$2,"placeholder","Search icons...")
_$setProp2(_el$2,"on:focused",()=>setFocused(true))
_$setProp2(_el$2,"on:blurred",()=>setFocused(false))
_$setProp2(_el$2,"backgroundColor","transparent")
_$setProp2(_el$2,"focusedBackgroundColor","transparent")
_$effect2((_p$)=>{var{query:_v$,onInput:_v$2}=props,_v$3=fg(),_v$4=fg(),_v$5=fg(),_v$6=fg()
_v$!==_p$.e&&(_p$.e=_$setProp2(_el$2,"value",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp2(_el$2,"onInput",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp2(_el$2,"textColor",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp2(_el$2,"focusedTextColor",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp2(_el$2,"placeholderColor",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp2(_el$2,"cursorColor",_v$6,_p$.n))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined
})
return _el$2
})()]
}})
}
function IconPicker(props){const icons=useIcons3()
const dialogs=useDialogs(props.api)
const dimensions=useTerminalDimensions()
const [query,setQuery]=useDialogState("icon-query","")
const [active,setActive]=useDialogState("icon-active",props.value)
const keywords={bolt:"action lightning",gear:"settings configuration",shield:"permissions security",copy:"clipboard transcript",check:"done success",refresh:"compact reload retry",book:"skill documentation",pin:"favorite bookmark"
}
const items=createMemo(()=>terminalIconIDs.filter((id)=>`${terminalIconLabel2(id)} ${keywords[id] ?? ""}`.includes(query().toLowerCase().trim())))
const [width,setWidth]=createSignal2(Math.max(10,dimensions().width-12))
const columns=createMemo(()=>Math.max(1,Math.min(6,Math.floor(width() / 10))))
const rows=createMemo(()=>Array.from({length:Math.ceil(items().length / columns())
},(_,index)=>items().slice(index*columns(),(index + 1)*columns())))
let body
createEffect(()=>{if(!items().includes(active()))
setActive(items()[0]??"")
})
function move(offset,horizontal=false){const index=items().indexOf(active())
const start=horizontal?Math.floor(index / columns())*columns():0
const end=horizontal?Math.min(items().length-1,start + columns()-1):items().length-1
const next=items()[Math.max(start,Math.min(end,index + offset))]
if(next){setActive(next)
body?.scrollChildIntoView(`icon-picker.${next}`)
}}
function select(id=active()){if(items().includes(id))
props.onSelect(id)
}
const prefix="opencode-navigator.icon-picker"
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${prefix}.left`,run:()=>move(-1,true)
},{name:`${prefix}.right`,run:()=>move(1,true)
},{name:`${prefix}.up`,run:()=>move(-columns())
},{name:`${prefix}.down`,run:()=>move(columns())
},{name:`${prefix}.select`,run:()=>select()
}],bindings:["left","right","up","down","return"].map((key)=>({key,cmd:`${prefix}.${key === "return" ? "select" : key}`
}))
})
onCleanup(unregister)
const theme=()=>props.api.theme.current
return _$createComponent3(DialogSurface,{get api(){return props.api
},id:"opencode-navigator.icon-picker",get children(){return [_$createComponent3(DialogHeader,{get api(){return props.api
},title:"Choose an icon",get onBack(){return dialogs.back
}}),_$createComponent3(IconPickerSearch,{get api(){return props.api
},get query(){return query()
},onInput:setQuery
}),_$createComponent3(SelectionBox3,{paddingLeft:1,paddingRight:1,get backgroundColor(){return theme().backgroundElement
},get children(){var _el$=_$createElement3("text"),_el$2=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$setProp3(_el$,"wrapMode","none")
_$setProp3(_el$,"truncate",true)
_$insert3(_el$,()=>terminalIcon2(active(),icons.style()),_el$2)
_$insert3(_el$,()=>terminalIconLabel2(active())||"No matching icons",null)
_$insert3(_el$,()=>active()===props.value?" \xB7 selected":"",null)
_$effect3((_$p)=>_$setProp3(_el$,"fg",theme().accent,_$p))
return _el$
}}),(()=>{var _el$3=_$createElement3("scrollbox")
_$use((node)=>{body=node
},_el$3)
_$setProp3(_el$3,"onSizeChange",function(){setWidth(this.width)
})
_$setProp3(_el$3,"scrollX",false)
_$insert3(_el$3,_$createComponent3(For,{get each(){return rows()
},children:(row)=>(()=>{var _el$0=_$createElement3("box")
_$setProp3(_el$0,"flexDirection","row")
_$setProp3(_el$0,"gap",1)
_$insert3(_el$0,_$createComponent3(For,{each:row,children:(id)=>_$createComponent3(IconPickerItem,{get api(){return props.api
},id,get active(){return id===active()
},get selected(){return id===props.value
},onHover:()=>setActive(id),onSelect:()=>select(id)
})
}))
return _el$0
})()
}))
_$effect3((_$p)=>_$setProp3(_el$3,"height",Math.max(2,Math.min(10,Math.floor(dimensions().height*0.6)-9)),_$p))
return _el$3
})(),(()=>{var _el$4=_$createElement3("text"),_el$5=_$createTextNode(` rows \xB7 `),_el$6=_$createTextNode(` icons \xB7 `),_el$7=_$createTextNode(` choose \xB7 `),_el$8=_$createTextNode(` cancel`)
_$insertNode(_el$4,_el$5)
_$insertNode(_el$4,_el$6)
_$insertNode(_el$4,_el$7)
_$insertNode(_el$4,_el$8)
_$setProp3(_el$4,"height",1)
_$setProp3(_el$4,"truncate",true)
_$setProp3(_el$4,"wrapMode","none")
_$insert3(_el$4,()=>icons.key("up/down"),_el$5)
_$insert3(_el$4,()=>icons.key("left/right"),_el$6)
_$insert3(_el$4,()=>icons.key("enter"),_el$7)
_$insert3(_el$4,()=>icons.key("esc"),_el$8)
_$effect3((_$p)=>_$setProp3(_el$4,"fg",theme().textMuted,_$p))
return _el$4
})()]
}})
}
export{IconPicker
}