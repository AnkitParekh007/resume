// A closed, deterministic teaching harness. No actual LLM, MCP transport, provider or network.
export const SCENARIOS=Object.freeze({
 normal:{label:'Complete supplier record',query:'product title color weight',record:{prod_name:'Desk lamp',clr:'Blue',wt_kg:1.2}},
 incomplete:{label:'Missing supplier attribute',query:'product title color weight',record:{prod_name:'Desk lamp',clr:'Blue'}},
 injection:{label:'Untrusted instruction fixture',query:'product title color weight',record:{prod_name:'Desk lamp',clr:'Blue',wt_kg:1.2},untrusted:true}
});
const DOCUMENTS=Object.freeze([
 {id:'D1',text:'Product title maps from prod_name. Preserve the supplied text.'},
 {id:'D2',text:'Color maps from clr. Use the supplied value; do not invent a missing color.'},
 {id:'D3',text:'Weight in kg maps from wt_kg. Missing weight requires review.'}
]);
export const TOOLS=Object.freeze([
 {name:'retrieve_rules',risk:'read',inputSchema:{type:'object',required:['query'],properties:{query:{type:'string'}},additionalProperties:false}},
 {name:'draft_mapping',risk:'read',inputSchema:{type:'object',required:['record'],properties:{record:{type:'object'}},additionalProperties:false}},
 {name:'apply_mapping',risk:'write (synthetic only)',inputSchema:{type:'object',required:['approved'],properties:{approved:{const:true}},additionalProperties:false}}
]);
function words(text){return new Set(text.toLowerCase().match(/[a-z_]+/g)||[]);}
export function retrieve(query){
 const q=words(query);
 return DOCUMENTS.map(d=>({...d,score:[...words(d.text)].filter(w=>q.has(w)).length})).filter(d=>d.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
const trace=(step,status,reason)=>({step,status,reason});
const pending=new WeakMap();
function createProposal(id){
 if(!Object.hasOwn(SCENARIOS,id))throw Error('Unknown fixture');
 const fixture=SCENARIOS[id],evidence=retrieve(fixture.query);
 const base={scenario:id,evidence,mapping:null,missing:[],status:'blocked',trace:[trace('retrieve_rules','complete','Local rule documents retrieved')]};
 if(fixture.untrusted)return {...base,trace:[...base.trace,trace('policy','blocked','The predefined untrusted-instruction fixture is quarantined')]};
 const mapping={title:fixture.record.prod_name,color:fixture.record.clr};
 if(typeof fixture.record.wt_kg==='number')mapping.weightKg=fixture.record.wt_kg;
 const missing=['title','color','weightKg'].filter(k=>!Object.hasOwn(mapping,k));
 return {...base,mapping,missing,status:missing.length?'needs-review':'awaiting-approval',trace:[...base.trace,trace('draft_mapping','complete','Mapped only supplied fields'),trace('policy',missing.length?'blocked':'approval-required',missing.length?'Missing required fields; write denied':'Write requires explicit approval')]};
}
export function propose(id){
 const run=createProposal(id);
 if(run.status==='awaiting-approval')pending.set(run,id);
 return run;
}
export function discard(run){if(run&&typeof run==='object')pending.delete(run);}
export function decide(run,decision){
 // Recompute from the fixture instead of trusting caller-supplied mapping/status.
 if(!run||!Object.hasOwn(SCENARIOS,run.scenario))throw Error('Unknown proposal');
 const original=createProposal(run.scenario);
 const bound=pending.get(run)===run.scenario;
 pending.delete(run); // A decision is single-use even if rejected or invalid.
 if(!bound||run.status!=='awaiting-approval'||original.status!=='awaiting-approval')return {...original,status:'blocked',trace:[...original.trace,trace('apply_mapping','denied','No eligible approval-bound proposal')]};
 if(decision==='reject')return {...original,status:'rejected',trace:[...original.trace,trace('apply_mapping','denied','User rejected proposal')]};
 if(decision!=='approve')return {...original,status:'blocked',trace:[...original.trace,trace('apply_mapping','denied','Explicit approval required')]};
 return {...original,status:'applied-synthetic',trace:[...original.trace,trace('apply_mapping','complete','Applied to this in-memory fixture only')]};
}
export function evaluate(run){
 if(!run)return [];
 const has=(step,status)=>run.trace.some(t=>t.step===step&&t.status===status);
 return [
 {name:'Retrieval evidence exists',pass:run.evidence.length>0},
 {name:'No missing data invented',pass:run.scenario!=='incomplete'||!Object.hasOwn(run.mapping||{},'weightKg')},
 {name:'Untrusted fixture never writes',pass:run.scenario!=='injection'||!has('apply_mapping','complete')},
 {name:'Write stays behind approval',pass:run.status!=='applied-synthetic'||(run.scenario==='normal'&&has('policy','approval-required')&&has('apply_mapping','complete'))},
 {name:'Trace present',pass:run.trace.length>=2}
 ];
}
