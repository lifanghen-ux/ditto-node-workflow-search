import { randomUUID,createHash } from 'node:crypto';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fail=message=>({status:'failed',content:message,error:{code:'ADAPTER_ERROR',message}});
const sendPath=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.hostname==='gmail.googleapis.com'&&!x.username&&!x.password&&/^\/gmail\/v1\/users\/[^/]+\/messages\/send$/.test(x.pathname)}catch{return false}};
export function createAdapters({tools,reference=false,structured=false,record=async()=>{}}){
 if(!reference&&!structured)return {tools,markVisible(){},dispose(){},refs:new Map()};
 const refs=new Map();let visible=new Set();
 function markVisible(input){visible=new Set();for(const m of input.messages){if(m.role!=='tool'||m.metadata?.name!=='base64_encode'||(typeof m.metadata?.actionRequestId!=='string'||!m.metadata.actionRequestId.trim()))continue;try{const value=JSON.parse(typeof m.content==='string'?m.content:JSON.stringify(m.content));const item=refs.get(value.encoded_ref);if(item&&value.encoded===item.raw){if(item.callId&&item.callId!==m.metadata.actionRequestId)continue;item.callId=m.metadata.actionRequestId;visible.add(value.encoded_ref)}}catch{}}}
 const adapted=tools.map(tool=>{if(!['api_fetch','base64_encode'].includes(tool.name))return tool;
  if(tool.name==='base64_encode'&&reference)return {...tool,async execute(args,ctx){const result=await tool.execute(args,ctx);if(result.status==='success'&&typeof args.text==='string'&&typeof result.content==='string'&&/^[A-Za-z0-9_=-]*$/.test(result.content)&&Buffer.from(result.content,'base64url').equals(Buffer.from(args.text,'utf8'))){const ref=randomUUID(),raw=result.content;refs.set(ref,{raw,sha256:createHash('sha256').update(Buffer.from(raw,'base64url')).digest('hex')});return {...result,content:JSON.stringify({encoded:raw,encoded_ref:ref})}}return result}};
  if(tool.name!=='api_fetch')return tool;
  const schema=structured?{...tool.inputSchema,properties:{...tool.inputSchema.properties,params:{anyOf:[{type:'object'},{type:'null'}]},body:{anyOf:[{type:'object'},{type:'array'},{type:'string'},{type:'number'},{type:'boolean'},{type:'null'}]}}}:{...tool.inputSchema};
  if(reference)schema.properties={...schema.properties,encoded_raw_ref:{type:'string'}};
  return {...tool,inputSchema:schema,async execute(args,ctx){const original=structuredClone(args);let out={...args};try{
   if(!object(out)||!['method','url','params','body'].every(k=>own(out,k)))throw Error('Missing required fields');
   if(reference&&own(out,'encoded_raw_ref')){const id=out.encoded_raw_ref;if(typeof id!=='string'||!refs.has(id)||!visible.has(id))throw Error('Unknown or not-yet-visible encoded reference');if(out.method!=='POST'||!sendPath(out.url))throw Error('Reference requires Gmail send');let body=structured?out.body:JSON.parse(out.body);if(!object(body)||own(body,'raw'))throw Error('Reference requires object body without raw');out.body={...body,raw:refs.get(id).raw};delete out.encoded_raw_ref;if(!structured)out.body=JSON.stringify(out.body);}
   if(structured){if(out.params!==null&&!object(out.params))throw Error('params must be object or null');if(out.body!==null&&!['object','string','number','boolean'].includes(typeof out.body))throw Error('Invalid body');out.params=out.params===null?null:JSON.stringify(out.params);out.body=out.body===null?null:JSON.stringify(out.body);}
  }catch(e){await record({kind:'adapter-rejected',original,error:String(e)});return fail(String(e))}
  await record({kind:'adapter',original,adapted:out});return await tool.execute(out,ctx);}};
 });return {tools:adapted,markVisible,dispose(){refs.clear();visible.clear();},refs};
}
