import {effect as _$effect,insert as _$insert,createComponent as _$createComponent,createTextNode as _$createTextNode,insertNode as _$insertNode,setProp as _$setProp,use as _$use,createElement as _$createElement,mergeProps as _$mergeProps,useRenderer,memo as _$memo,spread as _$spread,useTerminalDimensions,useTerminalDimensions as useTerminalDimensions2,useTerminalDimensions as useTerminalDimensions3,useTerminalDimensions as useTerminalDimensions8} from "@opentui/solid"







import {onCleanup as onCleanup31,createSignal as createSignal2,createSignal,createEffect,onCleanup,createContext,useContext,createContext as createContext2,createSignal as createSignal3,onCleanup as onCleanup2,useContext as useContext2,createEffect as createEffect2,splitProps,untrack,splitProps as splitProps2,For,createEffect as createEffect3,onCleanup as onCleanup3,Show,createEffect as createEffect4,Show as Show2,splitProps as splitProps3,createEffect as createEffect5,createSignal as createSignal4,onCleanup as onCleanup4,onMount,Suspense,lazy,batch,createSignal as createSignal5,createMemo,Suspense as Suspense2,lazy as lazy2,For as For3,createMemo as createMemo2,onMount as onMount2,Show as Show4,createEffect as createEffect6,createSignal as createSignal6,onCleanup as onCleanup5,Show as Show3,For as For2,createSignal as createSignal7,onCleanup as onCleanup6,Suspense as Suspense3,lazy as lazy3,createSignal as createSignal9,createSignal as createSignal10,Suspense as Suspense4,lazy as lazy4,Show as Show5,createSignal as createSignal12,createSignal as createSignal11,onCleanup as onCleanup11,createComputed,createMemo as createMemo7,createSignal as createSignal13,untrack as untrack3,Show as Show6,createComputed as createComputed2,untrack as untrack4,Show as Show7,createSignal as createSignal15,createEffect as createEffect10,createSignal as createSignal14,on,Show as Show19,createMemo as createMemo14,createSignal as createSignal21,createSignal as createSignal18,onCleanup as onCleanup15,createContext as createContext3,useContext as useContext3,createMemo as createMemo13,For as For9,Show as Show13,Show as Show12,useContext as useContext4,createContext as createContext4,For as For10,Show as Show18,Show as Show14,Show as Show15,Show as Show16,createSignal as createSignal19,createContext as createContext5,useContext as useContext5,Show as Show17,createSignal as createSignal20,onCleanup as onCleanup16,createContext as createContext6,useContext as useContext6,Show as Show35,Suspense as Suspense5,createEffect as createEffect14,onCleanup as onCleanup20,untrack as untrack9,createSignal as createSignal32,lazy as lazy5,Switch,createSignal as createSignal33,onCleanup as onCleanup21,Show as Show36,For as For16,Show as Show40,createSignal as createSignal36,createEffect as createEffect17,createMemo as createMemo21,onCleanup as onCleanup24,untrack as untrack11,Show as Show39,batch as batch2,createSignal as createSignal38,createSignal as createSignal37,Show as Show48,createEffect as createEffect20,createMemo as createMemo23,createSignal as createSignal43,onCleanup as onCleanup27,untrack as untrack13,createSignal as createSignal41,Show as Show44,For as For19,Show as Show46,Show as Show45,Show as Show47,createEffect as createEffect21,createMemo as createMemo25,onCleanup as onCleanup29,untrack as untrack14,createRoot,createSignal as createSignal44,getOwner,createSignal as createSignal45,onMount as onMount4} from "solid-js"
var SIDEBAR_SECTIONS=["limits","todo","subagents","skills","quick_actions","lsp","mcp","code_mode"]
var QUICK_ACTION_IDS=["session.rename","session.timeline","session.copy","session.export","session.compact","session.list","session.new","session.fork","messages.copy","session.first","session.last","session.messages_last_user","session.message.next","session.message.previous","permission.mode"]
function preferencesScope(path){return path.worktree||path.directory||"global"
}
var DEFAULT_SECTION_EXPANSION={limits:true,todo:true,subagents:false,skills:false,quick_actions:false,lsp:false,mcp:false,code_mode:true
}
function parseQuickActionOrder(value){if(!Array.isArray(value))
return
const order=[...new Set(value.filter((id)=>QUICK_ACTION_IDS.includes(id)))]
return [...order,...QUICK_ACTION_IDS.filter((id)=>!order.includes(id))]
}
function parseQuickActionVisibility(value){if(!value||typeof value!=="object"||Array.isArray(value))
return{}
const input=value
return Object.fromEntries(QUICK_ACTION_IDS.flatMap((id)=>typeof input[id]==="boolean"?[[id,input[id]]]:[]))
}
function parseSectionOrder(value){if(!Array.isArray(value))
return
const seen=new Set
const order=[]
for(const candidate of value){if(!SIDEBAR_SECTIONS.includes(candidate)||seen.has(candidate))
continue
seen.add(candidate)
order.push(candidate)
}
for(const section of SIDEBAR_SECTIONS){if(!seen.has(section)){if(section==="limits")
order.unshift(section)
else
order.push(section)
}}
return order
}
function parseSectionPreferences(value){if(!value||typeof value!=="object"||Array.isArray(value))
return{}
const input=value
return Object.fromEntries(SIDEBAR_SECTIONS.flatMap((name)=>typeof input[name]==="boolean"?[[name,input[name]]]:[]))
}
function parseSectionLayout(value){if(!value||typeof value!=="object"||Array.isArray(value))
return
const input=value
const sections=parseSectionPreferences(input.sections)
const expanded=parseSectionPreferences(input.expanded)
const order=parseSectionOrder(input.order)
if(Object.keys(sections).length===0&&Object.keys(expanded).length===0&&!order)
return
return{sections,expanded,...order&&{order}}}
function parseSectionItemLimits(value){if(!value||typeof value!=="object"||Array.isArray(value))
return{}
const input=value
return Object.fromEntries(SIDEBAR_SECTIONS.flatMap((section)=>{const limit=input[section]
return typeof limit==="number"&&Number.isSafeInteger(limit)&&limit>=0?[[section,limit]]:[]
}))
}
function resolveSectionVisibility(defaults,value){if(!value||typeof value!=="object"||Array.isArray(value))
return defaults
const input=value
return Object.fromEntries(Object.entries(defaults).map(([name,visible])=>[name,typeof input[name]==="boolean"?input[name]:visible]))
}
function parseSectionVisibility(value){return resolveSectionVisibility({limits:true,todo:true,subagents:true,skills:true,quick_actions:true,lsp:true,mcp:true,code_mode:true
},value)
}
var USER_SETTINGS_DIRECTORY=".opencode-mcp-deck"
var USER_SETTINGS_FILENAME="settings.json"
var PROJECT_SETTINGS_FILE=".opencode/mcp-deck.json"
var LEGACY_STATE_DIRECTORIES=["opencode-pretty-sidebar","opencode-navigator"]
var LEGACY_USER_SETTINGS_DIRECTORIES=[".opencode-navigator"]
var LEGACY_PROJECT_SETTINGS_FILES=[".opencode/navigator.json"]
var LEGACY_PORTABLE_SETTINGS_FORMATS=["opencode-navigator/settings"]
var LEGACY_VERSION_FIELDS={last:"lastNavigatorVersion",previous:"previousNavigatorVersion"
};
var DEFAULT_LIMITS_REFRESH_MINUTES=5
var MAX_LIMITS_REFRESH_MINUTES=Math.floor(2147483647 / 60000)
function parseLimitsRefreshMinutes(value){return typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=MAX_LIMITS_REFRESH_MINUTES?value:undefined
}
var PLUGIN_ID="opencode-mcp-deck"
var TOGGLE_COMMAND=`${PLUGIN_ID}.toggle`
var FOCUS_COMMAND=`${PLUGIN_ID}.focus`
var SEARCH_COMMAND=`${PLUGIN_ID}.search`
var DEFAULT_SEARCH_KEY="ctrl+shift+k";
function pluginConfig(options){const iconStyle=options?.icon_style==="nerd"||options?.icon_style==="text"?options.icon_style:options?.lsp_icon_style
return{toggleKey:typeof options?.toggle_key==="string"&&options.toggle_key.trim()?options.toggle_key.trim():"ctrl+shift+b",focusKey:typeof options?.focus_key==="string"&&options.focus_key.trim()?options.focus_key.trim():"ctrl+shift+f",searchKey:typeof options?.search_key==="string"&&options.search_key.trim()?options.search_key.trim():DEFAULT_SEARCH_KEY,persistMcp:options?.persist_mcp!==false,limitsRefreshMinutes:parseLimitsRefreshMinutes(options?.limits_refresh_minutes)??DEFAULT_LIMITS_REFRESH_MINUTES,startInChat:options?.start_in_chat===true,showSessionTitle:options?.show_session_title!==false,showSessionDate:options?.show_session_date!==false,cornerFont:options?.corner_font!==false,sections:parseSectionVisibility(options?.sections),sectionOrder:parseSectionOrder(options?.section_order)??[...SIDEBAR_SECTIONS],lspIconStyle:iconStyle==="text"?"text":"nerd",rowDensity:options?.row_density==="comfortable"?"comfortable":"compact",toolbarOverflow:options?.toolbar_overflow==="wrap"?"wrap":"menu",codeModePlacement:options?.code_mode_placement==="section"?"section":"mcp",sectionItemLimits:parseSectionItemLimits(options?.section_item_limits),quickActionOrder:parseQuickActionOrder(options?.quick_action_order)??[...QUICK_ACTION_IDS],quickActionVisibility:parseQuickActionVisibility(options?.quick_action_visibility)
}}
function currentLocation(api){const route=api.route.current
const params="params" in route?route.params:undefined
const sessionID=typeof params?.sessionID==="string"?params.sessionID:undefined
const session=sessionID?api.state.session.get(sessionID):undefined
const directory=session?.directory??api.state.path.directory
const workspace=session?.workspaceID
return{key:JSON.stringify([directory,workspace??null]),routing:{directory,...workspace&&{workspace}}}}

function mcpToggleAction(status){if(status==="disabled")
return "connect"
if(status==="connected"||status==="failed"||status==="needs_auth"||status==="needs_client_registration"||status==="pending")
return "disconnect"
return
}
function layoutPresetPreview(current,preset){const parsed=parseSectionLayout(preset)
if(!parsed)
throw new Error("Invalid layout preset")
const next={sections:{...current.sections,...parsed.sections},expanded:{...current.expanded,...parsed.expanded},order:parsed.order??[...current.order]
}
const rows=next.order.map((section,index)=>({section,visibility:[current.sections[section],next.sections[section]],expansion:[current.expanded[section],next.expanded[section]],position:[current.order.indexOf(section) + 1,index + 1]
}))
return{next,rows}}
function mcpPresetPreview(items,states){const byName=new Map(items.map((item)=>[item.name,item]))
const names=[...new Set([...Object.keys(states),...byName.keys()])].sort((a,b)=>a.localeCompare(b))
const rows=names.map((name)=>{const item=byName.get(name)
const desired=Object.hasOwn(states,name)?states[name]:undefined
const action=item&&mcpToggleAction(item.status)
let change="unchanged"
if(desired&&!item)
change="missing"
else if(desired&&!action)
change="unavailable"
else if(desired==="enabled"&&action==="connect"||desired==="disabled"&&action==="disconnect"){change=action
}
return{name,status:item?.status,desired,change}})
const changes=rows.flatMap((row)=>row.change==="connect"||row.change==="disconnect"?[{name:row.name,action:row.change}]:[])
return{rows,changes}}

var idle={status:"idle"}
function isAbortError(cause){return typeof DOMException!=="undefined"&&cause instanceof DOMException&&cause.name==="AbortError"||cause instanceof Error&&cause.name==="AbortError"||typeof cause==="object"&&cause!==null&&"name" in cause&&cause.name==="AbortError"
}
function isRetryableError(cause){if(isAbortError(cause))
return false
if(typeof cause!=="object"||cause===null)
return true
const value=cause
const status=typeof value.status==="number"?value.status:value.response?.status
if(typeof status!=="number")
return true
return status===408||status===425||status===429||status>=500
}
function requestError(cause,operation,target){return{operation,target,message:cause instanceof Error?cause.message:`Failed to ${operation}`,retryable:isRetryableError(cause)
}}
function createRequestState(lifecycleSignal){const [states,setStates]=createSignal({})
const active=new Map
let sequence=0
function state(target){return states()[target]??idle
}
function abort(target){const request=active.get(target)
if(!request)
return
request.controller.abort()
active.delete(target)
const current=state(target)
setStates((values)=>({...values,[target]:current.lastSuccessfulAt?{status:"ready",lastSuccessfulAt:current.lastSuccessfulAt}:idle
}))
}
function abortAll(){for(const target of active.keys())
abort(target)
}
lifecycleSignal?.addEventListener("abort",abortAll,{once:true})
function start(target,operation,hasData,force=false){const previous=active.get(target)
if(previous&&!force)
return
previous?.controller.abort()
const id=++sequence
const controller=new AbortController
if(lifecycleSignal?.aborted)
controller.abort(lifecycleSignal.reason)
const current=state(target)
active.set(target,{id,controller})
setStates((values)=>({...values,[target]:{status:hasData?"refreshing":"loading",lastSuccessfulAt:current.lastSuccessfulAt
}}))
function isCurrent(){return active.get(target)?.id===id
}
function finish(){if(isCurrent())
active.delete(target)
}
return{signal:controller.signal,isCurrent,succeed(){if(!isCurrent())
return
setStates((values)=>({...values,[target]:{status:"ready",lastSuccessfulAt:Date.now()}}))
},fail(cause){if(!isCurrent())
return
if(controller.signal.aborted||isAbortError(cause)){setStates((values)=>({...values,[target]:current.lastSuccessfulAt?{status:"ready",lastSuccessfulAt:current.lastSuccessfulAt}:idle
}))
return
}
setStates((values)=>({...values,[target]:{status:"error",error:requestError(cause,operation,target),lastSuccessfulAt:current.lastSuccessfulAt
}}))
},finish
}}
return{state,start,abort,abortAll}}
function wait(delay,signal){return new Promise((resolve,reject)=>{if(signal?.aborted)
return reject(signal.reason??new DOMException("Aborted","AbortError"))
const abort=()=>{clearTimeout(timer)
signal?.removeEventListener("abort",abort)
reject(signal?.reason??new DOMException("Aborted","AbortError"))
}
const timer=setTimeout(()=>{signal?.removeEventListener("abort",abort)
resolve()
},delay)
signal?.addEventListener("abort",abort,{once:true})
})
}
async function retryBackgroundRefresh(refresh,options={}){const delays=options.delays??[250,1000]
for(let attempt=0;; attempt++){options.signal?.throwIfAborted()
try{return await refresh()
} catch(error){if(!(options.retryOn??isRetryableError)(error)||attempt>=delays.length)
throw error
await (options.wait??wait)(delays[attempt],options.signal)
}}}
function mcpToggleAction2(status){if(status==="disabled")
return "connect"
if(status==="connected"||status==="failed"||status==="needs_auth"||status==="needs_client_registration"||status==="pending")
return "disconnect"
return
}
var BUCKET_RANK={Favorites:0,Ungrouped:2}
function mcpGroupToggleAction(items){if(items.some((item)=>mcpToggleAction2(item.status)==="connect"))
return "connect"
return items.some((item)=>mcpToggleAction2(item.status)==="disconnect")?"disconnect":undefined
}
function mcpGroupStatus(items,busy=false){if(busy||items.some((item)=>item.status==="pending"))
return "pending"
if(items.length>0&&items.every((item)=>item.status==="connected"))
return "connected"
return items.find((item)=>item.status!=="connected"&&item.status!=="disabled")?.status??"disabled"
}
function buildMcpGroupedView(items,favorites,assignments){return items.map((item)=>({...item,assignedGroup:assignments[item.name],bucket:favorites.has(item.name)?"Favorites":assignments[item.name]??"Ungrouped"
})).sort((left,right)=>{const leftRank=BUCKET_RANK[left.bucket]??1
const rightRank=BUCKET_RANK[right.bucket]??1
return leftRank-rightRank||left.bucket.localeCompare(right.bucket)||left.name.localeCompare(right.name)
})
}
function unsupportedChange(action){return new Error(`This OpenCode server does not expose MCP ${action}.`)
}
function serverKey(current,name){return JSON.stringify([current.key,name])
}
function bulkDescription(operation,action){if(operation.action==="preset")
return `apply ${operation.preset} MCP preset`
if(operation.group)
return `${action} ${operation.group} MCP group`
return `${action} all MCP servers`
}
function matchingMcpPreset(items,presets){if(items.length===0)
return
return Object.keys(presets).sort((left,right)=>left.localeCompare(right)).find((name)=>{const states=presets[name]
return Object.keys(states).length===items.length&&items.every((item)=>item.status==="connected"&&states[item.name]==="enabled"||item.status==="disabled"&&states[item.name]==="disabled")
})
}
function mcpRestoreAction(status,desired){if(desired==="disabled")
return mcpToggleAction2(status)==="disconnect"?"disconnect":undefined
if(desired!=="enabled"||status==="connected"||status==="pending")
return
return mcpToggleAction2(status)==="connect"||status==="failed"||status==="needs_auth"||status==="needs_client_registration"?"connect":undefined
}
function createMcpModel(options,persist,preferences){const{source}=options
const [snapshots,setSnapshots]=createSignal2({})
const [mutationCounts,setMutationCounts]=createSignal2({})
const [bulkStates,setBulkStates]=createSignal2({})
const [selectedPresets,setSelectedPresets]=createSignal2({})
const refreshing=new Map
const mutations=new Map
const mutationRetries=new Map
const bulkGenerations=new Map
const bulkRetries=new Map
const selectedPresetStates=new Map
const requests=createRequestState(options.signal)
const serverRequests=createRequestState(options.signal)
let activation=0
let activeTarget
const canChange=(action,current=target())=>options.supportsChange?.(current,action)!==false
const requireChange=(action,current)=>{if(!canChange(action,current))
throw unsupportedChange(action)
}
function changeMutationCount(current,offset){setMutationCounts((values)=>{const next=Math.max(0,(values[current.key]??0) + offset)
if(next===0){const copy={...values}
delete copy[current.key]
return copy
}
return{...values,[current.key]:next}})
}
function setActive(current){if(activeTarget===current.key)
return
if(activeTarget){bulkGenerations.set(activeTarget,(bulkGenerations.get(activeTarget)??0) + 1)
setBulkStates((values)=>{const state=values[activeTarget]
if(!state||state.status!=="running")
return values
return{...values,[activeTarget]:{...state,status:"idle"}}})
}
activation += 1
requests.abortAll()
serverRequests.abortAll()
refreshing.clear()
activeTarget=current.key
}
function target(){return options.target()
}
function mutating(current=target()){return(mutationCounts()[current.key]??0)>0
}
function resetSelectedPreset(current){selectedPresetStates.delete(current.key)
setSelectedPresets((values)=>{const next={...values}
delete next[current.key]
return next
})
}
function invalidatePresetOperation(current,name){const state=bulkStates()[current.key]
if(state?.action!=="preset"||state.preset!==name)
return
bulkRetries.delete(current.key)
setBulkStates((values)=>({...values,[current.key]:{...state,status:"idle",completed:0,total:0,failed:[]}}))
}
function reconcileSelectedPreset(current,items){const states=selectedPresetStates.get(current.key)
const bulk=bulkStates()[current.key]
if(!states||bulk?.action==="preset"&&(bulk.status==="running"||bulk.status==="error"))
return
const isChanged=items.some((item)=>{const desired=states[item.name]
if(!desired)
return false
return(item.status==="connected"?"enabled":"disabled")!==desired
})
if(isChanged)
resetSelectedPreset(current)
}
function clearBulkFailure(current,name){setBulkStates((values)=>{const state=values[current.key]
if(!state||state.status!=="error"||!state.failed.includes(name))
return values
const failed=state.failed.filter((candidate)=>candidate!==name)
bulkRetries.set(current.key,(bulkRetries.get(current.key)??[]).filter((candidate)=>candidate.name!==name))
return{...values,[current.key]:{...state,status:failed.length>0?"error":"ready",failed}}})
}
function list(current=target()){return options.cache==="source"?source.list(current):snapshots()[current.key]??source.list(current)
}
async function refresh(current=target(),force=false){const pending=refreshing.get(current.key)
if(pending&&!force)
return pending
const requestState=requests.start(current.key,"refresh MCP servers",current.key in snapshots(),force)
if(!requestState)
return pending
const request=source.refresh(current,force,requestState.signal).then((items)=>{if(options.cache==="model"&&requestState.isCurrent())
setSnapshots((value)=>({...value,[current.key]:items}))
if(requestState.isCurrent())
reconcileSelectedPreset(current,items)
requestState.succeed()
return items
}).catch((error)=>{requestState.fail(error)
throw error
}).finally(()=>{requestState.finish()
if(refreshing.get(current.key)===request)
refreshing.delete(current.key)
})
refreshing.set(current.key,request)
return request
}
async function changeServer(current,name,action,operation=`${action} MCP server`,refreshAfter=true){requireChange(action,current)
const key=serverKey(current,name)
const pending=mutations.get(key)
if(pending){if(action!=="disconnect"||pending.action!=="connect")
return pending.promise
pending.cancel()
}
const requestState=serverRequests.start(key,operation,false)
if(!requestState)
return mutations.get(key)?.promise
changeMutationCount(current,1)
let released=false
const releaseMutation=()=>{if(released)
return
released=true
changeMutationCount(current,-1)
}
const request=options.change(current,name,action,requestState.signal).then(()=>{if(mutations.get(key)?.promise!==request)
return
requestState.succeed()
mutationRetries.delete(key)
clearBulkFailure(current,name)
}).catch((error)=>{if(mutations.get(key)?.promise===request){requestState.fail(error)
if(!requestState.signal.aborted&&!isAbortError(error)){mutationRetries.set(key,()=>changeServer(current,name,action,operation))
}}
throw error
}).finally(()=>{requestState.finish()
releaseMutation()
if(mutations.get(key)?.promise===request)
mutations.delete(key)
})
const cancel=()=>{const active=mutations.get(key)
if(!active||active.promise!==request)
return
mutations.delete(key)
serverRequests.abort(key)
releaseMutation()
}
mutations.set(key,{action,promise:request,cancel})
await request
if(refreshAfter)
await refresh(current,true)
}
function save(current,name,disabled){if(!persist())
return
preferences.setDesiredMcpState(current.scope,name,disabled?"disabled":"enabled")
}
async function toggle(name){const current=target()
const item=list(current).find((candidate)=>candidate.name===name)
const action=item&&mcpToggleAction2(item.status)
const pending=mutations.get(serverKey(current,name))
if(!action||pending&&!(action==="disconnect"&&pending.action==="connect"))
return
requireChange(action,current)
activation += 1
resetSelectedPreset(current)
save(current,name,action==="disconnect")
await changeServer(current,name,action)
}
async function activate(current=target()){setActive(current)
const generation=++activation
const hydration=preferences.load()
if(!hydration)
return
await hydration
const items=await refresh(current,true)
if(!persist()||generation!==activation||target().key!==current.key)
return
const results=await Promise.allSettled(items.map(async (item)=>{if(!persist()||generation!==activation||target().key!==current.key)
return
const desired=preferences.desiredMcpState(current.scope,item.name)
const action=mcpRestoreAction(item.status,desired)
if(!action||!canChange(action,current))
return
await changeServer(current,item.name,action,"restore MCP preference",false)
}))
const failed=options.signal?.aborted?[]:results.flatMap((result,index)=>result.status==="rejected"&&!isAbortError(result.reason)?[items[index].name]:[])
if(failed.length>0){options.notifications.show({variant:"warning",title:"MCP preferences",message:`Could not restore: ${failed.join(", ")}`
})
}
if(generation===activation&&target().key===current.key)
await refresh(current,true)
}
function reconnect(current=target()){return retryBackgroundRefresh(()=>activate(current),{signal:options.signal})
}
function bulkState(current=target()){return bulkStates()[current.key]??{action:"connect",status:"idle",completed:0,total:0,failed:[]
}}
async function changeMany(operation,changes,current=target()){if(mutating(current))
return
setActive(current)
const generation=(bulkGenerations.get(current.key)??0) + 1
bulkGenerations.set(current.key,generation)
setBulkStates((values)=>({...values,[current.key]:{...operation,status:"running",completed:0,total:changes.length,failed:[]}}))
if(changes.length===0){setBulkStates((values)=>({...values,[current.key]:{...operation,status:"ready",completed:0,total:0,failed:[]}}))
return
}
const failed=[]
const retry=[]
await Promise.all(changes.map(async ({name,action})=>{try{requireChange(action,current)
if(operation.action!=="preset")
save(current,name,action==="disconnect")
await changeServer(current,name,action,bulkDescription(operation,action),false)
} catch(error){if(!isAbortError(error)){failed.push(name)
retry.push({name,action})
}} finally{setBulkStates((values)=>{if(bulkGenerations.get(current.key)!==generation)
return values
const state=values[current.key]
if(!state||state.action!==operation.action)
return values
return{...values,[current.key]:{...state,completed:state.completed + 1}}})
}}))
if(bulkGenerations.get(current.key)!==generation)
return
bulkRetries.set(current.key,retry)
if(activeTarget===current.key)
await refresh(current,true).catch(()=>{})
failed.sort((left,right)=>left.localeCompare(right))
setBulkStates((values)=>({...values,[current.key]:{...operation,status:failed.length>0?"error":"ready",completed:changes.length,total:changes.length,failed
}}))
if(failed.length>0&&activeTarget===current.key){let action=operation.action==="preset"?`apply ${operation.preset}`:operation.action
if(operation.group)
action += ` ${operation.group}`
options.notifications.show({variant:"warning",title:"MCP servers",message:`Could not ${action}: ${failed.join(", ")}`
})
}}
return{list,refresh,reconnect,activate,deactivate(current){if(activeTarget!==current.key)
return
activeTarget=undefined
activation += 1
bulkGenerations.set(current.key,(bulkGenerations.get(current.key)??0) + 1)
setBulkStates((values)=>{const state=values[current.key]
if(!state||state.status!=="running")
return values
return{...values,[current.key]:{...state,status:"idle"}}})
requests.abortAll()
serverRequests.abortAll()
refreshing.clear()
},target,toggle,canChange,persist,state(current=target()){return requests.state(current.key)
},retry(current=target()){return refresh(current,true)
},serverState(name,current=target()){return serverRequests.state(serverKey(current,name))
},retryServer(name,current=target()){return mutationRetries.get(serverKey(current,name))?.()
},mutating,bulkState,selectedPreset(current=target()){return selectedPresets()[current.key]
},capturePreset(current=target()){return Object.fromEntries(list(current).map((item)=>[item.name,item.status==="connected"?"enabled":"disabled"]))
},applyPreset(name,states,current=target()){if(mutating(current))
return
const{changes}=mcpPresetPreview(list(current),states)
const unsupported=changes.find(({action})=>!canChange(action,current))
if(unsupported)
return Promise.reject(unsupportedChange(unsupported.action))
if(persist()){if(preferences.setDesiredMcpStates)
preferences.setDesiredMcpStates(current.scope,states)
else{for(const [server,state] of Object.entries(states)){preferences.setDesiredMcpState(current.scope,server,state)
}}}
setSelectedPresets((values)=>({...values,[current.key]:name}))
selectedPresetStates.set(current.key,{...states})
return changeMany({action:"preset",preset:name},changes,current)
},updateSelectedPreset(name,current=target()){invalidatePresetOperation(current,name)
if(selectedPresets()[current.key]===name)
resetSelectedPreset(current)
},renameSelectedPreset(previous,current=target()){invalidatePresetOperation(current,previous)
if(selectedPresets()[current.key]===previous)
resetSelectedPreset(current)
},clearSelectedPreset(name,current=target()){invalidatePresetOperation(current,name)
if(selectedPresets()[current.key]===name)
resetSelectedPreset(current)
},connectAll(current=target()){if(mutating(current)||!canChange("connect",current))
return
resetSelectedPreset(current)
return changeMany({action:"connect"},list(current).filter((item)=>mcpToggleAction2(item.status)==="connect").map((item)=>({name:item.name,action:"connect"})),current)
},disconnectAll(current=target()){if(mutating(current)||!canChange("disconnect",current))
return
resetSelectedPreset(current)
return changeMany({action:"disconnect"},list(current).filter((item)=>mcpToggleAction2(item.status)==="disconnect").map((item)=>({name:item.name,action:"disconnect"})),current)
},toggleGroup(group,names,current=target()){if(target().key!==current.key||mutating(current)||bulkState(current).status==="running")
return
const selected=new Set(names)
const items=list(current).filter((item)=>selected.has(item.name))
const action=mcpGroupToggleAction(items)
if(!action||!canChange(action,current))
return
resetSelectedPreset(current)
if(action==="connect"){for(const item of items)
if(mcpToggleAction2(item.status)==="disconnect")
save(current,item.name,false)
}
return changeMany({action,group},items.filter((item)=>mcpToggleAction2(item.status)===action).map((item)=>({name:item.name,action})),current)
},retryBulk(current=target()){const state=bulkState(current)
if(state.status!=="error"||state.failed.length===0)
return
const changes=bulkRetries.get(current.key)??[]
return changeMany({action:state.action,...state.preset&&{preset:state.preset},...state.group&&{group:state.group}},changes,current)
}}}
function createMcpController(api,persist,preferences,source,supportsChange){return createMcpModel({target(){const location=currentLocation(api)
return{...location,scope:preferencesScope({directory:location.routing.directory,worktree:api.state.path.worktree})
}},signal:api.lifecycle?.signal,notifications:{show:(input)=>api.ui.toast({...input,duration:4000})},cache:source?"source":"model",supportsChange:(_target,action)=>supportsChange?.(action)??typeof api.client.mcp?.[action]==="function",source:source??{list:()=>api.state.mcp(),async refresh(target,_force,signal){const result=await api.client.mcp.status(target.routing,{throwOnError:true,signal})
return Object.entries(result.data??{}).map(([name,status])=>({name,status:status.status,error:"error" in status?status.error:undefined
})).sort((left,right)=>left.name.localeCompare(right.name))
}},async change(target,name,action,signal){await api.client.mcp[action]({name,...target.routing},{throwOnError:true,signal})
}},persist,preferences)
}






var ICONS={limits:["\uDB80\uDE9A","%"],quota:["\uF0E4","%"],clock:["\uEA82","T"],todo:["\uEAB3","[T]"],subagents:["\uEA7E","[A]"],skills:["\uEAA4","[S]"],actions:["\uEB9E","[Q]"],lsp:["\uEAC4","{}"],mcp:["\uEB2D","[M]"],code_mode:["\uF121","[C]"],sections:["\uEBEB","[]"],scope:["\uEB01","@"],presets:["\uEBD2","#"],settings:["\uEAF8","[=]"],reset:["\uEB37","R"],save:["\uEB4B","S"],add:["\uEA60","+"],edit:["\uEA73","[R]"],history:["\uEA82","[T]"],swap:["\uDB81\uDCE1","<>"],copy:["\uEBCC","[C]"],export:["\uEBAC","[E]"],compact:["\uEAF5","[-]"],checked:["\uEBB3","[x]"],unchecked:["\uEBB5","[ ]"],selected:["\uEAB6",">"],expanded:["\uEAB4","v"],collapsed:["\uEAB6",">"],radioOn:["\uEA71","(*)"],radioOff:["\uEABC","( )"],done:["\uEAB2","v"],busy:["\uEA71","*"],idle:["\uEABC","-"],close:["\uEA76","x"],error:["\uEA87","!"],retry:["\uEA77","~"],pending:["\uDB86\uDD78","..."],connected:["\uDB81\uDC3E","(*)"],disconnected:["\uDB81\uDC3D","( )"],favorite:["\uEB59","*"],favoriteEmpty:["\uEA6A","+"],bookmark:["\uDB80\uDCC0","*"],bookmarkEmpty:["\uDB80\uDCC3","+"],mcpFavorite:["\uDB80\uDCC0","*"],mcpFavoriteEmpty:["\uDB80\uDCC3","+"],recent:["\uEA82","~"],info:["\uEA74","i"],bug:["\uEAAF","b"],search:["\uEA6D","/"],update:["\uDB80\uDC5F","^"],up:["\uEAA1","^"],down:["\uEA9A","v"],left:["\uEA9B","<"],right:["\uEA9C",">"],keyEnter:["\uEBEA","enter"],keyTab:["\uDB80\uDF12","tab"],keyEscape:["\uDB84\uDEB7","esc"],keySpace:["\uDB84\uDC50","space"],delete:["\uEA81","del"],priorityMedium:["\uEA71","-"],help:["\uEB32","?"],selectionLeft:["\uE0B6"," "],selectionRight:["\uE0B4"," "],selectionTopLeft:["\uDBFC\uDC04"," "],selectionTopRight:["\uDBFC\uDC05"," "],selectionBottomLeft:["\uDBFC\uDC06"," "],selectionBottomRight:["\uDBFC\uDC07"," "]
}
function uiIcon(name,style="nerd"){return ICONS[name][style==="text"?1:0]
}
var KEY_ICONS={up:"up",down:"down",left:"left",right:"right",enter:"keyEnter",tab:"keyTab",esc:"keyEscape",space:"keySpace","?":"help"
}
function keyHint(keys,style="nerd"){if(style==="text")
return keys
return keys.split(/([+/])/).map((key)=>{const icon=KEY_ICONS[key]
return icon?uiIcon(icon,style):key
}).join("")
}
function sectionIcon(section,style="nerd"){return uiIcon(section==="quick_actions"?"actions":section,style)
}
var SETTINGS_ICONS={sections:"sections",scope:"scope",presets:"presets",behavior:"settings",defaults:"reset",about:"info"
}
function settingsTabIcon(tab,style="nerd"){return uiIcon(SETTINGS_ICONS[tab],style)
}
var ACTION_ICONS=["edit","history","copy","export","compact","sections","add","actions","copy","up","down","history","down","up","checked"]
function quickActionIcon(command,style="nerd"){return uiIcon(ACTION_ICONS[QUICK_ACTION_IDS.indexOf(command)]??"actions",style)
}
function createIcons(style,multilineCorners=()=>true){return{style,multilineCorners,icon:(name)=>uiIcon(name,style()),key:(keys)=>keyHint(keys,style()),section:(section)=>sectionIcon(section,style()),tab:(tab)=>settingsTabIcon(tab,style()),action:(command)=>quickActionIcon(command,style())
}}
var defaultStyle=()=>"nerd"
var IconContext=createContext(createIcons(defaultStyle))
function IconProvider(props){return _$createComponent(IconContext.Provider,{get value(){return createIcons(()=>props.style(),()=>props.multilineCorners?.()!==false)
},get children(){return props.children
}})
}
function useIcons(){return useContext(IconContext)
}
var LSP_ICONS={zls:{nerd:"\uE6A9",text:"Zg"},"yaml-ls":{nerd:"\uE6A8",text:"Yml"},vue:{nerd:"\uDB82\uDC44",text:"Vue"},typescript:{nerd:"\uDB81\uDEE6",text:"TS"},tinymist:{nerd:"\uF37F",text:"Typ"},texlab:{nerd:"\uE69B",text:"TeX"},terraform:{nerd:"\uDB84\uDC62",text:"Tf"},svelte:{nerd:"\uE697",text:"Sv"},"sourcekit-lsp":{nerd:"\uDB81\uDEE5",text:"Sw"},rust:{nerd:"\uDB85\uDE17",text:"Rs"},"ruby-lsp":{nerd:"\uDB83\uDD2D",text:"Rb"},razor:{nerd:"\uE7C6",text:"Rz"},pyright:{nerd:"\uDB80\uDF20",text:"Py"},prisma:{nerd:"\uE684",text:"Pr"},"php intelephense":{nerd:"\uDB80\uDF1F",text:"PHP"},oxlint:{nerd:"\uEBB1",text:"Ox"},"ocaml-lsp":{nerd:"\uE67A",text:"Ml"},nixd:{nerd:"\uDB84\uDD05",text:"Nix"},"lua-ls":{nerd:"\uDB82\uDCB1",text:"Lua"},"kotlin-ls":{nerd:"\uDB84\uDE19",text:"Kt"},julials:{nerd:"\uE624",text:"Jl"},jdtls:{nerd:"\uDB82\uDF37",text:"Jv"},"haskell-language-server":{nerd:"\uDB83\uDC92",text:"Hs"},gopls:{nerd:"\uDB81\uDFD3",text:"Go"},gleam:{nerd:"\uE914",text:"Gl"},fsharp:{nerd:"\uE7A7",text:"F#"},"elixir-ls":{nerd:"\uE62D",text:"Ex"},eslint:{nerd:"\uE7D2",text:"ES"},dockerfile:{nerd:"\uDB82\uDC68",text:"Dk"},deno:{nerd:"\uE7C0",text:"Dn"},dart:{nerd:"\uE798",text:"Dt"},"clojure-lsp":{nerd:"\uE768",text:"Clj"},clangd:{nerd:"\uDB81\uDE72",text:"C++"},csharp:{nerd:"\uDB80\uDF1B",text:"C#"},biome:{nerd:"\uE8FB",text:"Bm"},bash:{nerd:"\uE691",text:"Sh"},astro:{nerd:"\uE6B3",text:"Ast"},json:{nerd:"\uDB81\uDE26",text:"{}"},tailwind:{nerd:"\uE8BA",text:"TW"},css:{nerd:"\uDB80\uDF1C",text:"CSS"},html:{nerd:"\uDB80\uDF1D",text:"HTM"}}
function lspIconName(id){const name=id.toLowerCase()
if(Object.hasOwn(LSP_ICONS,name))
return name
if(name.includes("typescript")||name.includes("tsserver")||name.includes("javascript"))
return "typescript"
if(name.includes("eslint"))
return "eslint"
if(name.includes("biome"))
return "biome"
if(name.includes("deno"))
return "deno"
if(name.includes("pyright")||name.includes("pylsp")||name.includes("ruff")||name==="ty")
return "pyright"
if(name.includes("gopls")||name==="go")
return "gopls"
if(name.includes("rust"))
return "rust"
if(name.includes("clang")||name.includes("ccls")||name.includes("c++"))
return "clangd"
if(name.includes("lua"))
return "lua-ls"
if(name.includes("ruby"))
return "ruby-lsp"
if(name.includes("java")||name.includes("jdt"))
return "jdtls"
if(name.includes("kotlin"))
return "kotlin-ls"
if(name.includes("csharp")||name.includes("omnisharp"))
return "csharp"
if(name.includes("fsharp"))
return "fsharp"
if(name.includes("elixir"))
return "elixir-ls"
if(name.includes("terraform"))
return "terraform"
if(name.includes("yaml"))
return "yaml-ls"
if(name.includes("json"))
return "json"
if(name.includes("tailwind"))
return "tailwind"
if(name.includes("css"))
return "css"
if(name.includes("html"))
return "html"
if(name.includes("bash")||name.includes("shell"))
return "bash"
if(name.includes("docker"))
return "dockerfile"
if(name.includes("php"))
return "php intelephense"
if(name.includes("dart"))
return "dart"
if(name.includes("zig")||name.includes("zls"))
return "zls"
if(name.includes("ocaml"))
return "ocaml-lsp"
if(name.includes("swift")||name.includes("sourcekit"))
return "sourcekit-lsp"
if(name.includes("prisma"))
return "prisma"
return
}
function lspIcon(id,style="nerd"){const name=lspIconName(id)
return name?LSP_ICONS[name][style]:id
}

var DialogContext=createContext2();
function createDialogStack(api,style=()=>"nerd",valid=()=>true,corners=()=>true){let frames=[]
let isReplacing=false
function close(){if(frames.length===0)
return
frames=[]
api.ui.dialog.clear()
}
function show(){const frame=frames.at(-1)
if(!frame)
return
isReplacing=true
try{api.ui.dialog.replace(()=>_$createComponent(DialogBoundary,{scope:{api,navigation,frame
},style,valid,corners
}),()=>{if(isReplacing||frames.at(-1)!==frame)
return
queueMicrotask(()=>{if(frames.at(-1)!==frame)
return
if(api.ui.dialog.open||!valid()){frames=[]
return
}
frames.pop()
show()
const restored=frames.at(-1)
const focus=api.renderer?.currentFocusedRenderable
if(restored&&focus)
setTimeout(()=>{if(frames.at(-1)===restored&&!focus.isDestroyed)
focus.focus()
},1)
})
})
api.ui.dialog.setSize(frame.size)
} finally{isReplacing=false
}}
const navigation={open(render,size="medium"){if(!valid())
return close()
frames.push({render,size,state:new Map
})
show()
},replace(render,size=frames.at(-1)?.size??"medium"){if(!valid())
return close()
const frame={render,size,state:new Map
}
if(frames.length>0)
frames[frames.length-1]=frame
else
frames.push(frame)
show()
},back(){if(!valid()||frames.length<=1)
return close()
frames.pop()
show()
},prompt(props){function showPrompt(value=props.value,retry=false){const render=()=>_$createComponent(api.ui.DialogPrompt,_$mergeProps(props,{value,get onCancel(){return navigation.back
},onConfirm:(input)=>{try{props.onConfirm?.(input)
} catch(error){api.ui.toast({variant:"error",title:props.title,message:error instanceof Error?error.message:"Invalid value",duration:4000
})
showPrompt(input,true)
}}}))
if(retry)
navigation.replace(render)
else
navigation.open(render)
}
showPrompt()
},close
}
return navigation
}
function DialogBoundary(props){const unregister=props.scope.api.keymap.registerLayer({mode:"modal",priority:2000,commands:[{name:`${PLUGIN_ID}.dialog.back`,run:props.scope.navigation.back
}],bindings:[{key:"escape",cmd:`${PLUGIN_ID}.dialog.back`
}]
})
onCleanup(unregister)
createEffect(()=>{if(!props.valid())
props.scope.navigation.close()
})
return _$createComponent(DialogContext.Provider,{get value(){return props.scope
},get children(){return _$createComponent(IconProvider,{get style(){return props.style
},get multilineCorners(){return props.corners
},get children(){return props.scope.frame.render()
}})
}})
}


function useDialogs(api){const scope=useContext2(DialogContext)
const icons=useIcons()
if(scope?.api===api)
return scope.navigation
return{...createDialogStack(api,icons.style,()=>true,icons.multilineCorners),back:()=>api.ui.dialog.clear(),close:()=>api.ui.dialog.clear()
}}
function useDialogState(key,initial){const scope=useContext2(DialogContext)
if(!scope)
return createSignal3(initial)
const saved=scope.frame.state.get(key)
if(saved)
return saved
const state=createSignal3(initial)
scope.frame.state.set(key,state)
return state
}
function useDialogScroll(key="scroll",initialPosition=0){const renderer=useRenderer()
const [position,setPosition]=useDialogState(key,initialPosition)
let body
let isPending=true
function restore(){if(!isPending||!body||body.isDestroyed)
return
if(position()>0&&body.scrollHeight===0)
return
isPending=false
body.scrollTo(position())
}
function save(){if(!isPending&&body&&!body.isDestroyed)
setPosition(body.scrollTop)
}
const frame=()=>{restore()
save()
}
renderer.on("frame",frame)
onCleanup2(()=>{save()
renderer.off("frame",frame)
})
return{ref(node){body=node
renderer.requestRender()
},restore,save
}}













import {RGBA,TextAttributes,TextAttributes as TextAttributes2,TextAttributes as TextAttributes3,RGBA as RGBA2,parseColor,TextAttributes as TextAttributes4,ScrollBoxRenderable,TextAttributes as TextAttributes10,TextAttributes as TextAttributes11,TextAttributes as TextAttributes12,TextAttributes as TextAttributes13} from "@opentui/core"

var transparent=RGBA.fromInts(0,0,0,0)
function selectionBackdrop(node){for(let parent=node.parent;parent; parent=parent.parent){if("backgroundColor" in parent&&parent.backgroundColor instanceof RGBA&&parent.backgroundColor.a>0&&(!("shouldFill" in parent)||parent.shouldFill!==false))
return parent.backgroundColor
}
return transparent
}
function paintCorners(node,buffer,icons){const backdrop=selectionBackdrop(node)
if(node.backgroundColor.equals(backdrop))
return
const left=node.screenX
const right=left + node.width-1
const top=node.screenY
const bottom=top + node.height-1
const multiline=node.height>1
const positions=multiline?[[left,top,"selectionTopLeft"],[right,top,"selectionTopRight"],[left,bottom,"selectionBottomLeft"],[right,bottom,"selectionBottomRight"]]:[[left,top,"selectionLeft"],[right,top,"selectionRight"]]
for(const [x,y,icon] of positions){if(x<0||y<0||x>=buffer.width||y>=buffer.height)
continue
buffer.setCell(x,y,icons.icon(icon),multiline?backdrop:node.backgroundColor,multiline?node.backgroundColor:backdrop)
}}
function SelectionBox(props){const icons=useIcons()
const [local,boxProps]=splitProps(props,["ref","iconOnly"])
let node
createEffect2(()=>{icons.style()
icons.multilineCorners()
node?.requestRender()
})
function after(buffer,delta){if(!this.buffered&&this.width>=3&&this.height>=1&&this.backgroundColor.a>0&&(this.height===1||icons.multilineCorners()))
paintCorners(this,buffer,icons)
props.renderAfter?.call(this,buffer,delta)
}
return(()=>{var _el$=_$createElement("box")
_$use((value)=>{node=value
untrack(()=>{if(typeof local.ref==="function")
local.ref(value)
})
},_el$)
_$spread(_el$,_$mergeProps(boxProps,{get paddingLeft(){return props.paddingLeft??props.padding??(local.iconOnly&&icons.style()==="text"?0:1)
},get paddingRight(){return props.paddingRight??props.padding??(local.iconOnly&&icons.style()==="text"?0:1)
},get renderAfter(){return _$memo(()=>icons.style()==="nerd")()?after:props.renderAfter
}}),false)
return _el$
})()
}
function DialogAction(props){const icons=useIcons()
const selected=()=>props.selected&&!props.disabled
const theme=()=>props.api.theme.current
return _$createComponent(SelectionBox,{get id(){return props.id
},get backgroundColor(){return _$memo(()=>!!selected())()?theme().primary:undefined
},onMouseOver:()=>props.onSelect(),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
if(!props.disabled)
props.onActivate()
},get children(){var _el$=_$createElement("text"),_el$2=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$insert(_el$,()=>icons.icon(props.icon),_el$2)
_$insert(_el$,()=>props.label,null)
_$effect((_$p)=>_$setProp(_el$,"fg",selected()?theme().selectedListItemText:theme().textMuted,_$p))
return _el$
}})
}







function DialogHeader(props){const icons=useIcons()
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` `),_el$4=_$createElement("text")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$4)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$setProp(_el$,"justifyContent","space-between")
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"wrapMode","none")
_$setProp(_el$2,"truncate",true)
_$setProp(_el$2,"height",1)
_$setProp(_el$2,"flexGrow",1)
_$insert(_el$2,()=>icons.icon(props.icon??"presets"),_el$3)
_$insert(_el$2,()=>props.title,null)
_$setProp(_el$4,"flexShrink",0)
_$setProp(_el$4,"onMouseUp",(event)=>{event.stopPropagation()
props.onBack()
})
_$insert(_el$4,()=>icons.key("esc"))
_$effect((_p$)=>{var _v$=props.api.theme.current.text,_v$2=TextAttributes.BOLD,_v$3=props.api.theme.current.textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$2,"attributes",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$4,"fg",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})()
}





function DialogSurface(props){const dimensions=useTerminalDimensions()
return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"paddingLeft",2)
_$setProp(_el$,"paddingRight",2)
_$setProp(_el$,"paddingTop",1)
_$setProp(_el$,"paddingBottom",1)
_$setProp(_el$,"gap",1)
_$insert(_el$,()=>props.children)
_$effect((_p$)=>{var _v$=props.id,_v$2=props.lift?-Math.min(6,Math.max(3,Math.floor(dimensions().height / 10))):undefined,_v$3=props.api.theme.current.backgroundPanel
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"id",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$,"marginTop",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$,"backgroundColor",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})()
}







function IconControl(props){function mouseOver(event){props.onMouseOver?.()
event.stopPropagation()
}
function mouseOut(event){props.onMouseOut?.()
event.stopPropagation()
}
return _$createComponent(SelectionBox,{iconOnly:true,width:3,height:1,flexShrink:0,alignSelf:"flex-start",alignItems:"center",justifyContent:"center",ref(r$){var _ref$=props.ref
typeof _ref$==="function"?_ref$(r$):props.ref=r$
},get id(){return props.id
},get backgroundColor(){return props.backgroundColor
},onMouseOver:mouseOver,onMouseOut:mouseOut,onMouseDown:(event)=>{event.stopPropagation()
props.onMouseDown?.(event)
},onMouseUp:(event)=>{event.stopPropagation()
props.onMouseUp?.(event)
},get children(){var _el$=_$createElement("text")
_$setProp(_el$,"height",1)
_$setProp(_el$,"onMouseOver",mouseOver)
_$setProp(_el$,"onMouseOut",mouseOut)
_$insert(_el$,()=>props.icon)
_$effect((_$p)=>_$setProp(_el$,"fg",props.foregroundColor,_$p))
return _el$
}})
}
function BookmarkControl(props){const icons=useIcons()
return _$createComponent(IconControl,{ref(r$){var _ref$=props.ref
typeof _ref$==="function"?_ref$(r$):props.ref=r$
},get id(){return props.id
},get icon(){return _$memo(()=>props.visible?.()===false)()?" ":icons.icon(props.bookmarked?"bookmark":"bookmarkEmpty")
},get backgroundColor(){return props.backgroundColor
},get foregroundColor(){return props.foregroundColor
},get onMouseOver(){return props.onMouseOver
},get onMouseOut(){return props.onMouseOut
},get onMouseDown(){return props.onMouseDown
},get onMouseUp(){return props.onMouseUp
}})
}








function ListRow(props){const [slots,presentation]=splitProps2(props,["leading","content","details","metadata","trailing","contentGap"])
return _$createComponent(SelectionBox,_$mergeProps(presentation,{get children(){return [(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"minWidth",0)
_$insert(_el$,()=>slots.leading,null)
_$insert(_el$,()=>slots.content,null)
_$insert(_el$,()=>slots.metadata,null)
_$insert(_el$,()=>slots.trailing,null)
_$effect((_$p)=>_$setProp(_el$,"gap",slots.contentGap??1,_$p))
return _el$
})(),_$memo(()=>slots.details)]
}}))
}












function SelectionMenu(props){const icons=useIcons()
const dialogs=useDialogs(props.api)
const scroll=useDialogScroll()
const dimensions=useTerminalDimensions2()
const [active,setActive]=useDialogState("selection",0)
const theme=()=>props.api.theme.current
let body
const prefix=`${PLUGIN_ID}.selection-menu`
createEffect3(()=>{if(active()>=props.options.length)
setActive(Math.max(0,props.options.length-1))
})
function move(offset){if(props.options.length===0)
return
const next=(active() + offset + props.options.length)%props.options.length
setActive(next)
body?.scrollChildIntoView(`${prefix}.${next}`)
}
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${prefix}.previous`,run:()=>move(-1)
},{name:`${prefix}.next`,run:()=>move(1)
},{name:`${prefix}.select`,run:()=>props.options[active()]&&props.onSelect(props.options[active()])
}],bindings:[{key:"up",cmd:`${prefix}.previous`
},{key:"down",cmd:`${prefix}.next`
},{key:"return",cmd:`${prefix}.select`
},{key:"space",cmd:`${prefix}.select`
}]
})
onCleanup3(unregister)
return _$createComponent(DialogSurface,{get api(){return props.api
},get lift(){return props.lift
},get children(){return [(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` `),_el$4=_$createElement("text")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$4)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"justifyContent","space-between")
_$insertNode(_el$2,_el$3)
_$insert(_el$2,()=>icons.icon("presets"),_el$3)
_$insert(_el$2,()=>props.title,null)
_$insert(_el$4,()=>icons.key("esc"))
_$effect((_p$)=>{var _v$=TextAttributes2.BOLD,_v$2=theme().text,_v$3=theme().textMuted,_v$4=dialogs.back
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$4,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$4,"onMouseUp",_v$4,_p$.o))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined
})
return _el$
})(),_$memo(()=>_$memo(()=>!!props.description)()&&(()=>{var _el$1=_$createElement("text")
_$setProp(_el$1,"wrapMode","word")
_$insert(_el$1,()=>props.description)
_$effect((_$p)=>_$setProp(_el$1,"fg",theme().textMuted,_$p))
return _el$1
})()),(()=>{var _el$5=_$createElement("scrollbox"),_el$6=_$createElement("box")
_$insertNode(_el$5,_el$6)
_$use((node)=>{body=node
scroll.ref(node)
},_el$5)
_$setProp(_el$5,"scrollX",false)
_$setProp(_el$6,"gap",1)
_$insert(_el$6,_$createComponent(For,{get each(){return props.options
},children:(option,index)=>_$createComponent(SelectionBox,{get id(){return `${prefix}.${index()}`
},paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo(()=>active()===index())()?theme().backgroundElement:undefined
},onMouseOver:()=>setActive(index()),onMouseUp:(event)=>{event.stopPropagation()
setActive(index())
props.onSelect(option)
},get children(){return props.renderOption?.(option)??[(()=>{var _el$10=_$createElement("text")
_$setProp(_el$10,"wrapMode","word")
_$insert(_el$10,(()=>{var _c$=_$memo(()=>!!option.icon)
return()=>_c$()?`${icons.icon(option.icon)} `:""
})(),null)
_$insert(_el$10,()=>option.title,null)
_$effect((_p$)=>{var _v$5=active()===index()?TextAttributes2.BOLD:undefined,_v$6=theme().text
_v$5!==_p$.e&&(_p$.e=_$setProp(_el$10,"attributes",_v$5,_p$.e))
_v$6!==_p$.t&&(_p$.t=_$setProp(_el$10,"fg",_v$6,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$10
})(),(()=>{var _el$11=_$createElement("text")
_$setProp(_el$11,"wrapMode","word")
_$insert(_el$11,()=>option.description)
_$effect((_$p)=>_$setProp(_el$11,"fg",theme().textMuted,_$p))
return _el$11
})(),_$memo(()=>props.renderDetails?.(option))]
}})
}))
_$effect((_$p)=>_$setProp(_el$5,"height",props.adaptive?Math.min(props.height??Math.min(props.options.length*3,15),Math.max(2,Math.floor(dimensions().height*0.75)-8)):props.height??Math.min(props.options.length*3,15),_$p))
return _el$5
})(),(()=>{var _el$7=_$createElement("text"),_el$8=_$createTextNode(` navigate \xB7 `),_el$9=_$createTextNode(` select \xB7 `),_el$0=_$createTextNode(` close`)
_$insertNode(_el$7,_el$8)
_$insertNode(_el$7,_el$9)
_$insertNode(_el$7,_el$0)
_$insert(_el$7,()=>icons.key("up/down"),_el$8)
_$insert(_el$7,()=>icons.key("enter"),_el$9)
_$insert(_el$7,()=>icons.key("esc"),_el$0)
_$effect((_$p)=>_$setProp(_el$7,"fg",theme().textMuted,_$p))
return _el$7
})()]
}})
}


function GuardedConfirmation(props){const dialogs=useDialogs(props.api)
createEffect4(()=>{if(!props.current())
dialogs.close()
})
const confirm=()=>{if(props.current())
props.onConfirm()
}
return _$createComponent(Show,{get when(){return props.render
},get fallback(){return _$createComponent(props.api.ui.DialogConfirm,{get title(){return props.title
},get message(){return props.message
},onConfirm:confirm,get onCancel(){return dialogs.back
}})
},children:(render)=>render()({confirm,cancel:dialogs.back
})
})
}










function Tab(props){const [local,boxProps]=splitProps3(props,["api","selected","focused","foregroundColor","count","children"])
const theme=()=>local.api.theme.current
return _$createComponent(SelectionBox,_$mergeProps(boxProps,{height:1,minWidth:0,get paddingLeft(){return props.paddingLeft??1
},get paddingRight(){return props.paddingRight??1
},get backgroundColor(){return _$memo(()=>!!local.focused)()?theme().primary:_$memo(()=>!!local.selected)()?theme().backgroundElement:props.backgroundColor
},get children(){var _el$=_$createElement("box"),_el$2=_$createElement("text")
_$insertNode(_el$,_el$2)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$setProp(_el$,"minWidth",0)
_$setProp(_el$2,"wrapMode","none")
_$setProp(_el$2,"truncate",true)
_$setProp(_el$2,"height",1)
_$insert(_el$2,()=>local.children)
_$insert(_el$,_$createComponent(Show2,{get when(){return local.count!==undefined
},get children(){var _el$3=_$createElement("text")
_$setProp(_el$3,"flexShrink",0)
_$setProp(_el$3,"wrapMode","none")
_$setProp(_el$3,"height",1)
_$insert(_el$3,()=>local.count)
_$effect((_p$)=>{var _v$=local.focused?theme().selectedListItemText:theme().textMuted,_v$2=TextAttributes3.DIM
_v$!==_p$.e&&(_p$.e=_$setProp(_el$3,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$3,"attributes",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$3
}}),null)
_$effect((_p$)=>{var _v$3=local.focused?theme().selectedListItemText:local.selected?theme().accent:local.foregroundColor??theme().textMuted,_v$4=local.selected?TextAttributes3.BOLD:undefined
_v$3!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$3,_p$.e))
_v$4!==_p$.t&&(_p$.t=_$setProp(_el$2,"attributes",_v$4,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$
}}))
}








function SingleLinePrompt(props){const theme=()=>props.api.theme.current
const [value,setValue]=useDialogState("prompt-value",props.value??"")
const [active,setActive]=useDialogState("prompt-control",0)
const [hovered,setHovered]=createSignal4()
let input
let actions
const confirm=()=>props.onConfirm?.(value())
const cancel=()=>props.onCancel?.()
const focus=(index)=>{setActive(index)
setHovered(undefined)
if(index===0)
input?.focus()
else
actions?.focus()
}
const prefix="opencode-mcp-deck.prompt"
createEffect5(()=>{const actionsFocused=active()>0
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1100,commands:[{name:`${prefix}.next`,run:()=>focus((active() + 1)%3)
},{name:`${prefix}.previous`,run:()=>focus((active() + 2)%3)
},{name:`${prefix}.activate`,run:()=>active()===2?cancel():confirm()
},{name:`${prefix}.horizontal`,enabled:()=>active()>0,run:()=>focus(active()===1?2:1)
}],bindings:[{key:"tab",cmd:`${prefix}.next`
},{key:"shift+tab",cmd:`${prefix}.previous`
},{key:"return",cmd:`${prefix}.activate`
},...actionsFocused?[{key:"left",cmd:`${prefix}.horizontal`
},{key:"right",cmd:`${prefix}.horizontal`
}]:[]]
})
onCleanup4(unregister)
})
onMount(()=>queueMicrotask(()=>input?.focus()))
return _$createComponent(DialogSurface,{get api(){return props.api
},get children(){return [_$createComponent(DialogHeader,{get api(){return props.api
},get title(){return props.title
},onBack:cancel
}),_$memo(()=>props.description?.()),(()=>{var _el$=_$createElement("input")
_$use((node)=>{input=node
},_el$)
_$setProp(_el$,"onInput",setValue)
_$setProp(_el$,"on:focused",()=>setActive(0))
_$effect((_p$)=>{var _v$=value(),_v$2=props.placeholder,_v$3=theme().text,_v$4=theme().text,_v$5=theme().backgroundPanel,_v$6=theme().backgroundElement,_v$7=theme().primary,_v$8=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"value",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$,"placeholder",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$,"textColor",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$,"focusedTextColor",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$,"backgroundColor",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp(_el$,"focusedBackgroundColor",_v$6,_p$.n))
_v$7!==_p$.s&&(_p$.s=_$setProp(_el$,"cursorColor",_v$7,_p$.s))
_v$8!==_p$.h&&(_p$.h=_$setProp(_el$,"placeholderColor",_v$8,_p$.h))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined,h:undefined
})
return _el$
})(),(()=>{var _el$2=_$createElement("box")
_$use((node)=>{actions=node
},_el$2)
_$setProp(_el$2,"flexDirection","row")
_$setProp(_el$2,"gap",1)
_$setProp(_el$2,"focusable",true)
_$insert(_el$2,_$createComponent(DialogAction,{get api(){return props.api
},id:`${prefix}.save`,label:"Save",icon:"save",get selected(){return(hovered()??active())===1
},onSelect:()=>setHovered(1),onActivate:confirm
}),null)
_$insert(_el$2,_$createComponent(DialogAction,{get api(){return props.api
},id:`${prefix}.cancel`,label:"Cancel",icon:"close",get selected(){return(hovered()??active())===2
},onSelect:()=>setHovered(2),onActivate:cancel
}),null)
return _el$2
})()]
}})
}

function subtleLineColor(background,border){const from=parseColor(background)
const to=parseColor(border)
return RGBA2.fromValues(from.r + (to.r-from.r)*0.45,from.g + (to.g-from.g)*0.45,from.b + (to.b-from.b)*0.45)
}




var PickerComponent=lazy(async ()=>{const path=import.meta.url.includes("/dist/tui.js")?"./icon-picker.js":"./icon-picker/icon-picker"
const module=await import(path)
return{default:module.IconPicker
}})
function IconPicker(props){return(()=>{var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(Suspense,{get children(){return _$createComponent(PickerComponent,props)
}}))
return _el$
})()
}
var ICON_CHOICE_IDS=["plus","check","circle","star","pin","bolt","book","search","code","terminal","gear","shield","lock","unlock","eye","clock","refresh","history","copy","export","edit","fork","list","play","pause","stop","rocket","bug","beaker","wand","cloud","server","folder","file","heart","lightbulb","arrow-up","arrow-down","warning","close"]
var choices=new Set(ICON_CHOICE_IDS)
function iconChoiceLabel(id){return id.replaceAll("-"," ")
}
var glyphs={plus:["\uEA60","+"],check:["\uEAB2","v"],circle:["\uEAEE","o"],star:["\uEA6A","*"],pin:["\uEBAB","^"],bolt:["\uEA86","!"],book:["\uEAA4","B"],search:["\uEA6D","?"],code:["\uEAC4","#"],terminal:["\uEA85",">"],gear:["\uEB51","G"],shield:["\uEBB3","S"],lock:["\uEA75","L"],unlock:["\uEB74","U"],eye:["\uEA70","E"],clock:["\uEA82","T"],refresh:["\uEAF5","R"],history:["\uEA82","H"],copy:["\uEBCC","C"],export:["\uEBAC","X"],edit:["\uEA73","/"],fork:["\uEB9E","F"],list:["\uEBEB","="],play:["\uEB2C",">"],pause:["\uEAD1","|"],stop:["\uEAD7","s"],rocket:["\uEB44","r"],bug:["\uEAAF","b"],beaker:["\uEA79","t"],wand:["\uEAB6","w"],cloud:["\uEABA","c"],server:["\uEB50","s"],folder:["\uEA83","D"],file:["\uEA7B","f"],heart:["\uEB05","h"],lightbulb:["\uEA61","i"],"arrow-up":["\uEAA1","^"],"arrow-down":["\uEA9A","v"],warning:["\uEA6C","!"],close:["\uEA76","x"]
}
var terminalIconIDs=[...ICON_CHOICE_IDS]
function terminalIcon(id,style){return(glyphs[id]??glyphs.bolt)[style==="nerd"?0:1]
}
function terminalIconLabel(id){return iconChoiceLabel(id)
}
function McpErrorDialog(props){return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return `MCP error \xB7 ${props.name}`
},height:12,get options(){return [{title:`Status \xB7 ${props.status}`,value:"error",description:props.error,icon:"error"
}]
},onSelect:()=>{}})
}

function reorderItems(items,from,to,key){const source=items.findIndex((item)=>key(item)===from)
const target=items.findIndex((item)=>key(item)===to)
const next=[...items]
if(source===-1||target===-1||source===target)
return next
const [item]=next.splice(source,1)
next.splice(target,0,item)
return next
}
function builtInPreferences(defaults){return{behavior:{toggleKey:defaults.toggleKey,focusKey:defaults.focusKey,searchKey:defaults.searchKey,persistMcp:defaults.persistMcp,limitsRefreshMinutes:defaults.limitsRefreshMinutes,startInChat:defaults.startInChat,showSessionTitle:defaults.showSessionTitle,showSessionDate:defaults.showSessionDate,cornerFont:defaults.cornerFont,lspIconStyle:defaults.lspIconStyle,rowDensity:defaults.rowDensity,toolbarOverflow:defaults.toolbarOverflow,codeModePlacement:defaults.codeModePlacement,sectionItemLimits:defaults.sectionItemLimits,quickActionOrder:defaults.quickActionOrder,quickActionVisibility:defaults.quickActionVisibility
},layout:{sections:defaults.sections,expanded:DEFAULT_SECTION_EXPANSION,order:defaults.sectionOrder??[...SIDEBAR_SECTIONS]
},desiredMcpStates:{}}}
function codexBindingKey(target){return JSON.stringify([target.providerID,target.connectionID?{connectionID:target.connectionID}:null])
}
function legacyKey(key){try{const value=JSON.parse(key)
return Array.isArray(value)&&value.length===2&&value.every((part)=>typeof part==="string"&&part)?value:undefined
} catch{return
}}
function migrateCodexAccountBindings(value){if(!value||typeof value!=="object"||Array.isArray(value))
return{}
return Object.fromEntries(Object.entries(value).filter(([key,account])=>key&&typeof account==="string"&&account.trim()))
}
function codexBindingAccount(bindings,target,modelID){const confirmed=bindings[codexBindingKey(target)]
if(confirmed||target.connectionID)
return confirmed
const legacy=Object.entries(bindings).filter(([key])=>legacyKey(key)?.[0]===target.providerID)
const accounts=new Set(legacy.map(([,account])=>account))
if(accounts.size===1)
return [...accounts][0]
return modelID?bindings[JSON.stringify([target.providerID,modelID])]:undefined
}
function changeCodexBinding(current,target,accountID){const next=migrateCodexAccountBindings(current)
if(!target.connectionID){for(const key of Object.keys(next)){if(legacyKey(key)?.[0]===target.providerID)
delete next[key]
}}
const key=codexBindingKey(target)
if(accountID)
next[key]=accountID
else
delete next[key]
return next
}
function normalizeMcpGroupPath(value){return String(value??"").split("/").map((segment)=>segment.trim()).filter(Boolean).join("/")
}
function assignGroup(groups,key,value){const next={...groups}
if(!key)
return next
const group=value?.trim().slice(0,64)
if(!group){delete next[key]
return next
}
const canonical=Object.values(next).find((item)=>item.toLocaleLowerCase()===group.toLocaleLowerCase())
next[key]=canonical??group
return next
}
var GROUP_START="@start"
var SERVER_GROUP_PREFIX="@server/"
var MAX_GROUP_NAME_LENGTH=64
var MAX_GROUP_STORED_LENGTH=512
function serverGroupScopeKey(serverKey){return SERVER_GROUP_PREFIX + encodeURIComponent(String(serverKey??""))
}
function parseServerGroupIdentity(value){const normalized=normalizeMcpGroupPath(value)
const segments=normalized.split("/").filter(Boolean)
if(segments.length<2||segments[0].toLocaleLowerCase()!=="@server"||!segments[1])
return
let serverKey
try{serverKey=decodeURIComponent(segments[1])
} catch{return
}
if(!serverKey)
return
return{serverKey,relative:segments.slice(2).join("/"),root:serverGroupScopeKey(serverKey),segments:segments.slice(2)
}}
function canonicalGroupSegments(normalized){const parsed=parseServerGroupIdentity(normalized)
if(!parsed)
return normalized.split("/").filter(Boolean)
return [parsed.root,...parsed.segments]
}
function groupPathKey(value){return canonicalGroupStoragePath(value)
}
function normalizeGroupStorageValue(value,allowScopeRoot=false){const normalized=normalizeMcpGroupPath(value)
if(!normalized)
return ""
const parsed=parseServerGroupIdentity(normalized)
if(parsed){if(parsed.segments.length===0)
return allowScopeRoot?parsed.root.slice(0,MAX_GROUP_STORED_LENGTH):""
const relative=parsed.segments.join("/")
if(relative.length>MAX_GROUP_NAME_LENGTH)
return ""
const stored=[parsed.root,...parsed.segments].join("/")
return stored.length<=MAX_GROUP_STORED_LENGTH?stored:""
}
const lower=normalized.toLocaleLowerCase()
if(lower==="@server"||lower.startsWith(SERVER_GROUP_PREFIX))
return ""
return normalized.slice(0,MAX_GROUP_NAME_LENGTH)
}
function scopedMcpIdentity(key){if(!key.startsWith("["))
return
try{const parts=JSON.parse(key)
if(Array.isArray(parts)&&parts.length===2&&parts.every((item)=>typeof item==="string"&&item)&&JSON.stringify(parts)===key)
return [parts[0],parts[1]]
} catch{}
return
}
function validGroupOrderName(name,parent){if(!name.includes("/"))
return name.length>0&&name.length<=MAX_GROUP_NAME_LENGTH
return !parent&&name.length<=MAX_GROUP_STORED_LENGTH&&parseServerGroupIdentity(name)?.root===name
}
function assignMcpGroup(groups,key,value){const next={...groups}
if(!key)
return next
const group=normalizeGroupStorageValue(value)
if(!group){delete next[key]
return next
}
const wanted=groupPathKey(group)
const canonical=Object.values(next).find((item)=>groupPathKey(item)===wanted)
next[key]=canonical??group
return next
}
function canonicalGroupStoragePath(value){const normalized=normalizeMcpGroupPath(value)
if(!normalized)
return ""
return canonicalGroupSegments(normalized).join("/")
}
var PORTABLE_SETTINGS_FORMAT="opencode-mcp-deck/settings"
function object(value,path){if(!value||typeof value!=="object"||Array.isArray(value))
throw new Error(`${path} must be an object`)
return value
}
function pointer(path,key){return `${path}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`
}
function unknownKeys(input,allowed,path,output){for(const key of Object.keys(input))
if(!allowed.includes(key))
output.push(pointer(path,key))
}
function parseVisibility(value,path,unsupported){const input=object(value,path)
return Object.fromEntries(Object.entries(input).flatMap(([name,visible])=>{if(!SIDEBAR_SECTIONS.includes(name)){unsupported.push(pointer(path,name))
return []
}
if(typeof visible!=="boolean")
throw new Error(`${pointer(path, name)} must be a boolean`)
return [[name,visible]]
}))
}
function parseLayout(value,unsupported){const input=object(value,"/layout")
unknownKeys(input,["sections","expanded","order"],"/layout",unsupported)
const sections=input.sections===undefined?{}:parseVisibility(input.sections,"/layout/sections",unsupported)
const expanded=input.expanded===undefined?{}:parseVisibility(input.expanded,"/layout/expanded",unsupported)
let order
if(input.order!==undefined){if(!Array.isArray(input.order))
throw new Error("/layout/order must be an array")
const supported=[]
const seen=new Set
for(const [index,name] of input.order.entries()){if(typeof name!=="string")
throw new Error(`/layout/order/${index} must be a section name`)
if(!SIDEBAR_SECTIONS.includes(name))
unsupported.push(`/layout/order/${index}`)
else if(seen.has(name))
throw new Error(`/layout/order/${index} duplicates ${name}`)
else{seen.add(name)
supported.push(name)
}}
order=parseSectionOrder(supported)
}
return{sections,expanded,...order&&{order}}}
function parseMcp(value){const input=object(value,"/mcp")
return Object.fromEntries(Object.entries(input).map(([name,state])=>{if(!name.trim())
throw new Error("/mcp contains an empty server name")
if(state!=="enabled"&&state!=="disabled"){throw new Error(`${pointer("/mcp", name)} must be enabled or disabled`)
}
return [name,state]
}).sort(([left],[right])=>left.localeCompare(right)))
}
function parsePortableSettings(source){let value
try{value=JSON.parse(source)
} catch(error){throw new Error("Malformed settings JSON",{cause:error})
}
const input=object(value,"Settings JSON")
if(input.format!==PORTABLE_SETTINGS_FORMAT&&!LEGACY_PORTABLE_SETTINGS_FORMATS.includes(input.format))
throw new Error(`Expected format ${PORTABLE_SETTINGS_FORMAT}`)
if(input.version!==1)
throw new Error(`Unsupported settings version ${String(input.version)}`)
const unsupported=[]
unknownKeys(input,["format","version","layout","mcp","behavior"],"",unsupported)
const hasLayout=Object.hasOwn(input,"layout")
const hasMcp=Object.hasOwn(input,"mcp")
const behavior={}
if(input.behavior!==undefined){const raw=object(input.behavior,"/behavior")
unknownKeys(raw,["toolbarOverflow","codeModePlacement"],"/behavior",unsupported)
if(raw.codeModePlacement!==undefined){if(raw.codeModePlacement!=="mcp"&&raw.codeModePlacement!=="section")
throw new Error("/behavior/codeModePlacement must be mcp or section")
behavior.codeModePlacement=raw.codeModePlacement
}
if(raw.toolbarOverflow!==undefined){if(raw.toolbarOverflow!=="menu"&&raw.toolbarOverflow!=="wrap")
throw new Error("/behavior/toolbarOverflow must be menu or wrap")
behavior.toolbarOverflow=raw.toolbarOverflow
}}
if(!hasLayout&&!hasMcp&&!behavior.toolbarOverflow&&!behavior.codeModePlacement)
throw new Error("Settings JSON contains no supported settings")
const settings={format:PORTABLE_SETTINGS_FORMAT,version:1,...hasLayout&&{layout:parseLayout(input.layout,unsupported)},...hasMcp&&{mcp:parseMcp(input.mcp)},...(behavior.toolbarOverflow||behavior.codeModePlacement)&&{behavior}}
unsupported.sort()
return{settings,unsupported}}
function serializePortableSettings(layout,mcp,behavior){return `${JSON.stringify({
    format: PORTABLE_SETTINGS_FORMAT,
    version: 1,
    layout,
    ...behavior && { behavior },
    mcp: Object.fromEntries(Object.entries(mcp).sort(([left], [right]) => left.localeCompare(right)))
  }, undefined, 2)}
`
}
function normalizePresetName(value){const name=value.trim()
if(!name)
throw new Error("Enter a preset name")
if(name.length>64)
throw new Error("Preset names can contain at most 64 characters")
return name
}
function createPreferencePresetActions(input){return{saveLayoutPreset(value){input.load()
const name=normalizePresetName(value)
if(Object.keys(input.layoutPresets()).some((candidate)=>candidate.toLocaleLowerCase()===name.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
if(Object.keys(input.layoutPresets()).length>=50)
throw new Error("You can save at most 50 layout presets")
const layout=input.currentLayoutPreset()
input.persistLayoutPresets({...input.layoutPresets(),[name]:layout},{name,layout})
return name
},updateLayoutPreset(name){if(!input.layoutPresets()[name])
return false
const layout=input.currentLayoutPreset()
input.persistLayoutPresets({...input.layoutPresets(),[name]:layout},{name,layout})
return true
},renameLayoutPreset(current,value){const name=normalizePresetName(value)
const preset=input.layoutPresets()[current]
if(!preset)
throw new Error("Layout preset no longer exists")
if(name.toLocaleLowerCase()!==current.toLocaleLowerCase()&&Object.keys(input.layoutPresets()).some((candidate)=>candidate.toLocaleLowerCase()===name.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
const next={...input.layoutPresets()}
delete next[current]
next[name]=preset
input.persistLayoutPresets(next,{name,layout:preset,previousName:current})
return name
},deleteLayoutPreset(name){if(!input.layoutPresets()[name])
return false
const next={...input.layoutPresets()}
delete next[name]
input.persistLayoutPresets(next,{name})
return true
},saveMcpPreset(value,states){input.requireHydration()
if(Object.keys(states).length===0)
throw new Error("There are no MCP servers to save")
const name=normalizePresetName(value)
if(Object.keys(input.mcpPresets()).some((candidate)=>candidate.toLocaleLowerCase()===name.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
if(Object.keys(input.mcpPresets()).length>=50)
throw new Error("You can save at most 50 MCP presets")
const preset={...states}
input.persistMcpPresets({...input.mcpPresets(),[name]:preset},{operation:"save",name,states:preset})
return name
},updateMcpPreset(name,states){input.requireHydration()
if(!input.mcpPresets()[name])
return false
if(Object.keys(states).length===0)
throw new Error("There are no MCP servers to save")
const preset={...states}
input.persistMcpPresets({...input.mcpPresets(),[name]:preset},{operation:"update",name,states:preset})
return true
},renameMcpPreset(current,value){input.requireHydration()
const name=normalizePresetName(value)
const preset=input.mcpPresets()[current]
if(!preset)
throw new Error("MCP preset no longer exists")
if(name.toLocaleLowerCase()!==current.toLocaleLowerCase()&&Object.keys(input.mcpPresets()).some((candidate)=>candidate.toLocaleLowerCase()===name.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
const next={...input.mcpPresets()}
delete next[current]
next[name]=preset
input.persistMcpPresets(next,{operation:"rename",name,previousName:current})
return name
},deleteMcpPreset(name){input.requireHydration()
if(!input.mcpPresets()[name])
return false
const next={...input.mcpPresets()}
delete next[name]
input.persistMcpPresets(next,{operation:"delete",name})
return true
}}}
function valid(path){return path&&normalizeGroupStorageValue(path)===path
}
function sharedPath(name){return typeof name==="string"&&valid(name)&&!parseServerGroupIdentity(name)
}
function transitions(raw){if(!Array.isArray(raw))
return []
const unique=new Map
for(const item of raw){if(!item||typeof item.id!=="string"||!/^\d{13}-[a-f0-9-]{36}$/u.test(item.id))
continue
if(!sharedPath(item.from)||item.to!==undefined&&!sharedPath(item.to))
continue
if(item.undo!==undefined&&(typeof item.undo!=="string"||!/^\d{13}-[a-f0-9-]{36}$/u.test(item.undo)))
continue
unique.set(item.id,{id:item.id,from:item.from,...item.to&&{to:item.to},...item.undo&&{undo:item.undo}})
}
return [...unique.values()].sort((a,b)=>a.id.localeCompare(b.id)).slice(-16)
}
function toolbarPinKey(pin){return pin.kind==="action"?`action:${pin.id}`:`skill:${pin.location}`
}
function identifier(value){return typeof value==="string"&&/^[a-z][a-z\d-]{0,47}$/u.test(value)
}
function iconList(value){return Array.isArray(value)&&value.length<=3&&value.every((item)=>identifier(item))
}
function validToolbarPinText(text){return text.length<=128&&[...text].every((character)=>{const point=character.codePointAt(0)??0
return point>=32&&point!==127&&point!==8232&&point!==8233
})
}
function parsePin(value){if(!value||typeof value!=="object")
return
const input=value
if(!identifier(input.icon))
return
if(input.icons!==undefined&&!iconList(input.icons))
return
const text=typeof input.text==="string"?input.text.trim():""
if(!validToolbarPinText(text))
return
const stateIcons=Object.fromEntries(Object.entries(input.stateIcons&&typeof input.stateIcons==="object"?input.stateIcons:{}).filter(([key,icon])=>identifier(key)&&identifier(icon)))
const stateIconLists=Object.fromEntries(Object.entries(input.stateIconLists&&typeof input.stateIconLists==="object"?input.stateIconLists:{}).filter(([key,entry])=>identifier(key)&&iconList(entry)))
const base=input.icons
if(!text&&(base?.length===0||Object.values(stateIconLists).some((list)=>list.length===0)))
return
const icons={icon:input.icon,...base&&{icons:[...base]},...text&&{text},...Object.keys(stateIcons).length>0&&{stateIcons},...Object.keys(stateIconLists).length>0&&{stateIconLists}}
if(input.kind==="action"&&QUICK_ACTION_IDS.includes(input.id))
return{kind:"action",id:input.id,...icons}
if(input.kind==="skill"&&typeof input.location==="string"&&input.location.trim()&&typeof input.name==="string"&&input.name.trim())
return{kind:"skill",location:input.location,name:input.name.trim().slice(0,128),...icons}
return
}
function parseToolbarPins(value){if(!Array.isArray(value))
return []
const keys=new Set
return value.flatMap((candidate)=>{const pin=parsePin(candidate)
if(!pin||keys.has(toolbarPinKey(pin))||keys.size>=100)
return []
keys.add(toolbarPinKey(pin))
return [pin]
})
}
function configurePin(current,change){if(change.expected&&change.expected!==JSON.stringify(current))
throw new Error("Pin changed; reopen its configuration")
const stateIcons={...current.stateIcons}
const stateIconLists={...current.stateIconLists}
const lists=Object.entries(change.stateIconLists??{})
for(const [state,values] of lists){if(!identifier(state)||values!==null&&!iconList(values))
throw new Error("Choose zero to three state icons")
if(values===null)
delete stateIconLists[state]
else
stateIconLists[state]=[...values]
}
const changes=Object.entries(change.stateIcons??{})
for(const [state,icon] of changes){if(!identifier(state)||icon!==null&&!identifier(icon))
throw new Error("Invalid state icon")
if(icon===null)
delete stateIcons[state]
else
stateIcons[state]=icon
}
const pin=parsePin({...current,icon:change.icon,stateIcons,stateIconLists,...change.icons!==undefined&&{icons:change.icons??undefined},...change.text!==undefined&&{text:change.text??undefined}})
if(!pin)
throw new Error("Choose up to three icons and a single-line label")
return pin
}
function changeToolbarPins(current=[],change){const pins=parseToolbarPins(current)
if(change.operation==="pin"){const pin=parsePin(change.pin)
if(!pin)
throw new Error("Invalid toolbar pin")
if(pins.some((item)=>toolbarPinKey(item)===toolbarPinKey(pin)))
throw new Error("This item is already pinned")
if(pins.length>=100)
throw new Error("You can pin at most 100 items")
return [...pins,pin]
}
const index=pins.findIndex((pin)=>toolbarPinKey(pin)===change.key)
if(index===-1){if(change.operation==="configure")
throw new Error("Pin no longer exists; reopen the toolbar manager")
return pins
}
if(change.operation==="configure"){pins[index]=configurePin(pins[index],change)
return pins
}
const [pin]=pins.splice(index,1)
if(change.operation==="move"){const destination=pins.findIndex((item)=>toolbarPinKey(item)===change.before)
pins.splice(destination===-1?pins.length:destination,0,pin)
}
return pins
}
function record(value){if(!value||typeof value!=="object"||Array.isArray(value))
return
return value
}
function versionField(input,key,legacyKey){const current=input?.[key]
if(typeof current==="string")
return current
const legacy=input?.[legacyKey]
return typeof legacy==="string"?legacy:undefined
}
function parsePluginSettings(value){const input=record(value)
if(!input)
return{}
return{...typeof input.toggleKey==="string"&&input.toggleKey.trim()&&{toggleKey:input.toggleKey.trim()},...typeof input.focusKey==="string"&&input.focusKey.trim()&&{focusKey:input.focusKey.trim()},...typeof input.searchKey==="string"&&input.searchKey.trim()&&{searchKey:input.searchKey.trim()},...typeof input.persistMcp==="boolean"&&{persistMcp:input.persistMcp},...(input.codeModePlacement==="mcp"||input.codeModePlacement==="section")&&{codeModePlacement:input.codeModePlacement
},...parseLimitsRefreshMinutes(input.limitsRefreshMinutes)!==undefined&&{limitsRefreshMinutes:parseLimitsRefreshMinutes(input.limitsRefreshMinutes)
},...typeof input.startInChat==="boolean"&&{startInChat:input.startInChat},...(input.toolbarOverflow==="menu"||input.toolbarOverflow==="wrap")&&{toolbarOverflow:input.toolbarOverflow
},...typeof input.showSessionTitle==="boolean"&&{showSessionTitle:input.showSessionTitle},...typeof input.showSessionDate==="boolean"&&{showSessionDate:input.showSessionDate},...typeof input.cornerFont==="boolean"&&{cornerFont:input.cornerFont},...(input.lspIconStyle==="nerd"||input.lspIconStyle==="text")&&{lspIconStyle:input.lspIconStyle},...(input.rowDensity==="compact"||input.rowDensity==="comfortable")&&{rowDensity:input.rowDensity
},...Object.keys(parseSectionItemLimits(input.sectionItemLimits)).length>0&&{sectionItemLimits:parseSectionItemLimits(input.sectionItemLimits)
},...parseQuickActionOrder(input.quickActionOrder)&&{quickActionOrder:parseQuickActionOrder(input.quickActionOrder)
},...Object.keys(parseQuickActionVisibility(input.quickActionVisibility)).length>0&&{quickActionVisibility:parseQuickActionVisibility(input.quickActionVisibility)
}}}
function parseLayoutPresets(value){const input=record(value)
if(!input)
return{}
const presets={}
const entries=Object.entries(input).sort(([left],[right])=>left.localeCompare(right))
for(const [candidate,preset] of entries){const name=candidate.trim().slice(0,64)
const layout=parseSectionLayout(preset)
if(name&&layout&&Object.keys(presets).length<50)
presets[name]=layout
}
return presets
}
function parseDesiredMcpStates(value){const input=record(value)
if(!input)
return{}
return Object.fromEntries(Object.entries(input).filter((entry)=>Boolean(entry[0])&&(entry[1]==="enabled"||entry[1]==="disabled")).sort(([left],[right])=>left.localeCompare(right)))
}
function parseMcpPresets(value){const input=record(value)
if(!input)
return{}
const presets={}
const names=new Set
const entries=Object.entries(input).sort(([left],[right])=>left.localeCompare(right))
for(const [candidate,preset] of entries){const name=candidate.trim().slice(0,64)
const states=parseDesiredMcpStates(preset)
const key=name.toLocaleLowerCase()
if(name&&!names.has(key)&&Object.keys(states).length>0&&Object.keys(presets).length<50){names.add(key)
presets[name]=states
}}
return presets
}
function parseStringList(value){if(!Array.isArray(value))
return
return [...new Set(value.filter((item)=>typeof item==="string"&&item.length>0))].sort()
}
function parseRecentItems(value,accepts){if(!Array.isArray(value))
return []
return [...new Set(value.filter((item)=>typeof item==="string"&&item.length>0&&accepts(item)))].slice(0,10)
}
function parseRecentSkills(value){return parseRecentItems(value,(item)=>Boolean(item))
}
function parseRecentQuickActions(value){return parseRecentItems(value,(item)=>QUICK_ACTION_IDS.includes(item))
}
function parseFavoriteQuickActions(value){if(!Array.isArray(value))
return []
const selected=new Set(value.filter((item)=>QUICK_ACTION_IDS.includes(item)))
return QUICK_ACTION_IDS.filter((id)=>selected.has(id))
}
function parseMcpServerGroups(value){const input=record(value)
if(!input)
return{}
return Object.fromEntries(Object.entries(input).flatMap(([server,rawGroup])=>{const scoped=scopedMcpIdentity(server)
const group=typeof rawGroup==="string"?normalizeGroupStorageValue(rawGroup,Boolean(scoped&&rawGroup===serverGroupScopeKey(scoped[0]))):""
return server.trim()&&group?[[server,group]]:[]
}))
}
function parseMcpGroupPaths(value){if(!Array.isArray(value))
return []
const seen=new Set
const paths=[]
for(const raw of value){if(typeof raw!=="string")
continue
const path=normalizeGroupStorageValue(raw)
const key=groupPathKey(path)
if(!path||seen.has(key))
continue
seen.add(key)
paths.push(path)
}
return paths.slice(0,500)
}
function parseGroupAfterRow(value){const entries=Object.entries(record(value)??{}).filter(([path,row])=>{if(typeof row!=="string"||!path.includes("/")||normalizeGroupStorageValue(path)!==path)
return false
if(row===GROUP_START)
return true
const identity=scopedMcpIdentity(row)
const scope=parseServerGroupIdentity(path)
return identity&&(!scope||scope.serverKey===identity[0])
})
return Object.fromEntries(entries.slice(0,500))
}
function parseMcpRowOrder(value){if(!Array.isArray(value))
return []
return [...new Set(value.filter((key)=>typeof key==="string"&&Boolean(scopedMcpIdentity(key))))]
}
function parseGroupOrderNames(value,parent){if(!Array.isArray(value))
return []
const seen=new Set
const order=[]
for(const raw of value){if(typeof raw!=="string")
continue
const name=raw.trim()
if(!validGroupOrderName(name,parent)||seen.has(name))
continue
seen.add(name)
order.push(name)
}
return order
}
function parseMcpGroupOrder(value){const input=record(value)
if(!input)
return{}
const result={}
for(const [rawParent,rawOrder] of Object.entries(input)){if(!Array.isArray(rawOrder))
continue
const parent=normalizeGroupStorageValue(rawParent,true)
if(rawParent.trim()&&!parent)
continue
const order=parseGroupOrderNames(rawOrder,parent)
if(order.length>0)
result[parent]=order
}
return result
}
function parseSkillGroups(value){const input=record(value)
if(!input)
return{}
return Object.fromEntries(Object.entries(input).flatMap(([server,rawGroup])=>{const group=typeof rawGroup==="string"?rawGroup.trim().slice(0,64):""
return server.trim()&&group?[[server,group]]:[]
}))
}
function parsePendingResetAttempt(value){const input=record(value)
if(!input||typeof input.providerID!=="string"||typeof input.modelID!=="string"||typeof input.accountID!=="string"||typeof input.idempotencyKey!=="string"||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu.test(input.idempotencyKey)||typeof input.createdAt!=="number"||!Number.isFinite(input.createdAt)||input.creditID!==undefined&&typeof input.creditID!=="string"||input.connectionID!==undefined&&(typeof input.connectionID!=="string"||!input.connectionID))
return
return{providerID:input.providerID,modelID:input.modelID,accountID:input.accountID,idempotencyKey:input.idempotencyKey,createdAt:input.createdAt,...input.creditID&&{creditID:input.creditID},...input.connectionID&&{connectionID:input.connectionID}}}
function parseWorkspaceProfiles(value){return Object.fromEntries(Object.entries(record(value)??{}).flatMap(([layout,rawMcp])=>{const layoutName=layout.trim().slice(0,64)
const mcpName=typeof rawMcp==="string"?rawMcp.trim().slice(0,64):""
return layoutName&&mcpName?[[layoutName,mcpName]]:[]
}).slice(0,50))
}
function emptyPreferencesDocument(){return{global:{},worktrees:{},user:{}}}
function parseWorktrees(value){const worktreesInput=record(value)
const worktrees={}
const entries=Object.entries(worktreesInput??{}).sort(([left],[right])=>left.localeCompare(right))
for(const [scope,candidate] of entries){if(!scope)
continue
const candidateInput=record(candidate)
const scopedBehavior=parsePluginSettings(candidateInput?.behavior)
const scopedLayout=parseSectionLayout(candidateInput?.layout)
const mcp=parseDesiredMcpStates(candidateInput?.mcp)
if(Object.keys(scopedBehavior).length>0||scopedLayout||Object.keys(mcp).length>0){worktrees[scope]={...Object.keys(scopedBehavior).length>0&&{behavior:scopedBehavior},...scopedLayout&&{layout:scopedLayout},...Object.keys(mcp).length>0&&{mcp}}}}
return worktrees
}
function parsePreferencesDocument(value){const input=record(value)
if(!input)
throw new Error("Invalid preferences document")
const globalInput=record(input.global)
const behavior=parsePluginSettings(globalInput?.behavior)
const layout=parseSectionLayout(globalInput?.layout)
const globalMcp=parseDesiredMcpStates(globalInput?.mcp)
const worktrees=parseWorktrees(input.worktrees)
const userInput=record(input.user)
const lastMcpDeckVersion=versionField(userInput,"lastMcpDeckVersion",LEGACY_VERSION_FIELDS.last)
const previousMcpDeckVersion=versionField(userInput,"previousMcpDeckVersion",LEGACY_VERSION_FIELDS.previous)
const skippedSkillConfirmations=parseStringList(userInput?.skippedSkillConfirmations)
const layoutPresets=parseLayoutPresets(userInput?.layoutPresets)
const mcpPresets=parseMcpPresets(userInput?.mcpPresets)
const favoriteSkills=parseStringList(userInput?.favoriteSkills)
const favoriteMcpServers=parseStringList(userInput?.favoriteMcpServers)
const favoriteQuickActions=parseFavoriteQuickActions(userInput?.favoriteQuickActions)
const recentSkills=parseRecentSkills(userInput?.recentSkills)
const recentQuickActions=parseRecentQuickActions(userInput?.recentQuickActions)
const mcpServerGroups=parseMcpServerGroups(userInput?.mcpServerGroups)
const mcpRowOrder=parseMcpRowOrder(userInput?.mcpRowOrder)
const mcpGroupAfterRow=parseGroupAfterRow(userInput?.mcpGroupAfterRow)
const mcpGroupEdits=transitions(userInput?.mcpGroupEdits)
const mcpServerGroupPaths=parseMcpGroupPaths(userInput?.mcpServerGroupPaths)
const mcpServerGroupOrder=parseMcpGroupOrder(userInput?.mcpServerGroupOrder)
const skillGroups=parseSkillGroups(userInput?.skillGroups)
const codexAccountBindings=migrateCodexAccountBindings(userInput?.codexAccountBindings)
const pendingResetAttempt=parsePendingResetAttempt(userInput?.pendingResetAttempt)
const workspaceProfiles=parseWorkspaceProfiles(userInput?.workspaceProfiles)
return{global:{...Object.keys(behavior).length>0&&{behavior},...layout&&{layout},...Object.keys(globalMcp).length>0&&{mcp:globalMcp}},worktrees,user:{...skippedSkillConfirmations&&{skippedSkillConfirmations},...typeof userInput?.onboardingCompleted==="boolean"&&{onboardingCompleted:userInput.onboardingCompleted
},...lastMcpDeckVersion!==undefined&&{lastMcpDeckVersion},...previousMcpDeckVersion!==undefined&&{previousMcpDeckVersion},...Object.keys(layoutPresets).length>0&&{layoutPresets},...Object.keys(mcpPresets).length>0&&{mcpPresets},...favoriteSkills&&{favoriteSkills},...favoriteMcpServers?.length&&{favoriteMcpServers},...favoriteQuickActions.length>0&&{favoriteQuickActions},...recentSkills.length>0&&{recentSkills},...recentQuickActions.length>0&&{recentQuickActions},...Object.keys(mcpServerGroups).length>0&&{mcpServerGroups},...mcpRowOrder.length>0&&{mcpRowOrder},...Object.keys(mcpGroupAfterRow).length>0&&{mcpGroupAfterRow},...mcpGroupEdits.length>0&&{mcpGroupEdits},...mcpServerGroupPaths.length>0&&{mcpServerGroupPaths},...Object.keys(mcpServerGroupOrder).length>0&&{mcpServerGroupOrder},...Object.keys(skillGroups).length>0&&{skillGroups},...Object.keys(codexAccountBindings).length>0&&{codexAccountBindings},...pendingResetAttempt&&{pendingResetAttempt},...typeof userInput?.autoApprovePermissions==="boolean"&&{autoApprovePermissions:userInput.autoApprovePermissions
},...Object.keys(workspaceProfiles).length>0&&{workspaceProfiles},...parseToolbarPins(userInput?.toolbarPins).length>0&&{toolbarPins:parseToolbarPins(userInput?.toolbarPins)
}}}}
function parseValues(value){if(!value)
return{}
return{behavior:parsePluginSettings(value.behavior),layout:{sections:parseSectionPreferences(value.layout?.sections),expanded:parseSectionPreferences(value.layout?.expanded),...parseSectionOrder(value.layout?.order)&&{order:parseSectionOrder(value.layout?.order)}},desiredMcpStates:parseDesiredMcpStates(value.desiredMcpStates)
}}
function resolvePreferences(input){const layers=[parseValues(input.pluginOptions),parseValues(input.global),parseValues(input.worktree),parseValues(input.session)]
const behavior={...input.builtIns.behavior}
const sections={...input.builtIns.layout.sections}
const expanded={...input.builtIns.layout.expanded}
let order=[...input.builtIns.layout.order]
const desiredMcpStates={...input.builtIns.desiredMcpStates}
for(const layer of layers){const sectionItemLimits={...behavior.sectionItemLimits,...layer.behavior?.sectionItemLimits}
const quickActionVisibility={...behavior.quickActionVisibility,...layer.behavior?.quickActionVisibility}
Object.assign(behavior,layer.behavior)
behavior.sectionItemLimits=sectionItemLimits
behavior.quickActionVisibility=quickActionVisibility
Object.assign(sections,layer.layout?.sections)
Object.assign(expanded,layer.layout?.expanded)
if(layer.layout?.order?.length)
order=[...layer.layout.order]
Object.assign(desiredMcpStates,layer.desiredMcpStates)
}
return{behavior,layout:{sections,expanded,order},desiredMcpStates}}
function parseSkillConfirmations(value){if(!Array.isArray(value))
return []
return [...new Set(value.filter((item)=>typeof item==="string"&&item.length>0))].sort()
}
function targetPreferences(document,target){return target.kind==="global"?document.global:document.worktrees[target.key]??{}}
function isEmptyScope(value){return !value.behavior&&!value.layout&&!value.mcp
}
function canonicalGroupPath(path){return canonicalGroupStoragePath(path)
}
function groupSegments(path){const canonical=canonicalGroupPath(path)
const parsed=parseServerGroupIdentity(canonical)
if(parsed)
return{scoped:true,root:parsed.root,relative:parsed.segments}
return{scoped:false,root:"",relative:canonical.split("/").filter(Boolean)}}
function sameRelativePrefix(candidate,target){return candidate.length>=target.length&&target.every((segment,index)=>candidate[index]===segment)
}
function addMcpGroupPath(paths,path){const canonical=canonicalGroupPath(path)
if(!canonical)
return
const segments=groupSegments(canonical)
if(segments.scoped){for(let index=1;index<=segments.relative.length; index += 1){paths.add([segments.root,...segments.relative.slice(0,index)].join("/"))
}
return
}
for(let index=1;index<=segments.relative.length; index += 1){paths.add(segments.relative.slice(0,index).join("/"))
}}
function deletedGroupReplacement(value,target,parentPath,directReplacement){const candidate=groupSegments(value)
const removed=groupSegments(target)
if(candidate.scoped!==removed.scoped)
return
if(candidate.scoped&&candidate.root!==removed.root)
return
if(!sameRelativePrefix(candidate.relative,removed.relative))
return
if(candidate.relative.length===removed.relative.length)
return directReplacement
const suffix=candidate.relative.slice(removed.relative.length)
if(removed.scoped){const parent=groupSegments(parentPath)
if(!parent.scoped)
return ""
return [parent.root,...parent.relative,...suffix].join("/")
}
return parentPath?[canonicalGroupPath(parentPath),...suffix].join("/"):""
}
function uniqueOrderNames(names){const seen=new Set
const result=[]
for(const name of names){if(seen.has(name))
continue
seen.add(name)
result.push(name)
}
return result
}
function rewriteDeletedGroupOrder(order,target,parentPath,segment){const removed=groupSegments(target)
const parent=groupSegments(parentPath)
const targetKey=groupPathKey(target)
const parentKey=groupPathKey(parentPath)
const grouped=new Map
const addEntry=(rawKey,list)=>{const key=canonicalGroupPath(rawKey)
const identity=groupPathKey(key)
const existing=grouped.get(identity)
if(existing)
existing.list=uniqueOrderNames([...existing.list,...list])
else
grouped.set(identity,{key,list:[...list]})
}
let deletedChildren=[]
for(const [rawKey,list] of Object.entries(order)){const key=canonicalGroupPath(rawKey)
const keySegments=groupSegments(key)
if(groupPathKey(key)===targetKey){deletedChildren=list
continue
}
if(keySegments.scoped===removed.scoped&&(!keySegments.scoped||keySegments.root===removed.root)&&keySegments.relative.length>removed.relative.length&&sameRelativePrefix(keySegments.relative,removed.relative)){if(!parentPath)
continue
const suffix=keySegments.relative.slice(removed.relative.length)
const promoted=parent.scoped?[parent.root,...parent.relative,...suffix].join("/"):[parent.relative.join("/"),...suffix].join("/")
addEntry(promoted,list)
continue
}
addEntry(key,list)
}
const parentEntry=grouped.get(parentKey)??{key:canonicalGroupPath(parentPath),list:[]}
const parentList=[...parentEntry.list]
const children=parentPath?uniqueOrderNames(deletedChildren.filter((name)=>name!==segment)):[]
const index=parentList.indexOf(segment)
if(index===-1)
parentList.push(...children)
else
parentList.splice(index,1,...children)
const cleaned=uniqueOrderNames(parentList)
if(cleaned.length>0)
grouped.set(parentKey,{...parentEntry,list:cleaned})
else
grouped.delete(parentKey)
for(const key of Object.keys(order))
delete order[key]
for(const entry of grouped.values())
order[entry.key]=entry.list
}
function maskLegacyAssignment(assignments,key){const identity=scopedMcpIdentity(key)
if(identity&&Object.hasOwn(assignments,identity[1]))
assignments[key]=serverGroupScopeKey(identity[0])
}
function removeDeletedGroup(groupPaths,assignments,order,path){const target=canonicalGroupPath(path)
if(!target)
return
const targetSegments=groupSegments(target)
if(targetSegments.scoped&&targetSegments.relative.length===0)
return
const slash=target.lastIndexOf("/")
const parentPath=slash===-1?"":target.slice(0,slash)
const segment=slash===-1?target:target.slice(slash + 1)
const parentSegments=groupSegments(parentPath)
const parentIsScopeRoot=parentSegments.scoped&&parentSegments.relative.length===0
const directReplacement=parentIsScopeRoot?"":parentPath
const cleared=[]
for(const key of Object.keys(assignments)){const replacement=deletedGroupReplacement(assignments[key],target,parentPath,directReplacement)
if(replacement===undefined)
continue
if(replacement)
assignments[key]=replacement
else{delete assignments[key]
cleared.push(key)
}}
for(const key of cleared)
maskLegacyAssignment(assignments,key)
const nextPaths=new Set
for(const pathValue of groupPaths){const replacement=deletedGroupReplacement(pathValue,target,parentPath,directReplacement)
if(replacement===undefined){nextPaths.add(pathValue)
continue
}
if(replacement)
addMcpGroupPath(nextPaths,replacement)
}
if(parentPath&&!parentIsScopeRoot)
addMcpGroupPath(nextPaths,parentPath)
for(const pathValue of groupPaths)
groupPaths.delete(pathValue)
for(const pathValue of nextPaths)
groupPaths.add(pathValue)
rewriteDeletedGroupOrder(order,target,parentPath,segment)
}
function retargetProfileMcp(profiles,previous,next){for(const layout of Object.keys(profiles)){if(profiles[layout].toLocaleLowerCase()!==previous.toLocaleLowerCase())
continue
if(next)
profiles[layout]=next
else
delete profiles[layout]
}}
function applyPreferencesUpdate(current,update){const target=update.target??(update.mcp?.scope?targetForLegacyScope(update.mcp.scope):{kind:"global"})
const existing=targetPreferences(current,target)
if(update.expectedScope&&update.expectedScope!==JSON.stringify({layout:existing.layout,mcp:existing.mcp,behavior:existing.behavior})){throw new Error("Settings changed after this preview; reopen the import preview")
}
const behavior={...!update.clearBehavior&&existing.behavior,...parsePluginSettings(update.behavior)
}
const sectionItemLimits={...!update.clearBehavior&&existing.behavior?.sectionItemLimits,...parsePluginSettings(update.behavior).sectionItemLimits
}
if(Object.keys(sectionItemLimits).length>0)
behavior.sectionItemLimits=sectionItemLimits
const quickActionVisibility={...!update.clearBehavior&&existing.behavior?.quickActionVisibility,...parsePluginSettings(update.behavior).quickActionVisibility
}
if(Object.keys(quickActionVisibility).length>0)
behavior.quickActionVisibility=quickActionVisibility
const mcpUpdate={...update.mcp?.states,...update.mcp?.name&&update.mcp.state&&{[update.mcp.name]:update.mcp.state}}
const mcp=parseDesiredMcpStates({...!update.clearMcp&&existing.mcp,...mcpUpdate
})
const scope={...Object.keys(behavior).length>0&&{behavior},...(update.layout??(!update.clearLayout&&existing.layout))&&{layout:parseSectionLayout(update.layout??existing.layout)
},...Object.keys(mcp).length>0&&{mcp}}
const worktrees={...current.worktrees}
if(target.kind==="worktree"){if(isEmptyScope(scope))
delete worktrees[target.key]
else
worktrees[target.key]=scope
}
if(update.clearAllMcp){for(const [key,value] of Object.entries(worktrees)){if(!value.mcp)
continue
const rest={...value}
delete rest.mcp
if(isEmptyScope(rest))
delete worktrees[key]
else
worktrees[key]=rest
}}
let globalScope=target.kind==="global"?scope:current.global
if(update.clearAllMcp&&globalScope.mcp){const rest={...globalScope}
delete rest.mcp
globalScope=rest
}
const skippedSkillConfirmations=new Set(update.user?.skippedSkillConfirmations?parseSkillConfirmations(update.user.skippedSkillConfirmations):current.user.skippedSkillConfirmations)
const skillConfirmation=update.user?.skillConfirmation
if(update.user?.clearSkillConfirmations)
skippedSkillConfirmations.clear()
if(skillConfirmation?.location){if(skillConfirmation.skipped)
skippedSkillConfirmations.add(skillConfirmation.location)
else
skippedSkillConfirmations.delete(skillConfirmation.location)
}
const layoutPresets={...update.user?.layoutPresets??current.user.layoutPresets}
const presetUpdate=update.user?.layoutPreset
if(presetUpdate){if(presetUpdate.previousName)
delete layoutPresets[presetUpdate.previousName]
const name=presetUpdate.name.trim().slice(0,64)
const layout=parseSectionLayout(presetUpdate.layout)
if(name&&layout)
layoutPresets[name]=layout
else if(name)
delete layoutPresets[name]
}
const parsedLayoutPresets=parseLayoutPresets(layoutPresets)
const mcpPresets={...update.user?.mcpPresets??current.user.mcpPresets}
const mcpPresetUpdate=update.user?.mcpPreset
if(mcpPresetUpdate){const requested=mcpPresetUpdate.name.trim().slice(0,64)
const existingName=Object.keys(mcpPresets).find((name)=>name.toLocaleLowerCase()===requested.toLocaleLowerCase())
if(mcpPresetUpdate.operation==="save"&&requested&&!existingName&&Object.keys(mcpPresets).length<50){const states=parseDesiredMcpStates(mcpPresetUpdate.states)
if(Object.keys(states).length>0)
mcpPresets[requested]=states
}
if(mcpPresetUpdate.operation==="update"&&existingName){const states=parseDesiredMcpStates(mcpPresetUpdate.states)
if(Object.keys(states).length>0)
mcpPresets[existingName]=states
}
if(mcpPresetUpdate.operation==="rename"&&requested){const previous=Object.keys(mcpPresets).find((name)=>name.toLocaleLowerCase()===mcpPresetUpdate.previousName.toLocaleLowerCase())
if(previous&&(!existingName||existingName===previous)){const states=mcpPresets[previous]
delete mcpPresets[previous]
mcpPresets[requested]=states
}}
if(mcpPresetUpdate.operation==="delete"&&existingName)
delete mcpPresets[existingName]
}
const parsedMcpPresets=parseMcpPresets(mcpPresets)
const workspaceProfiles={...current.user.workspaceProfiles}
const profileUpdate=update.user?.workspaceProfile
if(presetUpdate?.previousName&&workspaceProfiles[presetUpdate.previousName]){workspaceProfiles[presetUpdate.name]=workspaceProfiles[presetUpdate.previousName]
delete workspaceProfiles[presetUpdate.previousName]
} else if(presetUpdate&&!presetUpdate.layout)
delete workspaceProfiles[presetUpdate.name]
const renamedMcp=mcpPresetUpdate?.operation==="rename"?Object.keys(parsedMcpPresets).find((name)=>name.toLocaleLowerCase()===mcpPresetUpdate.name.trim().toLocaleLowerCase()):undefined
if(mcpPresetUpdate?.operation==="rename"&&renamedMcp){retargetProfileMcp(workspaceProfiles,mcpPresetUpdate.previousName,renamedMcp)
} else if(mcpPresetUpdate?.operation==="delete"&&Object.keys(parsedMcpPresets).every((name)=>name.toLocaleLowerCase()!==mcpPresetUpdate.name.toLocaleLowerCase())){retargetProfileMcp(workspaceProfiles,mcpPresetUpdate.name)
}
if(profileUpdate?.layout){const layout=profileUpdate.layout.trim().slice(0,64)
const mcpName=profileUpdate.mcp?.trim().slice(0,64)
if(layout&&mcpName)
workspaceProfiles[layout]=mcpName
else if(layout)
delete workspaceProfiles[layout]
}
const favoriteMcpServers=new Set(current.user.favoriteMcpServers)
const mcpFavorite=update.user?.favoriteMcpServer
if(mcpFavorite?.name){if(mcpFavorite.favorite)
favoriteMcpServers.add(mcpFavorite.name)
else
favoriteMcpServers.delete(mcpFavorite.name)
}
const favoriteQuickActions=new Set(current.user.favoriteQuickActions)
const quickActionFavorite=update.user?.favoriteQuickAction
if(quickActionFavorite){if(quickActionFavorite.favorite)
favoriteQuickActions.add(quickActionFavorite.id)
else
favoriteQuickActions.delete(quickActionFavorite.id)
}
const recentSkills=parseRecentSkills([...update.user?.recentSkill?[update.user.recentSkill]:[],...current.user.recentSkills??[]])
const recentQuickActions=parseRecentQuickActions([...update.user?.recentQuickAction?[update.user.recentQuickAction]:[],...current.user.recentQuickActions??[]])
const mcpServerGroups=assignMcpGroup(current.user.mcpServerGroups,update.user?.mcpServerGroup?.name,update.user?.mcpServerGroup?.group)
const groupPaths=new Set(parseMcpGroupPaths(current.user.mcpServerGroupPaths))
const move=update.user?.mcpServerGroup
const mcpRowOrder=parseMcpRowOrder(move?.order??current.user.mcpRowOrder)
const anchors=parseGroupAfterRow(current.user.mcpGroupAfterRow)
if(move){const identity=scopedMcpIdentity(move.name)
const destination=move.group||identity&&serverGroupScopeKey(identity[0])
for(const [path,row] of Object.entries(anchors)){const parent=path.slice(0,path.lastIndexOf("/"))
if(row===move.name&&parent!==destination)
delete anchors[path]
if(row===move.afterRow&&parent===destination)
anchors[path]=move.name
}
const previous=current.user.mcpServerGroups??{}
const from=previous[move.name]??(identity&&previous[identity[1]])
if(typeof from==="string")
addMcpGroupPath(groupPaths,from)
if(!move.group)
maskLegacyAssignment(mcpServerGroups,move.name)
}
const groupCreate=update.user?.mcpServerGroupCreate
if(groupCreate?.name){const rawParent=typeof groupCreate.parent==="string"?groupCreate.parent:""
const parent=normalizeGroupStorageValue(rawParent,true)
const name=groupCreate.name.trim()
if(name&&name.length<=64&&!name.includes("/")&&(!rawParent.trim()||parent)){const fullPath=parent?[parent,name].join("/"):name
const stored=normalizeGroupStorageValue(fullPath)
if(stored)
addMcpGroupPath(groupPaths,stored)
}}
const groupDelete=update.user?.mcpServerGroupDelete
const mcpServerGroupOrder={...parseMcpGroupOrder(current.user.mcpServerGroupOrder)
}
const groupOrderUpdate=update.user?.mcpServerGroupOrder
if(groupOrderUpdate){const rawParent=typeof groupOrderUpdate.parent==="string"?groupOrderUpdate.parent:""
const parent=normalizeGroupStorageValue(rawParent,true)
const order=parseGroupOrderNames(groupOrderUpdate.order,parent)
if(!rawParent.trim()||parent){const existingKey=Object.keys(mcpServerGroupOrder).find((key)=>groupPathKey(key)===groupPathKey(parent))
const key=existingKey??parent
if(order.length>0)
mcpServerGroupOrder[key]=order
else
delete mcpServerGroupOrder[key]
}}
if(groupDelete?.path){removeDeletedGroup(groupPaths,mcpServerGroups,mcpServerGroupOrder,groupDelete.path)
const deleted=canonicalGroupPath(groupDelete.path)
const parent=deleted.slice(0,Math.max(0,deleted.lastIndexOf("/")))
for(const [path,row] of Object.entries(anchors)){if(path!==deleted&&!path.startsWith(`${deleted}/`))
continue
delete anchors[path]
if(path!==deleted&&parent)
anchors[parent + path.slice(deleted.length)]=row
}}
const skillGroups=assignGroup(current.user.skillGroups,update.user?.skillGroup?.location,update.user?.skillGroup?.group)
const binding=update.user?.codexAccountBinding
const legacyBindingKey=binding?.providerID&&binding.modelID?JSON.stringify([binding.providerID,binding.modelID]):undefined
const codexAccountBindings=binding?.providerID&&!binding.modelID?changeCodexBinding(current.user.codexAccountBindings,binding,binding.accountID):assignGroup(current.user.codexAccountBindings,legacyBindingKey,binding?.accountID)
const pendingUpdate=update.user?.pendingResetAttempt
const currentAttempt=current.user.pendingResetAttempt
if(pendingUpdate&&currentAttempt&&currentAttempt.idempotencyKey!==pendingUpdate.idempotencyKey){throw new Error("Another reset attempt is still unresolved")
}
if(update.user?.clearPendingResetAttempt&&currentAttempt?.idempotencyKey!==update.user.clearPendingResetAttempt){throw new Error("Reset attempt changed; refresh before retrying")
}
const pendingResetAttempt=update.user?.clearPendingResetAttempt?undefined:pendingUpdate??currentAttempt
const favoriteSkills=update.user?.favoriteSkills?parseSkillConfirmations(update.user.favoriteSkills):[...current.user.favoriteSkills??[]]
const favoriteSkill=update.user?.favoriteSkill
if(favoriteSkill?.location){const index=favoriteSkills.indexOf(favoriteSkill.location)
if(favoriteSkill.favorite&&index===-1)
favoriteSkills.push(favoriteSkill.location)
if(!favoriteSkill.favorite&&index!==-1)
favoriteSkills.splice(index,1)
favoriteSkills.sort()
}
const onboardingCompleted=typeof update.user?.onboardingCompleted==="boolean"?update.user.onboardingCompleted:current.user.onboardingCompleted
const toolbarPins=update.user?.toolbarPin?changeToolbarPins(current.user.toolbarPins,update.user.toolbarPin):current.user.toolbarPins
return{global:globalScope,worktrees,user:{...skippedSkillConfirmations.size>0&&{skippedSkillConfirmations:[...skippedSkillConfirmations].sort()
},...typeof onboardingCompleted==="boolean"&&{onboardingCompleted},...toolbarPins?.length&&{toolbarPins},...(update.user?.lastMcpDeckVersion??current.user.lastMcpDeckVersion)&&{lastMcpDeckVersion:update.user?.lastMcpDeckVersion??current.user.lastMcpDeckVersion
},...(update.user?.previousMcpDeckVersion??current.user.previousMcpDeckVersion)&&{previousMcpDeckVersion:update.user?.previousMcpDeckVersion??current.user.previousMcpDeckVersion
},...Object.keys(parsedLayoutPresets).length>0&&{layoutPresets:parsedLayoutPresets},...Object.keys(parsedMcpPresets).length>0&&{mcpPresets:parsedMcpPresets},...Object.keys(workspaceProfiles).length>0&&{workspaceProfiles:parseWorkspaceProfiles(workspaceProfiles)
},...favoriteSkills.length>0&&{favoriteSkills},...favoriteMcpServers.size>0&&{favoriteMcpServers:[...favoriteMcpServers].sort()},...favoriteQuickActions.size>0&&{favoriteQuickActions:parseFavoriteQuickActions([...favoriteQuickActions])
},...recentSkills.length>0&&{recentSkills},...recentQuickActions.length>0&&{recentQuickActions},...Object.keys(mcpServerGroups).length>0&&{mcpServerGroups:parseMcpServerGroups(mcpServerGroups)},...mcpRowOrder.length>0&&{mcpRowOrder},...Object.keys(anchors).length>0&&{mcpGroupAfterRow:anchors},...current.user.mcpGroupEdits&&{mcpGroupEdits:current.user.mcpGroupEdits},...groupPaths.size>0&&{mcpServerGroupPaths:parseMcpGroupPaths([...groupPaths])},...Object.keys(mcpServerGroupOrder).length>0&&{mcpServerGroupOrder:parseMcpGroupOrder(mcpServerGroupOrder)
},...Object.keys(skillGroups).length>0&&{skillGroups:parseSkillGroups(skillGroups)},...Object.keys(codexAccountBindings).length>0&&{codexAccountBindings:migrateCodexAccountBindings(codexAccountBindings)
},...pendingResetAttempt&&{pendingResetAttempt},...typeof (update.user?.autoApprovePermissions??current.user.autoApprovePermissions)==="boolean"&&{autoApprovePermissions:update.user?.autoApprovePermissions??current.user.autoApprovePermissions
}}}}
function targetForLegacyScope(scope){return scope==="global"?{kind:"global"}:{kind:"worktree",key:scope}}
function skillKey(skill){return skill.location
}
function swap(items,first,second){const value=items[first]
items[first]=items[second]
items[second]=value
}
function targetKey(target){return target.kind==="global"?"global":`worktree:${target.key}`
}
function targetForScope(scope){return scope==="global"?{kind:"global"}:{kind:"worktree",key:scope}}
function values(scope){if(!scope)
return
return{behavior:scope.behavior,layout:scope.layout,desiredMcpStates:scope.mcp
}}
function mergeSessionLayout(base,session){const order=session.order??base?.order
return{sections:{...base?.sections,...session.sections},expanded:{...base?.expanded,...session.expanded},...order&&{order:[...order]}}}
function createPreferencesModel(ports,defaults,store,configuredInput={}){let configured=configuredInput
const builtIns=builtInPreferences(defaults)
const [resolved,setResolved]=createSignal5(resolvePreferences({builtIns,pluginOptions:configured}))
const [skippedSkills,setSkippedSkills]=createSignal5(new Set)
const [onboardingCompleted,setOnboardingCompleted]=createSignal5(false)
const [activeTarget,setActiveTarget]=createSignal5({kind:"global"})
const [preferenceScope,setPreferenceScope]=createSignal5("global")
const [layoutPresets,setLayoutPresets]=createSignal5(configured.layoutPresets??{})
const [mcpPresets,setMcpPresets]=createSignal5(configured.mcpPresets??{})
const [favoriteSkills,setFavoriteSkills]=createSignal5(new Set)
const [favoriteMcpServers,setFavoriteMcpServers]=createSignal5(new Set)
const [favoriteQuickActions,setFavoriteQuickActions]=createSignal5(new Set)
const [recentSkills,setRecentSkills]=createSignal5([])
const [recentQuickActions,setRecentQuickActions]=createSignal5([])
const [mcpServerGroups,setMcpServerGroups]=createSignal5(configured.mcpServerGroups??{})
const [skillGroups,setSkillGroups]=createSignal5({})
const [autoApprovePermissions,setAutoApprovePermissions]=createSignal5()
const [codexAccountBindings,setCodexAccountBindings]=createSignal5({})
const [pendingResetAttempt,setPendingResetAttempt]=createSignal5()
const [ready,setReady]=createSignal5(false)
const [revision,setRevision]=createSignal5(0)
const sessionLayouts=new Map
const pendingUpdates=[]
let document=emptyPreferencesDocument()
let isHydrated=false
let hydration
let mcpPresetRevision=0
let mcpPresetReconciliation=Promise.resolve()
let updateRevision=0
let reloading
let isPersistenceWarningShown=false
function showPersistenceWarning(cause){if(isPersistenceWarningShown)
return
isPersistenceWarningShown=true
ports.notifications.show({variant:"warning",title:"MCP Deck settings",message:cause instanceof Error?cause.message:"MCP Deck settings could not be saved"
})
}
function persist(request){request.catch(showPersistenceWarning)
}
function validKey(value){try{return ports.validKey(value)
} catch{return false
}}
function resolveTarget(target,session=true){const worktree=target.kind==="worktree"?document.worktrees[target.key]:undefined
const globalSession=session?sessionLayouts.get("global"):undefined
const global=values(document.global)
const result=resolvePreferences({builtIns,pluginOptions:configured,global:{...global,...globalSession&&{layout:mergeSessionLayout(document.global.layout,globalSession)}},worktree:values(worktree),session:session&&target.kind==="worktree"?{layout:sessionLayouts.get(targetKey(target))}:undefined
})
return{...result,behavior:{...result.behavior,toggleKey:validKey(result.behavior.toggleKey)?result.behavior.toggleKey:defaults.toggleKey,focusKey:validKey(result.behavior.focusKey)?result.behavior.focusKey:defaults.focusKey,searchKey:validKey(result.behavior.searchKey)?result.behavior.searchKey:defaults.searchKey
}}}
function refreshResolved(){setResolved(resolveTarget(activeTarget()))
setRevision((value)=>value + 1)
}
function selectedTarget(){const active=activeTarget()
return preferenceScope()==="worktree"&&active.kind==="worktree"?active:{kind:"global"}}
function selectedResolved(){revision()
return resolveTarget(selectedTarget(),false)
}
function selectedLayoutResolved(){revision()
return resolveTarget(selectedTarget())
}
function workspaceProfiles(){revision()
return{...configured.workspaceProfiles,...document.user.workspaceProfiles}}
function scopeSnapshot(target=selectedTarget()){const scope=target.kind==="global"?document.global:document.worktrees[target.key]
return JSON.stringify({layout:scope?.layout,mcp:scope?.mcp,behavior:scope?.behavior})
}
function update(change,wait=false){updateRevision++
document=applyPreferencesUpdate(document,change)
let request
if(isHydrated){request=store.update(change)
persist(request)
} else
pendingUpdates.push(change)
refreshResolved()
if(wait)
return request??Promise.resolve()
}
function applyDocument(value){document=value
setSkippedSkills(new Set(value.user.skippedSkillConfirmations))
setOnboardingCompleted(value.user.onboardingCompleted===true)
setLayoutPresets({...configured.layoutPresets,...value.user.layoutPresets})
setMcpPresets({...configured.mcpPresets,...value.user.mcpPresets})
setFavoriteSkills(new Set(value.user.favoriteSkills))
setFavoriteMcpServers(new Set(value.user.favoriteMcpServers))
setFavoriteQuickActions(new Set(value.user.favoriteQuickActions))
setRecentSkills(value.user.recentSkills??[])
setRecentQuickActions(value.user.recentQuickActions??[])
setMcpServerGroups({...configured.mcpServerGroups,...value.user.mcpServerGroups})
setSkillGroups(value.user.skillGroups??{})
setAutoApprovePermissions(value.user.autoApprovePermissions)
setCodexAccountBindings(value.user.codexAccountBindings??{})
setPendingResetAttempt(value.user.pendingResetAttempt)
setReady(true)
refreshResolved()
}
function load(){if(isHydrated)
return Promise.resolve()
if(hydration)
return hydration
hydration=store.load().catch((error)=>{showPersistenceWarning(error)
return emptyPreferencesDocument()
}).then((loaded)=>{document=loaded
for(const change of pendingUpdates)
document=applyPreferencesUpdate(document,change)
isHydrated=true
const queued=[...pendingUpdates]
pendingUpdates.length=0
for(const change of queued)
persist(store.update(change))
applyDocument(document)
})
return hydration
}
async function reloadFromFile(){if(reloading)
return reloading
const request=(async ()=>{await load()
while(true){const observedRevision=updateRevision
await store.flush()
await mcpPresetReconciliation
const latest=await store.load()
if(observedRevision!==updateRevision)
continue
sessionLayouts.clear()
applyDocument(latest)
return
}})()
reloading=request
try{await request
} finally{if(reloading===request)
reloading=undefined
}}
function setKey(value,name){load()
const next=value.trim()
if(!validKey(next))
throw new Error("Enter a valid OpenCode keybinding")
update({target:selectedTarget(),behavior:{[name]:next}})
}
function setTargetSessionLayout(target,layout,replace=false){const current=replace?undefined:sessionLayouts.get(targetKey(target))
const order=layout.order??current?.order
sessionLayouts.set(targetKey(target),{sections:{...current?.sections,...layout.sections},expanded:{...current?.expanded,...layout.expanded},...order&&{order:[...order]}})
refreshResolved()
}
function setSessionLayout(layout){setTargetSessionLayout(activeTarget(),layout)
}
function setSelectedSessionLayout(layout,replace=false){setTargetSessionLayout(selectedTarget(),layout,replace)
}
function currentLayoutPreset(){const layout=selectedLayoutResolved().layout
return{sections:{...layout.sections},expanded:{...layout.expanded},order:[...layout.order]
}}
function persistLayoutPresets(next,layoutPreset){setLayoutPresets(next)
update({user:{layoutPreset}})
}
function persistMcpPresets(next,mcpPreset){const generation=++mcpPresetRevision
setMcpPresets(next)
update({user:{mcpPreset}})
if(!isHydrated)
return
mcpPresetReconciliation=store.flush().then(()=>store.load()).then((latest)=>{if(generation!==mcpPresetRevision)
return
const actual=latest.user.mcpPresets??{}
document={...document,user:{...document.user,mcpPresets:Object.keys(actual).length>0?actual:undefined}}
setMcpPresets({...configured.mcpPresets,...actual})
const name=Object.keys(actual).find((candidate)=>candidate.toLocaleLowerCase()===mcpPreset.name.toLocaleLowerCase())
let isApplied
if(mcpPreset.operation==="delete")
isApplied=!name
else if(mcpPreset.operation==="rename"){isApplied=name===mcpPreset.name&&(mcpPreset.previousName===mcpPreset.name||!actual[mcpPreset.previousName])
} else{isApplied=Boolean(name)&&Object.keys(actual[name]).length===Object.keys(mcpPreset.states).length&&Object.entries(mcpPreset.states).every(([server,state])=>actual[name][server]===state)
}
if(!isApplied){ports.notifications.show({variant:"warning",title:"MCP presets",message:"Preset changed in another OpenCode instance; reloaded saved presets"
})
}}).catch(showPersistenceWarning)
}
function requireHydration(){load()
if(!isHydrated)
throw new Error("MCP Deck preferences are still loading")
}
function toggleFavoriteSkill(skill){if(!isHydrated){load()?.then(()=>toggleFavoriteSkill(skill))
return
}
const next=new Set(favoriteSkills())
const key=skillKey(skill)
if(next.has(key))
next.delete(key)
else
next.add(key)
setFavoriteSkills(next)
update({user:{favoriteSkill:{location:key,favorite:next.has(key)}}})
}
function changeSkillGroup(location,value){if(!location)
return
if(!isHydrated){load().then(()=>changeSkillGroup(location,value))
return
}
setSkillGroups(assignGroup(skillGroups(),location,value))
update({user:{skillGroup:{location,group:value}}})
}
function changeAutoApprovePermissions(value){if(!isHydrated){load().then(()=>changeAutoApprovePermissions(value))
return
}
if(autoApprovePermissions()===value)
return
setAutoApprovePermissions(value)
update({user:{autoApprovePermissions:value}})
}
function codexBindingUpdate(providerID,connectionID,accountID){setCodexAccountBindings((bindings)=>changeCodexBinding(bindings,{providerID,connectionID},accountID))
return{user:{codexAccountBinding:{providerID,connectionID,accountID}}}}
function changeCodexConnectionBinding(providerID,connectionID,accountID){if(!isHydrated){load().then(()=>changeCodexConnectionBinding(providerID,connectionID,accountID))
return
}
if(!providerID)
return
update(codexBindingUpdate(providerID,connectionID,accountID))
}
function toggleFavoriteMcpServer(name){if(!isHydrated){load().then(()=>toggleFavoriteMcpServer(name))
return
}
if(!name)
return
const next=new Set(favoriteMcpServers())
if(next.has(name))
next.delete(name)
else
next.add(name)
setFavoriteMcpServers(next)
update({user:{favoriteMcpServer:{name,favorite:next.has(name)}}})
}
function toggleFavoriteQuickAction(id){if(!isHydrated){load().then(()=>toggleFavoriteQuickAction(id))
return
}
const next=new Set(favoriteQuickActions())
if(next.has(id))
next.delete(id)
else
next.add(id)
setFavoriteQuickActions(next)
update({user:{favoriteQuickAction:{id,favorite:next.has(id)}}})
}
return{setConfiguredDefaults(next){batch(()=>{configured=next
setLayoutPresets({...configured.layoutPresets,...document.user.layoutPresets})
setMcpPresets({...configured.mcpPresets,...document.user.mcpPresets})
setMcpServerGroups({...configured.mcpServerGroups,...document.user.mcpServerGroups})
refreshResolved()
})
},sections:()=>resolved().layout.sections,toolbarPins(){revision()
return document.user.toolbarPins??[]
},changeToolbarPin(change){requireHydration()
update({user:{toolbarPin:change}})
},saveToolbarPin(change){requireHydration()
return update({user:{toolbarPin:change}},true)
},expanded:()=>resolved().layout.expanded,sectionOrder:()=>resolved().layout.order,toggleKey:()=>resolved().behavior.toggleKey,focusKey:()=>resolved().behavior.focusKey,searchKey:()=>resolved().behavior.searchKey,persistMcp:()=>resolved().behavior.persistMcp,limitsRefreshMinutes:()=>resolved().behavior.limitsRefreshMinutes,showSessionTitle:()=>resolved().behavior.showSessionTitle,showSessionDate:()=>resolved().behavior.showSessionDate,startInChatForScope:(scope)=>{revision()
return resolveTarget(targetForScope(scope),false).behavior.startInChat
},cornerFont:()=>resolved().behavior.cornerFont,lspIconStyle:()=>resolved().behavior.lspIconStyle,rowDensity:()=>resolved().behavior.rowDensity,toolbarOverflow:()=>resolved().behavior.toolbarOverflow,codeModePlacement:()=>resolved().behavior.codeModePlacement,selectedCodeModePlacement:()=>selectedResolved().behavior.codeModePlacement,toggleCodeModePlacement(){load()
update({target:selectedTarget(),behavior:{codeModePlacement:selectedResolved().behavior.codeModePlacement==="mcp"?"section":"mcp"}})
},selectedToolbarOverflow:()=>selectedResolved().behavior.toolbarOverflow,toggleToolbarOverflow(){load()
update({target:selectedTarget(),behavior:{toolbarOverflow:selectedResolved().behavior.toolbarOverflow==="menu"?"wrap":"menu"}})
},selectedToggleKey:()=>selectedResolved().behavior.toggleKey,selectedFocusKey:()=>selectedResolved().behavior.focusKey,selectedSearchKey:()=>selectedResolved().behavior.searchKey,selectedPersistMcp:()=>selectedResolved().behavior.persistMcp,selectedLimitsRefreshMinutes:()=>selectedResolved().behavior.limitsRefreshMinutes,setLimitsRefreshMinutes(value){if(parseLimitsRefreshMinutes(value)===undefined)
throw new Error("Enter whole minutes (at least 1 minute, within the supported timer range)")
load()
update({target:selectedTarget(),behavior:{limitsRefreshMinutes:value}})
},selectedStartInChat:()=>selectedResolved().behavior.startInChat,selectedShowSessionTitle:()=>selectedResolved().behavior.showSessionTitle,selectedShowSessionDate:()=>selectedResolved().behavior.showSessionDate,selectedCornerFont:()=>selectedResolved().behavior.cornerFont,selectedLspIconStyle:()=>selectedResolved().behavior.lspIconStyle,selectedRowDensity:()=>selectedResolved().behavior.rowDensity,quickActionOrder:()=>resolved().behavior.quickActionOrder,quickActionVisible:(id)=>resolved().behavior.quickActionVisibility[id]!==false,selectedQuickActionOrder:()=>selectedResolved().behavior.quickActionOrder,selectedQuickActionVisible:(id)=>selectedResolved().behavior.quickActionVisibility[id]!==false,toggleQuickAction(id){load()
update({target:selectedTarget(),behavior:{quickActionVisibility:{[id]:selectedResolved().behavior.quickActionVisibility[id]===false}}})
},moveQuickAction(id,direction){load()
const order=[...selectedResolved().behavior.quickActionOrder]
const index=order.indexOf(id)
const destination=index + direction
if(index===-1||destination<0||destination>=order.length)
return
swap(order,index,destination)
update({target:selectedTarget(),behavior:{quickActionOrder:order}})
},reorderQuickAction(from,to,scope){if(scope!==targetKey(selectedTarget()))
return
const order=reorderItems(selectedResolved().behavior.quickActionOrder,from,to,(id)=>id)
update({target:selectedTarget(),behavior:{quickActionOrder:order}})
},sectionItemLimit:(section)=>resolved().behavior.sectionItemLimits[section]??0,selectedSectionItemLimit:(section)=>selectedResolved().behavior.sectionItemLimits[section]??0,setSectionItemLimit(section,value){if(!Number.isSafeInteger(value)||value<0)
throw new Error("Enter a non-negative whole number (0 for All)")
load()
update({target:selectedTarget(),behavior:{sectionItemLimits:{[section]:value}}})
},selectedSections:()=>selectedLayoutResolved().layout.sections,selectedExpanded:()=>selectedLayoutResolved().layout.expanded,selectedSectionOrder:()=>selectedLayoutResolved().layout.order,layoutPresets,mcpPresets,workspaceProfiles,exportPortableSettings(){return serializePortableSettings(selectedLayoutResolved().layout,selectedResolved().desiredMcpStates,{toolbarOverflow:selectedResolved().behavior.toolbarOverflow,codeModePlacement:selectedResolved().behavior.codeModePlacement
})
},previewPortableSettings(source){requireHydration()
const parsed=parsePortableSettings(source)
const target=selectedTarget()
const current=selectedResolved()
const scope=target.kind==="global"?document.global:document.worktrees[target.key]??{}
const imported={...scope,...parsed.settings.behavior&&{behavior:{...scope.behavior,...parsed.settings.behavior}},...parsed.settings.layout&&{layout:parsed.settings.layout},...parsed.settings.mcp&&{mcp:parsed.settings.mcp}}
const next=resolvePreferences({builtIns,pluginOptions:configured,global:values(target.kind==="global"?imported:document.global),worktree:target.kind==="worktree"?values(imported):undefined
})
const layoutChanged=Boolean(parsed.settings.layout&&JSON.stringify(next.layout)!==JSON.stringify(selectedLayoutResolved().layout))
const mcpChanged=Boolean(parsed.settings.mcp&&JSON.stringify(next.desiredMcpStates)!==JSON.stringify(current.desiredMcpStates))
return{...parsed,target:targetKey(target),expectedScope:scopeSnapshot(target),layoutChanged,mcpChanged,behaviorChanged:Boolean(parsed.settings.behavior&&next.behavior.toolbarOverflow!==current.behavior.toolbarOverflow)
}},async applyPortableSettings(preview){await load()
const target=selectedTarget()
if(preview.target!==targetKey(target))
throw new Error("Preference scope changed; reopen the import preview")
const change={target,expectedScope:preview.expectedScope,...preview.settings.behavior&&{behavior:preview.settings.behavior},...preview.settings.layout&&{layout:preview.settings.layout,clearLayout:true},...preview.settings.mcp&&{mcp:{states:preview.settings.mcp},clearMcp:true}}
updateRevision++
await store.update(change)
document=await store.load()
sessionLayouts.delete(targetKey(target))
refreshResolved()
},linkWorkspaceProfile(layout,mcp){requireHydration()
if(!layoutPresets()[layout])
throw new Error("Layout preset no longer exists")
if(mcp&&!mcpPresets()[mcp])
throw new Error("MCP preset no longer exists")
update({user:{workspaceProfile:{layout,mcp}}})
},favoriteSkills,favoriteMcpServers,favoriteQuickActions,toggleFavoriteMcpServer,toggleFavoriteQuickAction,recentSkills,recentQuickActions,mcpServerGroups,setMcpServerGroup(name,value){setMcpServerGroups(assignMcpGroup(mcpServerGroups(),name,value))
update({user:{mcpServerGroup:{name,group:value}}})
},skillGroups,setSkillGroup:changeSkillGroup,autoApprovePermissions,setAutoApprovePermissions:changeAutoApprovePermissions,codexAccountForModel:(providerID,modelID)=>codexBindingAccount(codexAccountBindings(),{providerID},modelID),setCodexAccountBinding:(providerID,_modelID,accountID)=>changeCodexConnectionBinding(providerID,undefined,accountID),codexAccountForConnection:(providerID,connectionID,modelID)=>codexBindingAccount(codexAccountBindings(),{providerID,connectionID},modelID),setCodexConnectionBinding:changeCodexConnectionBinding,async saveCodexConnectionBinding(providerID,connectionID,accountID){requireHydration()
if(!providerID||!accountID)
throw new Error("A provider and verified account are required")
updateRevision++
const request=store.update({user:{codexAccountBinding:{providerID,connectionID,accountID}}})
persist(request)
await request
document=applyPreferencesUpdate(document,codexBindingUpdate(providerID,connectionID,accountID))
refreshResolved()
},pendingResetAttempt,async beginResetAttempt(attempt){await load()
await store.update({user:{pendingResetAttempt:attempt}})
const current=await store.load()
setPendingResetAttempt(current.user.pendingResetAttempt)
},async finishResetAttempt(idempotencyKey){await store.update({user:{clearPendingResetAttempt:idempotencyKey}})
setPendingResetAttempt(undefined)
},async recordSkillUse(skill){await load()
if(!skill.location)
return
setRecentSkills(parseRecentSkills([skill.location,...recentSkills()]))
update({user:{recentSkill:skill.location}})
},async recordQuickActionUse(id){await load()
setRecentQuickActions(parseRecentQuickActions([id,...recentQuickActions()]))
update({user:{recentQuickAction:id}})
},ready,preferenceScope,selectedScopeKey:()=>targetKey(selectedTarget()),canUseWorktreeScope:()=>activeTarget().kind==="worktree",preferenceScopeLabel:()=>{const target=activeTarget()
return preferenceScope()==="worktree"&&target.kind==="worktree"?target.key:"Global"
},skippedSkillCount:()=>skippedSkills().size,trustedSkillLocations:()=>[...skippedSkills()].sort(),load,setActiveScope(scope){const next=targetForScope(scope)
if(targetKey(next)===targetKey(activeTarget()))
return
setActiveTarget(next)
if(next.kind==="global"&&preferenceScope()==="worktree")
setPreferenceScope("global")
refreshResolved()
},setPreferenceScope(scope){setPreferenceScope(scope==="worktree"&&activeTarget().kind==="global"?"global":scope)
setRevision((value)=>value + 1)
},async flush(){await hydration
await store.flush()
await mcpPresetReconciliation
},reloadFromFile,async claimMcpDeckUpgrade(version){await load()
const previous=document.user.lastMcpDeckVersion
if(previous===version)
return
update({user:{lastMcpDeckVersion:version,...previous&&{previousMcpDeckVersion:previous}}})
await store.flush()
return previous
},async rememberMcpDeckVersionBeforeUpdate(version){await load()
update({user:{previousMcpDeckVersion:version}})
await store.flush()
},toggleSection(name){load()
setSessionLayout({sections:{[name]:!resolved().layout.sections[name]}})
},toggleSectionExpanded(name){load()
setSessionLayout({expanded:{[name]:!resolved().layout.expanded[name]}})
},moveSection(name,direction){load()
const order=[...resolved().layout.order]
const index=order.indexOf(name)
const destination=index + direction
if(index===-1||destination<0||destination>=order.length)
return
swap(order,index,destination)
setSessionLayout({order})
},toggleSelectedSection(name){load()
const layout=resolveTarget(selectedTarget()).layout
setSelectedSessionLayout({sections:{[name]:!layout.sections[name]}})
},toggleSelectedSectionExpanded(name){load()
const layout=resolveTarget(selectedTarget()).layout
setSelectedSessionLayout({expanded:{[name]:!layout.expanded[name]}})
},moveSelectedSection(name,direction){load()
const layout=resolveTarget(selectedTarget()).layout
const order=[...layout.order]
const index=order.indexOf(name)
const destination=index + direction
if(index===-1||destination<0||destination>=order.length)
return
swap(order,index,destination)
setSelectedSessionLayout({order})
},reorderSelectedSection(from,to,scope){if(scope!==targetKey(selectedTarget()))
return
const layout=resolveTarget(selectedTarget()).layout
setSelectedSessionLayout({order:reorderItems(layout.order,from,to,(id)=>id)})
},previewLayoutPreset(preset){return layoutPresetPreview(selectedLayoutResolved().layout,preset)
},applyLayoutPreset(preset){load()
setSelectedSessionLayout(layoutPresetPreview(selectedLayoutResolved().layout,preset).next,true)
},...createPreferencePresetActions({load,requireHydration,layoutPresets,mcpPresets,currentLayoutPreset,persistLayoutPresets,persistMcpPresets
}),async saveLayoutAsDefault(){await load()
const target=selectedTarget()
const layout=resolveTarget(target).layout
updateRevision++
document=applyPreferencesUpdate(document,{target,layout})
await store.update({target,layout})
refreshResolved()
},resetSections(){load()
const target=selectedTarget()
sessionLayouts.delete(targetKey(target))
update({target,clearLayout:true})
},setToggleKey(value){setKey(value,"toggleKey")
},setFocusKey(value){setKey(value,"focusKey")
},setSearchKey(value){setKey(value,"searchKey")
},toggleMcpPersistence(){load()
update({target:selectedTarget(),behavior:{persistMcp:!selectedResolved().behavior.persistMcp}})
},toggleStartInChat(){load()
update({target:selectedTarget(),behavior:{startInChat:!selectedResolved().behavior.startInChat}})
},toggleSessionTitleVisibility(){load()
update({target:selectedTarget(),behavior:{showSessionTitle:!selectedResolved().behavior.showSessionTitle}})
},toggleSessionDateVisibility(){load()
update({target:selectedTarget(),behavior:{showSessionDate:!selectedResolved().behavior.showSessionDate}})
},toggleCornerFont(){load()
update({target:selectedTarget(),behavior:{cornerFont:!selectedResolved().behavior.cornerFont}})
},toggleLspIconStyle(){load()
update({target:selectedTarget(),behavior:{lspIconStyle:selectedResolved().behavior.lspIconStyle==="nerd"?"text":"nerd"}})
},toggleRowDensity(){load()
update({target:selectedTarget(),behavior:{rowDensity:selectedResolved().behavior.rowDensity==="compact"?"comfortable":"compact"}})
},resetPluginSettings(){load()
update({target:selectedTarget(),clearBehavior:true})
},resetMcpStates(){load()
update({target:selectedTarget(),clearMcp:true})
},shouldConfirmSkill(skill){load()
return !skippedSkills().has(skillKey(skill))
},skipSkillConfirmation(skill){load()
const next=new Set([...skippedSkills(),skillKey(skill)])
setSkippedSkills(next)
update({user:{skillConfirmation:{location:skillKey(skill),skipped:true}}})
},revokeSkillConfirmation(location){load()
if(!location)
return
const next=new Set(skippedSkills())
next.delete(location)
setSkippedSkills(next)
update({user:{skillConfirmation:{location,skipped:false}}})
},resetSkillConfirmations(){load()
setSkippedSkills(new Set)
update({user:{clearSkillConfirmations:true}})
},isFavoriteSkill(skill){load()
return favoriteSkills().has(skillKey(skill))
},toggleFavoriteSkill,async claimFirstRun(){await load()
if(onboardingCompleted())
return false
setOnboardingCompleted(true)
update({user:{onboardingCompleted:true}})
return true
},desiredMcpState(scope,name){revision()
return resolveTarget(targetForScope(scope),false).desiredMcpStates[name]
},setDesiredMcpState(scope,name,state){load()
update({target:targetForScope(scope),mcp:{name,state}})
},setDesiredMcpStates(scope,states){load()
update({target:targetForScope(scope),mcp:{states}})
}}}
function createPreferencesController(api,defaults,store,configured={}){return createPreferencesModel({notifications:{show:(input)=>api.ui.toast({...input,duration:4000})},validKey:(value)=>api.keymap?.parseKeySequence?api.keymap.parseKeySequence(value).length>0:Boolean(value.trim())
},defaults,store,configured)
}
function record2(value){if(!value||typeof value!=="object"||Array.isArray(value))
return
return value
}
function present(value){return value&&Object.keys(value).length>0
}
function parseConfiguredDefaults(value){const input=record2(value)
if(!input)
throw new Error("Expected a JSON object")
const behavior=parsePluginSettings(input.behavior)
const layout=parseSectionLayout(input.layout)
const desiredMcpStates=parseDesiredMcpStates(input.mcp??input.desiredMcpStates)
const layoutPresets=parseLayoutPresets(input.layoutPresets)
const mcpPresets=parseMcpPresets(input.mcpPresets)
const workspaceProfiles=parseWorkspaceProfiles(input.workspaceProfiles)
const mcpServerGroups=parseMcpServerGroups(input.mcpServerGroups)
return{...present(behavior)&&{behavior},...layout&&{layout},...present(desiredMcpStates)&&{desiredMcpStates},...present(layoutPresets)&&{layoutPresets},...present(mcpPresets)&&{mcpPresets},...present(workspaceProfiles)&&{workspaceProfiles},...present(mcpServerGroups)&&{mcpServerGroups}}}
function mergeRecords(left,right){const result={...left}
for(const [key,value] of Object.entries(right)){const previous=record2(result[key])
const next=record2(value)
result[key]=previous&&next?mergeRecords(previous,next):value
}
return result
}
function mergeConfiguredDefaults(...layers){let merged={}
for(const layer of layers){if(layer)
merged=mergeRecords(merged,layer)
}
return parseConfiguredDefaults(merged)
}
function legacyDefaults(config){const{sections,sectionOrder,...behavior}=config
return{behavior,layout:{sections,expanded:{},...sectionOrder&&{order:sectionOrder}}}}
function configuredDefaultsFromPluginOptions(options){return mergeConfiguredDefaults(legacyDefaults(pluginConfig(options)),parseConfiguredDefaults(options??{}))
}
import {randomUUID,randomUUID as randomUUID2} from "crypto"
import {link,mkdir,readFile,readdir,rename,rm,unlink,writeFile,readFile as readFile3,lstat,mkdir as mkdir2,readFile as readFile2,rename as rename2,rmdir,unlink as unlink2,writeFile as writeFile2} from "fs/promises"
import {join,dirname as dirname2,dirname,join as join2,join as join3} from "path"
var LOCK_TIMEOUT_MS=3000
function errno(error,code){return error instanceof Error&&"code" in error&&error.code===code
}
function delay(milliseconds){return new Promise((resolve)=>setTimeout(resolve,milliseconds))
}
function createPreferencesStore(stateDirectory){const directory=join(stateDirectory,PLUGIN_ID)
const file=join(directory,"preferences.json")
const lock=join(directory,"preferences.lock")
let writes=Promise.resolve()
async function readLockOwner(){const source=await readFile(lock,"utf8").catch((error)=>{if(errno(error,"ENOENT"))
return
throw error
})
if(source===undefined)
return
try{const value=JSON.parse(source)
if(typeof value.token!=="string"||typeof value.pid!=="number")
return
return{token:value.token,pid:value.pid}} catch{return
}}
function processIsAlive(pid){try{process.kill(pid,0)
return true
} catch(error){return !errno(error,"ESRCH")
}}
async function moveLockToTombstone(suffix){const tombstone=`${lock}.${suffix}.${randomUUID()}`
try{await rename(lock,tombstone)
} catch(error){if(errno(error,"ENOENT"))
return false
throw error
}
await rm(tombstone,{recursive:true,force:true})
return true
}
async function liveRecoveryMarkers(prefix="preferences.lock.recover."){const entries=await readdir(directory)
const markers=[]
for(const entry of entries){if(!entry.startsWith(prefix)||entry.endsWith(".candidate"))
continue
const path=join(directory,entry)
const markerOwner=await readFile(path,"utf8").then((source)=>JSON.parse(source)).catch(()=>{})
if(typeof markerOwner?.pid==="number"&&processIsAlive(markerOwner.pid))
markers.push(path)
else
await unlink(path).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
}
return markers.sort()
}
async function reapStaleLock(owner){const token=Buffer.from(owner.token).toString("base64url")
const prefix=`preferences.lock.recover.${token}.`
const recovery=join(directory,`${prefix}${Date.now().toString().padStart(13, "0")}.${process.pid}.${randomUUID()}`)
const markers=await liveRecoveryMarkers(prefix)
if(markers.length>0)
return false
const candidate=`${recovery}.candidate`
await writeFile(candidate,JSON.stringify({token:owner.token,pid:process.pid}),{flag:"wx",mode:384})
try{await rename(candidate,recovery)
await delay(10)
const liveMarkers=await liveRecoveryMarkers(prefix)
if(liveMarkers[0]!==recovery)
return false
const current=await readLockOwner()
if(current?.token!==owner.token||processIsAlive(current.pid))
return false
return moveLockToTombstone("stale")
} finally{await unlink(candidate).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
await unlink(recovery).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
}}
async function tryAcquireLock(deadline){const token=randomUUID()
const candidate=`${lock}.${token}.candidate`
let acquired=false
let handedOff=false
await writeFile(candidate,JSON.stringify({token,pid:process.pid}),{flag:"wx",mode:384})
try{try{await link(candidate,lock)
acquired=true
} catch(error){if(!errno(error,"EEXIST"))
throw error
const owner=await readLockOwner()
if(!owner||processIsAlive(owner.pid))
return
await reapStaleLock(owner)
return
}
while(true){const markers=await liveRecoveryMarkers()
if(markers.length===0)
break
if(Date.now()>=deadline)
return
await delay(10)
}
const currentOwner=await readLockOwner()
if(currentOwner?.token!==token)
return
handedOff=true
return async ()=>{const current=await readLockOwner()
if(current?.token!==token)
throw new Error("Refusing to release a preferences lock owned by another process")
await moveLockToTombstone("released")
}} finally{if(acquired&&!handedOff){const current=await readLockOwner()
if(current?.token===token)
await moveLockToTombstone("released")
}
await unlink(candidate).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
}}
async function acquireLock(){await mkdir(directory,{recursive:true,mode:448})
const deadline=Date.now() + LOCK_TIMEOUT_MS
while(true){const release=await tryAcquireLock(deadline)
if(release)
return release
if(Date.now()>=deadline)
throw new Error(`Timed out waiting for preferences lock: ${lock}`)
await delay(10)
}}
async function withLock(operation){const release=await acquireLock()
try{return await operation()
} finally{await release()
}}
async function readSource(path){return readFile(path,"utf8").catch((error)=>{if(errno(error,"ENOENT"))
return
throw error
})
}
function parseSource(source,path){try{return parsePreferencesDocument(JSON.parse(source))
} catch(error){if(error instanceof SyntaxError)
throw new Error(`Malformed preferences JSON: ${path}`,{cause:error})
throw error
}}
async function read(){const source=await readSource(file)
if(source===undefined)
return
return parseSource(source,file)
}
async function migrateLegacy(){if(await readSource(file)!==undefined)
return
for(const legacyDirectory of LEGACY_STATE_DIRECTORIES){const legacyPath=join(stateDirectory,legacyDirectory)
const legacyFile=join(legacyPath,"preferences.json")
const source=await readSource(legacyFile)
if(source===undefined)
continue
await write(parseSource(source,legacyFile))
await rm(legacyPath,{recursive:true,force:true})
return
}}
async function normalizeLegacyFields(){const source=await readSource(file)
if(source===undefined||!source.includes(LEGACY_VERSION_FIELDS.last)&&!source.includes(LEGACY_VERSION_FIELDS.previous))
return
await write(parseSource(source,file))
}
async function write(value){const temporary=`${file}.${process.pid}.${randomUUID()}.tmp`
try{await writeFile(temporary,`${JSON.stringify(value)}
`,{mode:384})
await rename(temporary,file)
} finally{await unlink(temporary).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
}}
function enqueue(operation){const result=writes.then(operation)
writes=result.catch(()=>{})
return result
}
function load(){return withLock(async ()=>{await migrateLegacy()
await normalizeLegacyFields()
return await read()??emptyPreferencesDocument()
})
}
return{async snapshot(){return await read()??load()
},transform(change){return withLock(async ()=>{await migrateLegacy()
const current=await read()??emptyPreferencesDocument()
const next=change(current)
if(next!==current)
await write(next)
return next
})
},load,update(update){return enqueue(()=>withLock(async ()=>{await migrateLegacy()
const current=await read()??emptyPreferencesDocument()
await write(applyPreferencesUpdate(current,update))
}))
},async flush(){await writes
}}}

var alwaysCurrent=()=>true
function createMcpPresetPreview(controller,preferences,name,isCurrent=alwaysCurrent){const target=controller.target()
const valid=()=>{const current=controller.target()
return isCurrent()&&current.key===target.key&&current.scope===target.scope
}
const preset=createMemo(()=>preferences.mcpPresets()[name])
const preview=createMemo(()=>mcpPresetPreview(valid()?controller.list(target):[],preset()??{}))
const state=createMemo(()=>controller.state(target))
const blocked=createMemo(()=>{if(!valid())
return "Session or server changed; reopen the preview."
if(!preset())
return "Preset no longer exists."
if(controller.mutating(target))
return "Wait for the current MCP operation to finish."
if(state().error)
return `Could not refresh MCP: ${state().error.message}. Retry to update the preview.`
return state().status==="ready"?"":"Refreshing MCP states\u2026"
})
return{valid,preview,blocked,scope:target.scope,refresh(){if(valid()&&!controller.mutating(target))
controller.refresh(target,true).catch(()=>{})
},apply(){const value=preset()
return value&&valid()&&!blocked()?controller.applyPreset(name,value,target):undefined
}}}




var Content=lazy2(async ()=>{const path=import.meta.url.includes("/dist/")?"./onboarding.js":"./first-run-wizard-content"
const module=await import(path)
return{default:module.FirstRunWizard
}})
function FirstRunWizard(props){return(()=>{var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(Suspense2,{get children(){return _$createComponent(Content,props)
}}))
return _el$
})()
}
function openFirstRunWizard(api,preferences){createDialogStack(api,preferences.lspIconStyle,()=>true,preferences.cornerFont).open(()=>_$createComponent(FirstRunWizard,{api,preferences
}))
}
async function showFirstRunWizard(api,preferences){if(!await preferences.claimFirstRun())
return false
openFirstRunWizard(api,preferences)
return true
}



























function PresetPreviewActions(props){const icons=useIcons()
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("box"),_el$6=_$createElement("box")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$6)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"justifyContent","space-between")
_$setProp(_el$2,"flexGrow",1)
_$insert(_el$2,_$createComponent(Show3,{get when(){return props.onRefresh
},get children(){var _el$3=_$createElement("text"),_el$4=_$createTextNode(` Refresh (`),_el$5=_$createTextNode(`)`)
_$insertNode(_el$3,_el$4)
_$insertNode(_el$3,_el$5)
_$setProp(_el$3,"onMouseUp",(event)=>{event.stopPropagation()
props.onRefresh?.()
})
_$insert(_el$3,()=>icons.icon("retry"),_el$4)
_$insert(_el$3,()=>icons.key("ctrl+r"),_el$5)
_$effect((_$p)=>_$setProp(_el$3,"fg",props.api.theme.current.accent,_$p))
return _el$3
}}))
_$setProp(_el$6,"flexDirection","row")
_$setProp(_el$6,"gap",1)
_$insert(_el$6,_$createComponent(DialogAction,{get api(){return props.api
},get id(){return `${props.prefix}.cancel`
},label:"Cancel",icon:"close",get selected(){return props.active==="cancel"
},onSelect:()=>props.onSelect("cancel"),onActivate:()=>props.onActivate("cancel")
}),null)
_$insert(_el$6,_$createComponent(DialogAction,{get api(){return props.api
},get id(){return `${props.prefix}.apply`
},label:"Apply",icon:"done",get selected(){return props.active==="apply"
},get disabled(){return props.disabled
},onSelect:()=>props.onSelect("apply"),onActivate:()=>props.onActivate("apply")
}),null)
return _el$
})()
}








function PresetPreviewSummary(props){const icons=useIcons()
const theme=()=>props.api.theme.current
const color=(tone)=>tone==="accent"?theme().accent:tone==="warning"?theme().warning:theme().textMuted
return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"flexWrap","wrap")
_$setProp(_el$,"gap",1)
_$insert(_el$,_$createComponent(For2,{get each(){return props.stats
},children:(stat)=>_$createComponent(SelectionBox,{height:1,get backgroundColor(){return theme().backgroundElement
},paddingLeft:1,paddingRight:1,get children(){var _el$2=_$createElement("text"),_el$3=_$createTextNode(` `)
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"wrapMode","none")
_$setProp(_el$2,"height",1)
_$insert(_el$2,()=>icons.icon(stat.icon),_el$3)
_$insert(_el$2,()=>stat.label,null)
_$effect((_$p)=>_$setProp(_el$2,"fg",color(stat.tone),_$p))
return _el$2
}})
}))
return _el$
})()
}
function PresetPreviewFrame(props){const icons=useIcons()
const dialogs=useDialogs(props.api)
const theme=()=>props.api.theme.current
const dimensions=useTerminalDimensions3()
const scroll=useDialogScroll()
const [active,setActive]=createSignal6("apply")
let body
const prefix=`${PLUGIN_ID}.preset-preview`
function activate(action){if(!props.valid()){dialogs.close()
return
}
if(action==="cancel"){dialogs.back()
return
}
if(props.blocked)
return
try{props.onApply()
} catch(error){props.api.ui.toast({variant:"error",title:props.title,message:error instanceof Error?error.message:"Could not apply preset",duration:4000
})
}}
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${prefix}.up`,run:()=>body?.scrollBy(-1)
},{name:`${prefix}.down`,run:()=>body?.scrollBy(1)
},{name:`${prefix}.move`,run:()=>{setActive((value)=>value==="apply"?"cancel":"apply")
}},{name:`${prefix}.submit`,run:()=>activate(active())
},{name:`${prefix}.refresh`,run:()=>props.onRefresh?.()
}],bindings:[{key:"up",cmd:`${prefix}.up`
},{key:"down",cmd:`${prefix}.down`
},{key:"tab",cmd:`${prefix}.move`
},{key:"left",cmd:`${prefix}.move`
},{key:"right",cmd:`${prefix}.move`
},{key:"return",cmd:`${prefix}.submit`
},{key:"ctrl+r",cmd:`${prefix}.refresh`
}]
})
onCleanup5(unregister)
createEffect6(()=>{if(!props.valid())
dialogs.close()
})
return _$createComponent(DialogSurface,{get api(){return props.api
},lift:true,get children(){return [_$createComponent(DialogHeader,{get api(){return props.api
},get title(){return props.title
},get onBack(){return dialogs.back
}}),(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` Scope`),_el$4=_$createElement("text")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$4)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"flexShrink",0)
_$insert(_el$2,()=>icons.icon("scope"),_el$3)
_$setProp(_el$4,"flexGrow",1)
_$setProp(_el$4,"wrapMode","none")
_$setProp(_el$4,"truncate",true)
_$setProp(_el$4,"height",1)
_$insert(_el$4,()=>props.scope)
_$effect((_p$)=>{var _v$=theme().accent,_v$2=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$4,"fg",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$
})(),_$createComponent(PresetPreviewSummary,{get api(){return props.api
},get stats(){return props.stats
}}),(()=>{var _el$5=_$createElement("scrollbox"),_el$6=_$createElement("box")
_$insertNode(_el$5,_el$6)
_$use((node)=>{body=node
scroll.ref(node)
},_el$5)
_$setProp(_el$5,"scrollX",false)
_$setProp(_el$5,"contentOptions",{minHeight:0
})
_$setProp(_el$6,"gap",1)
_$insert(_el$6,()=>props.children)
_$effect((_$p)=>_$setProp(_el$5,"height",Math.min(Math.max(2,Math.floor(dimensions().height*0.75)-14),Math.max(1,props.rowCount*3-1)),_$p))
return _el$5
})(),_$createComponent(Show4,{get when(){return props.blocked||props.notice
},get children(){var _el$7=_$createElement("box"),_el$8=_$createElement("text"),_el$9=_$createElement("text")
_$insertNode(_el$7,_el$8)
_$insertNode(_el$7,_el$9)
_$setProp(_el$7,"flexDirection","row")
_$setProp(_el$7,"gap",1)
_$setProp(_el$8,"flexShrink",0)
_$insert(_el$8,()=>icons.icon(props.blocked?"error":"info"))
_$setProp(_el$9,"flexGrow",1)
_$setProp(_el$9,"wrapMode","word")
_$setProp(_el$9,"height",2)
_$insert(_el$9,()=>props.blocked||props.notice)
_$effect((_p$)=>{var _v$3=props.blocked?theme().warning:theme().accent,_v$4=props.blocked?theme().warning:theme().textMuted
_v$3!==_p$.e&&(_p$.e=_$setProp(_el$8,"fg",_v$3,_p$.e))
_v$4!==_p$.t&&(_p$.t=_$setProp(_el$9,"fg",_v$4,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$7
}}),_$createComponent(PresetPreviewActions,{get api(){return props.api
},prefix,get active(){return active()
},get disabled(){return Boolean(props.blocked)
},onSelect:setActive,onActivate:activate,get onRefresh(){return props.onRefresh
}}),(()=>{var _el$0=_$createElement("text"),_el$1=_$createTextNode(` scroll \xB7 `),_el$10=_$createTextNode(` select \xB7 `),_el$11=_$createTextNode(` confirm`)
_$insertNode(_el$0,_el$1)
_$insertNode(_el$0,_el$10)
_$insertNode(_el$0,_el$11)
_$insert(_el$0,()=>icons.key("up/down"),_el$1)
_$insert(_el$0,()=>icons.key("tab"),_el$10)
_$insert(_el$0,()=>icons.key("enter"),_el$11)
_$effect((_$p)=>_$setProp(_el$0,"fg",theme().textMuted,_$p))
return _el$0
})()]
}})
}









function PresetPreviewRow(props){const icons=useIcons()
const theme=()=>props.api.theme.current
const emphasized=()=>props.status!=="unchanged"
const statusColor=()=>props.status==="changed"?theme().accent:props.status==="skipped"?theme().warning:theme().textMuted
return _$createComponent(SelectionBox,{get backgroundColor(){return _$memo(()=>!!emphasized())()?theme().backgroundElement:theme().backgroundPanel
},paddingLeft:1,paddingRight:1,get children(){return [(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createElement("text"),_el$4=_$createElement("text"),_el$5=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$3)
_$insertNode(_el$,_el$4)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$setProp(_el$2,"flexShrink",0)
_$insert(_el$2,()=>props.icon)
_$setProp(_el$3,"flexGrow",1)
_$setProp(_el$3,"wrapMode","none")
_$setProp(_el$3,"truncate",true)
_$setProp(_el$3,"height",1)
_$insert(_el$3,()=>props.title)
_$insertNode(_el$4,_el$5)
_$setProp(_el$4,"flexShrink",0)
_$insert(_el$4,()=>icons.icon(props.statusIcon),_el$5)
_$insert(_el$4,()=>props.statusLabel,null)
_$effect((_p$)=>{var _v$=statusColor(),_v$2=emphasized()?theme().text:theme().textMuted,_v$3=emphasized()?TextAttributes4.BOLD:undefined,_v$4=statusColor(),_v$5=emphasized()?TextAttributes4.BOLD:undefined
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$3,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$3,"attributes",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$4,"fg",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$4,"attributes",_v$5,_p$.i))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined
})
return _el$
})(),(()=>{var _el$6=_$createElement("text"),_el$7=_$createTextNode(` `)
_$insertNode(_el$6,_el$7)
_$setProp(_el$6,"wrapMode","none")
_$setProp(_el$6,"truncate",true)
_$setProp(_el$6,"height",1)
_$insert(_el$6,()=>icons.icon("right"),_el$7)
_$insert(_el$6,()=>props.description,null)
_$effect((_$p)=>_$setProp(_el$6,"fg",theme().textMuted,_$p))
return _el$6
})()]
}})
}
function McpPresetPreview(props){const dialogs=useDialogs(props.api)
const icons=useIcons()
const model=createMcpPresetPreview(props.controller,props.preferences,props.name)
onMount2(model.refresh)
const rows=createMemo2(()=>mcpPreviewRows(model,icons))
const count=(change)=>model.preview().rows.filter((row)=>row.change===change).length
return _$createComponent(PresetPreviewFrame,{get api(){return props.api
},get title(){return `MCP preview: ${props.name}`
},get scope(){return model.scope
},get stats(){return [{icon:"connected",label:`${count("connect")} connect`,tone:"accent"
},{icon:"disconnected",label:`${count("disconnect")} disconnect`,tone:"accent"
},{icon:"pending",label:`${count("missing") + count("unavailable")} skipped`,tone:"warning"
},{icon:"done",label:`${count("unchanged")} unchanged`,tone:"muted"
}]
},get rowCount(){return rows().length
},get valid(){return model.valid
},get blocked(){return model.blocked()
},get onRefresh(){return model.refresh
},get notice(){return props.controller.persist()?"Connection choices will be remembered for later, including unavailable servers.":"MCP state persistence is off; changes apply now but will not be saved for later."
},onApply:()=>{const request=model.apply()
if(!request)
return
dialogs.close()
reportMcpApplyError(props.api,request)
},get children(){return _$createComponent(For3,{get each(){return rows()
},children:(row)=>_$createComponent(PresetPreviewRow,_$mergeProps({get api(){return props.api
}},row))
})
}})
}
function reportMcpApplyError(api,request){request.catch((error)=>api.ui.toast({variant:"error",title:"Preset apply",message:error instanceof Error?error.message:"MCP preset failed",duration:4000
}))
}
function mcpPreviewRows(model,icons){return model.preview().rows.map((row)=>{const description=row.desired?{missing:"Not configured on this server \xB7 skipped",unavailable:"This server does not support this action \xB7 skipped",connect:"Will connect",disconnect:"Will disconnect",unchanged:"Stays unchanged"
}[row.change]:"Not in preset \xB7 stays unchanged"
return{icon:icons.icon("mcp"),title:row.name,description,changed:row.change==="connect"||row.change==="disconnect",skipped:row.change==="missing"||row.change==="unavailable",status:row.change==="connect"||row.change==="disconnect"?"changed":row.change==="missing"||row.change==="unavailable"?"skipped":"unchanged",statusIcon:row.change==="connect"?"connected":row.change==="disconnect"?"disconnected":row.change==="missing"||row.change==="unavailable"?"pending":"done",statusLabel:row.change==="connect"?"CONNECT":row.change==="disconnect"?"DISCONNECT":row.change==="missing"||row.change==="unavailable"?"SKIPPED":"UNCHANGED"
}}).sort((a,b)=>Number(b.changed)-Number(a.changed)||Number(b.skipped)-Number(a.skipped))
}



function GroupAssignmentDialog(props){const dialogs=useDialogs(props.api)
const options=()=>[...props.groups().map((group)=>({title:group,value:`:${group}`,description:group===props.assigned()?"Current":"Existing group"
})),{title:"Create new group",value:"+",description:"Type a name"
},{title:"Ungrouped",value:":",description:props.assigned()?"Remove assignment":"No group"
}]
return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return props.title
},get options(){return options()
},onSelect:(option)=>{if(option.value!=="+"){props.onAssign(option.value.slice(1)||undefined)
dialogs.back()
return
}
dialogs.prompt({title:props.title,value:"",onConfirm(value){if(!value.trim())
throw new Error("Group name is required")
props.onAssign(value)
dialogs.back()
dialogs.back()
}})
}})
}
function McpGroupAssignmentDialog(props){return _$createComponent(GroupAssignmentDialog,{get api(){return props.api
},get title(){return `Group for ${props.server}`
},assigned:()=>props.preferences.mcpServerGroups?.()[props.server],groups:()=>[...new Set(Object.values(props.preferences.mcpServerGroups?.()??{}))].sort((a,b)=>a.localeCompare(b)),onAssign:(group)=>props.preferences.setMcpServerGroup?.(props.server,group)
})
}
function isScopedGroupKey(key){try{const value=JSON.parse(key)
return Array.isArray(value)&&value.length===2&&value.every((entry)=>typeof entry==="string")
} catch{return false
}}
function McpGroupsDialog(props){const dialogs=useDialogs(props.api)
const options=()=>{const live=new Set(props.mcp.list(props.mcp.target()).map((item)=>item.name))
const assigned=Object.keys(props.preferences.mcpServerGroups?.()??{}).filter((key)=>!isScopedGroupKey(key))
return [...new Set([...live,...assigned])].sort((a,b)=>a.localeCompare(b)).map((name)=>({title:name,value:name,description:[props.preferences.mcpServerGroups?.()[name]??"Ungrouped",!live.has(name)&&"not in this folder"].filter(Boolean).join(" \xB7 ")
}))
}
return _$createComponent(SelectionMenu,{get api(){return props.api
},title:"MCP groups",get options(){return options()
},onSelect:(option)=>dialogs.open(()=>_$createComponent(McpGroupAssignmentDialog,{get api(){return props.api
},get preferences(){return props.preferences
},get server(){return option.value
}}))
})
}


function McpPresetActionsMenu(props){return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return props.name
},options:[{title:"Preview & apply",value:"apply",description:"review server changes before applying",icon:"info"
},{title:"Update from current",value:"update",description:"replace the saved states",icon:"save"
},{title:"Rename",value:"rename",description:"change the preset name",icon:"edit"
},{title:"Delete",value:"delete",description:"remove this preset",icon:"delete"
}],onSelect:(option)=>{switch(option.value){case "apply":{props.onApply()
break
}
case "update":{props.onUpdate()
break
}
case "rename":{props.onRename()
break
}
default:{props.onDelete()
}}}})
}





function promptMcpPreset(input){const{api,controller,preferences,dialogs,notify,renameFrom,value=""
}=input
dialogs.prompt({title:renameFrom?"Rename MCP preset":"Save MCP preset",description:()=>(()=>{var _el$=_$createElement("text")
_$insertNode(_el$,_$createTextNode(`Save the current enabled and disabled servers.`))
_$effect((_$p)=>_$setProp(_el$,"fg",api.theme.current.textMuted,_$p))
return _el$
})(),placeholder:"Preset name",value,onConfirm(content){const name=renameFrom?preferences.renameMcpPreset(renameFrom,content):preferences.saveMcpPreset(content,controller.capturePreset())
if(renameFrom)
controller.renameSelectedPreset(renameFrom)
notify(renameFrom?`Renamed to ${name}`:`Saved ${name}`)
dialogs.back()
if(renameFrom)
dialogs.back()
}})
}

function PresetConfirmMenu(props){return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return props.title
},get description(){return props.description
},get options(){return [{title:"Cancel",value:"cancel",description:"Go back without changes",icon:"close"
},{title:props.confirmLabel,value:"confirm",description:props.confirmDescription,icon:props.confirmIcon
}]
},onSelect:(choice)=>choice.value==="confirm"?props.onConfirm():props.onCancel()
})
}
function openMcpPresets(api,controller,preferences){const target=controller.target()
const dialogs=createDialogStack(api,preferences.lspIconStyle,()=>{const current=controller.target()
return current.key===target.key&&current.scope===target.scope
},preferences.cornerFont)
function notify(message){api.ui.toast({variant:"success",title:"MCP presets",message,duration:3000
})
}
function prompt(value="",renameFrom){promptMcpPreset({api,controller,preferences,dialogs,notify,value,renameFrom
})
}
function confirmUpdate(name){dialogs.open(()=>_$createComponent(PresetConfirmMenu,{api,title:`Update ${name}?`,description:"Save the current connection states into this shared preset. Connections will not change.",confirmLabel:"Update preset",confirmDescription:"Replace the saved states with current states",confirmIcon:"save",onCancel:()=>dialogs.back(),onConfirm:()=>{try{const states=controller.capturePreset()
if(!preferences.updateMcpPreset(name,states))
throw new Error("MCP preset no longer exists")
controller.updateSelectedPreset(name)
notify(`Updated ${name}`)
} catch(error){api.ui.toast({variant:"error",title:"MCP presets",message:error instanceof Error?error.message:"Could not update the preset",duration:4000
})
}
dialogs.back()
dialogs.back()
}}))
}
function confirmDelete(name){dialogs.open(()=>_$createComponent(PresetConfirmMenu,{api,title:`Delete ${name}?`,description:"Delete this shared preset? This cannot be undone. Current connections will not change.",confirmLabel:"Delete preset",confirmDescription:"Remove this preset permanently",confirmIcon:"delete",onCancel:()=>dialogs.back(),onConfirm:()=>{if(preferences.deleteMcpPreset(name)){controller.clearSelectedPreset(name)
notify(`Deleted ${name}`)
} else{api.ui.toast({variant:"warning",title:"MCP presets",message:"MCP preset no longer exists",duration:4000
})
}
dialogs.back()
dialogs.back()
}}))
}
function actions(name){dialogs.open(()=>_$createComponent(McpPresetActionsMenu,{api,name,onApply:()=>dialogs.open(()=>_$createComponent(McpPresetPreview,{api,controller,preferences,name
}),"large"),onUpdate:()=>confirmUpdate(name),onRename:()=>prompt(name,name),onDelete:()=>confirmDelete(name)
}))
}
dialogs.open(()=>_$createComponent(SelectionMenu,{api,title:"MCP presets",get options(){return [{title:"Save current",value:"save",description:"Create a preset from the current server states",icon:"save"
},...Object.entries(preferences.mcpPresets()).map(([name,states])=>({title:name,value:`preset:${name}`,icon:"presets",description:`${Object.values(states).filter((state) => state === "enabled").length}/${Object.keys(states).length} enabled`
}))]
},onSelect:(option)=>option.value==="save"?prompt():actions(option.value.slice("preset:".length))
}))
}













var defaults={todo:true,lsp:true}
var capabilities=new WeakMap
function setHostCapabilities(api,value){capabilities.set(api,value)
}
function hostCapabilities(api){return capabilities.get(api)??defaults
}
function hostCapabilityUnavailable(api,section){return section==="todo"||section==="lsp"?hostCapabilities(api).unavailable?.[section]:undefined
}
function supportsSidebarSection(api,section){const current=hostCapabilities(api)
return section!=="todo"&&section!=="lsp"?true:current[section]
}
function supportsTitleVisibility(api){return hostCapabilities(api).titleVisibility!==false
}
function supportsPermissionMode(api){return hostCapabilities(api).permissionMode!==false
}
var QUICK_ACTION_METADATA=[["\uEA73","Rename"],["\uEA82","Timeline"],["\uEBCC","Copy transcript"],["\uEBAC","Export"],["\uEAF5","Compact"],["\uEBEB","Switch session"],["\uEA60","New session"],["\uEB9E","Fork session"],["\uEBCC","Copy last response"],["\uEAA1","First message"],["\uEA9A","Last message"],["\uEA82","Last user message"],["\uEA9A","Next message"],["\uEAA1","Previous message"],["\uEBB3","Auto-approve permissions"]]
var QUICK_ACTIONS=QUICK_ACTION_IDS.map((command,index)=>({command,icon:QUICK_ACTION_METADATA[index][0],label:QUICK_ACTION_METADATA[index][1]
}))
function quickActionRequiresSession(command){return command!=="session.list"&&command!=="session.new"&&command!=="permission.mode"
}
function orderQuickActionIds(order,favorites){return [...order.filter((id)=>favorites.has(id)),...order.filter((id)=>!favorites.has(id))]
}
function quickActionLabel(api,action){if(action.command!=="permission.mode")
return action.label
const command=api.keymap.getCommands?.({visibility:"registered"}).find((candidate)=>candidate.name===action.command)
return typeof command?.title==="string"?command.title:action.label
}
function createQuickActionRevision(api){const [revision,setRevision]=createSignal7(0)
const unsubscribe=api.keymap.on?.("state",()=>setRevision((value)=>value + 1))
if(unsubscribe)
onCleanup6(unsubscribe)
return revision
}
function quickActionDisabledReason(api,action){const route=api.route.current
if(quickActionRequiresSession(action.command)&&route.name!=="session")
return "Requires an open session"
const getCommands=api.keymap.getCommands?.bind(api.keymap)
if(!getCommands)
return
const command=getCommands({visibility:"registered"}).find((candidate)=>candidate.name===action.command)
if(!command)
return hostCapabilities(api).commandsReachableOnly?"Unavailable in the current session":"Unavailable in this OpenCode version"
const enabled=command.enabled
if(enabled===false||typeof enabled==="function"&&!enabled())
return "Unavailable in the current session"
return
}
var sources=new WeakMap
function setQuickActionStateSource(api,source){sources.set(api,source)
}
function currentPermissionMode(api){const title=api.keymap.getCommands?.({visibility:"registered"}).find((command)=>command.name==="permission.mode")?.title
if(typeof title!=="string")
return
if(title.startsWith("Disable auto-approve permissions"))
return true
return title.startsWith("Enable auto-approve permissions")?false:undefined
}
function quickActionStates(api,id){if(id==="permission.mode"&&currentPermissionMode(api)!==undefined)
return [{id:"on",label:"Auto-approve on"},{id:"off",label:"Auto-approve off"}]
if(id==="session.compact"&&sources.has(api))
return [{id:"idle",label:"Idle"},{id:"compacting",label:"Compacting"}]
return []
}
function quickActionState(api,id){if(id==="permission.mode"){const mode=currentPermissionMode(api)
if(mode===undefined)
return
return mode?"on":"off"
}
return sources.get(api)?.(id)
}






var Content2=lazy3(async ()=>{const path=import.meta.url.includes("/dist/")?"./sidebar-settings.js":"./settings-dialog-content"
const module=await import(path)
return{default:module.SettingsDialog
}})
function SettingsDialog(props){return(()=>{var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(Suspense3,{get children(){return _$createComponent(Content2,props)
}}))
return _el$
})()
}
function openSettings(api,preferences,activeValue,mcp,skills){createDialogStack(api,preferences.lspIconStyle,()=>true,preferences.cornerFont).open(()=>_$createComponent(SettingsDialog,{api,preferences,mcp,skills,activeValue
}),"xlarge")
}










var services=new WeakMap
function createSlot(){const [read,write]=createSignal9()
return{read,write}}
function slot(api){let entry=services.get(api)
if(!entry){entry=createSlot()
services.set(api,entry)
}
return entry
}
function registerMcpDeckAboutServices(api,value){const entry=slot(api)
entry.write(value)
return()=>{if(entry.read()===value)
entry.write(undefined)
}}
function getMcpDeckAboutServices(api){return slot(api).read()
}

function openMcpSettings(api,preferences,mcp){const dialogs=createDialogStack(api,preferences.lspIconStyle,()=>true,preferences.cornerFont)
dialogs.open(()=>_$createComponent(SelectionMenu,{api,title:"MCP Deck \xB7 MCP settings",get options(){return [{title:"MCP groups",value:"groups",description:"Choose a group for each MCP server"
},{title:"MCP presets",value:"presets",description:"Save, manage and apply connection presets"
},{title:"Preference scope",value:"scope",description:preferences.preferenceScopeLabel()
},{title:"Remember MCP states",value:"persist",description:preferences.selectedPersistMcp()?"On":"Off"
},{title:"MCP item limit",value:"limit",description:String(preferences.selectedSectionItemLimit("mcp")||"All")
},{title:"Reload preferences",value:"reload",description:"Read saved changes from other clients"
},{title:"Clear remembered MCP states",value:"clear",description:"Current connections stay unchanged"
},{title:"About MCP Deck",value:"version",description:"2.0.0"
}]
},onSelect:({value
})=>{switch(value){case "groups":{dialogs.open(()=>_$createComponent(McpGroupsDialog,{api,preferences,mcp
}))
break
}
case "presets":{dialogs.close()
openMcpPresets(api,mcp,preferences)
break
}
case "scope":{dialogs.open(()=>_$createComponent(SelectionMenu,{api,title:"Preferences scope",get options(){return [{title:`${preferences.preferenceScope() === "global" ? "\u2713" : " "} Global`,value:"global",description:"All folders"
},...preferences.canUseWorktreeScope()?[{title:`${preferences.preferenceScope() === "worktree" ? "\u2713" : " "} This folder`,value:"worktree",description:preferences.preferenceScopeLabel()
}]:[]]
},onSelect:(option)=>{preferences.setPreferenceScope(option.value==="worktree"?"worktree":"global")
dialogs.back()
}}))
break
}
case "persist":{preferences.toggleMcpPersistence()
break
}
case "limit":{dialogs.prompt({title:"MCP item limit",value:String(preferences.selectedSectionItemLimit("mcp")),onConfirm(input){if(!/^\d+$/.test(input.trim()))
throw new Error("Enter a non-negative whole number (0 for All)")
preferences.setSectionItemLimit("mcp",Number(input))
dialogs.back()
}})
break
}
case "reload":{preferences.reloadFromFile().catch((error)=>api.ui.toast({variant:"error",title:"MCP preferences",message:String(error)
}))
break
}
case "clear":{const scope=preferences.selectedScopeKey()
dialogs.open(()=>_$createComponent(SelectionMenu,{api,title:"Forget remembered MCP states?",options:[{title:"Cancel",value:"cancel",description:"Keep remembered states"
},{title:"Clear",value:"clear",description:"Connections stay unchanged"
}],onSelect:(option)=>{if(option.value==="clear"&&scope===preferences.selectedScopeKey())
preferences.resetMcpStates()
dialogs.back()
}}))
break
}}}}),"large")
}
function matchesFilter(query,...values){const needle=query.trim().toLocaleLowerCase()
return !needle||values.some((value)=>value?.toLocaleLowerCase().includes(needle))
}







var HelpView=lazy4(async ()=>{const path=import.meta.url.includes("/dist/tui.js")?"./sidebar-shortcuts.js":"../../../sidebar-shortcuts"
const module=await import(path)
return{default:module.KeyboardHelpDialog
}})
function KeyboardHelpDialog(props){return(()=>{var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(Suspense4,{get children(){return _$createComponent(HelpView,props)
}}))
return _el$
})()
}
function openKeyboardHelp(api,iconStyle=()=>"nerd",multilineCorners=()=>true,shortcuts=[]){createDialogStack(api,iconStyle,()=>true,multilineCorners).open(()=>_$createComponent(KeyboardHelpDialog,{api,shortcuts
}))
}











function position(descriptor){return typeof descriptor.position==="function"?descriptor.position():descriptor.position
}
var SECTION_COMMANDS=[{section:"limits",title:"Focus Limits"},{section:"todo",title:"Focus Todo"},{section:"subagents",title:"Focus Subagents"},{section:"skills",title:"Focus Skills"},{section:"quick_actions",title:"Focus Quick Actions"},{section:"lsp",title:"Focus LSP"},{section:"mcp",title:"Focus MCP"}]
function belongsTo(renderable,ancestor){if(!renderable||!ancestor)
return false
for(let current=renderable;current; current=current.parent){if(current===ancestor)
return true
}
return false
}
function isEffectivelyVisible(renderable){if(!renderable||renderable.isDestroyed)
return false
for(let current=renderable;current; current=current.parent){if(current.isDestroyed||!current.visible)
return false
}
return true
}
function createSidebarInteraction(api,showHelp=()=>openKeyboardHelp(api),sections){const descriptors=new Map
const [selectedId,setSelectedId]=createSignal10()
const [focusWithin,setFocusWithin]=createSignal10(false)
const [revision,setRevision]=createSignal10(0)
let titleRoot
let contentRoot
let targetedRoot
let unregisterTargeted
const filterLayers=new Set
const focusTimers=new Set
let savedReturnTarget
let isPendingFocus=false
let pendingSelectionId
let preferredColumn
let isDisposed=false
function available(){revision()
return [...descriptors.values()].filter((descriptor)=>isEffectivelyVisible(descriptor.renderable)).sort((left,right)=>{const leftPosition=position(left)
const rightPosition=position(right)
return leftPosition.section-rightPosition.section||leftPosition.row-rightPosition.row||leftPosition.column-rightPosition.column||left.id.localeCompare(right.id)
})
}
function scrollIntoView(descriptor){for(let parent=descriptor.renderable.parent;parent; parent=parent.parent){if(!(parent instanceof ScrollBoxRenderable))
continue
parent.scrollChildIntoView(descriptor.renderable.id)
return
}}
function selectDescriptor(id,updatePreferredColumn){const descriptor=descriptors.get(id)
if(!descriptor||!isEffectivelyVisible(descriptor.renderable))
return false
setSelectedId(id)
if(updatePreferredColumn)
preferredColumn=position(descriptor).column
scrollIntoView(descriptor)
return true
}
function select(id){return selectDescriptor(id,true)
}
function ensureSelection(){const current=selectedId()
if(current&&select(current))
return current
const first=available()[0]
setSelectedId(first?.id)
if(first)
scrollIntoView(first)
return first?.id
}
function ownsFocus(){return focusWithin()
}
function syncFocus(){const focused=api.renderer.currentFocusedRenderable
const isNext=belongsTo(focused,titleRoot)||belongsTo(focused,contentRoot)
setFocusWithin(isNext)
return isNext
}
const onFocusedRenderable=()=>syncFocus()
api.renderer.on("focused_renderable",onFocusedRenderable)
function rememberReturnTarget(candidate){if(!candidate?.parent||!isEffectivelyVisible(candidate)||belongsTo(candidate,titleRoot)||belongsTo(candidate,contentRoot))
return
savedReturnTarget=candidate
}
function fulfillPendingFocus(){if(!isPendingFocus||!isEffectivelyVisible(contentRoot))
return false
isPendingFocus=false
contentRoot?.focus()
syncFocus()
if(!pendingSelectionId||!select(pendingSelectionId))
ensureSelection()
pendingSelectionId=undefined
return true
}
function focus(candidate,selection){rememberReturnTarget(candidate??api.renderer.currentFocusedRenderable)
pendingSelectionId=selection
if(isEffectivelyVisible(contentRoot)){contentRoot?.focus()
syncFocus()
if(!selection||!select(selection))
ensureSelection()
pendingSelectionId=undefined
isPendingFocus=false
return true
}
const shouldToggle=!isPendingFocus
isPendingFocus=true
if(shouldToggle)
api.keymap.dispatchCommand("session.sidebar.toggle")
queueMicrotask(fulfillPendingFocus)
return false
}
function move(offset){const items=available()
if(items.length===0)
return
const current=items.find((descriptor)=>descriptor.id===selectedId())
if(!current){select(items[offset>0?0:items.length-1].id)
return
}
const rows=items.filter((descriptor,index)=>{if(index===0)
return true
const currentPosition=position(descriptor)
const previousPosition=position(items[index-1])
return currentPosition.section!==previousPosition.section||currentPosition.row!==previousPosition.row
})
const currentPosition=position(current)
const rowIndex=rows.findIndex((descriptor)=>{const candidate=position(descriptor)
return candidate.section===currentPosition.section&&candidate.row===currentPosition.row
})
const targetRow=position(rows[(rowIndex + offset + rows.length)%rows.length])
const column=preferredColumn??currentPosition.column
const next=items.filter((descriptor)=>{const candidate=position(descriptor)
return candidate.section===targetRow.section&&candidate.row===targetRow.row
}).sort((left,right)=>{const leftColumn=position(left).column
const rightColumn=position(right).column
return Math.abs(leftColumn-column)-Math.abs(rightColumn-column)||leftColumn-rightColumn
})[0]
selectDescriptor(next.id,false)
}
function moveHorizontal(offset){const items=available()
if(items.length===0)
return
const current=items.find((descriptor)=>descriptor.id===selectedId())
if(!current){select(items[offset>0?0:items.length-1].id)
return
}
const currentPosition=position(current)
const row=items.filter((descriptor)=>{const candidate=position(descriptor)
return candidate.section===currentPosition.section&&candidate.row===currentPosition.row
})
const index=row.findIndex((descriptor)=>descriptor.id===current.id)
const next=(index + offset + row.length)%row.length
select(row[next].id)
}
function activate(){const id=ensureSelection()
if(!id)
return false
const descriptor=descriptors.get(id)
if(!descriptor||descriptor.disabled?.())
return false
descriptor.activate()
return true
}
function leave(){isPendingFocus=false
pendingSelectionId=undefined
if(savedReturnTarget?.parent&&isEffectivelyVisible(savedReturnTarget)){savedReturnTarget.focus()
syncFocus()
return true
}
const focused=api.renderer.currentFocusedRenderable
if(belongsTo(focused,titleRoot)||belongsTo(focused,contentRoot))
focused?.blur()
else
contentRoot?.blur()
syncFocus()
return false
}
function focusFilter(input){input.focus()
syncFocus()
}
function leaveFilter(input){input.blur()
if(isEffectivelyVisible(contentRoot))
contentRoot?.focus()
syncFocus()
}
function registerFilter(input,id,onLeave){let unregister
let isActive=true
queueMicrotask(()=>{if(!isActive||isDisposed||input.isDestroyed)
return
const command=`${id}.leave-filter`
unregister=api.keymap.registerLayer({target:input,targetMode:"focus",priority:200,commands:[{name:command,run:onLeave}],bindings:[{key:"escape",cmd:command}]
})
filterLayers.add(unregister)
})
return()=>{isActive=false
queueMicrotask(()=>{if(!unregister)
return
unregister()
filterLayers.delete(unregister)
})
}}
function focusSection(section,candidate){return focus(candidate,`${PLUGIN_ID}.section.${section}`)
}
function deferFocus(section){const timer=setTimeout(()=>{focusTimers.delete(timer)
if(isDisposed)
return
if(section)
focusSection(section)
else
focus()
},50)
focusTimers.add(timer)
}
function dispatchFromReturnTarget(command){const target=savedReturnTarget?.parent&&isEffectivelyVisible(savedReturnTarget)?savedReturnTarget:null
return api.keymap.dispatchCommand(command,{focused:target,target})
}
function register(descriptor){descriptors.set(descriptor.id,descriptor)
setRevision((value)=>value + 1)
if(pendingSelectionId===descriptor.id&&ownsFocus())
select(descriptor.id)
return()=>{const before=available()
const index=before.findIndex((item)=>item.id===descriptor.id)
if(descriptors.get(descriptor.id)!==descriptor)
return
descriptors.delete(descriptor.id)
setRevision((value)=>value + 1)
if(selectedId()!==descriptor.id)
return
const after=available()
const fallback=after[Math.min(Math.max(index,0),after.length-1)]
setSelectedId(fallback?.id)
if(fallback&&ownsFocus())
scrollIntoView(fallback)
}}
function installTargetedLayer(root){if(isDisposed||contentRoot!==root||root.isDestroyed||targetedRoot===root)
return
unregisterTargeted?.()
targetedRoot=root
unregisterTargeted=api.keymap.registerLayer({target:root,targetMode:"focus",priority:100,commands:[{name:`${PLUGIN_ID}.navigation.previous`,run:()=>move(-1)},{name:`${PLUGIN_ID}.navigation.next`,run:()=>move(1)},{name:`${PLUGIN_ID}.navigation.left`,run:()=>moveHorizontal(-1)},{name:`${PLUGIN_ID}.navigation.right`,run:()=>moveHorizontal(1)},{name:`${PLUGIN_ID}.navigation.activate`,run:activate},{name:`${PLUGIN_ID}.navigation.leave`,run:leave},{name:`${PLUGIN_ID}.navigation.help`,run:showHelp}],bindings:[{key:"up",cmd:`${PLUGIN_ID}.navigation.previous`},{key:"k",cmd:`${PLUGIN_ID}.navigation.previous`},{key:"down",cmd:`${PLUGIN_ID}.navigation.next`},{key:"j",cmd:`${PLUGIN_ID}.navigation.next`},{key:"left",cmd:`${PLUGIN_ID}.navigation.left`},{key:"right",cmd:`${PLUGIN_ID}.navigation.right`},{key:"return",cmd:`${PLUGIN_ID}.navigation.activate`},{key:"escape",cmd:`${PLUGIN_ID}.navigation.leave`},{key:"?",cmd:`${PLUGIN_ID}.navigation.help`}]
})
}
function setContentRoot(root){contentRoot=root
queueMicrotask(()=>{if(root)
installTargetedLayer(root)
else if(targetedRoot&&targetedRoot!==contentRoot){unregisterTargeted?.()
unregisterTargeted=undefined
targetedRoot=undefined
}
fulfillPendingFocus()
})
}
return{selectedId,savedReturnTarget:()=>savedReturnTarget,pendingFocus:()=>isPendingFocus,available,ownsFocus,syncFocus,isSelected:(id)=>selectedId()===id,setTitleRoot(root){titleRoot=root
},setContentRoot,register,select,focus,move,moveHorizontal,activate,leave,focusFilter,leaveFilter,registerFilter,focusSection,fulfillPendingFocus,dispatchFromReturnTarget,mouseSelect(id,event){event?.preventDefault()
select(id)
},mouseActivate(id,event){event?.preventDefault()
if(!select(id))
return false
return activate()
},baseCommands(){return [{name:FOCUS_COMMAND,title:"Focus sidebar",category:"MCP Deck",namespace:"palette",enabled:()=>api.route.current.name==="session"&&!api.ui?.dialog?.open,run:()=>deferFocus()
},...SECTION_COMMANDS.filter(({section})=>(!sections||sections.includes(section))&&supportsSidebarSection(api,section)).map(({section,title})=>({name:`${PLUGIN_ID}.focus.${section}`,title,category:"MCP Deck",namespace:"palette",enabled:()=>api.route.current.name==="session"&&!api.ui?.dialog?.open,run:()=>deferFocus(section)
}))]
},dispose(){isDisposed=true
unregisterTargeted?.()
for(const unregister of filterLayers)
unregister()
for(const timer of focusTimers)
clearTimeout(timer)
filterLayers.clear()
focusTimers.clear()
unregisterTargeted=undefined
targetedRoot=undefined
descriptors.clear()
api.renderer.off("focused_renderable",onFocusedRenderable)
setFocusWithin(false)
}}}








function sidebarInteractiveColors(theme,state,normalColor=theme.text,mode="row"){const highlighted=!state.disabled&&(state.focused||mode==="control"&&state.hovered)
let backgroundColor=theme.backgroundPanel
let foregroundColor=normalColor
if(highlighted)
backgroundColor=theme.primary
else if(mode==="control")
backgroundColor="transparent"
else if(state.focused||state.hovered)
backgroundColor=theme.backgroundElement
if(state.disabled)
foregroundColor=theme.textMuted
else if(highlighted)
foregroundColor=theme.selectedListItemText
return{backgroundColor,foregroundColor}}
function useSidebarItem(api,interaction,descriptor,normalColor=()=>api.theme.current.text,mode="row"){let unregister
const [hovered,setHovered]=createSignal11(false)
const disabled=()=>descriptor.disabled?.()===true
const focused=()=>Boolean(interaction?.ownsFocus()&&interaction.isSelected(descriptor.id))
const colors=()=>sidebarInteractiveColors(api.theme.current,{focused:focused(),hovered:hovered(),disabled:disabled()},normalColor(),mode)
const ref=(renderable)=>{unregister?.()
unregister=interaction?.register({...descriptor,renderable})
}
onCleanup11(()=>unregister?.())
return{ref,disabled,focused,backgroundColor:()=>colors().backgroundColor,foregroundColor:()=>colors().foregroundColor,onMouseOver:()=>setHovered(true),onMouseOut:()=>setHovered(false),select(event){interaction?.mouseSelect(descriptor.id,event)
},activate(event){if(interaction)
return interaction.mouseActivate(descriptor.id,event)
if(disabled())
return false
descriptor.activate()
return true
}}}
function LspBadge(props){const icons=useIcons()
const isKnown=lspIconName(props.id)!==undefined
const [showName,setShowName]=createSignal12(false)
const statusColor=()=>props.status==="connected"?props.api.theme.current.success:props.api.theme.current.error
if(!isKnown){return(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"flexShrink",1)
_$setProp(_el$,"wrapMode","none")
_$insert(_el$,()=>props.id)
_$effect((_$p)=>_$setProp(_el$,"fg",statusColor(),_$p))
return _el$
})()
}
const item=useSidebarItem(props.api,props.interaction,{id:props.navigationId??`${PLUGIN_ID}.lsp.${props.id}`,position:()=>props.position??{section:0,row:0,column:0
},activate:()=>setShowName((value)=>!value)
},statusColor)
return _$createComponent(SelectionBox,{get iconOnly(){return isKnown&&!showName()
},ref:(node)=>item.ref(node),get id(){return props.navigationId??`${PLUGIN_ID}.lsp.${props.id}`
},flexDirection:"row",gap:1,flexShrink:0,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>{event.stopPropagation()
item.activate(event)
},get children(){return [(()=>{var _el$2=_$createElement("text")
_$setProp(_el$2,"flexShrink",0)
_$insert(_el$2,()=>lspIcon(props.id,props.iconStyle??icons.style()))
_$effect((_$p)=>_$setProp(_el$2,"fg",item.foregroundColor(),_$p))
return _el$2
})(),_$createComponent(Show5,{get when(){return showName()
},get children(){var _el$3=_$createElement("text")
_$setProp(_el$3,"flexShrink",0)
_$setProp(_el$3,"wrapMode","none")
_$insert(_el$3,()=>props.id)
_$effect((_$p)=>_$setProp(_el$3,"fg",item.focused()?item.foregroundColor():props.api.theme.current.textMuted,_$p))
return _el$3
}})]
}})
}








function createListVisibility(options){const [expanded,setExpanded]=createSignal13(false)
let previousKey
let previousLimit
const canToggle=createMemo7(()=>options.limit()>0&&options.items().length>options.limit())
createComputed(()=>{const key=options.resetKey()
const limit=options.limit()
const isToggle=canToggle()
if(key!==previousKey||limit!==previousLimit||!isToggle)
untrack3(()=>setExpanded(false))
previousKey=key
previousLimit=limit
})
const visible=createMemo7(()=>!canToggle()||expanded()?options.items():options.items().slice(0,options.limit()))
return{visible,expanded,canToggle,hiddenCount:()=>options.items().length-visible().length,showAll:()=>setExpanded(canToggle()),showLess:()=>setExpanded(false)
}}









function ListVisibilityControl(props){const icons=useIcons()
const id=`${PLUGIN_ID}.list.${props.section}`
createComputed2(()=>{const isVisible=props.visibility.canToggle()
untrack4(()=>{if(!isVisible&&props.interaction?.selectedId()===id){props.interaction.select(`${PLUGIN_ID}.section.${props.section}`)
}})
})
const item=useSidebarItem(props.api,props.interaction,{id,position:()=>({section:props.navigationSection,row:props.row,column:0
}),activate:()=>{if(props.visibility.expanded())
props.visibility.showLess()
else
props.visibility.showAll()
queueMicrotask(()=>props.interaction?.select(id))
}})
return _$createComponent(Show6,{get when(){return props.visibility.canToggle()
},get children(){return _$createComponent(SelectionBox,{ref(r$){var _ref$=item.ref
typeof _ref$==="function"?_ref$(r$):item.ref=r$
},id,paddingLeft:1,paddingRight:1,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseUp:(event)=>{event.stopPropagation()
item.activate(event)
},get children(){var _el$=_$createElement("text"),_el$2=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$insert(_el$,()=>icons.icon(props.visibility.expanded()?"up":"down"),_el$2)
_$insert(_el$,(()=>{var _c$=_$memo(()=>!!props.visibility.expanded())
return()=>_c$()?"Show less":`Show all (${props.visibility.hiddenCount()} more)`
})(),null)
_$effect((_$p)=>_$setProp(_el$,"fg",item.foregroundColor(),_$p))
return _el$
}})
}})
}
















var graphemes=new Intl.Segmenter(undefined,{granularity:"grapheme"
})
function truncateEnd(value,width){if(Bun.stringWidth(value)<=width)
return value
if(width<=0)
return ""
const ellipsis=width>=3?"...":".".repeat(width)
let result=""
for(const{segment
} of graphemes.segment(value)){if(Bun.stringWidth(result + segment)>width-ellipsis.length)
break
result += segment
}
return result + ellipsis
}
function SectionHeaderControl(props){const [width,setWidth]=createSignal14()
const control=useSidebarItem(props.api,props.interaction,{id:props.action.id,position:()=>props.position,disabled:props.action.disabled,activate:props.action.onActivate
},()=>props.api.theme.current.accent,"control")
createEffect10(on(()=>[props.action.label(),props.resetWidth],()=>setWidth(undefined)))
const label=()=>width()===undefined||props.iconOnly?props.action.label():truncateEnd(props.action.label(),width()-2)
return _$createComponent(SelectionBox,{ref:(node)=>control.ref(node),get id(){return props.action.id
},get iconOnly(){return props.iconOnly
},get width(){return props.iconOnly?3:undefined
},get flexShrink(){return props.iconOnly?0:1
},minWidth:3,overflow:"hidden",get alignItems(){return props.iconOnly?"center":undefined
},get backgroundColor(){return control.backgroundColor()
},onSizeChange:function(){setWidth(this.width)
},get onMouseOver(){return control.onMouseOver
},get onMouseOut(){return control.onMouseOut
},onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
control.activate(event)
},get children(){var _el$=_$createElement("text")
_$setProp(_el$,"wrapMode","none")
_$setProp(_el$,"height",1)
_$insert(_el$,label)
_$effect((_$p)=>_$setProp(_el$,"fg",control.foregroundColor(),_$p))
return _el$
}})
}
function Section(props){const icons=useIcons()
const [headerWidth,setHeaderWidth]=createSignal15(0)
const icon=()=>props.section?icons.section(props.section):props.icon
const theme=()=>props.api.theme.current
const item=useSidebarItem(props.api,props.interaction,{id:props.sectionId??`section.${props.title}`,position:()=>({section:props.navigationSection??0,row:0,column:0
}),activate:props.onToggle
})
return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"gap",1)
_$insert(_el$,_$createComponent(SelectionBox,{ref:(node)=>item.ref(node),get id(){return props.sectionId
},flexDirection:"row",height:1,justifyContent:"space-between",gap:1,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>item.activate(event),onSizeChange:function(){setHeaderWidth(this.width)
},get children(){return [(()=>{var _el$2=_$createElement("text"),_el$3=_$createElement("span"),_el$4=_$createTextNode(` `),_el$5=_$createElement("span"),_el$6=_$createElement("b")
_$insertNode(_el$2,_el$3)
_$insertNode(_el$2,_el$4)
_$insertNode(_el$2,_el$5)
_$insertNode(_el$2,_el$6)
_$setProp(_el$2,"flexShrink",0)
_$setProp(_el$2,"wrapMode","none")
_$insert(_el$3,()=>icons.icon(props.open?"expanded":"collapsed"))
_$insert(_el$5,(()=>{var _c$=_$memo(()=>!!icon())
return()=>_c$()?`${icon()} `:""
})())
_$insert(_el$6,()=>props.title)
_$effect((_p$)=>{var _v$=item.foregroundColor(),_v$2={fg:item.focused()?item.foregroundColor():theme().accent
},_v$3={fg:item.focused()?item.foregroundColor():theme().accent
}
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$3,"style",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$5,"style",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$2
})(),(()=>{var _el$7=_$createElement("box")
_$setProp(_el$7,"flexDirection","row")
_$setProp(_el$7,"gap",1)
_$setProp(_el$7,"flexGrow",1)
_$setProp(_el$7,"minWidth",0)
_$setProp(_el$7,"justifyContent","flex-end")
_$insert(_el$7,()=>props.headerControls,null)
_$insert(_el$7,_$createComponent(Show7,{get when(){return props.headerAction
},children:(action)=>_$createComponent(SectionHeaderControl,{get api(){return props.api
},get interaction(){return props.interaction
},get action(){return action()
},get resetWidth(){return headerWidth()
},get position(){return{section:props.navigationSection??0,row:0,column:1
}}})
}),null)
_$insert(_el$7,_$createComponent(Show7,{get when(){return props.summary
},get children(){var _el$8=_$createElement("text")
_$setProp(_el$8,"wrapMode","none")
_$setProp(_el$8,"truncate",true)
_$setProp(_el$8,"height",1)
_$insert(_el$8,()=>props.summary)
_$effect((_p$)=>{var _v$4=item.focused()?item.foregroundColor():theme().textMuted,_v$5=props.headerAction?0:1
_v$4!==_p$.e&&(_p$.e=_$setProp(_el$8,"fg",_v$4,_p$.e))
_v$5!==_p$.t&&(_p$.t=_$setProp(_el$8,"flexShrink",_v$5,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$8
}}),null)
return _el$7
})()]
}}),null)
_$insert(_el$,_$createComponent(Show7,{get when(){return props.open
},get children(){return props.children
}}),null)
return _el$
})()
}
var SectionWithHeaderAction=Section;


















var CharacterCodes;
(function(CharacterCodes){CharacterCodes[CharacterCodes["lineFeed"]=10]="lineFeed"
CharacterCodes[CharacterCodes["carriageReturn"]=13]="carriageReturn"
CharacterCodes[CharacterCodes["space"]=32]="space"
CharacterCodes[CharacterCodes["_0"]=48]="_0"
CharacterCodes[CharacterCodes["_1"]=49]="_1"
CharacterCodes[CharacterCodes["_2"]=50]="_2"
CharacterCodes[CharacterCodes["_3"]=51]="_3"
CharacterCodes[CharacterCodes["_4"]=52]="_4"
CharacterCodes[CharacterCodes["_5"]=53]="_5"
CharacterCodes[CharacterCodes["_6"]=54]="_6"
CharacterCodes[CharacterCodes["_7"]=55]="_7"
CharacterCodes[CharacterCodes["_8"]=56]="_8"
CharacterCodes[CharacterCodes["_9"]=57]="_9"
CharacterCodes[CharacterCodes["a"]=97]="a"
CharacterCodes[CharacterCodes["b"]=98]="b"
CharacterCodes[CharacterCodes["c"]=99]="c"
CharacterCodes[CharacterCodes["d"]=100]="d"
CharacterCodes[CharacterCodes["e"]=101]="e"
CharacterCodes[CharacterCodes["f"]=102]="f"
CharacterCodes[CharacterCodes["g"]=103]="g"
CharacterCodes[CharacterCodes["h"]=104]="h"
CharacterCodes[CharacterCodes["i"]=105]="i"
CharacterCodes[CharacterCodes["j"]=106]="j"
CharacterCodes[CharacterCodes["k"]=107]="k"
CharacterCodes[CharacterCodes["l"]=108]="l"
CharacterCodes[CharacterCodes["m"]=109]="m"
CharacterCodes[CharacterCodes["n"]=110]="n"
CharacterCodes[CharacterCodes["o"]=111]="o"
CharacterCodes[CharacterCodes["p"]=112]="p"
CharacterCodes[CharacterCodes["q"]=113]="q"
CharacterCodes[CharacterCodes["r"]=114]="r"
CharacterCodes[CharacterCodes["s"]=115]="s"
CharacterCodes[CharacterCodes["t"]=116]="t"
CharacterCodes[CharacterCodes["u"]=117]="u"
CharacterCodes[CharacterCodes["v"]=118]="v"
CharacterCodes[CharacterCodes["w"]=119]="w"
CharacterCodes[CharacterCodes["x"]=120]="x"
CharacterCodes[CharacterCodes["y"]=121]="y"
CharacterCodes[CharacterCodes["z"]=122]="z"
CharacterCodes[CharacterCodes["A"]=65]="A"
CharacterCodes[CharacterCodes["B"]=66]="B"
CharacterCodes[CharacterCodes["C"]=67]="C"
CharacterCodes[CharacterCodes["D"]=68]="D"
CharacterCodes[CharacterCodes["E"]=69]="E"
CharacterCodes[CharacterCodes["F"]=70]="F"
CharacterCodes[CharacterCodes["G"]=71]="G"
CharacterCodes[CharacterCodes["H"]=72]="H"
CharacterCodes[CharacterCodes["I"]=73]="I"
CharacterCodes[CharacterCodes["J"]=74]="J"
CharacterCodes[CharacterCodes["K"]=75]="K"
CharacterCodes[CharacterCodes["L"]=76]="L"
CharacterCodes[CharacterCodes["M"]=77]="M"
CharacterCodes[CharacterCodes["N"]=78]="N"
CharacterCodes[CharacterCodes["O"]=79]="O"
CharacterCodes[CharacterCodes["P"]=80]="P"
CharacterCodes[CharacterCodes["Q"]=81]="Q"
CharacterCodes[CharacterCodes["R"]=82]="R"
CharacterCodes[CharacterCodes["S"]=83]="S"
CharacterCodes[CharacterCodes["T"]=84]="T"
CharacterCodes[CharacterCodes["U"]=85]="U"
CharacterCodes[CharacterCodes["V"]=86]="V"
CharacterCodes[CharacterCodes["W"]=87]="W"
CharacterCodes[CharacterCodes["X"]=88]="X"
CharacterCodes[CharacterCodes["Y"]=89]="Y"
CharacterCodes[CharacterCodes["Z"]=90]="Z"
CharacterCodes[CharacterCodes["asterisk"]=42]="asterisk"
CharacterCodes[CharacterCodes["backslash"]=92]="backslash"
CharacterCodes[CharacterCodes["closeBrace"]=125]="closeBrace"
CharacterCodes[CharacterCodes["closeBracket"]=93]="closeBracket"
CharacterCodes[CharacterCodes["colon"]=58]="colon"
CharacterCodes[CharacterCodes["comma"]=44]="comma"
CharacterCodes[CharacterCodes["dot"]=46]="dot"
CharacterCodes[CharacterCodes["doubleQuote"]=34]="doubleQuote"
CharacterCodes[CharacterCodes["minus"]=45]="minus"
CharacterCodes[CharacterCodes["openBrace"]=123]="openBrace"
CharacterCodes[CharacterCodes["openBracket"]=91]="openBracket"
CharacterCodes[CharacterCodes["plus"]=43]="plus"
CharacterCodes[CharacterCodes["slash"]=47]="slash"
CharacterCodes[CharacterCodes["formFeed"]=12]="formFeed"
CharacterCodes[CharacterCodes["tab"]=9]="tab"
})(CharacterCodes||(CharacterCodes={}));
var cachedSpaces=new Array(20).fill(0).map((_,index)=>{return " ".repeat(index)
})
var maxCachedValues=200
var cachedBreakLinesWithSpaces={" ":{"\n":new Array(maxCachedValues).fill(0).map((_,index)=>{return `
` + " ".repeat(index)
}),"\r":new Array(maxCachedValues).fill(0).map((_,index)=>{return "\r" + " ".repeat(index)
}),"\r\n":new Array(maxCachedValues).fill(0).map((_,index)=>{return `\r
` + " ".repeat(index)
})
},"\t":{"\n":new Array(maxCachedValues).fill(0).map((_,index)=>{return `
` + "\t".repeat(index)
}),"\r":new Array(maxCachedValues).fill(0).map((_,index)=>{return "\r" + "\t".repeat(index)
}),"\r\n":new Array(maxCachedValues).fill(0).map((_,index)=>{return `\r
` + "\t".repeat(index)
})
}};
var ParseOptions;
(function(ParseOptions){ParseOptions.DEFAULT={allowTrailingComma:false
}})(ParseOptions||(ParseOptions={}));
var ScanError;
(function(ScanError){ScanError[ScanError["None"]=0]="None"
ScanError[ScanError["UnexpectedEndOfComment"]=1]="UnexpectedEndOfComment"
ScanError[ScanError["UnexpectedEndOfString"]=2]="UnexpectedEndOfString"
ScanError[ScanError["UnexpectedEndOfNumber"]=3]="UnexpectedEndOfNumber"
ScanError[ScanError["InvalidUnicode"]=4]="InvalidUnicode"
ScanError[ScanError["InvalidEscapeCharacter"]=5]="InvalidEscapeCharacter"
ScanError[ScanError["InvalidCharacter"]=6]="InvalidCharacter"
})(ScanError||(ScanError={}))
var SyntaxKind;
(function(SyntaxKind){SyntaxKind[SyntaxKind["OpenBraceToken"]=1]="OpenBraceToken"
SyntaxKind[SyntaxKind["CloseBraceToken"]=2]="CloseBraceToken"
SyntaxKind[SyntaxKind["OpenBracketToken"]=3]="OpenBracketToken"
SyntaxKind[SyntaxKind["CloseBracketToken"]=4]="CloseBracketToken"
SyntaxKind[SyntaxKind["CommaToken"]=5]="CommaToken"
SyntaxKind[SyntaxKind["ColonToken"]=6]="ColonToken"
SyntaxKind[SyntaxKind["NullKeyword"]=7]="NullKeyword"
SyntaxKind[SyntaxKind["TrueKeyword"]=8]="TrueKeyword"
SyntaxKind[SyntaxKind["FalseKeyword"]=9]="FalseKeyword"
SyntaxKind[SyntaxKind["StringLiteral"]=10]="StringLiteral"
SyntaxKind[SyntaxKind["NumericLiteral"]=11]="NumericLiteral"
SyntaxKind[SyntaxKind["LineCommentTrivia"]=12]="LineCommentTrivia"
SyntaxKind[SyntaxKind["BlockCommentTrivia"]=13]="BlockCommentTrivia"
SyntaxKind[SyntaxKind["LineBreakTrivia"]=14]="LineBreakTrivia"
SyntaxKind[SyntaxKind["Trivia"]=15]="Trivia"
SyntaxKind[SyntaxKind["Unknown"]=16]="Unknown"
SyntaxKind[SyntaxKind["EOF"]=17]="EOF"
})(SyntaxKind||(SyntaxKind={}))
var ParseErrorCode;
(function(ParseErrorCode){ParseErrorCode[ParseErrorCode["InvalidSymbol"]=1]="InvalidSymbol"
ParseErrorCode[ParseErrorCode["InvalidNumberFormat"]=2]="InvalidNumberFormat"
ParseErrorCode[ParseErrorCode["PropertyNameExpected"]=3]="PropertyNameExpected"
ParseErrorCode[ParseErrorCode["ValueExpected"]=4]="ValueExpected"
ParseErrorCode[ParseErrorCode["ColonExpected"]=5]="ColonExpected"
ParseErrorCode[ParseErrorCode["CommaExpected"]=6]="CommaExpected"
ParseErrorCode[ParseErrorCode["CloseBraceExpected"]=7]="CloseBraceExpected"
ParseErrorCode[ParseErrorCode["CloseBracketExpected"]=8]="CloseBracketExpected"
ParseErrorCode[ParseErrorCode["EndOfFileExpected"]=9]="EndOfFileExpected"
ParseErrorCode[ParseErrorCode["InvalidCommentToken"]=10]="InvalidCommentToken"
ParseErrorCode[ParseErrorCode["UnexpectedEndOfComment"]=11]="UnexpectedEndOfComment"
ParseErrorCode[ParseErrorCode["UnexpectedEndOfString"]=12]="UnexpectedEndOfString"
ParseErrorCode[ParseErrorCode["UnexpectedEndOfNumber"]=13]="UnexpectedEndOfNumber"
ParseErrorCode[ParseErrorCode["InvalidUnicode"]=14]="InvalidUnicode"
ParseErrorCode[ParseErrorCode["InvalidEscapeCharacter"]=15]="InvalidEscapeCharacter"
ParseErrorCode[ParseErrorCode["InvalidCharacter"]=16]="InvalidCharacter"
})(ParseErrorCode||(ParseErrorCode={}));























function RoutingConfirmation(props){const dialogs=useDialogs(props.api)
const [busy,setBusy]=createSignal18(false)
const [error,setError]=createSignal18("")
let disposed=false
onCleanup15(()=>{disposed=true
})
async function apply(){if(busy())
return
setBusy(true)
try{await props.model.apply(props.preview)
if(!disposed)
dialogs.close()
} catch(error_){if(!disposed)
setError(String(error_))
} finally{if(!disposed)
setBusy(false)
}}
return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return `Routing preview \xB7 ${props.preview.server}`
},lift:true,adaptive:true,get description(){return `Source: ${props.preview.path}
Scope: server configuration file; may be shared with other projects.
Selected location: ${props.preview.target.directory}
${props.preview.server}: codemode \u2192 ${String(props.preview.mode === "code")}
Only this field changes. Connection and permission rules stay unchanged. OpenCode watches the file; in-flight work is not cancelled.
${error()}`
},get options(){return [{title:busy()?"Saving\u2026":"Apply routing change",value:"apply",description:"Save to the selected server configuration"
},{title:"Cancel",value:"cancel",description:"Return without saving"
}]
},onSelect:(option)=>{if(option.value==="cancel")
dialogs.back()
else
apply()
}})
}
function CodeModeRoutingDialog(props){const dialogs=useDialogs(props.api)
const [error,setError]=createSignal18("")
const [busy,setBusy]=createSignal18(false)
const state=()=>props.model.routing(props.server)
let disposed=false
onCleanup15(()=>{disposed=true
})
async function prepare(mode){if(busy())
return
setBusy(true)
try{const preview=await props.model.preview(props.server,mode)
if(!disposed)
dialogs.open(()=>_$createComponent(RoutingConfirmation,_$mergeProps(props,{preview
})),"large")
} catch(error_){if(!disposed)
setError(String(error_))
} finally{if(!disposed)
setBusy(false)
}}
return _$createComponent(SelectionMenu,{get api(){return props.api
},get title(){return `MCP routing \xB7 ${props.server}`
},lift:true,adaptive:true,get description(){return `Configured: ${state().mode === "code" ? "Code Mode" : state().mode === "direct" ? "Direct" : "Unknown"}${state().explicit ? "" : " (default/unknown)"}
Tool availability is not exposed.
${state().reason ?? ""}
${error()}`
},get options(){return state().source?[{title:"Code Mode",value:"code",description:"Preview codemode: true"
},{title:"Direct",value:"direct",description:"Preview codemode: false"
}]:[{title:"Back",value:"back",description:"Return without changing routing"
}]
},onSelect:(option)=>{if(option.value==="back")
dialogs.back()
else
prepare(option.value==="code"?"code":"direct")
}})
}

var TuiCodeModeContext=createContext3()
var useCodeModeTui=()=>useContext3(TuiCodeModeContext);

function createMcpSectionModel(props,query){const target=createMemo13(()=>props.controller.target())
const favorites=createMemo13(()=>props.preferences.favoriteMcpServers?.()??new Set)
const groups=createMemo13(()=>props.preferences.mcpServerGroups?.()??{})
const grouped=createMemo13(()=>Object.keys(groups()).length>0)
const list=createMemo13(()=>buildMcpGroupedView(props.controller.list(target()),favorites(),groups()))
const groupItems=(bucket)=>list().filter((item)=>item.bucket===bucket)
const filtered=createMemo13(()=>list().filter((item)=>matchesFilter(query(),`${item.name} ${item.assignedGroup ?? ""}`)))
const visibility=createListVisibility({items:filtered,limit:()=>props.preferences.sectionItemLimit?.("mcp")??0,resetKey:()=>JSON.stringify([target().key,query()])
})
const active=createMemo13(()=>list().filter((item)=>item.status==="connected").length)
const state=createMemo13(()=>props.controller.state(target()))
const bulk=createMemo13(()=>props.controller.bulkState?.(target())??{action:"connect",status:"idle",completed:0,total:0,failed:[]
})
const bulkRunning=createMemo13(()=>bulk().status==="running")
const mutationRunning=createMemo13(()=>props.controller.mutating?.(target()))
const canChange=(action)=>!action||props.controller.canChange?.(action,target())!==false
const connectable=createMemo13(()=>canChange("connect")?list().filter((item)=>mcpToggleAction2(item.status)==="connect").length:0)
const disconnectable=createMemo13(()=>canChange("disconnect")?list().filter((item)=>mcpToggleAction2(item.status)==="disconnect").length:0)
const errors=createMemo13(()=>list().filter((item)=>item.status==="failed"||item.status==="needs_auth"||item.status==="needs_client_registration").length)
const presetName=createMemo13(()=>{const presets=props.preferences.mcpPresets?.()??{}
const selected=props.controller.selectedPreset?.(target())
return selected&&Object.hasOwn(presets,selected)?selected:matchingMcpPreset(list(),presets)
})
return{target,canChange,canChangeGroup:(bucket)=>canChange(mcpGroupToggleAction(groupItems(bucket))),favorites,groups,grouped,list,groupNames(bucket){return groupItems(bucket).map((item)=>item.name)
},groupStatus(bucket){const items=groupItems(bucket)
const operation=bulk()
const busy=operation.status==="running"&&"group" in operation&&operation.group===bucket||items.some((item)=>["loading","refreshing"].includes(props.controller.serverState(item.name,target()).status))
return mcpGroupStatus(items,busy)
},filtered,visibility,active,state,bulk,bulkRunning,mutationRunning,connectable,disconnectable,errors,presetName
}}






function CodeModeAction(props){const item=useSidebarItem(props.api,props.interaction,{id:props.id,position:()=>props.position,disabled:()=>props.disabled===true,activate:props.activate
})
return _$createComponent(SelectionBox,{get id(){return props.id
},ref(r$){var _ref$=item.ref
typeof _ref$==="function"?_ref$(r$):item.ref=r$
},minWidth:0,get width(){return props.width
},get height(){return props.render?undefined:1
},get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>{event.stopPropagation()
item.select(event)
},onMouseUp:(event)=>{event.stopPropagation()
item.activate(event)
},get children(){return props.render?.(item.foregroundColor(),item.focused())??(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"wrapMode","none")
_$setProp(_el$,"truncate",true)
_$insert(_el$,()=>props.label)
_$effect((_$p)=>_$setProp(_el$,"fg",item.foregroundColor(),_$p))
return _el$
})()
}})
}


















var CodeModeRunView=createContext4();
function CodeModeRun(props){const Render=useContext4(CodeModeRunView)
return _$createComponent(Show12,{when:Render,get fallback(){return(()=>{var _el$=_$createElement("text")
_$insertNode(_el$,_$createTextNode(`Code Mode view unavailable`))
_$effect((_$p)=>_$setProp(_el$,"fg",props.api.theme.current.textMuted,_$p))
return _el$
})()
},children:(View)=>{const Content=View()
return _$createComponent(Content,props)
}})
}


function SectionTab(props){const item=useSidebarItem(props.api,props.interaction,{id:props.id,position:()=>props.position,disabled:()=>props.disabled===true,activate:props.onActivate
})
const focused=()=>item.focused()
return _$createComponent(Tab,{get api(){return props.api
},get selected(){return props.selected
},get focused(){return _$memo(()=>!!!props.disabled)()&&focused()
},get count(){return props.count
},ref:(node)=>item.ref(node),get id(){return props.id
},height:1,minWidth:0,paddingLeft:1,paddingRight:1,get backgroundColor(){return item.backgroundColor()
},get foregroundColor(){return item.foregroundColor()
},get onMouseOver(){return _$memo(()=>!!props.disabled)()?undefined:item.onMouseOver
},get onMouseOut(){return _$memo(()=>!!props.disabled)()?undefined:item.onMouseOut
},onMouseDown:(event)=>{if(!props.disabled)
item.select(event)
},onMouseUp:(event)=>{event.stopPropagation()
if(!props.disabled)
item.activate(event)
},get children(){return props.label
}})
}
function CodeModeActivity(props){const model=useCodeModeTui()
const selected=model.tab
const rows=()=>selected()==="active"?model.active():model.recent()
const position=(row,column=0)=>({section:props.navigationSection,row:row + (props.rowOffset??1),column
})
return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"gap",1)
_$insert(_el$,_$createComponent(Show13,{get when(){return model?.supported
},get fallback(){return(()=>{var _el$8=_$createElement("text")
_$insert(_el$8,()=>model?.reason??"Code Mode runtime is unavailable.")
_$effect((_$p)=>_$setProp(_el$8,"fg",props.api.theme.current.textMuted,_$p))
return _el$8
})()
},get children(){return [_$createComponent(Show13,{get when(){return !model.current()
},get children(){var _el$2=_$createElement("text")
_$insertNode(_el$2,_$createTextNode(`The selected server or session is unavailable. Reconnect before changing routing.`))
_$effect((_$p)=>_$setProp(_el$2,"fg",props.api.theme.current.textMuted,_$p))
return _el$2
}}),(()=>{var _el$4=_$createElement("box")
_$setProp(_el$4,"flexDirection","row")
_$setProp(_el$4,"gap",1)
_$insert(_el$4,_$createComponent(For9,{each:["active","recent"],children:(value,index)=>_$createComponent(SectionTab,{get api(){return props.api
},get interaction(){return props.interaction
},id:`mcpDeck.code-mode.${value}`,get position(){return position(0,index())
},label:value==="active"?"Active":"Recent",get count(){return value==="active"?model.active().length:model.recent().length
},get selected(){return selected()===value
},onActivate:()=>model.setTab(value)
})
}))
return _el$4
})(),_$createComponent(Show13,{get when(){return model.error()
},get children(){var _el$5=_$createElement("text")
_$insert(_el$5,()=>model.error())
_$effect((_$p)=>_$setProp(_el$5,"fg",props.api.theme.current.error,_$p))
return _el$5
}}),_$createComponent(For9,{get each(){return(model.showAll()?rows():rows().slice(0,5)).map((run)=>run.id)
},get fallback(){return(()=>{var _el$9=_$createElement("text")
_$insertNode(_el$9,_$createTextNode(`No observed execute runs.`))
_$effect((_$p)=>_$setProp(_el$9,"fg",props.api.theme.current.textMuted,_$p))
return _el$9
})()
},children:(id,index)=>_$createComponent(CodeModeRun,_$mergeProps(props,{id,get position(){return position(1 + index())
}}))
}),_$createComponent(Show13,{get when(){return rows().length>5
},get children(){return _$createComponent(CodeModeAction,_$mergeProps(props,{id:"mcpDeck.execute.more",get position(){return position(rows().length + 2)
},get label(){return _$memo(()=>!!model.showAll())()?"Show less":`Show ${rows().length - 5} more\u2026`
},get activate(){return model.toggleAll
}}))
}}),_$createComponent(CodeModeAction,_$mergeProps(props,{id:"mcpDeck.execute.refresh",get position(){return position(rows().length + 3)
},get label(){return model.busy()?"Refreshing\u2026":"Refresh activity"
},get disabled(){return model.busy()
},activate:()=>void model.refresh()
})),(()=>{var _el$6=_$createElement("text")
_$insertNode(_el$6,_$createTextNode(`Execute runs, not MCP call counts.`))
_$effect((_$p)=>_$setProp(_el$6,"fg",props.api.theme.current.textMuted,_$p))
return _el$6
})()]
}}))
return _el$
})()
}





















function McpBulkAction(props){const item=useSidebarItem(props.api,props.interaction,{id:props.id,position:()=>props.position,disabled:()=>props.disabled,activate:props.onActivate
})
return _$createComponent(SelectionBox,{ref:(node)=>item.ref(node),get id(){return props.id
},height:1,minWidth:0,paddingLeft:1,paddingRight:1,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>item.activate(event),get children(){var _el$=_$createElement("text")
_$setProp(_el$,"wrapMode","none")
_$setProp(_el$,"truncate",true)
_$setProp(_el$,"height",1)
_$insert(_el$,()=>props.label)
_$effect((_$p)=>_$setProp(_el$,"fg",item.foregroundColor(),_$p))
return _el$
}})
}
function McpBulkControls(props){const icons=useIcons()
const model=props.model
return [(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$insert(_el$,_$createComponent(McpBulkAction,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.mcp.connect-all`,get position(){return{section:props.navigationSection,row:2,column:0
}},get label(){return `${icons.icon("connected")} Connect all`
},get disabled(){return model.bulkRunning()||model.mutationRunning()||model.connectable()===0
},onActivate:()=>void props.controller.connectAll(model.target())
}),null)
_$insert(_el$,_$createComponent(McpBulkAction,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.mcp.disconnect-all`,get position(){return{section:props.navigationSection,row:2,column:1
}},get label(){return `${icons.icon("disconnected")} Disconnect all`
},get disabled(){return model.bulkRunning()||model.mutationRunning()||model.disconnectable()===0
},onActivate:()=>void props.controller.disconnectAll(model.target())
}),null)
_$effect((_$p)=>_$setProp(_el$,"paddingBottom",model.bulk().status==="error"?1:0,_$p))
return _el$
})(),_$createComponent(Show14,{get when(){return model.bulk().status==="error"
},get children(){return _$createComponent(McpBulkAction,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.mcp.retry-all`,get position(){return{section:props.navigationSection,row:3,column:0
}},get label(){return `${icons.icon("retry")} Retry ${model.bulk().failed.length} failed`
},disabled:false,onActivate:()=>void props.controller.retryBulk(model.target())
})
}})]
}







function mcpColor(api,status){const theme=api.theme.current
if(status==="connected")
return theme.success
if(status==="failed"||status==="needs_client_registration")
return theme.error
if(status==="needs_auth")
return theme.warning
return theme.textMuted
}
function mcpToggle(status,busy){if(busy||status==="pending")
return "pending"
return status==="connected"?"connected":"disconnected"
}
function McpGroupHeader(props){const icons=useIcons()
const id=()=>`${PLUGIN_ID}.mcp.group.${props.bucket}`
const item=useSidebarItem(props.api,props.interaction,{id:id(),position:()=>props.position,disabled:()=>props.disabled,activate:props.onToggle
})
return _$createComponent(SelectionBox,{ref:(node)=>item.ref(node),get id(){return id()
},height:1,get marginTop(){return props.marginTop
},flexDirection:"row",justifyContent:"space-between",gap:1,paddingRight:1,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseUp:(event)=>{event.stopPropagation()
item.activate(event)
},get children(){return [(()=>{var _el$=_$createElement("text"),_el$2=_$createTextNode(` (`),_el$3=_$createTextNode(`)`)
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$3)
_$setProp(_el$,"flexGrow",1)
_$setProp(_el$,"minWidth",0)
_$setProp(_el$,"wrapMode","none")
_$setProp(_el$,"truncate",true)
_$insert(_el$,()=>props.bucket,_el$2)
_$insert(_el$,()=>props.count,_el$3)
_$effect((_$p)=>_$setProp(_el$,"fg",item.focused()?item.foregroundColor():props.api.theme.current.textMuted,_$p))
return _el$
})(),(()=>{var _el$4=_$createElement("text"),_el$5=_$createElement("b")
_$insertNode(_el$4,_el$5)
_$setProp(_el$4,"flexShrink",0)
_$setProp(_el$4,"wrapMode","none")
_$insert(_el$5,()=>icons.icon(mcpToggle(props.status,false)))
_$effect((_$p)=>_$setProp(_el$4,"fg",item.focused()?item.foregroundColor():mcpColor(props.api,props.status),_$p))
return _el$4
})()]
}})
}











function McpRoutingControl(props){const model=useCodeModeTui()
const dialogs=useDialogs(props.api)
const state=()=>model?.routing(props.server)
return _$createComponent(Show15,{get when(){return model?.supported
},get children(){return _$createComponent(CodeModeAction,_$mergeProps(props,{width:11,get label(){return _$memo(()=>state()?.mode==="code")()?"Code Mode":state()?.mode==="direct"?"Direct":"Mode ?"
},activate:()=>dialogs.open(()=>_$createComponent(CodeModeRoutingDialog,{get api(){return props.api
},model,get server(){return props.server
}}),"large")
}))
}})
}









function RequestErrorRow(props){const icons=useIcons()
const item=useSidebarItem(props.api,props.interaction,{id:props.id,position:()=>props.position,disabled:()=>!props.state.error?.retryable||props.state.status==="loading"||props.state.status==="refreshing",activate:props.onRetry
})
return _$createComponent(Show16,{get when(){return props.state.error
},children:(error)=>_$createComponent(SelectionBox,{ref:(node)=>item.ref(node),get id(){return props.id
},flexDirection:"row",gap:1,paddingLeft:1,paddingRight:1,get backgroundColor(){return item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>{event.stopPropagation()
item.activate(event)
},get children(){return [(()=>{var _el$=_$createElement("text"),_el$2=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$setProp(_el$,"flexGrow",1)
_$setProp(_el$,"wrapMode","word")
_$insert(_el$,()=>icons.icon("error"),_el$2)
_$insert(_el$,()=>error().message,null)
_$effect((_$p)=>_$setProp(_el$,"fg",item.focused()?item.foregroundColor():props.api.theme.current.error,_$p))
return _el$
})(),_$createComponent(Show16,{get when(){return error().retryable
},get children(){var _el$3=_$createElement("text"),_el$4=_$createTextNode(` Retry`)
_$insertNode(_el$3,_el$4)
_$setProp(_el$3,"flexShrink",0)
_$insert(_el$3,()=>icons.icon("retry"),_el$4)
_$effect((_$p)=>_$setProp(_el$3,"fg",item.focused()?item.foregroundColor():props.api.theme.current.accent,_$p))
return _el$3
}})]
}})
})
}
function SectionRequestBody(props){const icons=useIcons()
const pending=()=>props.state.status==="loading"
return(()=>{var _el$5=_$createElement("box")
_$insert(_el$5,_$createComponent(RequestErrorRow,props),null)
_$insert(_el$5,_$createComponent(Show16,{get when(){return _$memo(()=>!!pending())()&&!props.hasItems
},get children(){var _el$6=_$createElement("text"),_el$7=_$createTextNode(` `)
_$insertNode(_el$6,_el$7)
_$insert(_el$6,()=>icons.icon("pending"),_el$7)
_$insert(_el$6,()=>props.loading,null)
_$effect((_$p)=>_$setProp(_el$6,"fg",props.api.theme.current.textMuted,_$p))
return _el$6
}}),null)
_$insert(_el$5,_$createComponent(Show16,{get when(){return props.hasItems
},get children(){return props.children
}}),null)
_$insert(_el$5,_$createComponent(Show16,{get when(){return _$memo(()=>!!((props.state.status==="ready"||props.state.status==="refreshing")&&!props.hasItems))()&&!props.state.error
},get children(){var _el$8=_$createElement("text"),_el$9=_$createTextNode(` `)
_$insertNode(_el$8,_el$9)
_$insert(_el$8,()=>icons.icon("info"),_el$9)
_$insert(_el$8,()=>props.empty,null)
_$effect((_$p)=>_$setProp(_el$8,"fg",props.api.theme.current.textMuted,_$p))
return _el$8
}}),null)
return _el$5
})()
}



function createSidebarBookmark(input){const{api,interaction,row,position,favorite,disabled,onToggle
}=input
const id=`${input.id}.favorite`
const [rowHovered,setRowHovered]=createSignal19(false)
const [controlHovered,setControlHovered]=createSignal19(false)
const control=useSidebarItem(api,interaction,{id,position:()=>({...position(),column:0
}),disabled,activate:()=>{onToggle()
queueMicrotask(()=>interaction?.select(id))
}},()=>api.theme.current.warning,"control")
const visible=()=>favorite()||row.focused()||control.focused()||rowHovered()||controlHovered()
return{onRowOver:()=>{row.onMouseOver()
setRowHovered(true)
},onRowOut:()=>{row.onMouseOut()
setRowHovered(false)
},render:()=>_$createComponent(BookmarkControl,{ref:(node)=>control.ref(node),id,get bookmarked(){return favorite()
},visible,get backgroundColor(){return _$memo(()=>control.backgroundColor()==="transparent")()?row.backgroundColor():control.backgroundColor()
},get foregroundColor(){return _$memo(()=>!!row.focused())()?row.foregroundColor():control.foregroundColor()
},onMouseOver:()=>{control.onMouseOver()
setControlHovered(true)
},onMouseOut:()=>{control.onMouseOut()
setControlHovered(false)
},onMouseUp:(event)=>control.activate(event)
})
}}






var Context=createContext5()
function useSidebarList(){const value=useContext5(Context)
if(!value)
throw new Error("No sidebar list")
return value
}
function SidebarRowList(props){return _$createComponent(Context.Provider,{get value(){return{api:props.api,interaction:props.interaction,grouped:props.grouped??(()=>false)
}},get children(){var _el$=_$createElement("box")
_$insert(_el$,()=>props.children)
_$effect((_$p)=>_$setProp(_el$,"gap",props.density==="comfortable"?1:0,_$p))
return _el$
}})
}
function McpRow(props){const{api,interaction,grouped
}=useSidebarList()
const icons=useIcons()
const dialogs=useDialogs(api)
const theme=()=>api.theme.current
const busy=()=>props.state.status==="loading"||props.state.status==="refreshing"
const error=()=>props.state.error
const disabled=()=>props.disabled||busy()
const id=()=>`${PLUGIN_ID}.mcp.${props.item.name}`
const row=useSidebarItem(api,interaction,{id:id(),position:()=>({...props.position,column:1
}),disabled,activate:props.onToggle
})
const bookmark=createSidebarBookmark({api,interaction,id:id(),position:()=>props.position,row,favorite:()=>props.favorite,disabled:()=>props.favoriteDisabled,onToggle:props.onToggleFavorite
})
const info=useSidebarItem(api,interaction,{id:`${id()}.info`,position:()=>({...props.position,column:3
}),activate:()=>{if(!props.item.error)
return
dialogs.open(()=>_$createComponent(McpErrorDialog,{api,get name(){return props.item.name
},get status(){return props.item.status
},get error(){return props.item.error
}}),"medium")
}},()=>theme().error,"control")
const nestedBackground=(background)=>background==="transparent"?row.backgroundColor():background
return _$createComponent(ListRow,{ref:(node)=>row.ref(node),get id(){return id()
},get backgroundColor(){return row.backgroundColor()
},get paddingLeft(){return grouped()?0:1
},paddingRight:1,contentGap:0,get paddingTop(){return error()?1:0
},get paddingBottom(){return error()?1:0
},get marginTop(){return props.separator?1:0
},get onMouseOver(){return bookmark.onRowOver
},get onMouseOut(){return bookmark.onRowOut
},onMouseDown:(event)=>row.activate(event),get leading(){return bookmark.render()
},get content(){return(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"flexGrow",1)
_$setProp(_el$,"wrapMode","none")
_$insert(_el$,()=>props.item.name)
_$effect((_$p)=>_$setProp(_el$,"fg",row.focused()||disabled()?row.foregroundColor():props.item.status==="connected"?theme().text:theme().textMuted,_$p))
return _el$
})()
},get trailing(){return(()=>{var _el$2=_$createElement("box"),_el$3=_$createElement("box"),_el$4=_$createElement("text"),_el$5=_$createElement("b")
_$insertNode(_el$2,_el$3)
_$insertNode(_el$2,_el$4)
_$setProp(_el$2,"flexDirection","row")
_$setProp(_el$2,"flexShrink",0)
_$setProp(_el$2,"gap",1)
_$insert(_el$2,_$createComponent(McpRoutingControl,{api,interaction,get id(){return `${id()}.routing`
},get position(){return{...props.position,column:2
}},get server(){return props.item.name
}}),_el$3)
_$setProp(_el$3,"width",3)
_$setProp(_el$3,"flexShrink",0)
_$insert(_el$3,(()=>{var _c$=_$memo(()=>!!props.item.error)
return()=>_c$()?_$createComponent(IconControl,{ref:(node)=>info.ref(node),get id(){return `${id()}.info`
},get icon(){return icons.icon("info")
},get backgroundColor(){return nestedBackground(info.backgroundColor())
},get foregroundColor(){return info.foregroundColor()
},get onMouseOver(){return info.onMouseOver
},get onMouseOut(){return info.onMouseOut
},onMouseUp:(event)=>info.activate(event)
}):null
})())
_$insertNode(_el$4,_el$5)
_$insert(_el$5,()=>icons.icon(mcpToggle(props.item.status,busy())))
_$effect((_$p)=>_$setProp(_el$4,"fg",row.focused()?row.foregroundColor():mcpColor(api,busy()?"pending":props.item.status),_$p))
return _el$2
})()
},get details(){return _$createComponent(RequestErrorRow,{api,interaction,get id(){return `${id()}.retry`
},get position(){return{...props.position,row:props.position.row + 1,column:0
}},get state(){return props.state
},get onRetry(){return props.onRetry
}})
}})
}








function SectionFilter(props){const icons=useIcons()
let input
let unregisterInput
const [inputFocused,setInputFocused]=createSignal20(false)
const theme=()=>props.api.theme.current
const item=useSidebarItem(props.api,props.interaction,{id:props.id??`filter.${props.placeholder}`,position:()=>props.position??{section:0,row:0,column:0
},activate:()=>{if(!input)
return
setInputFocused(true)
props.interaction?.focusFilter(input)
if(!props.interaction)
input.focus()
}})
const highlighted=()=>item.focused()||inputFocused()
const textColor=()=>highlighted()?theme().selectedListItemText:theme().text
const mutedColor=()=>highlighted()?theme().selectedListItemText:theme().textMuted
function leaveInput(event){event?.preventDefault()
event?.stopPropagation()
setInputFocused(false)
if(input&&props.interaction)
props.interaction.leaveFilter(input)
else
input?.blur()
}
onCleanup16(()=>unregisterInput?.())
return _$createComponent(SelectionBox,{ref:(node)=>item.ref(node),get id(){return props.id
},flexDirection:"row",gap:1,marginTop:1,marginBottom:1,paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo(()=>!!highlighted())()?theme().primary:item.backgroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseDown:(event)=>item.activate(event),get children(){return [(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"flexShrink",0)
_$insert(_el$,()=>icons.icon("search"))
_$effect((_$p)=>_$setProp(_el$,"fg",mutedColor(),_$p))
return _el$
})(),(()=>{var _el$2=_$createElement("input")
_$use((node)=>{input=node
unregisterInput?.()
unregisterInput=props.interaction?.registerFilter(node,props.id??`filter.${props.placeholder}`,()=>leaveInput())
},_el$2)
_$setProp(_el$2,"flexGrow",1)
_$setProp(_el$2,"backgroundColor","transparent")
_$setProp(_el$2,"focusedBackgroundColor","transparent")
_$setProp(_el$2,"on:focused",()=>setInputFocused(true))
_$setProp(_el$2,"on:blurred",()=>setInputFocused(false))
_$setProp(_el$2,"onSubmit",()=>leaveInput())
_$setProp(_el$2,"onKeyDown",(event)=>{if(event.name!=="escape")
return
leaveInput(event)
})
_$effect((_p$)=>{var{query:_v$,placeholder:_v$2}=props,_v$3=mutedColor(),_v$4=textColor(),_v$5=textColor(),_v$6=highlighted()?theme().selectedListItemText:theme().accent,_v$7=inputFocused(),_v$8=props.onInput
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"value",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$2,"placeholder",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$2,"placeholderColor",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$2,"textColor",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$2,"focusedTextColor",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp(_el$2,"cursorColor",_v$6,_p$.n))
_v$7!==_p$.s&&(_p$.s=_$setProp(_el$2,"focused",_v$7,_p$.s))
_v$8!==_p$.h&&(_p$.h=_$setProp(_el$2,"onInput",_v$8,_p$.h))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined,h:undefined
})
return _el$2
})(),_$createComponent(Show17,{get when(){return props.query
},get children(){var _el$3=_$createElement("text")
_$setProp(_el$3,"flexShrink",0)
_$setProp(_el$3,"onMouseDown",()=>props.onInput(""))
_$insert(_el$3,()=>icons.icon("close"))
_$effect((_$p)=>_$setProp(_el$3,"fg",mutedColor(),_$p))
return _el$3
}})]
}})
}
function McpSectionContent(props){const model=props.model
return _$createComponent(SectionRequestBody,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.retry.mcp`,get position(){return{section:props.navigationSection,row:1,column:0
}},get state(){return model.state()
},get hasItems(){return model.list().length>0
},empty:"No MCP servers",loading:"Loading MCP servers\u2026",onRetry:()=>void props.controller.retry(model.target()),get children(){var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(Show18,{get when(){return !model.canChange("connect")||!model.canChange("disconnect")
},get children(){var _el$2=_$createElement("text")
_$insertNode(_el$2,_$createTextNode(`Some MCP connection actions are not supported here.`))
_$setProp(_el$2,"wrapMode","word")
_$effect((_$p)=>_$setProp(_el$2,"fg",props.api.theme.current.textMuted,_$p))
return _el$2
}}),null)
_$insert(_el$,_$createComponent(McpBulkControls,{get api(){return props.api
},get interaction(){return props.interaction
},get controller(){return props.controller
},get navigationSection(){return props.navigationSection
},model
}),null)
_$insert(_el$,_$createComponent(SectionFilter,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.filter.mcp`,get position(){return{section:props.navigationSection,row:4,column:0
}},get query(){return props.query
},placeholder:"Filter MCP...",get onInput(){return props.onQuery
}}),null)
_$insert(_el$,_$createComponent(Show18,{get when(){return model.filtered().length>0
},get fallback(){return(()=>{var _el$4=_$createElement("text")
_$insertNode(_el$4,_$createTextNode(`No matching MCP servers`))
_$effect((_$p)=>_$setProp(_el$4,"fg",props.api.theme.current.textMuted,_$p))
return _el$4
})()
},get children(){return [_$createComponent(SidebarRowList,{get api(){return props.api
},get interaction(){return props.interaction
},get grouped(){return model.grouped
},get density(){return props.preferences.rowDensity?.()??"compact"
},get children(){return _$createComponent(For10,{get each(){return model.visibility.visible()
},children:(item,index)=>[_$createComponent(Show18,{get when(){return _$memo(()=>!!model.grouped())()&&(index()===0||model.visibility.visible()[index()-1]?.bucket!==item.bucket)
},get children(){return _$createComponent(McpGroupHeader,{get api(){return props.api
},get interaction(){return props.interaction
},get bucket(){return item.bucket
},get count(){return model.groupNames(item.bucket).length
},get status(){return model.groupStatus(item.bucket)
},get disabled(){return model.bulkRunning()||model.mutationRunning()||!model.canChangeGroup(item.bucket)
},get marginTop(){return index()>0?1:0
},get position(){return{section:props.navigationSection,row:9 + index()*3,column:0
}},onToggle:()=>void props.controller.toggleGroup(item.bucket,model.groupNames(item.bucket),model.target())
})
}}),_$createComponent(McpRow,{item,get position(){return{section:props.navigationSection,row:10 + index()*3,column:0
}},get state(){return props.controller.serverState(item.name,model.target())
},get disabled(){return model.bulkRunning()||!model.canChange(mcpToggleAction2(item.status))
},onToggle:()=>void props.controller.toggle(item.name).catch(()=>{}),onRetry:()=>void props.controller.retryServer(item.name,model.target())?.catch(()=>{}),get favorite(){return model.favorites().has(item.name)
},get favoriteDisabled(){return props.preferences.ready?.()===false
},get separator(){return _$memo(()=>!!(!model.grouped()&&index()>0&&model.favorites().has(model.visibility.visible()[index()-1].name)))()&&!model.favorites().has(item.name)
},onToggleFavorite:()=>props.preferences.toggleFavoriteMcpServer?.(item.name)
})]
})
}}),_$createComponent(ListVisibilityControl,{get api(){return props.api
},get interaction(){return props.interaction
},section:"mcp",get navigationSection(){return props.navigationSection
},get row(){return 10 + model.visibility.visible().length*3
},get visibility(){return model.visibility
}})]
}}),null)
return _el$
}})
}
function McpSection(props){const icons=useIcons()
const codeMode=useCodeModeTui()
const [query,setQuery]=createSignal21("")
const model=createMcpSectionModel(props,query)
const navigationSection=()=>props.navigationSection??6
const summary=createMemo14(()=>`${model.active()}/${model.list().length}${model.errors() ? ` \xB7 ${model.errors()} ${icons.icon("error")}` : ""}`)
return _$createComponent(SectionWithHeaderAction,{get api(){return props.api
},get interaction(){return props.interaction
},sectionId:`${PLUGIN_ID}.section.mcp`,get navigationSection(){return navigationSection()
},title:"MCP",section:"mcp",get summary(){return summary()
},headerAction:{id:`${PLUGIN_ID}.mcp.presets`,label:()=>`${icons.icon("presets")} ${model.presetName() ?? "Preset"}`,disabled:()=>model.bulkRunning()||model.mutationRunning()||props.preferences.ready?.()===false,onActivate:()=>openMcpPresets(props.api,props.controller,props.preferences)
},get open(){return props.preferences.expanded().mcp
},onToggle:()=>props.preferences.toggleSectionExpanded("mcp"),get children(){return [_$createComponent(McpSectionContent,{get api(){return props.api
},get interaction(){return props.interaction
},get controller(){return props.controller
},get preferences(){return props.preferences
},get navigationSection(){return navigationSection()
},get query(){return query()
},onQuery:setQuery,model
}),_$createComponent(Show19,{get when(){return _$memo(()=>!!(codeMode&&props.preferences.sections().code_mode))()&&props.preferences.codeModePlacement()==="mcp"
},get children(){var _el$=_$createElement("box")
_$setProp(_el$,"marginTop",1)
_$insert(_el$,_$createComponent(CodeModeAction,_$mergeProps(props,{id:"mcpDeck.code-mode.inline",get position(){return{section:navigationSection(),row:model.list().length*3 + 9,column:0
}},get label(){return `${icons.icon(props.preferences.expanded().code_mode ? "expanded" : "collapsed")} Code Mode activity`
},activate:()=>props.preferences.toggleSectionExpanded("code_mode")
})),null)
_$insert(_el$,_$createComponent(Show19,{get when(){return props.preferences.expanded().code_mode
},get children(){return _$createComponent(CodeModeActivity,_$mergeProps(props,{get navigationSection(){return navigationSection()
},get rowOffset(){return model.list().length*3 + 10
}}))
}}),null)
return _el$
}})]
}})
}










var CHATGPT_METHODS=new Set(["chatgpt-browser","chatgpt-headless","chatgpt-token-sharing"]);









































































































var ToolbarContext=createContext6()
var useToolbar=()=>useContext6(ToolbarContext);

function SidebarPinControl(props){const toolbar=useToolbar()
const{api,interaction
}=useSidebarList()
const icons=useIcons()
const item=useSidebarItem(api,interaction,{id:`${props.id}.pin`,position:()=>({...props.position,column:2
}),activate:()=>toolbar?.configure(props.pin)
},()=>toolbar?.pinned(props.pin)?api.theme.current.accent:api.theme.current.textMuted,"control")
return _$createComponent(IconControl,{get id(){return `${props.id}.pin`
},ref(r$){var _ref$=item.ref
typeof _ref$==="function"?_ref$(r$):item.ref=r$
},get icon(){return terminalIcon("pin",icons.style())
},get backgroundColor(){return item.backgroundColor()
},get foregroundColor(){return item.foregroundColor()
},get onMouseOver(){return item.onMouseOver
},get onMouseOut(){return item.onMouseOut
},onMouseUp:(event)=>item.activate(event)
})
}











var ACTIONS=[{key:"h",label:"Toggle sidebar",icon:"sections",group:"navigate",command:"session.sidebar.toggle",section:undefined
},{key:"t",label:"Todo",icon:"todo",group:"navigate",command:`${PLUGIN_ID}.focus.todo`,section:"todo"},{key:"a",label:"Subagents",icon:"subagents",group:"navigate",command:`${PLUGIN_ID}.focus.subagents`,section:"subagents"
},{key:"s",label:"Skills",icon:"skills",group:"navigate",command:`${PLUGIN_ID}.focus.skills`,section:"skills"
},{key:"q",label:"Quick actions",icon:"actions",group:"navigate",command:`${PLUGIN_ID}.focus.quick_actions`,section:"quick_actions"
},{key:"l",label:"LSP",icon:"lsp",group:"navigate",command:`${PLUGIN_ID}.focus.lsp`,section:"lsp"},{key:"m",label:"MCP",icon:"mcp",group:"navigate",command:`${PLUGIN_ID}.focus.mcp`,section:"mcp"},{key:"c",label:"Check update",icon:"search",group:"updates",command:`${PLUGIN_ID}.check-update`,section:undefined
},{key:"u",label:"Update MCP Deck",icon:"update",group:"updates",command:`${PLUGIN_ID}.update-mcpDeck`,section:undefined
}]
function sidebarShortcutActions(api){return ACTIONS.filter(({section})=>!section||supportsSidebarSection(api,section))
}
var ENTRY_COMMAND=`${PLUGIN_ID}.sidebar-shortcuts.enter`
var CANCEL_COMMAND=`${PLUGIN_ID}.sidebar-shortcuts.cancel`
var MODE=`${PLUGIN_ID}.sidebar-shortcuts`
var DEFAULT_TIMEOUT_MS=5000
function createSidebarShortcutMode(api,options={}){const actions=sidebarShortcutActions(api)
const [active,setActive]=createSignal32(false)
const timeoutMs=options.timeoutMs??DEFAULT_TIMEOUT_MS
let shortcutKey=""
let unregisterBinding
let unregisterMode
let leaveMode
let timeout
let disposed=false
function cancel(){if(timeout)
clearTimeout(timeout)
timeout=undefined
unregisterMode?.()
unregisterMode=undefined
leaveMode?.()
leaveMode=undefined
setActive(false)
}
function run(command){cancel()
if(api.route.current.name!=="session"||api.ui?.dialog?.open)
return
return api.keymap.dispatchCommand(command)
}
function enter(){if(disposed||api.route.current.name!=="session"||api.ui?.dialog?.open)
return false
cancel()
unregisterMode=api.keymap.registerLayer({mode:MODE,priority:2000,commands:[{name:ENTRY_COMMAND,run:enter},{name:CANCEL_COMMAND,run:cancel},...actions.map(({key,command})=>({name:`${MODE}.${key}`,run:()=>run(command)
}))],bindings:[{key:"escape",cmd:CANCEL_COMMAND},{key:shortcutKey,cmd:ENTRY_COMMAND},...actions.map(({key})=>({key,cmd:`${MODE}.${key}`}))]
})
leaveMode=api.mode.push(MODE)
timeout=setTimeout(cancel,timeoutMs)
setActive(true)
return true
}
const unregisterCommands=api.keymap.registerLayer({mode:"base",commands:[{name:TOGGLE_COMMAND,title:"Toggle sidebar",category:"MCP Deck",namespace:"palette",enabled:()=>api.route.current.name==="session"&&!api.ui?.dialog?.open,run:()=>api.keymap.dispatchCommand("session.sidebar.toggle")
},{name:ENTRY_COMMAND,enabled:()=>api.route.current.name==="session"&&!api.ui?.dialog?.open,run:enter
}]
})
return{active,actions,bind(key){cancel()
unregisterBinding?.()
shortcutKey=key
unregisterBinding=api.keymap.registerLayer({mode:"base",bindings:[{key,cmd:ENTRY_COMMAND}]
})
},enter,cancel,dispose(){disposed=true
cancel()
unregisterBinding?.()
unregisterBinding=undefined
unregisterCommands()
}}}

var SidebarShortcutHint=lazy5(()=>{const path=import.meta.url.includes("/dist/tui.js")?"./sidebar-shortcuts.js":"../../../sidebar-shortcuts"
return import(path)
});


























function SidebarToggleBinding(props){const shortcuts=createSidebarShortcutMode(props.api)
createEffect14(()=>{const key=props.preferences.toggleKey()
untrack9(()=>shortcuts.bind(key))
})
createEffect14(()=>{if(shortcuts.active()&&(props.api.route.current.name!=="session"||props.api.ui.dialog.open||props.api.mode.current()==="modal"))
untrack9(shortcuts.cancel)
})
onCleanup20(shortcuts.dispose)
return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"position","absolute")
_$setProp(_el$,"top",0)
_$setProp(_el$,"left",0)
_$setProp(_el$,"width","100%")
_$setProp(_el$,"height","100%")
_$insert(_el$,_$createComponent(Show35,{get when(){return shortcuts.active()
},get children(){return _$createComponent(Suspense5,{get children(){return _$createComponent(SidebarShortcutHint,{get api(){return props.api
},get actions(){return shortcuts.actions
}})
}})
}}))
_$effect((_$p)=>_$setProp(_el$,"visible",shortcuts.active(),_$p))
return _el$
})()
}
function SidebarFocusBinding(props){const unregisterCommands=props.api.keymap.registerLayer({commands:props.interaction.baseCommands()
})
onCleanup20(unregisterCommands)
createEffect14(()=>{const unregister=props.api.keymap.registerLayer({bindings:[{key:props.preferences.focusKey(),cmd:FOCUS_COMMAND
}]
})
onCleanup20(unregister)
})
return _$createElement("box")
}




















function createSkillModel(options){const{source,lifecycle}=options
const [skills,setSkills]=createSignal33({})
const refreshing=new Map
const targets=new Map
const requests=createRequestState(lifecycle.signal)
const promptRequests=createRequestState(lifecycle.signal)
let activeTarget
let leases=new Set
function target(){return options.target()
}
function list(current=target()){return options.cache==="source"?source.list(current):skills()[current.key]??[]
}
function error(current=target()){return requests.state(current.key).error?.message
}
async function refresh(current=target(),force=false){const pending=refreshing.get(current.key)
if(pending&&!force)
return pending
targets.set(current.key,current)
const requestState=requests.start(current.key,"refresh skills",current.key in skills(),force)
if(!requestState)
return pending
const request=source.refresh(current,force,requestState.signal).then((data)=>{const items=[...data].sort((a,b)=>a.name.localeCompare(b.name))
if(options.cache==="model"&&requestState.isCurrent())
setSkills((value)=>({...value,[current.key]:items}))
requestState.succeed()
return items
}).catch((error_)=>{requestState.fail(error_)
throw error_
}).finally(()=>{requestState.finish()
if(refreshing.get(current.key)===request)
refreshing.delete(current.key)
})
refreshing.set(current.key,request)
return request
}
const unsubscribe=options.onReconnect(()=>{for(const current of targets.values()){retryBackgroundRefresh(()=>refresh(current),{signal:lifecycle.signal}).catch(()=>{})
}})
lifecycle.onDispose(unsubscribe)
return{list,error,refresh,target,state(current=target()){return requests.state(current.key)
},retry(current=target()){return refresh(current,true)
},activate(current=target()){targets.set(current.key,current)
if(activeTarget!==current.key){requests.abortAll()
promptRequests.abortAll()
refreshing.clear()
activeTarget=current.key
leases=new Set
targets.clear()
targets.set(current.key,current)
}
const lease=Symbol(current.key)
leases.add(lease)
return()=>{if(activeTarget!==current.key||!leases.delete(lease)||leases.size>0)
return
activeTarget=undefined
targets.delete(current.key)
requests.abortAll()
promptRequests.abortAll()
refreshing.clear()
}},async use(current,name,selected){if(activeTarget&&activeTarget!==current.key||target().key!==current.key)
throw new DOMException("Sidebar context changed","AbortError")
const request=promptRequests.start(current.key,"insert skill",false,true)
if(!request)
return false
try{const result=selected?await source.use(current,selected,request.signal):await options.useNamed?.(current,name,request.signal)
if(!request.isCurrent())
return false
request.succeed()
return result??false
} catch(error_){request.fail(error_)
throw error_
} finally{request.finish()
}}}}
function createSkillController(api,source){const useNamed=async (target,name,signal)=>{const result=await api.client.tui.appendPrompt({...target.routing,text:`/${name} `},{throwOnError:true,signal})
return result.data??false
}
return createSkillModel({lifecycle:api.lifecycle,target:()=>currentLocation(api),cache:source?"source":"model",source:source??{list:()=>[],async refresh(target,_force,signal){const result=await api.client.app.skills(target.routing,{throwOnError:true,signal})
return result.data??[]
},use:(target,skill,signal)=>useNamed(target,skill.name,signal)
},onReconnect:(listener)=>api.event.on("server.connected",listener),useNamed
})
}
var BUCKET_RANK2={Favorites:0,Ungrouped:2}
function buildSkillGroupedView(items,favorites,groups,recent){return items.map((item)=>({...item,assignedGroup:groups[item.location],bucket:favorites.has(item.location)?"Favorites":groups[item.location]??"Ungrouped"
})).sort((left,right)=>{const rank=(BUCKET_RANK2[left.bucket]??1)-(BUCKET_RANK2[right.bucket]??1)
return rank||left.bucket.localeCompare(right.bucket)||(left.bucket==="Favorites"?0:(recent.get(left.location)??Infinity)-(recent.get(right.location)??Infinity))||left.name.localeCompare(right.name)
})
}














function SkillConfirmation(props){const icons=useIcons()
const theme=()=>props.api.theme.current
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` Confirmation`),_el$4=_$createElement("box"),_el$5=_$createElement("text"),_el$6=_$createElement("text"),_el$8=_$createElement("text"),_el$9=_$createTextNode(`(`),_el$0=_$createTextNode(`)`),_el$1=_$createElement("box")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$4)
_$insertNode(_el$,_el$1)
_$setProp(_el$,"border",["top"])
_$insertNode(_el$2,_el$3)
_$insert(_el$2,()=>icons.icon("done"),_el$3)
_$insertNode(_el$4,_el$5)
_$insertNode(_el$4,_el$6)
_$insertNode(_el$4,_el$8)
_$setProp(_el$4,"flexDirection","row")
_$setProp(_el$4,"gap",1)
_$insert(_el$5,()=>icons.icon(props.skip?"checked":"unchecked"))
_$insertNode(_el$6,_$createTextNode(`Don't show again for this skill`))
_$insertNode(_el$8,_el$9)
_$insertNode(_el$8,_el$0)
_$insert(_el$8,()=>icons.key("space"),_el$0)
_$setProp(_el$1,"flexDirection","row")
_$setProp(_el$1,"justifyContent","flex-end")
_$insert(_el$1,_$createComponent(SelectionBox,{paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo(()=>props.active==="cancel")()?theme().primary:undefined
},onMouseOver:()=>props.onActive("cancel"),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onCancel()
},get children(){var _el$10=_$createElement("text"),_el$11=_$createTextNode(` Cancel`)
_$insertNode(_el$10,_el$11)
_$insert(_el$10,()=>icons.icon("close"),_el$11)
_$effect((_$p)=>_$setProp(_el$10,"fg",props.active==="cancel"?theme().selectedListItemText:theme().textMuted,_$p))
return _el$10
}}),null)
_$insert(_el$1,_$createComponent(SelectionBox,{paddingLeft:1,paddingRight:1,get backgroundColor(){return _$memo(()=>props.active==="accept")()?theme().primary:undefined
},onMouseOver:()=>props.onActive("accept"),onMouseDown:(event)=>event.stopPropagation(),onMouseUp:(event)=>{event.stopPropagation()
props.onAccept()
},get children(){var _el$12=_$createElement("text"),_el$13=_$createTextNode(` Accept`)
_$insertNode(_el$12,_el$13)
_$insert(_el$12,()=>icons.icon("done"),_el$13)
_$effect((_$p)=>_$setProp(_el$12,"fg",props.active==="accept"?theme().selectedListItemText:theme().textMuted,_$p))
return _el$12
}}),null)
_$effect((_p$)=>{var _v$=theme().borderSubtle,_v$2=theme().accent,_v$3=TextAttributes10.BOLD,_v$4=props.onToggleSkip,_v$5=props.skip?theme().accent:theme().textMuted,_v$6=theme().text,_v$7=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"borderColor",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$2,"attributes",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$4,"onMouseDown",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$5,"fg",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp(_el$6,"fg",_v$6,_p$.n))
_v$7!==_p$.s&&(_p$.s=_$setProp(_el$8,"fg",_v$7,_p$.s))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined
})
return _el$
})()
}










function SkillDetails(props){const icons=useIcons()
const dimensions=useTerminalDimensions8()
const theme=()=>props.api.theme.current
return(()=>{var _el$=_$createElement("scrollbox"),_el$2=_$createElement("box"),_el$3=_$createElement("box"),_el$4=_$createElement("text"),_el$5=_$createTextNode(` Description`),_el$6=_$createElement("text"),_el$7=_$createElement("box"),_el$8=_$createElement("text"),_el$9=_$createTextNode(` Source`),_el$0=_$createElement("text")
_$insertNode(_el$,_el$2)
var _ref$=props.ref
typeof _ref$==="function"?_$use(_ref$,_el$):props.ref=_el$
_$setProp(_el$,"contentOptions",{minHeight:0
})
_$setProp(_el$,"scrollX",false)
_$insertNode(_el$2,_el$3)
_$insertNode(_el$2,_el$7)
_$insertNode(_el$3,_el$4)
_$insertNode(_el$3,_el$6)
_$setProp(_el$3,"border",["bottom"])
_$insertNode(_el$4,_el$5)
_$insert(_el$4,()=>icons.icon("info"),_el$5)
_$setProp(_el$6,"wrapMode","word")
_$insert(_el$6,()=>props.skill.description?.trim()||"No description available.")
_$insertNode(_el$7,_el$8)
_$insertNode(_el$7,_el$0)
_$insertNode(_el$8,_el$9)
_$insert(_el$8,()=>icons.icon("scope"),_el$9)
_$setProp(_el$0,"wrapMode","word")
_$insert(_el$0,()=>props.skill.location||"Unknown")
_$effect((_p$)=>{var _v$=Math.max(3,Math.floor(dimensions().height*0.75)-12),_v$2=theme().borderSubtle,_v$3=theme().accent,_v$4=TextAttributes11.BOLD,_v$5=theme().textMuted,_v$6=theme().accent,_v$7=TextAttributes11.BOLD,_v$8=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"maxHeight",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$3,"borderColor",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$4,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$4,"attributes",_v$4,_p$.o))
_v$5!==_p$.i&&(_p$.i=_$setProp(_el$6,"fg",_v$5,_p$.i))
_v$6!==_p$.n&&(_p$.n=_$setProp(_el$8,"fg",_v$6,_p$.n))
_v$7!==_p$.s&&(_p$.s=_$setProp(_el$8,"attributes",_v$7,_p$.s))
_v$8!==_p$.h&&(_p$.h=_$setProp(_el$0,"fg",_v$8,_p$.h))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined,i:undefined,n:undefined,s:undefined,h:undefined
})
return _el$
})()
}










function SkillDialogHeader(props){const icons=useIcons()
const theme=()=>props.api.theme.current
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` `),_el$4=_$createElement("box"),_el$5=_$createElement("text")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$4)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"justifyContent","space-between")
_$setProp(_el$,"alignItems","center")
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"truncate",true)
_$setProp(_el$2,"wrapMode","none")
_$setProp(_el$2,"flexGrow",1)
_$insert(_el$2,()=>icons.icon("skills"),_el$3)
_$insert(_el$2,()=>props.name,null)
_$insertNode(_el$4,_el$5)
_$setProp(_el$4,"flexDirection","row")
_$setProp(_el$4,"gap",1)
_$setProp(_el$4,"alignItems","center")
_$insert(_el$4,_$createComponent(Show36,{get when(){return props.onConfigure
},get children(){return _$createComponent(IconControl,{get icon(){return terminalIcon("pin",icons.style())
},get foregroundColor(){return _$memo(()=>props.active==="configure")()?theme().selectedListItemText:theme().textMuted
},get backgroundColor(){return _$memo(()=>props.active==="configure")()?theme().primary:undefined
},onMouseOver:()=>props.onActive("configure"),onMouseUp:()=>props.onConfigure?.()
})
}}),_el$5)
_$insert(_el$4,_$createComponent(BookmarkControl,{get bookmarked(){return props.favorite
},get backgroundColor(){return _$memo(()=>props.active==="favorite")()?theme().primary:undefined
},get foregroundColor(){return _$memo(()=>!!props.favoriteDisabled)()?theme().textMuted:_$memo(()=>props.active==="favorite")()?theme().selectedListItemText:theme().warning
},onMouseOver:()=>{if(!props.favoriteDisabled)
props.onActive("favorite")
},onMouseUp:()=>{if(!props.favoriteDisabled)
props.onFavorite()
}}),_el$5)
_$setProp(_el$5,"onMouseDown",(event)=>event.stopPropagation())
_$setProp(_el$5,"onMouseUp",(event)=>{event.stopPropagation()
props.onCancel()
})
_$insert(_el$5,()=>icons.key("esc"))
_$effect((_p$)=>{var _v$=TextAttributes12.BOLD,_v$2=theme().text,_v$3=theme().textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"attributes",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$2,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$5,"fg",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})()
}
function SkillDialog(props){const dialogs=useDialogs(props.api)
const [skipConfirmation,setSkipConfirmation]=useDialogState("skill-skip",false)
const [active,setActive]=useDialogState("skill-action","accept")
let body
function accept(){const isSkip=skipConfirmation()
dialogs.close()
props.onAccept(isSkip)
}
function cancel(){dialogs.back()
}
function move(offset){const actions=props.favoriteDisabled?["accept","cancel"]:["accept","cancel","favorite"]
if(props.onConfigure)
actions.push("configure")
const index=actions.indexOf(active())
setActive(actions[(index + offset + actions.length)%actions.length])
}
function submit(){if(active()==="accept")
accept()
else if(active()==="cancel")
cancel()
else if(active()==="configure")
props.onConfigure?.(dialogs)
else if(!props.favoriteDisabled)
props.onToggleFavorite()
}
function confirmationAction(){const action=active()
return action==="favorite"||action==="configure"?undefined:action
}
const unregister=props.api.keymap.registerLayer({mode:"modal",priority:1000,commands:[{name:`${PLUGIN_ID}.skill-dialog.scroll-up`,run:()=>body?.scrollBy(-1)
},{name:`${PLUGIN_ID}.skill-dialog.scroll-down`,run:()=>body?.scrollBy(1)
},{name:`${PLUGIN_ID}.skill-dialog.previous`,run:()=>move(-1)
},{name:`${PLUGIN_ID}.skill-dialog.next`,run:()=>move(1)
},{name:`${PLUGIN_ID}.skill-dialog.toggle-skip`,run(){setSkipConfirmation((value)=>!value)
}},{name:`${PLUGIN_ID}.skill-dialog.submit`,run:submit
}],bindings:[{key:"up",cmd:`${PLUGIN_ID}.skill-dialog.scroll-up`
},{key:"down",cmd:`${PLUGIN_ID}.skill-dialog.scroll-down`
},{key:"left",cmd:`${PLUGIN_ID}.skill-dialog.previous`
},{key:"right",cmd:`${PLUGIN_ID}.skill-dialog.next`
},{key:"tab",cmd:`${PLUGIN_ID}.skill-dialog.next`
},{key:"space",cmd:`${PLUGIN_ID}.skill-dialog.toggle-skip`
},{key:"return",cmd:`${PLUGIN_ID}.skill-dialog.submit`
}]
})
onCleanup21(unregister)
return _$createComponent(DialogSurface,{get api(){return props.api
},get children(){return [_$createComponent(SkillDialogHeader,{get api(){return props.api
},get name(){return props.skill.name
},get favorite(){return props.favorite
},get favoriteDisabled(){return props.favoriteDisabled
},get active(){return active()
},onActive:setActive,get onFavorite(){return props.onToggleFavorite
},get onConfigure(){return props.onConfigure?()=>props.onConfigure?.(dialogs):undefined
},onCancel:cancel
}),_$createComponent(SkillDetails,{get api(){return props.api
},get skill(){return props.skill
},ref:(node)=>body=node
}),_$createComponent(SkillConfirmation,{get api(){return props.api
},get skip(){return skipConfirmation()
},get active(){return confirmationAction()
},onToggleSkip:()=>setSkipConfirmation((value)=>!value),onActive:setActive,onAccept:accept,onCancel:cancel
})]
}})
}
function skillUnavailable(controller,skill){const list=controller.list()
if(list.every((item)=>!(item.name===skill.name&&item.location===skill.location)))
return "Skill is unavailable in this workspace"
if(skill.id){if(list.every((item)=>item.id!==skill.id||item.location!==skill.location))
return "Skill source changed"
} else if(list.filter((item)=>item.name===skill.name).length!==1)
return "Multiple sources share this skill name"
return
}
function createSkillActivation(input){const skill={...input.skill}
const target=input.controller.target()
function check(){if(!input.current()||target.key!==input.controller.target().key)
throw new DOMException("Skill target changed; choose it again","AbortError")
const reason=skillUnavailable(input.controller,skill)
if(reason)
throw new Error(reason)
}
return{skill,check,shouldConfirm:()=>input.access.shouldConfirmSkill(skill),async run(skip=false){check()
if(skip)
input.access.skipSkillConfirmation(skill)
input.beforeInsert?.()
const inserted=await input.controller.use(target,skill.name,skill)
if(inserted)
await input.access.recordSkillUse?.(skill)
return inserted
}}}
function activateSkill(input){input={...input,skill:{...input.skill
}}
const route=JSON.stringify(input.api.route.current)
const activation=createSkillActivation({...input,current:()=>route===JSON.stringify(input.api.route.current)
})
const report=(error)=>{if(!isAbortError(error))
input.api.ui.toast({variant:"error",title:"Skills",message:String(error),duration:5000
})
}
async function insert(skip=false){try{await activation.run(skip)
} catch(error){report(error)
}}
try{activation.check()
} catch(error){report(error)
return
}
if(!activation.shouldConfirm()){insert()
return
}
input.dialogs.open(()=>_$createComponent(SkillDialog,{get api(){return input.api
},get skill(){return input.skill
},get favorite(){return input.access.isFavoriteSkill?.(input.skill)??false
},get favoriteDisabled(){return input.access.ready?.()===false
},onToggleFavorite:()=>input.access.toggleFavoriteSkill?.(input.skill),get onConfigure(){return input.onConfigure
},onAccept:(skip)=>{insert(skip)
}}))
}
var PRIVATE_KEYS=new Set([LEGACY_VERSION_FIELDS.last,LEGACY_VERSION_FIELDS.previous,"favoriteSkills","favoriteMcpServers","favoriteQuickActions","skillGroups","recentSkills","recentQuickActions","skippedSkillConfirmations","onboardingCompleted","codexAccountBindings","pendingResetAttempt","lastMcpDeckVersion","previousMcpDeckVersion","worktrees","user"]);

















function createSkillSectionModel(props,query){const target=createMemo21(()=>props.controller.target())
const recent=createMemo21(()=>new Map((props.preferences.recentSkills?.()??[]).map((location,index)=>[location,index])))
const groups=createMemo21(()=>props.preferences.skillGroups?.()??{})
const grouped=createMemo21(()=>Object.keys(groups()).length>0)
const list=createMemo21(()=>buildSkillGroupedView(props.controller.list(target()),props.preferences.favoriteSkills?.()??new Set,groups(),recent()))
const filtered=createMemo21(()=>list().filter((item)=>matchesFilter(query(),item.name,item.description,item.assignedGroup)))
const visibility=createListVisibility({items:filtered,limit:()=>props.preferences.sectionItemLimit?.("skills")??0,resetKey:()=>JSON.stringify([target().key,query()])
})
const state=createMemo21(()=>props.controller.state(target()))
createEffect17(()=>{const current=target()
const deactivate=untrack11(()=>props.controller.activate?.(current)??(()=>{}))
onCleanup24(deactivate)
untrack11(()=>void props.controller.refresh(current).catch(()=>{}))
})
async function useSkill(item){try{const isInserted=await props.controller.use(target(),item.name)
if(isInserted)
await props.preferences.recordSkillUse?.(item)
} catch(error){if(isAbortError(error))
return
props.api.ui.toast({variant:"error",title:"Skills",message:error instanceof Error?error.message:`Failed to insert /${item.name}`,duration:5000
})
}}
function skillGroup(item){if(grouped())
return item.bucket
if(props.preferences.isFavoriteSkill?.(item))
return "favorite"
return recent().has(item.location)?"recent":"other"
}
return{target,recent,grouped,list,filtered,visibility,state,useSkill,skillGroup}}







function SkillRow(props){const{api,interaction,grouped
}=useSidebarList()
const icons=useIcons()
const toolbar=useToolbar()
const id=()=>`${PLUGIN_ID}.skill.${props.item.location || props.item.name}`
const row=useSidebarItem(api,interaction,{id:id(),position:()=>({...props.position,column:1
}),activate:props.onUse
})
const bookmark=createSidebarBookmark({api,interaction,id:id(),position:()=>props.position,row,favorite:()=>props.favorite,disabled:()=>props.favoriteDisabled,onToggle:props.onToggleFavorite
})
return _$createComponent(ListRow,{ref:(node)=>row.ref(node),get id(){return id()
},get paddingLeft(){return grouped()?0:1
},paddingRight:1,contentGap:0,get marginTop(){return props.separator?1:0
},get backgroundColor(){return row.backgroundColor()
},get onMouseOver(){return bookmark.onRowOver
},get onMouseOut(){return bookmark.onRowOut
},onMouseUp:(event)=>row.activate(event),get leading(){return bookmark.render()
},get content(){return(()=>{var _el$=_$createElement("text")
_$setProp(_el$,"flexGrow",1)
_$setProp(_el$,"wrapMode","word")
_$insert(_el$,(()=>{var _c$=_$memo(()=>!!props.recent)
return()=>_c$()?`${icons.icon("recent")} `:""
})(),null)
_$insert(_el$,()=>props.item.name,null)
_$effect((_$p)=>_$setProp(_el$,"fg",row.foregroundColor(),_$p))
return _el$
})()
},get trailing(){return _$createComponent(Show39,{when:toolbar,get children(){return _$createComponent(SidebarPinControl,{get id(){return id()
},get position(){return props.position
},get pin(){return{kind:"skill",name:props.item.name,location:props.item.location,icon:"book"
}}})
}})
}})
}
function SkillsSection(props){const dialogs=useDialogs(props.api)
const toolbar=useToolbar()
const [query,setQuery]=createSignal36("")
const model=createSkillSectionModel(props,query)
const navigationSection=()=>props.navigationSection??3
function selectSkill(item){activateSkill({api:props.api,controller:props.controller,access:props.preferences,dialogs,skill:item,onConfigure:toolbar?(navigation)=>toolbar.configure({kind:"skill",name:item.name,location:item.location,icon:"book"
},navigation):undefined
})
}
return _$createComponent(Section,{get api(){return props.api
},get interaction(){return props.interaction
},sectionId:`${PLUGIN_ID}.section.skills`,get navigationSection(){return navigationSection()
},title:"SKILLS",section:"skills",get summary(){return String(model.list().length)
},get open(){return props.preferences.expanded().skills
},onToggle:()=>props.preferences.toggleSectionExpanded("skills"),get children(){return _$createComponent(SectionRequestBody,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.retry.skills`,get position(){return{section:navigationSection(),row:1,column:0
}},get state(){return model.state()
},get hasItems(){return model.list().length>0
},empty:"No skills",loading:"Loading skills\u2026",onRetry:()=>void props.controller.retry(model.target()),get children(){var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(SectionFilter,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.filter.skills`,get position(){return{section:navigationSection(),row:2,column:0
}},get query(){return query()
},placeholder:"Filter skills...",onInput:setQuery
}),null)
_$insert(_el$,_$createComponent(Show40,{get when(){return model.filtered().length>0
},get fallback(){return(()=>{var _el$2=_$createElement("text")
_$insertNode(_el$2,_$createTextNode(`No matching skills`))
_$effect((_$p)=>_$setProp(_el$2,"fg",props.api.theme.current.textMuted,_$p))
return _el$2
})()
},get children(){return [_$createComponent(SidebarRowList,{get api(){return props.api
},get interaction(){return props.interaction
},get grouped(){return model.grouped
},get density(){return props.preferences.rowDensity?.()??"compact"
},get children(){return _$createComponent(For16,{get each(){return model.visibility.visible()
},children:(item,index)=>[_$createComponent(Show40,{get when(){return _$memo(()=>!!model.grouped())()&&(index()===0||model.visibility.visible()[index()-1]?.bucket!==item.bucket)
},get children(){var _el$4=_$createElement("text")
_$setProp(_el$4,"height",1)
_$setProp(_el$4,"wrapMode","none")
_$setProp(_el$4,"truncate",true)
_$insert(_el$4,()=>item.bucket)
_$effect((_p$)=>{var _v$=index()>0?1:0,_v$2=props.api.theme.current.textMuted
_v$!==_p$.e&&(_p$.e=_$setProp(_el$4,"marginTop",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$4,"fg",_v$2,_p$.t))
return _p$
},{e:undefined,t:undefined
})
return _el$4
}}),_$createComponent(SkillRow,{item,get position(){return{section:navigationSection(),row:10 + index()*(model.grouped()?2:1),column:0
}},onUse:()=>selectSkill(item),get recent(){return model.recent().has(item.location)
},get favorite(){return props.preferences.isFavoriteSkill?.(item)??false
},get favoriteDisabled(){return props.preferences.ready?.()===false
},get separator(){return _$memo(()=>!!(!model.grouped()&&index()>0))()&&model.skillGroup(model.visibility.visible()[index()-1])!==model.skillGroup(item)
},onToggleFavorite:()=>props.preferences.toggleFavoriteSkill?.(item)
})]
})
}}),_$createComponent(ListVisibilityControl,{get api(){return props.api
},get interaction(){return props.interaction
},section:"skills",get navigationSection(){return navigationSection()
},get row(){return 10 + model.visibility.visible().length*(model.grouped()?2:1)
},get visibility(){return model.visibility
}})]
}}),null)
return _el$
}})
}})
}












function createSubagentHistory({now=Date.now}={}){const targets=new Map
const [revision,setRevision]=createSignal37(0)
function state(key){let value=targets.get(key)
if(!value){value={known:new Set,active:new Map,recent:[]}
targets.set(key,value)
}
return value
}
function changed(){setRevision((value)=>value + 1)
}
return{observeStatus(key,sessionID,status,at=now(),nativeStart){const value=state(key)
const run=value.active.get(sessionID)
const isKnown=value.known.has(sessionID)
value.known.add(sessionID)
if(status.type==="idle"){if(!run)
return
value.active.delete(sessionID)
value.recent=[{...run,finishedAt:Math.max(at,run.startedAt),outcome:run.outcome??"finished"},...value.recent].sort((a,b)=>b.finishedAt-a.finishedAt||a.sessionID.localeCompare(b.sessionID)).slice(0,10)
} else{const exact=typeof nativeStart==="number"&&Number.isFinite(nativeStart)&&nativeStart>0&&nativeStart<=at?nativeStart:undefined
if(run){if(exact===undefined||run.nativeStartedAt!==undefined&&exact<=run.nativeStartedAt)
return
const next=exact>run.startedAt?{sessionID}:run
value.active.set(sessionID,{...next,startedAt:exact,nativeStartedAt:exact,startedBeforeObservation:false
})
changed()
return
}
value.recent=value.recent.filter((item)=>item.sessionID!==sessionID)
value.active.set(sessionID,{sessionID,startedAt:exact??at,startedBeforeObservation:exact===undefined&&!isKnown,...exact!==undefined&&{nativeStartedAt:exact}})
}
changed()
},observeError(key,sessionID,error,at=now()){if(!sessionID)
return
const value=state(key)
const run=value.active.get(sessionID)??value.recent.find((item)=>item.sessionID===sessionID)
if(!run||at<run.startedAt&&!run.startedBeforeObservation)
return
const isCancelled=error?.name==="MessageAbortedError"
const data=error&&"data" in error?error.data:undefined
const fallbackMessage=isCancelled?"Session aborted":"Session error"
const message=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"?data.message:fallbackMessage
const next={...run,startedAt:Math.min(run.startedAt,at),outcome:isCancelled?"cancelled":"error",errorMessage:message
}
if(value.active.has(sessionID))
value.active.set(sessionID,next)
else
value.recent=value.recent.map((item)=>item.sessionID===sessionID?next:item)
changed()
},remove(key,sessionID){const value=targets.get(key)
if(!value)
return
value.known.delete(sessionID)
value.active.delete(sessionID)
value.recent=value.recent.filter((item)=>item.sessionID!==sessionID)
changed()
},active(key,sessionID){revision()
return targets.get(key)?.active.get(sessionID)
},recent(key){revision()
return targets.get(key)?.recent??[]
}}}
var POLL_INTERVAL_MS=5000
function activeStatus(status){return status?.type==="busy"||status?.type==="retry"
}
function createSubagentModel(options){const source=options.source
const now=options.now??Date.now
const history=createSubagentHistory({now})
const [children,setChildren]=createSignal38({})
const [statuses,setStatuses]=createSignal38({})
const refreshing=new Map
const journals=new Set
const [unavailable,setUnavailable]=createSignal38({})
const targets=new Map
const remoteFailures=new Map
const remoteRetryAt=new Map
const requests=createRequestState(options.lifecycle.signal)
let activeTarget
let leases=new Set
let pollTimer
const snapshots=()=>options.cache==="source"?Object.fromEntries([...targets].map(([key,current])=>[key,source.list(current.parentID)])):children()
function target(parentID){return options.target(parentID)
}
function applySession(items,parentID,mutation){const next=items.filter((item)=>item.id!==(mutation.type==="upsert"?mutation.info.id:mutation.sessionID))
if(mutation.type==="upsert"&&mutation.info.parentID===parentID)
next.push(mutation.info)
return next.sort((a,b)=>a.time.created-b.time.created||a.id.localeCompare(b.id))
}
function applyStatus(current,mutation){return{...current,[mutation.sessionID]:mutation.status}}
function recordSession(mutation){const sessionID=mutation.type==="upsert"?mutation.info.id:mutation.sessionID
for(const key of targets.keys()){remoteFailures.delete(JSON.stringify([key,sessionID]))
remoteRetryAt.delete(JSON.stringify([key,sessionID]))
if(mutation.type==="remove")
history.remove(key,sessionID)
}
for(const journal of journals)
journal.sessions.push(mutation)
if(options.cache==="model")
setChildren((current)=>Object.fromEntries(Object.entries(current).map(([key,items])=>[key,applySession(items,targets.get(key).parentID,mutation)])))
}
function recordStatus(input){const mutation={...input,at:now(),startedAt:source?.startedAt?.(input.sessionID),observed:new Set
}
for(const journal of journals)
journal.statuses.push(mutation)
batch2(()=>{for(const [key,items] of Object.entries(snapshots())){if(items.every((item)=>item.id!==mutation.sessionID))
continue
history.observeStatus(key,mutation.sessionID,mutation.status,mutation.at,mutation.startedAt)
mutation.observed.add(key)
}
if(options.cache==="model")
setStatuses((current)=>Object.fromEntries(Object.entries(current).map(([key,value])=>[key,applyStatus(value,mutation)])))
})
}
function recordError(input){if(!input.sessionID)
return
const mutation={sessionID:input.sessionID,error:input.error,at:now(),observed:new Set}
for(const journal of journals)
journal.errors.push(mutation)
for(const [key,items] of Object.entries(snapshots())){if(items.every((item)=>item.id!==mutation.sessionID))
continue
history.observeError(key,mutation.sessionID,mutation.error,mutation.at)
mutation.observed.add(key)
}}
async function refreshTarget(current,force=false){const pending=refreshing.get(current.key)
if(pending&&!force)
return pending
const journal={sessions:[],statuses:[],errors:[]
}
journals.add(journal)
targets.set(current.key,current)
const requestState=requests.start(current.key,"refresh subagents",current.key in children(),force)
if(!requestState){journals.delete(journal)
return pending
}
const signal=AbortSignal.any([requestState.signal,AbortSignal.timeout(5000)])
const request=options.snapshot(current,signal).then(async (snapshot)=>{let nextChildren=snapshot.sessions
for(const mutation of journal.sessions)
nextChildren=applySession(nextChildren,current.parentID,mutation)
let nextStatuses={...snapshot.statuses}
const missing={}
const remoteStatuses=options.remoteStatus?await Promise.all(nextChildren.map(async (session)=>{const key=JSON.stringify([current.key,session.id])
return(remoteRetryAt.get(key)??0)<=now()?options.remoteStatus(session,requestState.signal):{sessionID:session.id,failed:true,cooldown:true,status:undefined}})):[]
if(!requestState.isCurrent())
return
for(const result of remoteStatuses){if(!result)
continue
const key=JSON.stringify([current.key,result.sessionID])
if(result.failed){missing[result.sessionID]=true
if(!("cooldown" in result)){const failures=(remoteFailures.get(key)??0) + 1
remoteFailures.set(key,failures)
if(failures>=3)
remoteRetryAt.set(key,now() + 30000)
}
const previous=statuses()[current.key]?.[result.sessionID]
if(previous)
nextStatuses[result.sessionID]=previous
else
delete nextStatuses[result.sessionID]
continue
}
remoteFailures.delete(key)
remoteRetryAt.delete(key)
nextStatuses[result.sessionID]=result.status??{type:"idle"}}
for(const mutation of journal.sessions)
nextChildren=applySession(nextChildren,current.parentID,mutation)
for(const mutation of journal.statuses)
nextStatuses=applyStatus(nextStatuses,mutation)
if(requestState.isCurrent()){batch2(()=>{for(const session of nextChildren){const mutations=journal.statuses.filter((mutation)=>mutation.sessionID===session.id)
if(mutations.length>0){for(const mutation of mutations){if(!mutation.observed.has(current.key))
history.observeStatus(current.key,session.id,mutation.status,mutation.at,mutation.startedAt)
}} else if(!missing[session.id]){const status=nextStatuses[session.id]??{type:"idle"}
nextStatuses[session.id]=status
history.observeStatus(current.key,session.id,status,now(),source?.startedAt?.(session.id))
}
for(const mutation of journal.errors){if(mutation.sessionID===session.id&&!mutation.observed.has(current.key))
history.observeError(current.key,session.id,mutation.error,mutation.at)
}}
if(options.cache==="model"){setChildren((value)=>({...value,[current.key]:nextChildren}))
setStatuses((value)=>({...value,[current.key]:nextStatuses}))
}
setUnavailable((value)=>({...value,[current.key]:missing}))
})
}
requestState.succeed()
}).catch((error)=>{requestState.fail(error)
throw error
}).finally(()=>{journals.delete(journal)
requestState.finish()
if(refreshing.get(current.key)===request)
refreshing.delete(current.key)
})
refreshing.set(current.key,request)
return request
}
function refresh(parentID,force=false){return refreshTarget(target(parentID),force)
}
function list(parentID){const current=target(parentID)
const currentStatuses=options.cache==="source"?Object.fromEntries(source.list(parentID).map((item)=>[item.id,source.status(item.id)])):statuses()[current.key]??{}
return(snapshots()[current.key]??[]).map((session)=>({session,status:currentStatuses[session.id]??(unavailable()[current.key]?.[session.id]?undefined:source.status(session.id))
})).filter((item)=>activeStatus(item.status)).map((item)=>({...item,run:history.active(current.key,item.session.id),unavailable:unavailable()[current.key]?.[item.session.id]
}))
}
function recent(parentID){const current=target(parentID)
const sessions=new Map((snapshots()[current.key]??[]).map((session)=>[session.id,session]))
const recorded=history.recent(current.key).flatMap((run)=>{const session=sessions.get(run.sessionID)
return session?[{session,status:{type:"idle"},run,unavailable:false}]:[]
})
const known=new Set(recorded.map((item)=>item.session.id))
const unobserved=[...sessions.values()].filter((session)=>{if(known.has(session.id)||unavailable()[current.key]?.[session.id])
return false
const status=options.cache==="source"?source.status(session.id):statuses()[current.key]?.[session.id]
return status?.type==="idle"
}).map((session)=>({session,status:{type:"idle"},run:undefined,unavailable:false}))
return [...recorded,...unobserved].sort((a,b)=>(b.run?.finishedAt??b.session.time.updated)-(a.run?.finishedAt??a.session.time.updated)).slice(0,10)
}
const unsubscribe=options.subscribe((event)=>{switch(event.type){case "upsert":{recordSession(event)
break
}
case "remove":{recordSession(event)
recordStatus({sessionID:event.sessionID,status:{type:"idle"}})
break
}
case "status":{recordStatus(event)
break
}
case "error":{recordError(event)
break
}
case "reconnect":{const current=activeTarget?targets.get(activeTarget):undefined
if(current)
retryBackgroundRefresh(()=>refreshTarget(current),{signal:options.lifecycle.signal}).catch(()=>{})
break
}}})
options.lifecycle.onDispose(()=>{unsubscribe()
if(pollTimer)
clearTimeout(pollTimer)
})
return{target,list,recent,refresh,state(parentID){return requests.state(target(parentID).key)
},retry(parentID){return refresh(parentID,true)
},activate(parentID){const current=target(parentID)
targets.set(current.key,current)
if(activeTarget!==current.key){if(pollTimer)
clearTimeout(pollTimer)
requests.abortAll()
refreshing.clear()
activeTarget=current.key
leases=new Set
const poll=()=>{if(activeTarget!==current.key||options.lifecycle.signal.aborted)
return
refreshTarget(current).catch(()=>{})
pollTimer=setTimeout(poll,POLL_INTERVAL_MS)
}
if(options.cache==="model")
pollTimer=setTimeout(poll,POLL_INTERVAL_MS)
}
const lease=Symbol(current.key)
leases.add(lease)
return()=>{if(activeTarget!==current.key||!leases.delete(lease)||leases.size>0)
return
activeTarget=undefined
if(pollTimer)
clearTimeout(pollTimer)
pollTimer=undefined
requests.abortAll()
refreshing.clear()
}},open(sessionID){options.open(sessionID)
}}}
async function fetchDevTeamStatus(session,signal){const metadata=session.metadata
const devTeam=metadata&&typeof metadata.devTeam==="object"?metadata.devTeam:undefined
const serverUrl=devTeam&&"serverUrl" in devTeam?devTeam.serverUrl:undefined
if(typeof serverUrl!=="string")
return
try{const url=new URL("/session/status",serverUrl)
if(url.protocol!=="http:"||!["127.0.0.1","localhost","[::1]"].includes(url.hostname))
return
url.searchParams.set("directory",session.directory)
const response=await fetch(url,{redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(1000)])
})
if(!response.ok)
return{sessionID:session.id,failed:true}
const statuses=await response.json()
if(!statuses||typeof statuses!=="object"||Array.isArray(statuses))
return{sessionID:session.id,failed:true}
const status=statuses[session.id]
if(status!==undefined&&(!status||typeof status!=="object"||!("type" in status)||!["idle","busy","retry"].includes(String(status.type))))
return{sessionID:session.id,failed:true}
if(status&&typeof status==="object"&&"type" in status&&status.type==="retry"&&(!("next" in status)||typeof status.next!=="number"||!Number.isFinite(status.next)||!("attempt" in status)||typeof status.attempt!=="number"||!("message" in status)||typeof status.message!=="string"))
return{sessionID:session.id,failed:true}
return{sessionID:session.id,status}} catch{if(signal.aborted)
return
return{sessionID:session.id,failed:true}}}
function createSubagentController(api,options={}){const source=options.source
return createSubagentModel({now:options.now,lifecycle:api.lifecycle,cache:source?"source":"model",source:source??{list:()=>[],status:(id)=>api.state.session.status(id)??{type:"idle"},refresh:async ()=>{}},target(parentID){const parent=api.state.session.get(parentID)
const directory=parent?.directory??api.state.path.directory
const workspace=parent?.workspaceID
return{key:JSON.stringify([parentID,directory,workspace??null]),parentID,routing:{directory,...workspace&&{workspace}}}},async snapshot(target,signal){if(source){await source.refresh(target.parentID,signal)
const sessions=source.list(target.parentID)
return{sessions,statuses:Object.fromEntries(sessions.map((session)=>[session.id,source.status(session.id)]))
}}
const [children,statuses]=await Promise.all([api.client.session.children({sessionID:target.parentID,...target.routing},{throwOnError:true,signal}),api.client.session.status(target.routing,{throwOnError:true,signal})])
return{sessions:children.data??[],statuses:statuses.data??{}}},remoteStatus:source?undefined:fetchDevTeamStatus,subscribe(listener){const unsubscribe=[api.event.on("session.created",(event)=>listener({type:"upsert",info:event.properties.info})),api.event.on("session.updated",(event)=>listener({type:"upsert",info:event.properties.info})),api.event.on("session.deleted",(event)=>listener({type:"remove",sessionID:event.properties.sessionID})),api.event.on("session.status",(event)=>listener({type:"status",...event.properties})),api.event.on("session.error",(event)=>listener({type:"error",...event.properties})),api.event.on("session.idle",(event)=>listener({type:"status",sessionID:event.properties.sessionID,status:{type:"idle"}})),api.event.on("server.connected",()=>listener({type:"reconnect"}))]
return()=>{for(const dispose of unsubscribe)
dispose()
}},open:(sessionID)=>api.route.navigate("session",{sessionID})
})
}



























function createTodoModel(options){const [sessions,setSessions]=createSignal41({})
const refreshing=new Map
const revisions=new Map
const requests=createRequestState(options.lifecycle.signal)
let activeTarget
let leases=new Set
function target(sessionID){return options.target(sessionID)
}
function set(current,todos){setSessions((value)=>({...value,[current.key]:todos}))
}
function list(sessionID){const current=target(sessionID)
return options.cache==="source"?options.source.list(sessionID):sessions()[current.key]??options.source.list(sessionID)
}
function refresh(sessionID,force=false){if(options.lifecycle.signal.aborted)
return Promise.resolve([])
const current=target(sessionID)
const pending=refreshing.get(current.key)
if(pending&&!force)
return pending
const revision=revisions.get(current.key)??0
const requestState=requests.start(current.key,"refresh todos",current.key in sessions()||Boolean(options.hasValue?.(sessionID)),force)
if(!requestState)
return pending
const request=Promise.try(()=>options.source.refresh(sessionID,requestState.signal)).then((todos)=>{if(!requestState.isCurrent())
return []
if(options.cache==="model"&&(revisions.get(current.key)??0)===revision)
set(current,todos)
requestState.succeed()
return todos
}).catch((error)=>{requestState.fail(error)
throw error
}).finally(()=>{requestState.finish()
if(refreshing.get(current.key)===request)
refreshing.delete(current.key)
})
refreshing.set(current.key,request)
return request
}
const unsubscribe=options.source.subscribe?.((sessionID,todos)=>{const current=target(sessionID)
revisions.set(current.key,(revisions.get(current.key)??0) + 1)
set(current,todos)
})
if(unsubscribe)
options.lifecycle.onDispose(unsubscribe)
return{target,list,refresh,state(sessionID){return requests.state(target(sessionID).key)
},retry(sessionID){return refresh(sessionID,true)
},activate(sessionID){const key=target(sessionID).key
if(activeTarget!==key){requests.abortAll()
refreshing.clear()
activeTarget=key
leases=new Set
}
const lease=Symbol(key)
leases.add(lease)
return()=>{if(activeTarget!==key||!leases.delete(lease)||leases.size>0)
return
activeTarget=undefined
requests.abortAll()
refreshing.clear()
}}}}
function createTodoController(api){const target=(sessionID)=>{const session=api.state.session.get(sessionID)
const directory=session?.directory??api.state.path.directory
const workspace=session?.workspaceID
return{key:JSON.stringify([sessionID,directory,workspace??null]),sessionID,routing:{directory,...workspace&&{workspace}}}}
return createTodoModel({lifecycle:api.lifecycle,target,cache:"model",source:{list:(sessionID)=>api.state.session.todo(sessionID),async refresh(sessionID,signal){const result=await api.client.session.todo({sessionID,...target(sessionID).routing},{throwOnError:true,signal})
return result.data??[]
},subscribe:(listener)=>api.event.on("todo.updated",(event)=>listener(event.properties.sessionID,event.properties.todos))
}})
}

function buildTodoView(todos,mode){const active=[...todos.filter((item)=>item.status==="in_progress"),...todos.filter((item)=>item.status==="pending")]
const completed=todos.filter((item)=>item.status==="completed")
const cancelled=todos.filter((item)=>item.status==="cancelled")
const other=todos.filter((item)=>!["in_progress","pending","completed","cancelled"].includes(item.status))
const groups=[{title:"Active",items:mode==="finished"?[]:active},{title:"Completed",items:mode==="active"?[]:completed},{title:"Cancelled",items:mode==="active"?[]:cancelled},{title:"Other",items:mode==="all"?other:[]}].filter((group)=>group.items.length)
return{groups,rows:groups.flatMap((group)=>group.items.map((item)=>({item,group:group.title}))),counts:{all:todos.length,active:active.length,finished:completed.length + cancelled.length,completed:completed.length
}}}









function NativeTodoNotice(props){const icons=useIcons()
const state=()=>props.setup?.state(props.sessionID)
const failed=()=>state()?.status==="error"
const disabled=()=>state()?.enabled===false
const message=()=>{if(state()?.configurationUnavailable)
return state()?.configurationUnavailable
if(failed())
return state()?.error
if(state()?.status==="loading"&&state()?.enabled===undefined)
return "Checking native Todo configuration\u2026"
if(disabled())
return state()?.enableUnavailable?`Native OpenCode Todo is disabled. ${state()?.enableUnavailable}`:"Native OpenCode Todo is disabled. Enable it to let the built-in todowrite tool manage tasks."
return "Native OpenCode Todo. Edit tasks through chat and todowrite."
}
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createTextNode(` `)
_$insertNode(_el$,_el$2)
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"wrapMode","word")
_$insert(_el$2,()=>icons.icon("info"),_el$3)
_$insert(_el$2,message,null)
_$insert(_el$,_$createComponent(Show44,{get when(){return _$memo(()=>!!props.setup)()&&(failed()||disabled()&&!state()?.enableUnavailable)
},get children(){return _$createComponent(SectionTab,{get api(){return props.api
},get interaction(){return props.interaction
},id:"opencode-mcp-deck.todo.setup",get position(){return{section:props.navigationSection,row:2,column:0
}},get label(){return failed()?"Retry Todo configuration":"Enable Todo\u2026"
},selected:false,get disabled(){return state()?.status==="saving"
},onActivate:()=>failed()?void props.setup?.refresh(props.sessionID):props.setup?.configure(props.sessionID)
})
}}),null)
_$effect((_$p)=>_$setProp(_el$2,"fg",failed()?props.api.theme.current.warning:props.api.theme.current.textMuted,_$p))
return _el$
})()
}


















function TodoRow(props){const{api
}=useSidebarList()
const icons=useIcons()
const theme=()=>api.theme.current
const done=()=>props.item.status==="completed"
const active=()=>props.item.status==="in_progress"
const cancelled=()=>props.item.status==="cancelled"
const priorityLabel=()=>{if(props.item.priority==="high")
return icons.icon("up")
if(props.item.priority==="medium")
return icons.icon("priorityMedium")
if(props.item.priority==="low")
return icons.icon("down")
return icons.icon("help")
}
const priorityColor=()=>{if(props.item.priority==="high")
return theme().error
if(props.item.priority==="medium")
return theme().warning
return theme().info
}
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("text"),_el$3=_$createElement("text")
_$insertNode(_el$,_el$2)
_$insertNode(_el$,_el$3)
_$setProp(_el$,"flexDirection","row")
_$setProp(_el$,"gap",1)
_$setProp(_el$,"paddingLeft",2)
_$setProp(_el$2,"flexShrink",0)
_$insert(_el$2,()=>icons.icon(done()?"done":active()?"busy":cancelled()?"close":"idle"))
_$setProp(_el$3,"flexGrow",1)
_$setProp(_el$3,"wrapMode","word")
_$insert(_el$3,()=>props.item.content)
_$insert(_el$,_$createComponent(Show45,{get when(){return props.item.priority==="high"||props.item.priority==="medium"||props.item.priority==="low"
},get children(){var _el$4=_$createElement("text"),_el$5=_$createElement("b"),_el$6=_$createTextNode(` `)
_$insertNode(_el$4,_el$5)
_$setProp(_el$4,"width",2)
_$setProp(_el$4,"flexShrink",0)
_$insertNode(_el$5,_el$6)
_$insert(_el$5,priorityLabel,null)
_$effect((_$p)=>_$setProp(_el$4,"fg",priorityColor(),_$p))
return _el$4
}}),null)
_$effect((_p$)=>{var _v$=active()?theme().warning:done()?theme().success:cancelled()?theme().error:theme().textMuted,_v$2=active()?theme().primary:theme().textMuted,_v$3=done()?TextAttributes13.STRIKETHROUGH:active()?TextAttributes13.BOLD:undefined
_v$!==_p$.e&&(_p$.e=_$setProp(_el$2,"fg",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$3,"fg",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$3,"attributes",_v$3,_p$.a))
return _p$
},{e:undefined,t:undefined,a:undefined
})
return _el$
})()
}
function TodoContents(props){const navigationSection=()=>props.navigationSection??1
const tabsRow=()=>(props.managed?3:2) + (props.navigationOffset??0)
return(()=>{var _el$=_$createElement("box"),_el$2=_$createElement("box")
_$insertNode(_el$,_el$2)
_$setProp(_el$,"gap",1)
_$setProp(_el$2,"flexDirection","row")
_$setProp(_el$2,"flexWrap","wrap")
_$insert(_el$2,_$createComponent(For19,{each:["all","active","finished"],children:(value,index)=>_$createComponent(SectionTab,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.todo.filter.${value}`,get position(){return{section:navigationSection(),row:tabsRow(),column:index()
}},get label(){return value[0].toUpperCase() + value.slice(1)
},get count(){return props.view.counts[value]
},get selected(){return props.mode===value
},onActivate:()=>props.setMode(value)
})
}))
_$insert(_el$,_$createComponent(Show46,{get when(){return props.view.rows.length>0
},get fallback(){return _$createComponent(EmptyTodo,{get api(){return props.api
},get mode(){return props.mode
}})
},get children(){return _$createComponent(SidebarRowList,{get api(){return props.api
},get interaction(){return props.interaction
},get density(){return props.density
},get children(){return _$createComponent(For19,{get each(){return props.visibility.visible()
},children:(row,index)=>{const startsGroup=()=>index()===0||props.visibility.visible()[index()-1].group!==row.group
return(()=>{var _el$3=_$createElement("box")
_$insert(_el$3,_$createComponent(Show46,{get when(){return startsGroup()
},get children(){var _el$4=_$createElement("text"),_el$5=_$createElement("b")
_$insertNode(_el$4,_el$5)
_$insert(_el$5,()=>row.group)
_$effect((_$p)=>_$setProp(_el$4,"fg",props.api.theme.current.textMuted,_$p))
return _el$4
}}),null)
_$insert(_el$3,_$createComponent(TodoRow,{get item(){return row.item
}}),null)
_$effect((_$p)=>_$setProp(_el$3,"marginTop",index()>0&&startsGroup()?1:0,_$p))
return _el$3
})()
}})
}})
}}),null)
_$insert(_el$,_$createComponent(ListVisibilityControl,{get api(){return props.api
},get interaction(){return props.interaction
},section:"todo",get navigationSection(){return navigationSection()
},get row(){return tabsRow() + 1
},get visibility(){return props.visibility
}}),null)
return _el$
})()
}
function EmptyTodo(props){return(()=>{var _el$6=_$createElement("text")
_$insert(_el$6,()=>props.mode==="active"?"No active tasks":"No finished tasks")
_$effect((_$p)=>_$setProp(_el$6,"fg",props.api.theme.current.textMuted,_$p))
return _el$6
})()
}






function TodoGuidanceControl(props){const state=()=>props.controller.guidance(props.sessionID)
return _$createComponent(Show47,{get when(){return state().available
},get children(){var _el$=_$createElement("box")
_$insert(_el$,_$createComponent(SectionTab,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.todo.guidance`,get position(){return{section:props.navigationSection,row:2,column:0
}},get label(){return `Todo instructions: ${state().enabled ? "On" : "Off"}`
},get selected(){return state().enabled
},get disabled(){return state().saving
},onActivate:()=>void props.controller.setGuidance(props.sessionID,!state().enabled)
}),null)
_$insert(_el$,_$createComponent(Show47,{get when(){return state().error
},children:(message)=>(()=>{var _el$2=_$createElement("text")
_$setProp(_el$2,"wrapMode","word")
_$insert(_el$2,message)
_$effect((_$p)=>_$setProp(_el$2,"fg",props.api.theme.current.error,_$p))
return _el$2
})()
}),null)
return _el$
}})
}
function TodoSection(props){const list=createMemo23(()=>props.controller.list(props.sessionID))
const icons=useIcons()
const unavailable=()=>hostCapabilityUnavailable(props.api,"todo")
const managed=()=>("guidance" in props.controller)?props.controller:undefined
const native=()=>("source" in props.controller)&&props.controller.source==="native"
const setup=()=>("setup" in props.controller)?props.controller.setup:undefined
const setupState=()=>setup()?.state(props.sessionID)
const [mode,setMode]=createSignal43("all")
const targetKey=createMemo23(()=>props.controller.target?.(props.sessionID).key??props.sessionID)
createEffect20(()=>{targetKey()
setMode("all")
})
const view=createMemo23(()=>buildTodoView(list(),mode()))
const visibility=createListVisibility({items:()=>view().rows,limit:()=>props.preferences.sectionItemLimit?.("todo")??0,resetKey:()=>JSON.stringify([targetKey(),mode()])
})
const state=createMemo23(()=>props.controller.state(props.sessionID))
createEffect20(()=>{const sessionID=props.sessionID
targetKey()
if(unavailable())
return
const deactivate=untrack13(()=>props.controller.activate?.(sessionID)??(()=>{}))
onCleanup27(deactivate)
untrack13(()=>void props.controller.refresh(sessionID).catch(()=>{}))
untrack13(()=>void setup()?.refresh(sessionID).catch(()=>{}))
})
const navigationSection=()=>props.navigationSection??1
return _$createComponent(Section,{get api(){return props.api
},get interaction(){return props.interaction
},sectionId:`${PLUGIN_ID}.section.todo`,get navigationSection(){return navigationSection()
},title:"TODO",section:"todo",get summary(){return _$memo(()=>!!(unavailable()||managed()?.missing(props.sessionID)))()?"\u2014":`${view().counts.completed}/${list().length}`
},get headerAction(){return native()&&!unavailable()?{id:`${PLUGIN_ID}.todo.refresh`,label:()=>`${icons.icon("retry")} Refresh`,disabled:()=>state().status==="loading"||state().status==="refreshing",onActivate:()=>{props.controller.refresh(props.sessionID).catch(()=>{})
setup()?.refresh(props.sessionID).catch(()=>{})
}}:undefined
},get open(){return props.preferences.expanded().todo
},onToggle:()=>props.preferences.toggleSectionExpanded("todo"),get children(){return _$createComponent(Show48,{get when(){return unavailable()
},get fallback(){return(()=>{var _el$=_$createElement("box")
_$setProp(_el$,"gap",1)
_$insert(_el$,_$createComponent(Show48,{get when(){return native()
},get children(){return _$createComponent(NativeTodoNotice,{get api(){return props.api
},get setup(){return setup()
},get sessionID(){return props.sessionID
},get interaction(){return props.interaction
},get navigationSection(){return navigationSection()
}})
}}),null)
_$insert(_el$,_$createComponent(Show48,{get when(){return managed()?.guidance(props.sessionID).available
},get children(){return _$createComponent(TodoGuidanceControl,{get api(){return props.api
},get controller(){return managed()
},get sessionID(){return props.sessionID
},get interaction(){return props.interaction
},get navigationSection(){return navigationSection()
}})
}}),null)
_$insert(_el$,_$createComponent(Show48,{get when(){return managed()?.missing(props.sessionID)
},get fallback(){return _$createComponent(SectionRequestBody,{get api(){return props.api
},get interaction(){return props.interaction
},id:`${PLUGIN_ID}.retry.todo`,get position(){return{section:navigationSection(),row:1,column:0
}},get state(){return state()
},get hasItems(){return list().length>0
},empty:"No tasks yet",loading:"Loading tasks\u2026",onRetry:()=>void props.controller.retry(props.sessionID).catch(()=>{}),get children(){return _$createComponent(TodoContents,{get api(){return props.api
},get interaction(){return props.interaction
},get navigationSection(){return props.navigationSection
},get mode(){return mode()
},setMode,get view(){return view()
},visibility,get density(){return props.preferences.rowDensity?.()??"compact"
},get managed(){return Boolean(managed())
},get navigationOffset(){return setupState()?.enabled===false||setupState()?.status==="error"?1:0
}})
}})
},get children(){var _el$2=_$createElement("text"),_el$3=_$createTextNode(` MCP Deck Todo needs a separate OpenCode 2 server plugin. See the README setup steps and restart OpenCode.`)
_$insertNode(_el$2,_el$3)
_$setProp(_el$2,"wrapMode","word")
_$insert(_el$2,()=>icons.icon("info"),_el$3)
_$effect((_$p)=>_$setProp(_el$2,"fg",props.api.theme.current.textMuted,_$p))
return _el$2
}}),null)
return _el$
})()
},children:(message)=>(()=>{var _el$4=_$createElement("text"),_el$5=_$createTextNode(` `)
_$insertNode(_el$4,_el$5)
_$setProp(_el$4,"wrapMode","word")
_$insert(_el$4,()=>icons.icon("info"),_el$5)
_$insert(_el$4,message,null)
_$effect((_$p)=>_$setProp(_el$4,"fg",props.api.theme.current.textMuted,_$p))
return _el$4
})()
})
}})
}


function McpPersistence(props){const persist=createMemo25(()=>props.controller.persist())
createEffect21(()=>{if(!props.api.state.ready)
return
persist()
const route=props.api.route.current
const params="params" in route?route.params:undefined
if(typeof params?.sessionID!=="string")
return
const current=props.controller.target()
onCleanup29(()=>props.controller.deactivate(current))
untrack14(()=>void props.controller.activate(current).catch(()=>{}))
})
return _$createElement("box")
}
function PreferencesPersistence(props){createEffect21(()=>{const location=currentLocation(props.api)
untrack14(()=>props.controller.setActiveScope(preferencesScope({directory:location.routing.directory,worktree:props.api.state.path.worktree
})))
props.controller.load()
})
return _$createElement("box")
}











var priorLayouts=new Map;



function errno2(error,code){return error instanceof Error&&"code" in error&&error.code===code
}
async function exists(path){try{await lstat(path)
return true
} catch(error){if(errno2(error,"ENOENT"))
return false
throw error
}}
async function migrateFile(legacy,target){if(await exists(target))
return
const info=await lstat(legacy).catch((error)=>{if(errno2(error,"ENOENT"))
return
throw error
})
if(!info)
return
if(info.isSymbolicLink()||!info.isFile())
throw new Error(`Legacy settings must be a regular file: ${legacy}`)
const source=await readFile2(legacy,"utf8")
const directory=dirname(target)
await mkdir2(directory,{recursive:true,mode:448})
const temporary=`${target}.${process.pid}.${randomUUID2()}.tmp`
try{await writeFile2(temporary,source,{flag:"wx",mode:384})
await rename2(temporary,target)
} finally{await unlink2(temporary).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
}
await unlink2(legacy)
await rmdir(dirname(legacy)).catch((error)=>{if(!errno2(error,"ENOENT")&&!errno2(error,"ENOTEMPTY")&&!errno2(error,"EEXIST"))
throw error
})
}
function userSettingsPath(configRoot){return join2(configRoot,USER_SETTINGS_DIRECTORY,USER_SETTINGS_FILENAME)
}
async function migrateUserSettingsFile(configRoot){const target=userSettingsPath(configRoot)
for(const directory of LEGACY_USER_SETTINGS_DIRECTORIES){await migrateFile(join2(configRoot,directory,USER_SETTINGS_FILENAME),target)
}
return target
}
function projectSettingsPath(root){return join2(root,PROJECT_SETTINGS_FILE)
}
async function migrateProjectSettingsFile(root){const target=projectSettingsPath(root)
for(const file of LEGACY_PROJECT_SETTINGS_FILES){await migrateFile(join2(root,file),target)
}
return target
}
async function readProjectSettings(root,read){if(root)
await migrateProjectSettingsFile(root).catch(()=>{})
const current=await read(PROJECT_SETTINGS_FILE)
if(current!==undefined)
return current
for(const legacy of LEGACY_PROJECT_SETTINGS_FILES){const source=await read(legacy)
if(source!==undefined)
return source
}
return await Promise.resolve(undefined)
}
function isMissing(error){const value=error
return value?.code==="ENOENT"||value?.status===404||value?.statusCode===404||/not found|enoent/i.test(value?.message??"")
}
async function readSource(source,read){try{const content=await read()
if(!content?.trim())
return
return parseConfiguredDefaults(JSON.parse(content))
} catch(error){if(isMissing(error))
return
throw new Error(`${source}: ${error instanceof Error ? error.message : "could not be read"}`,{cause:error})
}}
async function loadConfiguredDefaults(api,options,readProject){const configRoot=api.state.path.config?dirname2(api.state.path.config):undefined
const safe=async (request)=>{try{return await request
} catch(error){api.ui.toast({variant:"warning",title:"MCP Deck configuration",message:error instanceof Error?error.message:"MCP Deck configuration could not be loaded",duration:5000
})
return
}}
const [user,project]=await Promise.all([safe(configRoot?(async ()=>{const userPath=await migrateUserSettingsFile(configRoot)
return readSource(userPath,()=>readFile3(userPath,"utf8"))
})():undefined),safe(readProject?readSource(".opencode/mcp-deck.json",readProject):undefined)])
return mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(options),user,project)
}
import {homedir} from "os"

function sessionMessagesUnavailable(data,feature="native Todo"){const session=data?.session
if(typeof session?.get==="function"&&typeof session.sync==="function"&&typeof session.message?.list==="function"&&typeof session.message.sync==="function")
return
return `This OpenCode host does not expose the session messages needed to show ${feature}.`
}
function location(input){return input.directory?{location:{directory:input.directory}}:{}}
function mcpItem(server){return{name:server.name,status:server.status.status,...server.status.error&&{error:server.status.error}}}
function createV2ClientAdapter(context){return{state:{mcp:()=>(context.data.location.mcp.server.list(context.location)??[]).map((server)=>mcpItem(server))
},client:{app:{async skills(input,options={}){const response=await context.client.skill.list(location(input),{signal:options.signal})
const data=response.data.map((skill)=>({name:skill.name,description:skill.description,location:skill.path,content:skill.content
}))
return{data}}},tui:{async appendPrompt(input,options={}){const route=context.ui.router.current()
const name=/^\/([^\s]+)\s*$/u.exec(input.text)?.[1]
const directory=input.directory??context.location?.directory??context.data.location.default().directory
const session=route.type==="session"?context.data.session.get(route.sessionID):undefined
const candidates=context.data.location.skill.list({directory})?.filter((skill)=>skill.name===name)??[]
const id=candidates.length===1?candidates[0].id:undefined
if(route.type!=="session"||session?.location.directory!==directory||!id)
return{data:false}
await context.client.experimental.session.skill({sessionID:route.sessionID,id},{signal:options.signal})
return{data:true}}},mcp:{async status(input,options={}){const response=await context.client.mcp.list(location(input),{signal:options.signal})
const data=Object.fromEntries(response.data.map((server)=>[server.name,server.status]))
return{data}},async connect(input,options={}){await context.client.experimental.mcp.connect({server:input.name,...location(input)},{signal:options.signal})
return{data:undefined}},async disconnect(input,options={}){await context.client.experimental.mcp.disconnect({server:input.name,...location(input)},{signal:options.signal})
return{data:undefined}}}}}}
var TERMINAL_EVENTS=new Set(["session.execution.succeeded","session.execution.failed","session.execution.interrupted"])
function executionStatus(name,event){const sessionID=event.data.sessionID
const started=event.type==="session.execution.started"
if(typeof sessionID!=="string"||!started&&!TERMINAL_EVENTS.has(event.type))
return
if(name!=="session.status"&&(name!=="session.idle"||started))
return
const status=started?{type:"busy"}:{type:"idle"}
return{sessionID,status,properties:{sessionID,...name==="session.status"&&{status}}}}
var updates=["session.agent.selected","session.model.selected","session.moved","session.renamed","session.permissions","session.metadata.updated"]
var executions=["session.execution.started","session.execution.succeeded","session.execution.failed","session.execution.interrupted"]
function eventTypes(name){if(name==="session.updated")
return updates
if(name==="session.status")
return ["session.status","session.retry.scheduled",...executions]
if(name==="session.idle")
return ["session.idle",...executions.slice(1)]
if(name==="session.error")
return ["session.execution.failed","session.execution.interrupted"]
if(name==="mcp.tools.changed")
return ["mcp.status.changed","mcp.resources.changed"]
if(["session.created","session.deleted","server.connected","installation.update-available"].includes(name))
return [name]
return []
}
function statusFor(name,event){if(name==="session.idle")
return{type:"idle"}
if(event.type==="session.retry.scheduled")
return{type:"retry",attempt:Number(event.data.attempt),next:Number(event.data.at),message:event.data.error?.message??"Retrying"
}
return event.data.status
}
function createV2EventAdapter(context,sessions){return{on(name,handler){let active=true
const disposers=eventTypes(name).map((type)=>context.data.on(type,(value)=>{const event=value
const data=event.data??{}
const emit=(properties)=>{if(active)
handler({type:name,properties})
}
const execution=executionStatus(name,{type:event.type,data})
if(execution){sessions.setStatus(execution.sessionID,execution.status)
emit(execution.properties)
return
}
if(name==="server.connected"||name==="mcp.tools.changed"){emit(data)
return
}
if(name==="installation.update-available"){if(typeof data.version==="string")
emit({version:data.version})
return
}
const sessionID=data.sessionID
if(typeof sessionID!=="string")
return
if(name==="session.status"||name==="session.idle"){const status=statusFor(name,{type:event.type,data})
if(status&&typeof status==="object"){sessions.setStatus(sessionID,status)
emit(name==="session.idle"?{sessionID}:{sessionID,status})
}
return
}
if(name==="session.deleted"){emit({sessionID})
return
}
if(name==="session.error"){const error=data.error
emit({sessionID,error:event.type==="session.execution.interrupted"?{name:"MessageAbortedError",data:{message:"Session aborted"}}:error&&{name:error.type??"Error",data:{message:error.message??"Session error"}}})
return
}
const info=context.data.session.get(sessionID)
if(info){emit({info:sessions.project(info)})
return
}
context.data.session.sync(sessionID).then(()=>{const synced=context.data.session.get(sessionID)
if(synced)
emit({info:sessions.project(synced)})
}).catch(()=>{})
}))
return()=>{active=false
for(const dispose of disposers)
dispose()
}}}}

function enabled(value){return typeof value==="function"?value():value!==false
}
function v2LayerCommands(id,layer,available,run,dispatch){const named=(layer.commands??[]).map((command)=>({id:command.name,bind:command.name==="session.new"?"<leader>n":undefined,title:command.title,description:command.desc,group:command.category,palette:command.namespace==="palette"?true:undefined,suggested:command.suggested,enabled:()=>available()&&enabled(command.enabled),run:(input,event)=>run(command,input,event)
}))
const bindings=(layer.bindings??[]).flatMap((binding,index)=>typeof binding.key==="string"?[{id:`${PLUGIN_ID}.v2-binding.${id}.${index}`,bind:binding.key,enabled:available,run:()=>dispatch(String(binding.cmd))
}]:[])
return [...named,...bindings]
}
var SETTINGS_COMMAND="opencode.settings"
var PERMISSIONS_ACTION="permission.mode"
function createV2Keymap(context){const cleanups=new Set
let sequence=0
async function run(command,input="",event){await command.run({keymap,event,focused:context.renderer.currentFocusedRenderable,target:context.renderer.currentFocusedRenderable,data:{},command,input,payload:undefined
})
}
const onKeypress=(event)=>{if(event.name!==","||!event.ctrl||event.shift||event.meta||event.super||event.hyper)
return
const command=context.keymap.commands().find((item)=>item.id===`${PLUGIN_ID}.settings`)
if(!command||!enabled(command.enabled))
return
event.preventDefault()
event.stopPropagation()
context.keymap.dispatch(command.id)
}
context.renderer.keyInput.on("keypress",onKeypress)
const keymap={registerLayer(layer){const id=++sequence
const owner=getOwner()
const [active,setActive]=createSignal44(true)
const install=()=>{context.keymap.layer(()=>({mode:typeof layer.mode==="string"?layer.mode:"base",priority:layer.priority,enabled:()=>active()&&enabled(layer.enabled),target:layer.target?()=>layer.target:undefined,commands:v2LayerCommands(id,layer,()=>true,run,context.keymap.dispatch)
}))
}
let release
if(owner)
release=createRoot((cleanup)=>{install()
return cleanup
},owner)
else
install()
const dispose=()=>{setActive(false)
release?.()
}
cleanups.add(dispose)
return()=>{cleanups.delete(dispose)
dispose()
}},dispatchCommand(name,options){const target=options?.focused??options?.target
if(target?.parent&&!target.isDestroyed)
target.focus()
const command=context.keymap.commands().find((item)=>item.id===(name===PERMISSIONS_ACTION?SETTINGS_COMMAND:name))
if(!command)
return{ok:false,reason:"not-found"
}
if(!enabled(command.enabled))
return{ok:false,reason:"disabled",command
}
context.keymap.dispatch(command.id,typeof options?.payload==="string"?options.payload:undefined)
return{ok:true,command
}},getCommands(){const commands=context.keymap.commands()
const result=commands.flatMap((command)=>command.id?[{...command,name:command.id,run:()=>context.keymap.dispatch(command.id)
}]:[])
const settings=commands.find((item)=>item.id===SETTINGS_COMMAND)
if(settings)
result.push({...settings,id:PERMISSIONS_ACTION,name:PERMISSIONS_ACTION,title:"Permissions settings",run:()=>context.keymap.dispatch(SETTINGS_COMMAND)
})
return result
},getCommandBindings(input){return new Map(input.commands.map((name)=>[name,[...context.keymap.shortcuts(name)]]))
}}
return{keymap,dispose(){for(const cleanup of cleanups)
cleanup()
cleanups.clear()
context.renderer.keyInput.off("keypress",onKeypress)
}}}

function createV2SessionAdapter(context){const [retryDetails,setRetryDetails]=createSignal45({})
const projections=new WeakMap
function normalize(info){const directory=info.location.directory
const workspaceID=context.location?.directory===directory?context.location.workspaceID:undefined
return{id:info.id,slug:info.id,projectID:info.projectID,...workspaceID&&{workspaceID},directory,...info.parentID&&{parentID:info.parentID},cost:Number(info.cost),tokens:info.tokens,title:info.title??"Untitled session",...info.agent&&{agent:info.agent},...info.model&&{model:info.model},version:context.app.version,metadata:info.metadata,time:{created:info.time.created,updated:info.time.updated,...info.time.archived&&{archived:info.time.archived}}}}
function status(sessionID){if(context.data.session.status(sessionID)!=="running")
return{type:"idle"}
const messages=context.data.session.message?.list?.(sessionID)??[]
let message
for(let index=messages.length-1;index>=0; index--){const candidate=messages[index]
if(candidate.type==="assistant"&&!candidate.time.completed){message=candidate
break
}}
if(message?.type==="assistant"&&message.retry)
return{type:"retry",attempt:message.retry.attempt,next:message.retry.at,message:message.retry.error.message
}
return retryDetails()[sessionID]??{type:"busy"}}
function project(info){let value=projections.get(info)
if(!value){value=normalize(info)
for(const key of ["id","slug","projectID","workspaceID","directory","parentID","cost","tokens","title","agent","model","version","metadata","time"])
Object.defineProperty(value,key,{enumerable:true,get:()=>normalize(info)[key]})
projections.set(info,value)
}
return value
}
return{normalize,project,status,setStatus(sessionID,value){setRetryDetails((current)=>{const next={...current}
if(value.type==="retry")
next[sessionID]=value
else
delete next[sessionID]
return next
})
},state:{count:()=>context.data.session.list().length,get:(sessionID)=>{const value=context.data.session.get(sessionID)
return value?project(value):undefined
},todo:()=>[],status
},client:{async create(input,options={}){const directory=input.directory??context.location?.directory??context.data.location.default().directory
const session=await context.client.session.create({location:{directory}},{signal:options.signal})
return{data:normalize(session)}},async children(input,options={}){const response=await context.client.session.list({parentID:input.sessionID,...input.directory&&{directory:input.directory}},{signal:options.signal})
return{data:response.data.map((session)=>normalize(session))}},async status(_input,options={}){const active=await context.client.session.active({signal:options.signal})
const data=Object.fromEntries(context.data.session.list().map((session)=>[session.id,active[session.id]?retryDetails()[session.id]??{type:"busy"}:{type:"idle"}]))
return{data}},async todo(){return{data:[]}}}}}

function createV2Slots(context,onDispose){return{register(plugin){const slots=plugin.slots
const cleanups=[context.ui.slot({append:"app",render:()=>_$memo(()=>slots.app?.(undefined,{}))
}),context.ui.slot({replace:"sidebar.content",render:(input)=>{const sessionID=input.sessionID
return slots.sidebar_content?.(undefined,{session_id:sessionID
})
}})]
for(const cleanup of cleanups)
onDispose(cleanup)
return "opencode-mcp-deck"
}}}
function legacyTheme(theme){return{primary:theme.hue.interactive[200],secondary:theme.categorical[0]?.[200]??theme.hue.accent[200],accent:theme.hue.accent[200],error:theme.text.feedback.error.base,warning:theme.text.feedback.warning.base,success:theme.text.feedback.success.base,info:theme.text.feedback.info.base,text:theme.text.base,textMuted:theme.text.muted,selectedListItemText:theme.text.action.primary.focused,background:theme.background.base,backgroundPanel:theme.background.raised.base,backgroundElement:theme.background.raised.high,backgroundMenu:theme.background.raised.max,border:theme.border.base,borderActive:theme.scrollbar.base,borderSubtle:theme.hue.neutral[500],diffAdded:theme.diff.text.added,diffRemoved:theme.diff.text.removed,diffContext:theme.diff.text.context,diffHunkHeader:theme.diff.text.hunkHeader,diffHighlightAdded:theme.diff.highlight.added,diffHighlightRemoved:theme.diff.highlight.removed,diffAddedBg:theme.diff.background.added,diffRemovedBg:theme.diff.background.removed,diffContextBg:theme.diff.background.context,diffLineNumber:theme.diff.lineNumber.text,diffAddedLineNumberBg:theme.diff.lineNumber.background.added,diffRemovedLineNumberBg:theme.diff.lineNumber.background.removed,markdownText:theme.markdown.text,markdownHeading:theme.markdown.heading,markdownLink:theme.markdown.link,markdownLinkText:theme.markdown.linkText,markdownCode:theme.markdown.code,markdownBlockQuote:theme.markdown.blockQuote,markdownEmph:theme.markdown.emphasis,markdownStrong:theme.markdown.strong,markdownHorizontalRule:theme.markdown.horizontalRule,markdownListItem:theme.markdown.listItem,markdownListEnumeration:theme.markdown.listEnumeration,markdownImage:theme.markdown.image,markdownImageText:theme.markdown.imageText,markdownCodeBlock:theme.markdown.codeBlock,syntaxComment:theme.syntax.comment,syntaxKeyword:theme.syntax.keyword,syntaxFunction:theme.syntax.function,syntaxVariable:theme.syntax.variable,syntaxString:theme.syntax.string,syntaxNumber:theme.syntax.number,syntaxType:theme.syntax.type,syntaxOperator:theme.syntax.operator,syntaxPunctuation:theme.syntax.punctuation,thinkingOpacity:0.6
}}
function bindToolbarActionState(context,api){setQuickActionStateSource(api,(id)=>{const route=context.ui.router.current()
if(id!=="session.compact"||route.type!=="session")
return
const revert=context.data.session.get(route.sessionID)?.revert?.messageID
return context.data.session.message.list(route.sessionID).some((message)=>(!revert||message.id<revert)&&message.type==="compaction"&&message.status==="running")?"compacting":"idle"
})
}




function createV2UI(context,api){let dialogOpen=false
let dialogGeneration=0
let handingOff=false
function DialogPrompt(props){return _$createComponent(SingleLinePrompt,_$mergeProps({get api(){return api()
}},props))
}
function DialogConfirm(props){const generation=dialogGeneration
async function confirm(){handingOff=true
try{return context.ui.dialog.confirm({title:props.title,message:props.message
})
} finally{handingOff=false
}}
onMount4(()=>{confirm().catch(()=>false).then((confirmed)=>{if(generation!==dialogGeneration||api().lifecycle.signal.aborted)
return
dialogOpen=false
if(context.keymap.mode.current()==="modal")
return
if(confirmed)
props.onConfirm?.()
else
props.onCancel?.()
})
})
return _$createElement("box")
}
return{DialogConfirm,DialogPrompt,toast:(input)=>context.ui.toast.show(input),dialog:{replace(render,onClose){const generation=++dialogGeneration
dialogOpen=true
context.ui.dialog.show(render,()=>{if(handingOff||generation!==dialogGeneration)
return
dialogGeneration++
dialogOpen=false
onClose?.()
})
},setSize(size){context.ui.dialog.set({size
})
},clear(){dialogGeneration++
dialogOpen=false
context.ui.dialog.clear()
},get open(){return dialogOpen
}}}}
function stateDirectory(){const base=process.env.XDG_STATE_HOME??(process.platform==="win32"?process.env.LOCALAPPDATA:undefined)??join3(homedir(),".local","state")
return join3(base,"opencode")
}
function route(context){const current=context.ui.router.current()
if(current.type==="session")
return{name:"session",params:{sessionID:current.sessionID}}
if(current.type==="plugin")
return{name:current.name,params:current.data}
return{name:"home"}}
function noop(){}
function emptyUnregister(){return noop
}
function createOpenCodeV2Api(context,mcpOnly=false){const controller=new AbortController
const disposers=[]
const currentLocation=context.location??context.data.location.default()
const keymap=createV2Keymap(context)
disposers.push(keymap.dispose)
const sessions=createV2SessionAdapter(context)
const remote=createV2ClientAdapter(context)
const ui=createV2UI(context,()=>api)
const onDispose=(dispose)=>{disposers.push(dispose)
return()=>{const index=disposers.indexOf(dispose)
if(index!==-1)
disposers.splice(index,1)
}}
const api={app:{version:context.app.version},renderer:context.renderer,keymap:keymap.keymap,keys:{formatSequence:(parts)=>parts?.map(String).join(" "),formatBindings:(bindings)=>bindings?.map(String).join(" / ")
},mode:context.keymap.mode,route:{get current(){return route(context)
},navigate(name,params){if(name==="home")
context.ui.router.navigate({type:"home"})
else if(name==="session"&&typeof params?.sessionID==="string")
context.ui.router.navigate({type:"session",sessionID:params.sessionID})
else
context.ui.router.navigate({type:"plugin",name,data:params})
},register:emptyUnregister
},ui,kv:{ready:true,get:(_key,fallback)=>fallback,set:()=>{}},state:{ready:true,config:{lsp:false},path:{state:stateDirectory(),config:process.env.OPENCODE_CONFIG_DIR??join3(homedir(),".config","opencode"),worktree:currentLocation.directory,directory:currentLocation.directory
},session:sessions.state,lsp:()=>[],mcp:remote.state.mcp
},client:{...remote.client,session:sessions.client
},event:createV2EventAdapter(context,sessions),theme:{get current(){return legacyTheme(context.theme)
},ready:true,mode:()=>context.themeMode
},attention:context.attention,lifecycle:{signal:controller.signal,onDispose},slots:createV2Slots(context,(dispose)=>{onDispose(dispose)
})
}
setHostCapabilities(api,{todo:true,lsp:false,titleVisibility:false,permissionMode:false,commandsReachableOnly:true,nativeTodo:true,get unavailable(){const todo=sessionMessagesUnavailable(context.data)
return todo?{todo}:undefined
}})
if(!mcpOnly)
bindToolbarActionState(context,api)
return{api,async dispose(){controller.abort()
for(let index=disposers.length-1;index>=0; index--)
await disposers[index]()
disposers.length=0
}}}
function collectionLocation(target){return{directory:target.routing.directory??"",...target.routing.workspace&&{workspaceID:target.routing.workspace}}}
async function syncCollection(collection,target,force,signal){signal.throwIfAborted()
const ref=collectionLocation(target)
if(force)
collection.invalidate(ref)
await collection.sync(ref)
signal.throwIfAborted()
}
function createNativeMcpSource(data){const collection=()=>data().location.mcp.server
const projections=new WeakMap
const list=(target)=>(collection().list(collectionLocation(target))??[]).map((server)=>{let item=projections.get(server)
if(!item){item={get name(){return server.name
},get title(){return server.title
},get status(){return server.status.status
},get error(){return "error" in server.status?server.status.error:undefined
}}
projections.set(server,item)
}
return item
})
return{list,async refresh(target,force,signal){const current=collection()
await syncCollection(current,target,force,signal)
if(collection()!==current)
throw new DOMException("OpenCode connection changed","AbortError")
return list(target)
}}}
function createV2McpSource(context){return createNativeMcpSource(()=>context.data)
}
async function setupMcp(api,options,readProject,host){const configured=await loadConfiguredDefaults(api,options,readProject)
configured.layout={...configured.layout,expanded:{mcp:true,...configured.layout?.expanded
}}
const preferences=createPreferencesController(api,pluginConfig(undefined),createPreferencesStore(api.state.path.state),configured)
const mcp=createMcpController(api,preferences.persistMcp,preferences,host&&createV2McpSource(host),host?(action)=>typeof host.client.experimental?.mcp?.[action]==="function":undefined)
const settings=()=>openMcpSettings(api,preferences,mcp)
const interaction=createSidebarInteraction(api,()=>api.ui.toast({title:"MCP navigation",message:"Arrow keys to navigate, Enter to activate, Esc to return.",variant:"info"
}),["mcp"])
api.lifecycle.onDispose(()=>preferences.flush())
api.lifecycle.onDispose(()=>interaction.dispose())
api.lifecycle.onDispose(api.event.on("mcp.tools.changed",()=>{if(!host)
mcp.refresh().catch(()=>{})
}))
api.lifecycle.onDispose(api.event.on("server.connected",()=>{if(api.state.ready&&api.kv.ready)
mcp.reconnect().catch(()=>{})
}))
api.lifecycle.onDispose(api.keymap.registerLayer({mode:"base",commands:[{name:`${PLUGIN_ID}.settings`,title:"MCP Deck settings",category:"MCP Deck",namespace:"palette",run:settings
}],bindings:[{key:{name:",",ctrl:true
},cmd:`${PLUGIN_ID}.settings`
}]
}))
function Content(){onCleanup31(()=>interaction.setContentRoot(undefined))
return _$createComponent(IconProvider,{get style(){return preferences.lspIconStyle
},get multilineCorners(){return preferences.cornerFont
},get children(){var _el$=_$createElement("box"),_el$2=_$createElement("box"),_el$3=_$createElement("text"),_el$5=_$createElement("text")
_$insertNode(_el$,_el$2)
_$use((node)=>interaction.setContentRoot(node),_el$)
_$setProp(_el$,"id",`${PLUGIN_ID}.root`)
_$setProp(_el$,"focusable",true)
_$setProp(_el$,"gap",1)
_$insertNode(_el$2,_el$3)
_$insertNode(_el$2,_el$5)
_$setProp(_el$2,"flexDirection","row")
_$setProp(_el$2,"justifyContent","space-between")
_$insertNode(_el$3,_$createTextNode(`MCP Deck`))
_$insertNode(_el$5,_$createTextNode(`Settings`))
_$setProp(_el$5,"onMouseUp",settings)
_$insert(_el$,_$createComponent(McpSection,{api,controller:mcp,preferences,interaction,navigationSection:1
}),null)
_$effect((_p$)=>{var{syncFocus:_v$,syncFocus:_v$2}=interaction,_v$3=api.theme.current.textMuted,_v$4=api.theme.current.accent
_v$!==_p$.e&&(_p$.e=_$setProp(_el$,"on:focused",_v$,_p$.e))
_v$2!==_p$.t&&(_p$.t=_$setProp(_el$,"on:blurred",_v$2,_p$.t))
_v$3!==_p$.a&&(_p$.a=_$setProp(_el$3,"fg",_v$3,_p$.a))
_v$4!==_p$.o&&(_p$.o=_$setProp(_el$5,"fg",_v$4,_p$.o))
return _p$
},{e:undefined,t:undefined,a:undefined,o:undefined
})
return _el$
}})
}
api.slots.register({order:100,slots:{app:()=>_$createComponent(IconProvider,{get style(){return preferences.lspIconStyle
},get multilineCorners(){return preferences.cornerFont
},get children(){return [_$createComponent(PreferencesPersistence,{api,controller:preferences
}),_$createComponent(McpPersistence,{api,controller:mcp
}),_$createComponent(SidebarFocusBinding,{api,preferences,interaction
})]
}}),sidebar_content:()=>_$createComponent(Content,{})
}})
}
var setupOpenCodeV1=async (api,options)=>{await setupMcp(api,options,()=>{const directory=api.state.path.worktree
if(!api.client?.file?.read||!directory)
return Promise.resolve(undefined)
return readProjectSettings(directory,async (path)=>{const result=await api.client.file.read({directory,path
})
if(result.error){if(result.response.status===404)
return
throw result.error
}
return result.data?.type==="text"?result.data.content:undefined
})
})
}
var setupOpenCodeV2=async (context)=>{const adapter=createOpenCodeV2Api(context,true)
await setupMcp(adapter.api,context.options,()=>readProjectSettings(context.location?.directory,async (path)=>{if(!context.client.file?.read)
return
return new TextDecoder().decode(await context.client.file.read({location:context.location,path
}))
}),context)
return()=>adapter.dispose()
}
var plugin={id:PLUGIN_ID,tui:setupOpenCodeV1,setup:setupOpenCodeV2
}
var mcp_only_tui_default=plugin;

































































































var statuses=new Set(["pending","in_progress","completed","cancelled"])
function parseTodos(value){if(!Array.isArray(value))
return []
return value.flatMap((item)=>{if(!item||typeof item!=="object"||!("content" in item)||typeof item.content!=="string"||!item.content)
return []
const status="status" in item&&typeof item.status==="string"&&statuses.has(item.status)?item.status:"pending"
return [{content:item.content,status}]
})
}
function nativeTodos(messages,boundary){const boundaryIndex=boundary?messages.findIndex((message)=>message.id===boundary):-1
const end=boundaryIndex===-1?messages.length:boundaryIndex
for(let index=end-1;index>=0; index--){const message=messages[index]
if(message.type!=="assistant")
continue
for(let part=message.content.length-1;part>=0; part--){const item=message.content[part]
if(item.type==="tool"&&item.name==="todowrite"&&item.state.status==="completed")
return parseTodos(item.state.input.todos)
}}
return []
}
function createNativeTodoController(context,api){function target(sessionID){const session=api.state.session.get(sessionID)
const directory=session?.directory??api.state.path.directory
const workspace=session?.workspaceID
return{key:JSON.stringify([sessionID,directory,workspace??null]),sessionID,routing:{directory,...workspace&&{workspace}}}}
function list(sessionID){if(sessionMessagesUnavailable(context.data))
return []
return nativeTodos(context.data.session.message.list(sessionID),context.data.session.get(sessionID)?.revert?.messageID)
}
return{source:"native",...createTodoModel({lifecycle:api.lifecycle,target,cache:"source",hasValue:(sessionID)=>!sessionMessagesUnavailable(context.data)&&context.data.session.message.list(sessionID).length>0,source:{list,async refresh(sessionID,signal){signal.throwIfAborted()
const reason=sessionMessagesUnavailable(context.data)
if(reason)
throw new Error(reason)
await Promise.all([context.data.session.sync(sessionID),context.data.session.message.sync(sessionID)])
signal.throwIfAborted()
return list(sessionID)
}}})
}}
export{BookmarkControl,DEFAULT_SECTION_EXPANSION,DialogAction,DialogHeader,DialogSurface,FOCUS_COMMAND,FirstRunWizard,GuardedConfirmation,IconControl,IconPicker,KeyboardHelpDialog,ListRow,LspBadge,McpSection,SelectionMenu as PresetMenu,QUICK_ACTIONS,QUICK_ACTION_IDS,Section,SectionFilter,SelectionBox,SelectionMenu,SettingsDialog,SidebarFocusBinding,SidebarToggleBinding,SkillsSection,Tab,TodoSection,createDialogStack,createMcpController,createNativeTodoController,createPreferencesController,createQuickActionRevision,createSidebarInteraction,createSkillController,createSubagentController,createTodoController,currentPermissionMode,mcp_only_tui_default as default,getMcpDeckAboutServices,hostCapabilities,hostCapabilityUnavailable,isEffectivelyVisible,lspIcon,lspIconName,matchesFilter,openFirstRunWizard,openKeyboardHelp,openSettings,orderQuickActionIds,parseQuickActionOrder,parseQuickActionVisibility,quickActionDisabledReason,quickActionLabel,quickActionRequiresSession,quickActionState,quickActionStates,registerMcpDeckAboutServices,setHostCapabilities,setQuickActionStateSource,showFirstRunWizard,subtleLineColor,supportsPermissionMode,supportsSidebarSection,supportsTitleVisibility,terminalIcon,terminalIconIDs,terminalIconLabel,useDialogScroll,useDialogState,useDialogs,useIcons
}