import {Plugin} from "@opencode/plugin"
import {randomUUID} from "crypto"
import {lstat,mkdir,readFile,rename,rmdir,unlink,writeFile} from "fs/promises"
import {dirname,join} from "path"
var SIDEBAR_SECTIONS=["limits","todo","subagents","skills","quick_actions","lsp","mcp","code_mode"]
var QUICK_ACTION_IDS=["session.rename","session.timeline","session.copy","session.export","session.compact","session.list","session.new","session.fork","messages.copy","session.first","session.last","session.messages_last_user","session.message.next","session.message.previous","permission.mode"]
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
function record(value){if(!value||typeof value!=="object"||Array.isArray(value))
return
return value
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
function parseMcpServerGroups(value){const input=record(value)
if(!input)
return{}
return Object.fromEntries(Object.entries(input).flatMap(([server,rawGroup])=>{const group=typeof rawGroup==="string"?rawGroup.trim().slice(0,64):""
return server.trim()&&group?[[server,group]]:[]
}))
}
function parseWorkspaceProfiles(value){return Object.fromEntries(Object.entries(record(value)??{}).flatMap(([layout,rawMcp])=>{const layoutName=layout.trim().slice(0,64)
const mcpName=typeof rawMcp==="string"?rawMcp.trim().slice(0,64):""
return layoutName&&mcpName?[[layoutName,mcpName]]:[]
}).slice(0,50))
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
var text={type:"string",minLength:1,maxLength:1e6}
var McpDeckProfilesRpc={id:"opencode-mcp-deck.profiles",methods:{defaults:{input:{type:"object",properties:{sessionID:text},additionalProperties:false},output:{type:"string",maxLength:1e6}},preview:{input:{type:"object",properties:{sessionID:text,name:text,source:text,replace:{type:"boolean"}},required:["sessionID","name","source"],additionalProperties:false
},output:{type:"object",properties:{token:text,after:text,file:text},required:["token","after","file"],additionalProperties:false
}},save:{input:{type:"object",properties:{sessionID:text,token:text},required:["sessionID","token"],additionalProperties:false
},output:{type:"object",properties:{file:text},required:["file"],additionalProperties:false}}},events:{}}
var McpDeckDefaultsRpc={id:McpDeckProfilesRpc.id,methods:{defaults:McpDeckProfilesRpc.methods.defaults},events:{}};
import {readFile as readFile2} from "fs/promises"
import {homedir} from "os"
import {join as join2} from "path"
async function readServerConfiguredDefaults(host,project){const warnings=[]
async function read(path,label){try{const source=await readFile2(path,"utf8")
if(source.length>1e6)
throw new Error("Configuration is too large")
return parseConfiguredDefaults(JSON.parse(source))
} catch(error){if(!error||typeof error!=="object"||!("code" in error)||error.code!=="ENOENT")
warnings.push(`${label} could not be loaded. Check its JSON and permissions, then reload MCP Deck preferences.`)
return
}}
const configRoot=process.env.XDG_CONFIG_HOME??join2(homedir(),".config")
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
var server_plugin_default=Plugin.define({id:"opencode-mcp-deck.todo-server",async setup(host){return setupMcpDefaultsServer(host)
}})
export{server_plugin_default as default
}