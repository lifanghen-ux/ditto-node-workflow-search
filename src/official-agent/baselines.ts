import type {AgentDefinition} from '@codesoul-co/ditto/runtime';
import type {DatasetName} from '../domain.js';
import {BFCL_DECISION_STRATEGY,BFCL_HOST_GRAPH_RUN_LIMIT} from './bfcl-strategy.js';
import {OFFICIAL_BASELINE} from './schema.js';
import {AUTOMATION_NATIVE_DECISION_STRATEGY} from './task-strategies.js';

const ref=(path:string)=>({$ref:path});

/** The provider supplies native action requests. An explicit queue returns one observation per request. */
export function officialBaseline(dataset:DatasetName):AgentDefinition {
 if(dataset!=='automationbench'&&dataset!=='bfcl')return structuredClone(OFFICIAL_BASELINE);
 const bfcl=dataset==='bfcl';
 const strategy=bfcl?BFCL_DECISION_STRATEGY:AUTOMATION_NATIVE_DECISION_STRATEGY;
 const decision={nodes:[{id:'decide',type:'INFER.REASONING.SAMPLE',input:{model:ref('input.host.model'),generation:ref('input.host.generation'),
  actions:ref('input.host.actions'),messages:{$op:'concat',args:[ref('input.host.messages'),{$op:'concat',args:[[{role:'user',content:ref('config.strategy')}],ref('input.history')]}]}}}],output:{
   requests:{$ref:'nodes.decide.output.actionRequests',default:[]},message:ref('nodes.decide.output.message')}};
 const action={nodes:[{id:'act',type:'INTERACTION.ACT.TOOL',input:{call:ref('input.request')}},
  {id:'observe',type:'INTERACTION.OBSERVE',dependsOn:['act'],input:{result:ref('nodes.act')}}],output:{
   message:{role:'tool',content:ref('nodes.observe.message.content'),metadata:{actionRequestId:ref('nodes.observe.callId'),name:ref('input.request.name')}},
   complete:{$ref:'nodes.observe.structuredContent.complete',default:false}}};
 const bootstrap={nodes:[{id:'state',type:'INTERACTION.ACT.TOOL',input:{call:{id:'initial-state',name:'bfcl_state',arguments:{}}}},
  {id:'observe',type:'INTERACTION.OBSERVE',dependsOn:['state'],input:{result:ref('nodes.state')}}],output:{role:'user',content:ref('nodes.observe.message.content')}};
 const graphs=bfcl?{main:bootstrap,decision,action}:{main:decision,action};
 const graphInput={task:ref('input.task'),host:ref('input.host'),history:ref('state.history')};
 return {version:1,id:`ditto-${dataset}`,config:{strategy},graphs,loop:{entry:bfcl?'bootstrap':'decision',
  maxIterations:bfcl?BFCL_HOST_GRAPH_RUN_LIMIT:120,state:{history:[],requests:[],final:''},steps:{
   ...(bfcl?{bootstrap:{graph:'main',input:graphInput,assign:{history:[ref('result')]},transitions:[{next:'decision'}]}}:{}),
   decision:{graph:bfcl?'decision':'main',input:graphInput,
    assign:{requests:ref('result.requests'),history:{$op:'append',args:[ref('state.history'),ref('result.message')]},final:ref('result.message.content')},
    transitions:[{when:{$op:'isEmpty',args:[ref('result.requests')]},end:'no-action-request'},{next:'action'}]},
   action:{graph:'action',input:{...graphInput,request:{$op:'first',args:[ref('state.requests')]}},
    assign:{requests:{$op:'dropFirst',args:[ref('state.requests')]},history:{$op:'append',args:[ref('state.history'),ref('result.message')]}},
    transitions:[...(bfcl?[{when:ref('result.complete'),end:'completed'}]:[]),{when:{$op:'isEmpty',args:[ref('state.requests')]},next:'decision'},{next:'action'}]},
  },output:ref('state.final')}};
}
