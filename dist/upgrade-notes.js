import {readBundledChangelog2
} from "./chunk-sm9ej5ac.js"
import {changesSince2
} from "./chunk-4rh7rb74.js";
import {createElement as _$createElement} from "@opentui/solid"
import {createComponent as _$createComponent} from "@opentui/solid"
import {onCleanup,onMount} from "solid-js"
import {createDialogStack} from "./tui.js"
import {createComponent as _$createComponent2} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {insert as _$insert} from "@opentui/solid"
import {createElement as _$createElement2} from "@opentui/solid"
import {TextAttributes} from "@opentui/core"
import {useTerminalDimensions} from "@opentui/solid"
import {For} from "solid-js"
import {DialogSurface,SelectionBox,useDialogs,useIcons} from "./tui.js"
function UpgradeNotesDialog(props){const dimensions=useTerminalDimensions()
const dialogs=useDialogs(props.api)
const icons=useIcons()
const theme=()=>props.api.theme.current
return _$createComponent2(DialogSurface,{get api(){return props.api
},lift:true,get children(){return [(()=>{var _el$=_$createElement2("text"),_el$2=_$createTextNode(` Navigator updated`)
_$insertNode(_el$,_el$2)
_$insert(_el$,()=>icons.icon("update"),_el$2)
_$effect((_p$)=>{var _v$=theme().text,_v$2=TextAttributes.BOLD
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$,"attributes",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$
})(),(()=>{var _el$3=_$createElement2("text"),_el$4=_$createTextNode(`Changes from `),_el$5=_$createTextNode(` to `)
_$insertNode(_el$3,_el$4)
_$insertNode(_el$3,_el$5)
_$insert(_el$3,()=>props.previous,_el$5)
_$insert(_el$3,()=>props.current,null)
_$effect((_$p)=>_$setProp(_el$3,"fg",theme().textMuted,_$p))
return _el$3
})(),(()=>{var _el$6=_$createElement2("scrollbox"),_el$7=_$createElement2("box")
_$insertNode(_el$6,_el$7)
_$setProp(_el$6,"scrollX",false)
_$setProp(_el$6,"horizontalScrollbarOptions",{visible:false
})
_$setProp(_el$6,"verticalScrollbarOptions",{visible:true
})
_$setProp(_el$7,"gap",1)
_$setProp(_el$7,"paddingRight",1)
_$insert(_el$7,_$createComponent2(For,{get each(){return props.entries
},children:(entry)=>(()=>{var _el$0=_$createElement2("box"),_el$1=_$createElement2("text"),_el$10=_$createTextNode(`Navigator `)
_$insertNode(_el$0,_el$1)
_$setProp(_el$0,"gap",1)
_$insertNode(_el$1,_el$10)
_$insert(_el$1,()=>entry.version,null)
_$insert(_el$0,_$createComponent2(For,{get each(){return entry.changes
},children:(change)=>(()=>{var _el$11=_$createElement2("text"),_el$12=_$createTextNode(` `)
_$insertNode(_el$11,_el$12)
_$setProp(_el$11,"wrapMode","word")
_$insert(_el$11,()=>icons.icon("selected"),_el$12)
_$insert(_el$11,change,null)
_$effect((_$p)=>_$setProp(_el$11,"fg",theme().text,_$p))
return _el$11
})()
}),null)
_$effect((_p$)=>{var _v$3=theme().accent,_v$4=TextAttributes.BOLD
_v$3!==_p$.e&&(_p$.e=_$setProp(_el$1,"fg",_v$3,_p$.e))
_v$4!==_p$.t&&(_p$.t=_$setProp(_el$1,"attributes",_v$4,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$0
})()
}))
_$effect((_$p)=>_$setProp(_el$6,"height",Math.max(4,Math.min(16,Math.floor(dimensions().height / 2))),_$p))
return _el$6
})(),_$createComponent2(SelectionBox,{get backgroundColor(){return theme().primary
},paddingLeft:1,paddingRight:1,onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
dialogs.back()
},get children(){var _el$8=_$createElement2("text")
_$insertNode(_el$8,_$createTextNode(`Continue`))
_$effect((_$p)=>_$setProp(_el$8,"fg",theme().selectedListItemText,_$p))
return _el$8
}})]
}})
}
export{UpgradeNotesDialog,changesSince2 as changesSince,readBundledChangelog2 as readBundledChangelog
}