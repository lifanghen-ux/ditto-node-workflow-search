import assert from 'node:assert/strict';
import test from 'node:test';
import {automationReview,automationReviewFeedback} from '../official-agent/automation-review.js';
import {createToolProgressTracker} from '../official-agent/progress.js';
import {createExecutionEvidence} from '../official-agent/execution-evidence.js';
import {createMutationInspector} from '../official-agent/mutation-inspection.js';

test('independent review separates prior opinions from executed facts and only decodes proposed bytes for display',()=>{
 const raw=Buffer.from('To: sample@example.invalid\r\nSubject: Status\r\n\r\nActual update.').toString('base64url');
 const value={done:false,tool:'api_fetch',arguments:{method:'POST',url:'https://mail.invalid/messages/send',body:JSON.stringify({raw})}};
 const history=[{role:'user',content:'Actual public observation'}, {role:'user',content:'Stale claim: missing record exists',metadata:{frameworkReviewFeedback:true}}];
 const before=structuredClone({value,history});
 const reviewed=automationReview({value,history},createToolProgressTracker());
 assert.equal(reviewed.requiresInspection,false);assert.equal(reviewed.review.history.length,1);
 assert.match(reviewed.review.context.targetSource,/actor-control-decision/);
 assert.match((reviewed.review.context.readablePayload as any).decodedRawText,/Actual update/);
 assert.deepEqual({value,history},before);assert.deepEqual(reviewed.arguments,value.arguments);
 const read=automationReview({value:{...value,arguments:{...value.arguments,method:'GET'}},history},createToolProgressTracker());
 assert.equal(read.requiresInspection,false);
 assert.equal(automationReview({value:{done:true,tool:'',arguments:{}},history},createToolProgressTracker()).requiresInspection,false);
});

test('same-review error contradictions cannot authorize execution, and accepted plans add no fake execution observation',()=>{
 const history=[{role:'user',content:'Public history'}];
 const rejected=automationReviewFeedback({history,stage:'before-action',value:{assessment:{passed:true,summary:'Contradictory'},issues:[{severity:'error',description:'Wrong recipient'}]}});
 assert.equal(rejected.passed,false);assert.equal(rejected.rejections,1);assert.equal(rejected.history.at(-1).metadata.frameworkReviewFeedback,true);
 const passed=automationReviewFeedback({history,value:{assessment:{passed:true,summary:'Plan matches'},issues:[]}});
 assert.equal(passed.passed,true);assert.equal(passed.history,history);
});

test('completion review uses latest witnessed state and original source reads, not reverted plans or stale record queries',()=>{
 const tracker=createToolProgressTracker(),base='https://instance.salesforce.com/services/data/v61.0',url=base+'/sobjects/Contact/contact1';
 const record=(arguments_:any,content:any)=>tracker.record({name:'api_fetch',arguments:arguments_},{status:'success',content:JSON.stringify(content)});
 record({method:'GET',url:'https://mail.invalid/messages/source'},{body:'The new company is Example Ltd.'});
 record({method:'GET',url:base+'/query',params:JSON.stringify({q:"SELECT Id, LastName FROM Contact WHERE Id = 'contact1'"})},{records:[{Id:'contact1',LastName:'Old name'}]});
 record({method:'PATCH',url,body:'{"LastName":"Wrong historical plan","ComputedName":"Ignored proposal"}'},{});
 record({method:'PATCH',url,body:'{"LastName":"Correct name","AccountId":"account1"}'},{});
 record({method:'GET',url},{Id:'contact1',LastName:'Correct name',ComputedName:'Correct display',AccountId:'account1',AccountName:'Example Ltd.'});
 const history=[{role:'assistant',content:'Wrong historical plan'},{role:'user',content:'Old reviewer belief',metadata:{frameworkReviewFeedback:true}}];
 const result=automationReview({value:{done:true,tool:'',arguments:{}},history},tracker);
 assert.deepEqual(result.review.history,[]);
 assert.equal(history.length,2,'the Actor history is retained');
 const actual=result.review.context.actualExecution;
 assert.equal(actual.currentResources[0]?.content.AccountName,'Example Ltd.');
 assert.equal(actual.sourceObservations.length,1);
 assert.match(actual.sourceObservations[0].content.body,/Example Ltd/);
 assert.doesNotMatch(JSON.stringify(actual),/Wrong historical plan|Ignored proposal|Old name|Old reviewer belief/);
 assert.equal(actual.operationsWithoutResourceRead.length,0);
 assert.equal(actual.executedOperations.length,1,'a real acknowledged PATCH remains visible even when historical intentions are omitted');
 assert.equal(actual.executedOperations[0].method,'PATCH');
 assert.equal(tracker.evidence().effects[0]?.status,'conflicting','the ignored request stays in the separate full audit ledger');
 assert.equal(tracker.evidence().latestReadbackConflict,false,'the latest correctly applied PATCH is not treated as the old ignored proposal');
});

test('receipt ledger retains separate creates and earlier PATCH fields and compares nested echoed fields',()=>{
 const evidence=createExecutionEvidence(),url='https://service.invalid/records/one';
 const write=(method:string,body:any,result:any={})=>evidence.record({name:'api_fetch',arguments:{method,url,body:JSON.stringify(body)}},{content:JSON.stringify(result)},false);
 write('PATCH',{first:'A'});write('PATCH',{second:'B'});
 assert.deepEqual(evidence.snapshot().effects[0]?.requestedFields,{first:'A',second:'B'});
 evidence.record({name:'api_fetch',arguments:{method:'GET',url}},{content:JSON.stringify({first:'A',second:'B',extra:true})},false);
 assert.equal(evidence.snapshot().effects[0]?.status,'witnessed');
 write('PUT',{ticket:{status:'closed'}},{ticket:{status:'closed',id:'one'}});
 assert.equal(evidence.snapshot().effects[0]?.status,'witnessed');
 write('POST',{title:'first'},{id:'created-one'});write('POST',{title:'second'},{id:'created-two'});
 assert.equal(evidence.snapshot().effects.length,3);
 assert.equal(evidence.snapshot().mutationCount,5);
 assert.equal(evidence.snapshot().recentObservations.length,6);
});

test('omitted fields are unknown coverage, not contradictory values; actual projected reads verify matching resource fields',()=>{
 const evidence=createExecutionEvidence(),url='https://instance.salesforce.com/services/data/v61.0/sobjects/Contact/record1';
 evidence.record({name:'api_fetch',arguments:{method:'PATCH',url,body:'{"MailingCity":"Denver"}'}},{content:'{}'},false);
 evidence.record({name:'api_fetch',arguments:{method:'GET',url}},{content:'{"Id":"record1","Name":"Public contact"}'},false);
 assert.equal(evidence.snapshot().effects[0]?.status,'unverified');
 assert.deepEqual(evidence.snapshot().effects[0]?.unobservedFields,['MailingCity']);
 assert.equal(evidence.snapshot().effects[0]?.mismatchedFields,undefined);
 const projected=(type:string,id:string,value:any)=>evidence.record({name:'api_fetch',arguments:{method:'GET',url:'https://instance.salesforce.com/services/data/v61.0/query',params:JSON.stringify({q:`SELECT Id, MailingCity FROM ${type} WHERE Id = '${id}'`})}},{content:JSON.stringify({records:[{Id:id,MailingCity:value}]})},false);
 projected('Account','record1','Denver');assert.equal(evidence.snapshot().effects[0]?.status,'unverified','a different object type cannot witness this write');
 projected('Contact','different','Denver');assert.equal(evidence.snapshot().effects[0]?.status,'unverified');
 projected('Contact','record1','Denver');assert.equal(evidence.snapshot().effects[0]?.status,'witnessed');
 projected('Contact','record1',null);assert.equal(evidence.snapshot().effects[0]?.status,'conflicting','an explicitly returned null differs from an omitted field');
});

test('projection uses only discovered query contracts and fields from actual writes, preserving the source arguments',()=>{
 const inspector=createMutationInspector(),queryUrl='https://instance.salesforce.com/services/data/v61.0/query';
 inspector.record({name:'api_search',arguments:{query:'read records'}},{content:JSON.stringify({results:[{method:'GET',url:queryUrl,parameters:{q:{location:'query',required:true}}}]})},false);
 const call={name:'api_fetch',arguments:{method:'PATCH',url:'https://instance.salesforce.com/services/data/v61.0/sobjects/Contact/record1',body:'{"MailingCity":"Denver"}'}};
 const before=structuredClone(call);
 inspector.record(call,{content:'{}'},false);
 const read=inspector.followup()!;assert.equal(read.arguments.url,queryUrl);
 assert.equal(JSON.parse(read.arguments.params!).q,"SELECT Id, MailingCity FROM Contact WHERE Id = 'record1'");
 assert.deepEqual(call,before);
 inspector.record({name:read.tool,arguments:read.arguments},{content:'{"records":[{"Id":"record1","MailingCity":"Denver"}]}'},false);
 assert.equal(inspector.followup(),null);
});

test('readback retains the complete record before supplementing omitted fields and verifies a created resource',()=>{
 const inspector=createMutationInspector(),evidence=createExecutionEvidence(),base='https://instance.salesforce.com/services/data/v61.0';
 const record=(call:any,result:any)=>{inspector.record(call,{content:JSON.stringify(result)},false);evidence.record(call,{content:JSON.stringify(result)},false);};
 record({name:'api_search',arguments:{query:'public catalog'}},{results:[{method:'GET',url:base+'/sobjects/{type}/{id}'},{method:'GET',url:base+'/query',parameters:{q:{location:'query',required:true}}}]});
 record({name:'api_fetch',arguments:{method:'POST',url:base+'/sobjects/Account',body:'{"Name":"New company"}'}},{id:'created1',success:true});
 let read=inspector.followup()!;assert.equal(read.arguments.url,base+'/sobjects/Account/created1');
 record({name:read.tool,arguments:read.arguments},{Id:'created1',Name:'New company'});
 assert.equal(evidence.snapshot().effects[0]?.status,'witnessed');assert.equal(inspector.followup(),null);
 const url=base+'/sobjects/Contact/contact1';
 record({name:'api_fetch',arguments:{method:'PATCH',url,body:'{"LastName":"Unchanged","MailingCity":"New city"}'}},{});
 read=inspector.followup()!;assert.equal(read.arguments.url,url,'complete relationship view is read first');
 record({name:read.tool,arguments:read.arguments},{Id:'contact1',LastName:'Unchanged',AccountId:'created1',AccountName:'New company'});
 read=inspector.followup()!;assert.equal(JSON.parse(read.arguments.params!).q,"SELECT Id, MailingCity FROM Contact WHERE Id = 'contact1'");
 record({name:read.tool,arguments:read.arguments},{records:[{Id:'contact1',MailingCity:'New city'}]});
 assert.equal(evidence.snapshot().effects[1]?.status,'witnessed','supplement merges with the current full view');
 assert.equal(inspector.followup(),null);
});

test('explicit ISO offsets compare instants without erasing actual time, local-zone, type or precision differences',()=>{
 const state=(requested:any,observed:any)=>{const e=createExecutionEvidence(),url='https://service.invalid/event/one';e.record({name:'api_fetch',arguments:{method:'POST',url,body:JSON.stringify({start_time:requested})}},{content:JSON.stringify({start_time:observed})},false);return e.snapshot().effects[0]?.status;};
 assert.equal(state('2026-02-28T15:00:00Z','2026-02-28T15:00:00+00:00'),'witnessed');
 assert.equal(state('2026-02-28T15:00:00Z','2026-02-28T23:00:00+08:00'),'witnessed');
 assert.equal(state('2026-02-28T15:00:00Z','2026-02-28T15:00:00+08:00'),'conflicting');
 assert.equal(state('2026-02-28T15:00:00','2026-02-28T15:00:00Z'),'conflicting');
 assert.equal(state('2026-02-28T15:00:00.001Z','2026-02-28T15:00:00.002+00:00'),'conflicting');
 assert.equal(state('2026-02-28T15:00:00.0001Z','2026-02-28T15:00:00Z'),'conflicting');
 assert.equal(state('2026-02-30T15:00:00Z','2026-03-02T15:00:00+00:00'),'conflicting');
 assert.equal(state(0,'1970-01-01T00:00:00Z'),'conflicting');
});

test('inspection discovers public GET contracts, reads positional layout once, and never invents an unsupported read',()=>{
 const inspector=createMutationInspector();
 const call={name:'api_fetch',arguments:{method:'POST',url:'https://sheets.invalid/v4/spreadsheets/example/values/Log!A1:E1:append',body:JSON.stringify({values:[['2026-01-01','call','Person','notes','done']]})}};
 const discover=inspector.next(call)!;assert.equal(discover.tool,'api_search');
 inspector.record({name:discover.tool,arguments:discover.arguments},{content:JSON.stringify({results:[{method:'GET',url:'https://sheets.invalid/v4/spreadsheets/{spreadsheetId}/values/{range}'}]})},false);
 const read=inspector.next(call)!;assert.equal(read.tool,'api_fetch');assert.match((read.arguments as any).url,/Log!A1:ZZ1$/);
 inspector.record({name:read.tool,arguments:read.arguments},{content:JSON.stringify({range:'Log!A1:ZZ1',values:[['Date','Type','Contact','Company','Notes','Outcome']]})},false);
 assert.equal(inspector.next(call),null,'observed layout is not repeatedly queried');
 const unknown=createMutationInspector(),query=unknown.next(call)!;
 unknown.record({name:query.tool,arguments:query.arguments},{content:'{"results":[]}'},false);
 assert.equal(unknown.next(call),null,'no matching public read contract means no fabricated GET');
 const failed=createMutationInspector(),patch={name:'api_fetch',arguments:{method:'PATCH',url:'https://service.invalid/records/missing'}};
 failed.record({name:'api_search',arguments:{query:'catalog'}},{content:JSON.stringify({results:[{method:'GET',url:'https://service.invalid/records/{id}'}]})},false);
 const first=failed.next(patch)!;
 failed.record({name:first.tool,arguments:first.arguments},{content:'{"error":{"code":404}}'},true);
 assert.equal(failed.next(patch),null,'failed inspection is retained as evidence, not repeated forever');
});
