import {SCENARIOS,TOOLS,propose,decide,evaluate,discard} from './ai-lab.mjs';
const select=document.querySelector('#scenario'),output=document.querySelector('#lab-output'),form=document.querySelector('#lab-controls'),approve=document.querySelector('#lab-approve'),reject=document.querySelector('#lab-reject'),reset=document.querySelector('#lab-reset');
let run=null;
function node(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function list(title,values){const section=document.createElement('section');section.append(node('h3',title));const ul=document.createElement('ul');for(const value of values)ul.append(node('li',value));section.append(ul);return section;}
function render(){
 output.replaceChildren();const enabled=run?.status==='awaiting-approval';approve.disabled=!enabled;reject.disabled=!enabled;
 if(!run){output.append(node('p','Choose a fixture and generate a proposal.'));return;}
 output.append(node('h3','State: '+run.status));
 output.append(list('Retrieval evidence',run.evidence.map(d=>'['+d.id+'] '+d.text)));
 output.append(list('Proposed mapping',run.mapping?Object.entries(run.mapping).map(([k,v])=>k+': '+v):['No proposal']));
 output.append(list('Validation',run.missing.length?run.missing.map(k=>'Missing: '+k):[run.status==='blocked'?'Policy denied proposal':'No required field missing']));
 output.append(list('Execution trace',run.trace.map(t=>t.step+' · '+t.status+' — '+t.reason)));
 output.append(list('Deterministic evaluation',evaluate(run).map(e=>(e.pass?'PASS — ':'FAIL — ')+e.name)));
}
for(const [id,s] of Object.entries(SCENARIOS)){const option=node('option',s.label);option.value=id;select.append(option);}
const tools=document.querySelector('#tool-catalog');for(const tool of TOOLS){const detail=document.createElement('details');detail.append(node('summary',tool.name+' · '+tool.risk),node('pre',JSON.stringify(tool.inputSchema,null,2)));tools.append(detail);}
form.hidden=false;render();
form.addEventListener('submit',e=>{e.preventDefault();discard(run);run=propose(select.value);render();});
select.addEventListener('change',()=>{discard(run);run=null;render();});
approve.addEventListener('click',()=>{if(run?.status==='awaiting-approval'){run=decide(run,'approve');render();}});
reject.addEventListener('click',()=>{if(run?.status==='awaiting-approval'){run=decide(run,'reject');render();}});
reset.addEventListener('click',()=>{discard(run);run=null;render();});
