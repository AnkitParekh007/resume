// Deterministic public-profile evidence. No network, storage, scoring or inferred qualifications.
export const MAX_INPUT = 12000;
const EVIDENCE=Object.freeze([
 {id:'angular',label:'Angular',terms:[/\bangular\b/i],detail:'Enterprise frontend architecture and data-intensive workflows.',href:'/#stack'},
 {id:'react',label:'React / Next.js',terms:[/\breact\b/i,/\bnext\.js\b/i],detail:'Production frontend engineering at Forto and enterprise applications.',href:'/#work'},
 {id:'typescript',label:'TypeScript',terms:[/\btypescript\b/i],detail:'Typed application architecture and interfaces.',href:'/#stack'},
 {id:'node',label:'Node.js / NestJS',terms:[/\bnode(?:\.js)?\b/i,/\bnestjs\b/i],detail:'Backend integration and application boundaries.',href:'/#stack'},
 {id:'rag',label:'Retrieval-augmented generation',terms:[/\brag\b/i,/\bretrieval[- ]augmented\b/i],detail:'Retrieval-backed enterprise assistant workflows.',href:'/#selected'},
 {id:'mcp',label:'Model Context Protocol',terms:[/\bmcp\b/i,/\bmodel context protocol\b/i],detail:'Tool integration and scoped execution patterns.',href:'/#stack'},
 {id:'agent',label:'Agentic AI / orchestration',terms:[/\bagent(?:s|ic)?\b/i,/\borchestration\b/i,/\bllm\b/i],detail:'Agent lifecycle, model routing and governed tools.',href:'/#focus'},
 {id:'eval',label:'Evaluation / governance',terms:[/\beval(?:s|uation|uations)?\b/i,/\bguardrails?\b/i,/\bhuman[- ]in[- ]the[- ]loop\b/i],detail:'Release gates, approval boundaries and auditability.',href:'/#approach'},
 {id:'customer',label:'Customer-facing delivery',terms:[/\bcustomer(?:s|[- ]facing)?\b/i,/\bforward[- ]deployed\b/i,/\bstakeholder(?:s)?\b/i],detail:'Discovery, solution delivery, feedback and adoption.',href:'/#approach'},
 {id:'ci',label:'CI/CD and testing',terms:[/\bci\s*\/\s*cd\b/i,/\bplaywright\b/i,/\bgithub actions\b/i],detail:'Automated delivery and browser testing.',href:'/#stack'}
]);
export function findEvidence(value){
 if(typeof value!=='string')throw new TypeError('Job description must be text');
 const input=value.slice(0,MAX_INPUT).trim();
 return EVIDENCE.filter(item=>item.terms.some(term=>term.test(input))).map(({id,label,detail,href})=>({id,label,detail,href}));
}
