import {createComponent as _$createComponent} from "@opentui/solid"
import {setProp as _$setProp} from "@opentui/solid"
import {effect as _$effect} from "@opentui/solid"
import {createTextNode as _$createTextNode} from "@opentui/solid"
import {insertNode as _$insertNode} from "@opentui/solid"
import {createElement as _$createElement} from "@opentui/solid"
import {SelectionMenu} from "./tui.js"
function openSettingsImport(input){input.dialogs.prompt({title:"Import portable settings",description:()=>(()=>{var _el$=_$createElement("text")
_$insertNode(_el$,_$createTextNode(`Paste versioned Navigator JSON.`))
_$effect((_$p)=>_$setProp(_el$,"fg",input.api.theme.current.textMuted,_$p))
return _el$
})(),onConfirm(source){const preview=input.preferences.previewPortableSettings(source)
const options=[...preview.settings.behavior?[{title:`Toolbar overflow \xB7 ${preview.behaviorChanged ? "CHANGED" : "UNCHANGED"}`,value:"status",description:preview.settings.behavior.toolbarOverflow??"unchanged",icon:"settings"
}]:[],...preview.settings.layout?[{title:`Layout \xB7 ${preview.layoutChanged ? "CHANGED" : "UNCHANGED"}`,value:"status",description:`${Object.keys(preview.settings.layout.sections).length} visibility \xB7 ${Object.keys(preview.settings.layout.expanded).length} expansion values`,icon:preview.layoutChanged?"edit":"done"
}]:[],...preview.settings.mcp?[{title:`MCP \xB7 ${preview.mcpChanged ? "CHANGED" : "UNCHANGED"}`,value:"status",description:`${Object.keys(preview.settings.mcp).length} remembered server states`,icon:preview.mcpChanged?"edit":"done"
}]:[],...preview.unsupported.map((path)=>({title:"Unsupported field \xB7 SKIPPED",value:"status",description:path,icon:"error"
})),...preview.layoutChanged||preview.mcpChanged||preview.behaviorChanged?[{title:"Apply imported settings",value:"apply",description:preview.target,icon:"done"
}]:[],{title:"Cancel",value:"cancel",description:"return without changes",icon:"close"
}]
let applying=false
async function apply(){applying=true
try{await input.preferences.applyPortableSettings(preview)
input.api.ui.toast({variant:"success",title:"Portable settings",message:"Supported settings imported",duration:3000
})
input.dialogs.back()
} catch(error){applying=false
input.api.ui.toast({variant:"error",title:"Portable settings",message:error instanceof Error?error.message:"Could not import settings",duration:5000
})
}}
input.dialogs.replace(()=>_$createComponent(SelectionMenu,{get api(){return input.api
},title:"Settings import preview",options,get height(){return Math.min(options.length*3,18)
},onSelect:(option)=>{if(option.value==="cancel")
input.dialogs.back()
if(option.value!=="apply"||applying)
return
apply()
}}))
}})
}
export{openSettingsImport
}