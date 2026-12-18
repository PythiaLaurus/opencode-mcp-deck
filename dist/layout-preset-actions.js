import"./chunk-2m4sr9ab.js"
import {LayoutPresetPreview
} from "./chunk-t046hy23.js"
import"./chunk-qmntexwm.js"
import"./chunk-4j3yh7h0.js";
import {createComponent as _$createComponent} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {SelectionMenu} from "./tui.js"
function createLayoutPresetActions(input){function prompt(value="",renameFrom){input.dialogs.prompt({title:renameFrom?"Rename layout preset":"Save layout preset",description:()=>(()=>{var _el$=_$createElement("text")
_$insertNode(_el$,_$createTextNode(`Save the current visible, expanded, and ordered sections.`))
_$effect((_$p)=>_$setProp(_el$,"fg",input.api.theme.current.textMuted,_$p))
return _el$
})(),placeholder:"Preset name",value,onConfirm(nameInput){const name=renameFrom?input.preferences.renameLayoutPreset(renameFrom,nameInput):input.preferences.saveLayoutPreset(nameInput)
input.dialogs.back()
if(renameFrom)
input.dialogs.back()
input.api.ui.toast({variant:"success",title:"Layout presets",message:renameFrom?`Renamed to ${name}`:`Saved ${name}`,duration:3000
})
}})
}
function open(name){const linked=input.preferences.workspaceProfiles?.()[name]
const link=()=>input.dialogs.prompt({title:`Link MCP \xB7 ${name}`,placeholder:"Preset; empty unlinks",value:linked??"",onConfirm(value){input.preferences.linkWorkspaceProfile?.(name,value.trim()||undefined)
input.dialogs.back()
input.dialogs.back()
}})
input.dialogs.open(()=>_$createComponent(SelectionMenu,{get api(){return input.api
},title:name,get options(){return [{title:"Preview & apply",value:"apply",icon:"info",description:linked?`profile \xB7 ${linked}`:"review layout changes"
},{title:"Update from current",value:"update",icon:"save",description:"replace saved layout"
},{title:"Rename\u2026",value:"rename",description:"change preset name",icon:"edit"
},...input.mcp?[{title:linked?"Change MCP link\u2026":"Link MCP preset\u2026",value:"link",icon:"mcp",description:linked?`${linked} \xB7 empty unlinks`:"pair layout and MCP"
}]:[],{title:"Delete",value:"delete",description:"remove preset",icon:"delete"
}]
},onSelect:(option)=>{switch(option.value){case "apply":{input.dialogs.open(()=>_$createComponent(LayoutPresetPreview,{get api(){return input.api
},get preferences(){return input.preferences
},get controller(){return input.mcp
},name
}),"large")
break
}
case "update":{input.preferences.updateLayoutPreset(name)
input.dialogs.back()
input.api.ui.toast({variant:"success",title:"Layout presets",message:`Updated ${name}`,duration:3000
})
break
}
case "rename":{prompt(name,name)
break
}
case "link":{link()
break
}
default:{input.preferences.deleteLayoutPreset(name)
input.dialogs.back()
}}}}))
}
return{open,prompt
}}
export{createLayoutPresetActions
}