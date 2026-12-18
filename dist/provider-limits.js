import {createCodexAppServerClient2,providerAccountIdentity,createProviderLimitsController2,createCodexQuotaAdapter2,createNativeQuotaAdapter,createOpenCodeUsageAdapter2,createProviderAccountSource,bindCodexAccount2,ProviderLimitsSection2
} from "./chunk-0b8e7yd9.js"
import"./chunk-g1wvkbk3.js";
function selectedV1Model(api){const route=api.route.current
const sessionID="params" in route?route.params?.sessionID:undefined
if(route.name!=="session"||typeof sessionID!=="string")
return
const model=api.state.session.get(sessionID)?.model
if(!model)
return
return{sessionID,providerID:model.providerID,modelID:model.id,...model.variant&&{variant:model.variant}}}
import {untrack} from "solid-js"
function createOpenCodeV2AccountSource(context,lifecycle){const location=()=>context.location??context.data.location.default()
return createProviderAccountSource({lifecycle,key:(model)=>JSON.stringify([model.providerID,location()]),async read(model,signal){if(!context.client.provider?.get||!context.client.credential?.list)
throw new Error("Account metadata unavailable")
const options={signal}
const [provider,credentials]=await Promise.all([context.client.provider.get({providerID:model.providerID,location:location()},options),context.client.credential.list(options)])
let connection=provider.data.id===model.providerID?providerAccountIdentity(provider.data,credentials):{status:"unavailable"}
if(connection.status==="unavailable"&&credentials.every((entry)=>!(entry.integrationID===provider.data.integrationID&&entry.active))&&provider.data.integrationID&&typeof context.client.integration?.get==="function"){const integration=await context.client.integration.get({integrationID:provider.data.integrationID,location:location()},options)
const active=integration.data.connections[0]
if(active?.type==="env"&&!active.status)
connection={status:"ready",id:`env:${active.name}`,method:"api",providerID:provider.data.canonical??provider.data.id
}}
return connection
},subscribe(invalidate){const events=["credential.switched","credential.updated","integration.updated","provider.updated","server.connected"]
const cleanups=events.map((event)=>context.data.on(event,(observation)=>untrack(()=>{const directory=observation?.location?.directory
if((event==="provider.updated"||event==="integration.updated")&&directory&&directory!==location().directory)
return
invalidate(event!=="provider.updated")
})))
return()=>{for(const cleanup of cleanups)
cleanup()
}}})
}
var commandName=(kind)=>kind==="model"?"model.list":"variant.list"
function createLimitsModelSelection(api,current,context){const sameTarget=(model)=>{const active=current()
return active?.sessionID===model.sessionID&&active.providerID===model.providerID&&active.modelID===model.modelID
}
const legacy=(model)=>api.state.provider?.find((provider)=>provider.id===model.providerID)
const variants=(model)=>context?context.ui.model?.variant?.list?.()??[]:Object.keys(legacy(model)?.models[model.modelID]?.variants??{})
const canOpen=(kind,model)=>{const command=api.keymap.getCommands().find((entry)=>entry.name===commandName(kind))
const enabled=typeof command?.enabled==="function"?command.enabled():command?.enabled!==false
return Boolean(command&&enabled&&sameTarget(model)&&(kind==="model"||variants(model).length>0))
}
return{names(model){if(context){const location=context.location??context.data.location.default()
const provider=context.data.location.provider?.list?.(location)?.find((entry)=>entry.id===model.providerID)
const item=context.data.location.model?.list?.(location)?.find((entry)=>entry.providerID===model.providerID&&entry.id===model.modelID)
return{provider:provider?.name??model.providerID,model:item?.name??model.modelID}}
const provider=legacy(model)
return{provider:provider?.name??model.providerID,model:provider?.models[model.modelID]?.name??model.modelID
}},variants,canOpen,open(kind,model){if(!canOpen(kind,model))
return false
return api.keymap.dispatchCommand(commandName(kind)).ok
}}}
function selectedV2Model(context){const route=context.ui.router.current()
const model=context.ui.model?.current?.()
if(route.type!=="session"||!model)
return
return{sessionID:route.sessionID,providerID:model.providerID,modelID:model.modelID,...model.variant&&{variant:model.variant}}}
function createProviderQuotaIntegration(api,preferences,version,context){const selectModel=()=>context?selectedV2Model(context):selectedV1Model(api)
const hostAccounts=context?createOpenCodeV2AccountSource(context,api.lifecycle.signal):undefined
const usage=context?createOpenCodeUsageAdapter2(context):undefined
const accountSource=hostAccounts&&{...hostAccounts,current(model){if(usage?.adapter.supports(model)){hostAccounts.suspend?.()
return usage.target(model)
}
return hostAccounts.current(model)
},refresh(model){if(usage?.adapter.supports(model)){hostAccounts.suspend?.()
return Promise.resolve()
}
return hostAccounts.refresh(model)
}}
const codex=createCodexQuotaAdapter2(createCodexAppServerClient2({version}),accountSource?.validate)
const native=context?createNativeQuotaAdapter(context):undefined
const controller=createProviderLimitsController2([...usage?[usage.adapter]:[],codex,...native?[native.adapter]:[]],()=>{const model=selectModel()
if(!model)
return
const selected=accountSource?.current(model)??model
return usage?.adapter.supports(model)?selected:bindCodexAccount2(selected,preferences)
},api.lifecycle.signal,accountSource&&(async ()=>{const model=selectModel()
if(model)
await accountSource.refresh(model)
}))
return{controller,codex,accountSource,selectModel,modelSelection:createLimitsModelSelection(api,selectModel,context)
}}
export{ProviderLimitsSection2 as ProviderLimitsSection,bindCodexAccount2 as bindCodexAccount,createCodexAppServerClient2 as createCodexAppServerClient,createCodexQuotaAdapter2 as createCodexQuotaAdapter,createOpenCodeUsageAdapter2 as createOpenCodeUsageAdapter,createOpenCodeV2AccountSource,createProviderLimitsController2 as createProviderLimitsController,createProviderQuotaIntegration,selectedV1Model
}