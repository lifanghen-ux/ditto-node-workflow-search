import assert from 'node:assert/strict';
import test from 'node:test';
import {createToolProgressTracker} from '../official-agent/progress.js';
import {transformOfficialData} from '../official-agent/helpers.js';
import {automationProgressController} from '../official-agent/progress-controller.js';

const call={name:'api_fetch',arguments:{method:'PUT',url:'https://service.invalid/links/a',params:null,body:null}};
const result=(body:any)=>({status:'success',source:'api_fetch',callId:'actual-call',content:JSON.stringify(body)});
test('host progress counts real repeated domain errors, not successful transport or candidate claims',()=>{
 const tracker=createToolProgressTracker();
 assert.throws(()=>tracker.latest(call),/latest actually executed/);
 for(let count=1;count<=3;count++){
  tracker.record(call,result({error:{code:404,message:'No handler'}}));
  assert.equal(tracker.latest(call).consecutiveEquivalentFailures,count);
  assert.equal(tracker.latest(call).consecutiveEquivalentFailures,count,'reading does not create another execution');
 }
 const cosmetic={...call,arguments:{...call.arguments,params:'{}',body:'{}'}};
 tracker.record(cosmetic,result({error:{message:'No handler',code:404}}));
 assert.equal(tracker.latest(cosmetic).consecutiveEquivalentFailures,4);
 assert.equal(cosmetic.arguments.body,'{}','arguments reach the world unchanged');
 assert.throws(()=>tracker.latest(call),/exact arguments/);
 tracker.record(call,result({error:{code:404,message:'Different resource missing'}}));assert.equal(tracker.latest(call).consecutiveEquivalentFailures,1);
 tracker.record(call,result({}));assert.equal(tracker.latest(call).consecutiveEquivalentFailures,0);
 tracker.record(call,result({error:{code:404,message:'No handler'}}));assert.equal(tracker.latest(call).consecutiveEquivalentFailures,1);
 assert.throws(()=>createToolProgressTracker().latest(call),/latest actually executed/,'resources do not cross tasks');
});

test('compaction retains exact last decision/observation, with authoritative counts and no completion inference',()=>{
 const tracker=createToolProgressTracker();let history:any[]=[{role:'user',content:'Original public task'}];
 const decision={done:false,tool:call.name,arguments:call.arguments};
 for(let count=1;count<=4;count++){
  const observed=result({error:{code:404,message:'No handler'}});tracker.record(call,observed);
  const value={...observed,message:{role:'tool',content:observed.content}};
  const next=transformOfficialData({operation:'tool-history-progress',tool:call.name,decision,value,history,evidence:JSON.stringify(value)},tracker);
  history=next.history;assert.equal(next.complete,false);assert.equal(next.progress.stalled,count>=2);
  assert.equal(history.length,3);assert.deepEqual(JSON.parse(history[1].content),decision);
  assert(history[2].content.startsWith(JSON.stringify(value)));assert.equal(history[2].metadata.frameworkProgress.consecutiveEquivalentFailures,count);
 }
 const before=tracker.latest(call);
 transformOfficialData({operation:'tool-history-progress',tool:call.name,decision,value:{source:call.name,status:'success',message:{}},history,evidence:'public evidence'},tracker);
 assert.deepEqual(tracker.latest(call),before,'transform calls cannot forge more actual tool executions');
 assert.throws(()=>transformOfficialData({operation:'tool-history-progress',tool:call.name,decision,value:{source:call.name,status:'success',message:{}},history,evidence:'public evidence'}),/host execution tracker/);
});

test('historical progress controller cannot run local graph nodes',()=>{
 assert.throws(()=>automationProgressController(),/controller is retired/);
});
