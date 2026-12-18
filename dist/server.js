import {Plugin} from "@opencode/plugin"
var SIDEBAR_SECTIONS=["limits","todo","subagents","skills","quick_actions","lsp","mcp","code_mode"]
var QUICK_ACTION_IDS=["session.rename","session.timeline","session.copy","session.export","session.compact","session.list","session.new","session.fork","messages.copy","session.first","session.last","session.messages_last_user","session.message.next","session.message.previous","permission.mode"]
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
function builtInPreferences(defaults){return{behavior:{toggleKey:defaults.toggleKey,focusKey:defaults.focusKey,searchKey:defaults.searchKey,persistMcp:defaults.persistMcp,limitsRefreshMinutes:defaults.limitsRefreshMinutes,startInChat:defaults.startInChat,showSessionTitle:defaults.showSessionTitle,showSessionDate:defaults.showSessionDate,cornerFont:defaults.cornerFont,lspIconStyle:defaults.lspIconStyle,rowDensity:defaults.rowDensity,toolbarOverflow:defaults.toolbarOverflow,codeModePlacement:defaults.codeModePlacement,sectionItemLimits:defaults.sectionItemLimits,quickActionOrder:defaults.quickActionOrder,quickActionVisibility:defaults.quickActionVisibility
},layout:{sections:defaults.sections,expanded:DEFAULT_SECTION_EXPANSION,order:defaults.sectionOrder??[...SIDEBAR_SECTIONS]
},desiredMcpStates:{}}}
function normalizePresetName(value){const name=value.trim()
if(!name)
throw new Error("Enter a preset name")
if(name.length>64)
throw new Error("Preset names can contain at most 64 characters")
return name
}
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
return Object.fromEntries(Object.entries(input).flatMap(([server,rawGroup])=>{const group=typeof rawGroup==="string"?rawGroup.trim().slice(0,64):""
return server.trim()&&group?[[server,group]]:[]
}))
}
var parseSkillGroups=parseMcpServerGroups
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
function parsePreferencesDocument(value){const input=record(value)
if(!input)
throw new Error("Invalid preferences document")
const globalInput=record(input.global)
const behavior=parsePluginSettings(globalInput?.behavior)
const layout=parseSectionLayout(globalInput?.layout)
const globalMcp=parseDesiredMcpStates(globalInput?.mcp)
const worktreesInput=record(input.worktrees)
const worktrees={}
const entries=Object.entries(worktreesInput??{}).sort(([left],[right])=>left.localeCompare(right))
for(const [scope,candidate] of entries){if(!scope)
continue
const candidateInput=record(candidate)
const scopedBehavior=parsePluginSettings(candidateInput?.behavior)
const scopedLayout=parseSectionLayout(candidateInput?.layout)
const mcp=parseDesiredMcpStates(candidateInput?.mcp)
if(Object.keys(scopedBehavior).length>0||scopedLayout||Object.keys(mcp).length>0){worktrees[scope]={...Object.keys(scopedBehavior).length>0&&{behavior:scopedBehavior},...scopedLayout&&{layout:scopedLayout},...Object.keys(mcp).length>0&&{mcp}}}}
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
const skillGroups=parseSkillGroups(userInput?.skillGroups)
const codexAccountBindings=migrateCodexAccountBindings(userInput?.codexAccountBindings)
const pendingResetAttempt=parsePendingResetAttempt(userInput?.pendingResetAttempt)
const workspaceProfiles=parseWorkspaceProfiles(userInput?.workspaceProfiles)
return{global:{...Object.keys(behavior).length>0&&{behavior},...layout&&{layout},...Object.keys(globalMcp).length>0&&{mcp:globalMcp}},worktrees,user:{...skippedSkillConfirmations&&{skippedSkillConfirmations},...typeof userInput?.onboardingCompleted==="boolean"&&{onboardingCompleted:userInput.onboardingCompleted
},...lastMcpDeckVersion!==undefined&&{lastMcpDeckVersion},...previousMcpDeckVersion!==undefined&&{previousMcpDeckVersion},...Object.keys(layoutPresets).length>0&&{layoutPresets},...Object.keys(mcpPresets).length>0&&{mcpPresets},...favoriteSkills&&{favoriteSkills},...favoriteMcpServers?.length&&{favoriteMcpServers},...favoriteQuickActions.length>0&&{favoriteQuickActions},...recentSkills.length>0&&{recentSkills},...recentQuickActions.length>0&&{recentQuickActions},...Object.keys(mcpServerGroups).length>0&&{mcpServerGroups},...Object.keys(skillGroups).length>0&&{skillGroups},...Object.keys(codexAccountBindings).length>0&&{codexAccountBindings},...pendingResetAttempt&&{pendingResetAttempt},...typeof userInput?.autoApprovePermissions==="boolean"&&{autoApprovePermissions:userInput.autoApprovePermissions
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
import {randomUUID} from "crypto"
import {lstat,mkdir,readFile,rename,rmdir,unlink,writeFile} from "fs/promises"
import {dirname,join} from "path"
function errno(error,code){return error instanceof Error&&"code" in error&&error.code===code
}
async function exists(path){try{await lstat(path)
return true
} catch(error){if(errno(error,"ENOENT"))
return false
throw error
}}
async function migrateFile(legacy,target){if(await exists(target))
return
const info=await lstat(legacy).catch((error)=>{if(errno(error,"ENOENT"))
return
throw error
})
if(!info)
return
if(info.isSymbolicLink()||!info.isFile())
throw new Error(`Legacy settings must be a regular file: ${legacy}`)
const source=await readFile(legacy,"utf8")
const directory=dirname(target)
await mkdir(directory,{recursive:true,mode:448})
const temporary=`${target}.${process.pid}.${randomUUID()}.tmp`
try{await writeFile(temporary,source,{flag:"wx",mode:384})
await rename(temporary,target)
} finally{await unlink(temporary).catch((error)=>{if(!errno(error,"ENOENT"))
throw error
})
}
await unlink(legacy)
await rmdir(dirname(legacy)).catch((error)=>{if(!errno(error,"ENOENT")&&!errno(error,"ENOTEMPTY")&&!errno(error,"EEXIST"))
throw error
})
}
function userSettingsPath(configRoot){return join(configRoot,USER_SETTINGS_DIRECTORY,USER_SETTINGS_FILENAME)
}
async function migrateUserSettingsFile(configRoot){const target=userSettingsPath(configRoot)
for(const directory of LEGACY_USER_SETTINGS_DIRECTORIES){await migrateFile(join(configRoot,directory,USER_SETTINGS_FILENAME),target)
}
return target
}
function projectSettingsPath(root){return join(root,PROJECT_SETTINGS_FILE)
}
async function migrateProjectSettingsFile(root){const target=projectSettingsPath(root)
for(const file of LEGACY_PROJECT_SETTINGS_FILES){await migrateFile(join(root,file),target)
}
return target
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
var PRIVATE_KEYS=new Set([LEGACY_VERSION_FIELDS.last,LEGACY_VERSION_FIELDS.previous,"favoriteSkills","favoriteMcpServers","favoriteQuickActions","skillGroups","recentSkills","recentQuickActions","skippedSkillConfirmations","onboardingCompleted","codexAccountBindings","pendingResetAttempt","lastMcpDeckVersion","previousMcpDeckVersion","worktrees","user"]);
import {randomUUID as randomUUID2} from "crypto"
import {link,mkdir as mkdir2,readFile as readFile2,readdir,rename as rename2,rm,unlink as unlink2,writeFile as writeFile2} from "fs/promises"
import {join as join2} from "path"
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
function parseSkillConfirmations(value){if(!Array.isArray(value))
return []
return [...new Set(value.filter((item)=>typeof item==="string"&&item.length>0))].sort()
}
function targetPreferences(document,target){return target.kind==="global"?document.global:document.worktrees[target.key]??{}}
function isEmptyScope(value){return !value.behavior&&!value.layout&&!value.mcp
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
const mcpServerGroups=assignGroup(current.user.mcpServerGroups,update.user?.mcpServerGroup?.name,update.user?.mcpServerGroup?.group)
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
},...recentSkills.length>0&&{recentSkills},...recentQuickActions.length>0&&{recentQuickActions},...Object.keys(mcpServerGroups).length>0&&{mcpServerGroups:parseMcpServerGroups(mcpServerGroups)},...Object.keys(skillGroups).length>0&&{skillGroups:parseSkillGroups(skillGroups)},...Object.keys(codexAccountBindings).length>0&&{codexAccountBindings:migrateCodexAccountBindings(codexAccountBindings)
},...pendingResetAttempt&&{pendingResetAttempt},...typeof (update.user?.autoApprovePermissions??current.user.autoApprovePermissions)==="boolean"&&{autoApprovePermissions:update.user?.autoApprovePermissions??current.user.autoApprovePermissions
}}}}
function targetForLegacyScope(scope){return scope==="global"?{kind:"global"}:{kind:"worktree",key:scope}}
var LOCK_TIMEOUT_MS=3000
function errno2(error,code){return error instanceof Error&&"code" in error&&error.code===code
}
function delay(milliseconds){return new Promise((resolve)=>setTimeout(resolve,milliseconds))
}
function createPreferencesStore(stateDirectory){const directory=join2(stateDirectory,PLUGIN_ID)
const file=join2(directory,"preferences.json")
const lock=join2(directory,"preferences.lock")
let writes=Promise.resolve()
async function readLockOwner(){const source=await readFile2(lock,"utf8").catch((error)=>{if(errno2(error,"ENOENT"))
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
} catch(error){return !errno2(error,"ESRCH")
}}
async function moveLockToTombstone(suffix){const tombstone=`${lock}.${suffix}.${randomUUID2()}`
try{await rename2(lock,tombstone)
} catch(error){if(errno2(error,"ENOENT"))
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
const path=join2(directory,entry)
const markerOwner=await readFile2(path,"utf8").then((source)=>JSON.parse(source)).catch(()=>{})
if(typeof markerOwner?.pid==="number"&&processIsAlive(markerOwner.pid))
markers.push(path)
else
await unlink2(path).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
}
return markers.sort()
}
async function reapStaleLock(owner){const token=Buffer.from(owner.token).toString("base64url")
const prefix=`preferences.lock.recover.${token}.`
const recovery=join2(directory,`${prefix}${Date.now().toString().padStart(13, "0")}.${process.pid}.${randomUUID2()}`)
const markers=await liveRecoveryMarkers(prefix)
if(markers.length>0)
return false
const candidate=`${recovery}.candidate`
await writeFile2(candidate,JSON.stringify({token:owner.token,pid:process.pid}),{flag:"wx",mode:384})
try{await rename2(candidate,recovery)
await delay(10)
const liveMarkers=await liveRecoveryMarkers(prefix)
if(liveMarkers[0]!==recovery)
return false
const current=await readLockOwner()
if(current?.token!==owner.token||processIsAlive(current.pid))
return false
return moveLockToTombstone("stale")
} finally{await unlink2(candidate).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
await unlink2(recovery).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
}}
async function tryAcquireLock(deadline){const token=randomUUID2()
const candidate=`${lock}.${token}.candidate`
let acquired=false
let handedOff=false
await writeFile2(candidate,JSON.stringify({token,pid:process.pid}),{flag:"wx",mode:384})
try{try{await link(candidate,lock)
acquired=true
} catch(error){if(!errno2(error,"EEXIST"))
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
await unlink2(candidate).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
}}
async function acquireLock(){await mkdir2(directory,{recursive:true,mode:448})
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
async function readSource(path){return readFile2(path,"utf8").catch((error)=>{if(errno2(error,"ENOENT"))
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
for(const legacyDirectory of LEGACY_STATE_DIRECTORIES){const legacyPath=join2(stateDirectory,legacyDirectory)
const legacyFile=join2(legacyPath,"preferences.json")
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
async function write(value){const temporary=`${file}.${process.pid}.${randomUUID2()}.tmp`
try{await writeFile2(temporary,`${JSON.stringify(value)}
`,{mode:384})
await rename2(temporary,file)
} finally{await unlink2(temporary).catch((error)=>{if(!errno2(error,"ENOENT"))
throw error
})
}}
function enqueue(operation){const result=writes.then(operation)
writes=result.catch(()=>{})
return result
}
return{load(){return withLock(async ()=>{await migrateLegacy()
await normalizeLegacyFields()
return await read()??emptyPreferencesDocument()
})
},update(update){return enqueue(()=>withLock(async ()=>{await migrateLegacy()
const current=await read()??emptyPreferencesDocument()
await write(applyPreferencesUpdate(current,update))
}))
},async flush(){await writes
}}}
var text={type:"string",minLength:1,maxLength:1e6}
var McpDeckProfilesRpc={id:"opencode-mcp-deck.profiles",methods:{defaults:{input:{type:"object",properties:{sessionID:text},additionalProperties:false},output:{type:"string",maxLength:1e6}},preview:{input:{type:"object",properties:{sessionID:text,name:text,source:text,replace:{type:"boolean"}},required:["sessionID","name","source"],additionalProperties:false
},output:{type:"object",properties:{token:text,after:text,file:text},required:["token","after","file"],additionalProperties:false
}},save:{input:{type:"object",properties:{sessionID:text,token:text},required:["sessionID","token"],additionalProperties:false
},output:{type:"object",properties:{file:text},required:["file"],additionalProperties:false}}},events:{}}
var McpDeckDefaultsRpc={id:McpDeckProfilesRpc.id,methods:{defaults:McpDeckProfilesRpc.methods.defaults},events:{}}
var preferenceScope={type:"string",enum:["global","worktree"]}
var preferenceContext={sessionID:text,scopeKey:{type:"string",minLength:1,maxLength:4096},preferenceScope
}
var preferencesInput=(properties={})=>({type:"object",properties:{...preferenceContext,...properties},additionalProperties:false
})
var preferencesOutput={type:"string",maxLength:1e6}
var McpDeckPreferencesRpc={id:"opencode-mcp-deck.preferences",methods:{state:{input:preferencesInput(),output:preferencesOutput},toggleFavorite:{input:preferencesInput({server:text}),output:preferencesOutput},setGroup:{input:preferencesInput({server:text,group:{type:"string",minLength:1,maxLength:64}}),output:preferencesOutput
},setPersistMcp:{input:preferencesInput({value:{type:"boolean"}}),output:preferencesOutput},setItemLimit:{input:preferencesInput({value:{type:"number",minimum:0,maximum:1e5}}),output:preferencesOutput
},savePreset:{input:preferencesInput({name:text,states:text}),output:preferencesOutput},updatePreset:{input:preferencesInput({name:text,states:text}),output:preferencesOutput},renamePreset:{input:preferencesInput({name:text,next:text}),output:preferencesOutput},deletePreset:{input:preferencesInput({name:text}),output:preferencesOutput},clearMcpStates:{input:preferencesInput(),output:preferencesOutput},setDesiredMcpState:{input:preferencesInput({scope:text,server:text,state:{type:"string",enum:["enabled","disabled"]}}),output:preferencesOutput
},setDesiredMcpStates:{input:preferencesInput({scope:text,states:text}),output:preferencesOutput
}},events:{}};
import {readFile as readFile3} from "fs/promises"
import {homedir} from "os"
import {join as join3} from "path"
async function readServerConfiguredDefaults(host,project){const warnings=[]
async function read(path,label){try{const source=await readFile3(path,"utf8")
if(source.length>1e6)
throw new Error("Configuration is too large")
return parseConfiguredDefaults(JSON.parse(source))
} catch(error){if(!error||typeof error!=="object"||!("code" in error)||error.code!=="ENOENT")
warnings.push(`${label} could not be loaded. Check its JSON and permissions, then reload MCP Deck preferences.`)
return
}}
const configRoot=process.env.XDG_CONFIG_HOME??join3(homedir(),".config")
const projectRoot=project&&!host.location.workspaceID?host.location.directory:undefined
const migrate=async (label,task,fallback)=>{try{return await task()
} catch{warnings.push(`${label} could not be migrated from its legacy location. Check permissions, then reload MCP Deck preferences.`)
return fallback
}}
const [user,local]=await Promise.all([migrate("User MCP Deck defaults",()=>migrateUserSettingsFile(configRoot),userSettingsPath(configRoot)).then((path)=>read(path,"User MCP Deck defaults")),projectRoot?migrate("Project MCP Deck defaults",()=>migrateProjectSettingsFile(projectRoot),projectSettingsPath(projectRoot)).then((path)=>read(path,"Project MCP Deck defaults")):undefined])
return{defaults:mergeConfiguredDefaults(configuredDefaultsFromPluginOptions(host.options),user,local),warnings
}}
async function configuredDefaultsRequest(host,input,signal){signal.throwIfAborted()
if(input.sessionID){const session=await host.session.get({sessionID:input.sessionID})
if(session.location.directory!==host.location.directory)
throw new Error("Configuration session location changed.")
}
signal.throwIfAborted()
const result=await readServerConfiguredDefaults(host,Boolean(input.sessionID))
signal.throwIfAborted()
return JSON.stringify(result)
}
async function setupMcpDefaultsServer(host){const rpc=await host.rpc.register(McpDeckDefaultsRpc,{defaults:(input,context)=>configuredDefaultsRequest(host,input,context.signal)
})
return()=>rpc.dispose()
}
import {homedir as homedir2} from "os"
import {join as join4} from "path"
function stateRoot(){return join4(process.env.XDG_STATE_HOME??join4(homedir2(),".local","state"),"opencode")
}
function scopedValues(value){return{behavior:value?.behavior,layout:value?.layout,desiredMcpStates:value?.mcp
}}
function targetForScope(scope){return scope==="global"?{kind:"global"}:{kind:"worktree",key:scope}}
function scopeOf(input){const scopeKey=input.scopeKey&&input.scopeKey!=="global"?input.scopeKey:undefined
return{scopeKey,activeTarget:scopeKey?{kind:"worktree",key:scopeKey}:{kind:"global"},preferenceScope:input.preferenceScope==="worktree"&&scopeKey?"worktree":"global"
}}
function selectedTarget(preferenceScope,activeTarget){return preferenceScope==="worktree"&&activeTarget.kind==="worktree"?activeTarget:{kind:"global"}}
async function verifySession(host,input){if(!input.sessionID)
return
const session=await host.session.get({sessionID:input.sessionID})
if(session.location.directory!==host.location.directory)
throw new Error("Preferences session location changed. Reopen MCP Deck.")
}
async function readState(host,input){await verifySession(host,input)
const{scopeKey,activeTarget,preferenceScope}=scopeOf(input)
const{defaults,warnings}=await readServerConfiguredDefaults(host,Boolean(input.sessionID))
const store=createPreferencesStore(stateRoot())
const document=await store.load()
return{store,document,defaults,warnings,scopeKey,activeTarget,preferenceScope,mcpPresets:{...defaults.mcpPresets,...document.user.mcpPresets},mcpServerGroups:{...defaults.mcpServerGroups,...document.user.mcpServerGroups}}}
function serializeState(host,state){const builtIns=builtInPreferences(pluginConfig(host.options))
const global=scopedValues(state.document.global)
const worktreeDocument=state.scopeKey?state.document.worktrees[state.scopeKey]:undefined
const worktree=scopedValues(worktreeDocument)
const active=resolvePreferences({builtIns,pluginOptions:state.defaults,global,worktree
})
const selected=state.preferenceScope==="worktree"?active:resolvePreferences({builtIns,pluginOptions:state.defaults,global})
return JSON.stringify({scopeKey:state.scopeKey??"global",preferenceScope:state.preferenceScope,canUseWorktreeScope:Boolean(state.scopeKey),favoriteMcpServers:state.document.user.favoriteMcpServers??[],mcpServerGroups:state.mcpServerGroups,mcpPresets:state.mcpPresets,persistMcp:active.behavior.persistMcp,selectedPersistMcp:selected.behavior.persistMcp,itemLimit:active.behavior.sectionItemLimits.mcp??0,selectedItemLimit:selected.behavior.sectionItemLimits.mcp??0,folderOverrides:{persistMcp:worktreeDocument?.behavior?.persistMcp!==undefined,itemLimit:worktreeDocument?.behavior?.sectionItemLimits?.mcp!==undefined
},desiredMcpStates:active.desiredMcpStates,warnings:state.warnings
})
}
async function snapshot(host,input){return serializeState(host,await readState(host,input))
}
async function apply(host,input,build){const state=await readState(host,input)
const change=build(state,input)
if(change){await state.store.update(change)
await state.store.flush()
}
return snapshot(host,input)
}
function presetStates(source){let value
try{value=JSON.parse(source)
} catch{throw new Error("Invalid MCP preset states")
}
const states=parseDesiredMcpStates(value)
if(Object.keys(states).length===0)
throw new Error("There are no MCP servers to save")
return states
}
function requireText(value,label){if(typeof value!=="string"||!value.trim())
throw new Error(`${label} is required`)
return value
}
async function stateRequest(host,input){return snapshot(host,input)
}
async function toggleFavoriteRequest(host,input){const server=requireText(input.server,"MCP server")
return apply(host,input,(state)=>{const next=!(state.document.user.favoriteMcpServers?.includes(server)??false)
return{user:{favoriteMcpServer:{name:server,favorite:next}}}})
}
async function setGroupRequest(host,input){const server=requireText(input.server,"MCP server")
const group=typeof input.group==="string"?input.group:undefined
if(group!==undefined&&group.trim().length===0)
throw new Error("Group name is required")
if(group!==undefined&&group.length>64)
throw new Error("Group names can contain at most 64 characters")
return apply(host,input,()=>({user:{mcpServerGroup:{name:server,group}}}))
}
async function setPersistMcpRequest(host,input){if(typeof input.value!=="boolean")
throw new Error("MCP persistence value is required")
return apply(host,input,(state)=>({target:selectedTarget(state.preferenceScope,state.activeTarget),behavior:{persistMcp:input.value}}))
}
async function setItemLimitRequest(host,input){if(typeof input.value!=="number"||!Number.isSafeInteger(input.value)||input.value<0)
throw new Error("Enter a non-negative whole number (0 for All)")
return apply(host,input,(state)=>({target:selectedTarget(state.preferenceScope,state.activeTarget),behavior:{sectionItemLimits:{mcp:input.value}}}))
}
async function savePresetRequest(host,input){const name=normalizePresetName(requireText(input.name,"Preset name"))
const states=presetStates(requireText(input.states,"Preset states"))
return apply(host,input,(state)=>{if(Object.keys(state.mcpPresets).some((candidate)=>candidate.toLocaleLowerCase()===name.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
if(Object.keys(state.mcpPresets).length>=50)
throw new Error("You can save at most 50 MCP presets")
return{user:{mcpPreset:{operation:"save",name,states}}}})
}
async function updatePresetRequest(host,input){const name=requireText(input.name,"Preset name")
const states=presetStates(requireText(input.states,"Preset states"))
return apply(host,input,(state)=>{if(!state.mcpPresets[name])
throw new Error("MCP preset no longer exists")
return{user:{mcpPreset:{operation:"update",name,states}}}})
}
async function renamePresetRequest(host,input){const current=requireText(input.name,"Preset name")
const next=normalizePresetName(requireText(input.next,"New preset name"))
return apply(host,input,(state)=>{if(!state.mcpPresets[current])
throw new Error("MCP preset no longer exists")
if(next.toLocaleLowerCase()!==current.toLocaleLowerCase()&&Object.keys(state.mcpPresets).some((candidate)=>candidate.toLocaleLowerCase()===next.toLocaleLowerCase()))
throw new Error("A preset with this name already exists")
return{user:{mcpPreset:{operation:"rename",name:next,previousName:current}}}})
}
async function deletePresetRequest(host,input){const name=requireText(input.name,"Preset name")
return apply(host,input,(state)=>{if(!state.mcpPresets[name])
throw new Error("MCP preset no longer exists")
return{user:{mcpPreset:{operation:"delete",name}}}})
}
async function clearMcpStatesRequest(host,input){return apply(host,input,(state)=>({target:selectedTarget(state.preferenceScope,state.activeTarget),clearMcp:true,...state.preferenceScope==="global"&&{clearAllMcp:true}}))
}
async function setDesiredMcpStateRequest(host,input){const scope=requireText(input.scope,"Preference scope")
const server=requireText(input.server,"MCP server")
if(input.state!=="enabled"&&input.state!=="disabled")
throw new Error("Invalid MCP desired state")
return apply(host,input,()=>({target:targetForScope(scope),mcp:{name:server,state:input.state}}))
}
async function setDesiredMcpStatesRequest(host,input){const scope=requireText(input.scope,"Preference scope")
const states=parseDesiredMcpStates(presetStates(requireText(input.states,"Preset states")))
return apply(host,input,()=>({target:targetForScope(scope),mcp:{states}}))
}
async function setupMcpDeckPreferencesServer(host){const rpc=await host.rpc.register(McpDeckPreferencesRpc,{state:(input)=>stateRequest(host,input),toggleFavorite:(input)=>toggleFavoriteRequest(host,input),setGroup:(input)=>setGroupRequest(host,input),setPersistMcp:(input)=>setPersistMcpRequest(host,input),setItemLimit:(input)=>setItemLimitRequest(host,input),savePreset:(input)=>savePresetRequest(host,input),updatePreset:(input)=>updatePresetRequest(host,input),renamePreset:(input)=>renamePresetRequest(host,input),deletePreset:(input)=>deletePresetRequest(host,input),clearMcpStates:(input)=>clearMcpStatesRequest(host,input),setDesiredMcpState:(input)=>setDesiredMcpStateRequest(host,input),setDesiredMcpStates:(input)=>setDesiredMcpStatesRequest(host,input)
})
return()=>rpc.dispose()
}
var server_plugin_default=Plugin.define({id:"opencode-mcp-deck.todo-server",async setup(host){const [defaults,preferences]=await Promise.all([setupMcpDefaultsServer(host),setupMcpDeckPreferencesServer(host)])
return async ()=>{await Promise.allSettled([defaults(),preferences()])
}}})
export{server_plugin_default as default
}