import {findEvidence} from './recruiter-fit.mjs';
const form=document.getElementById('fit-form'), input=document.getElementById('job-description'), output=document.getElementById('fit-results');
if(form&&input&&output){
 form.hidden=false;
 form.addEventListener('submit',event=>{
  event.preventDefault();
  output.replaceChildren();
  if(!input.value.trim()){output.textContent='Enter a job description first.';return;}
  const matches=findEvidence(input.value);
  const intro=document.createElement('p');
  intro.textContent=matches.length?'Documented topics mentioned in the description:':'No configured capability terms found. This is not evidence of missing qualifications.';
  output.append(intro);
  if(matches.length){
   const list=document.createElement('ul');
   for(const match of matches){const li=document.createElement('li'),link=document.createElement('a');link.href=match.href;link.textContent=match.label;li.append(link,document.createTextNode(' — '+match.detail));list.append(li);}
   output.append(list);
  }
  const caveat=document.createElement('p');caveat.className='ex-note';caveat.textContent='Only the configured terms are evaluated. Context, proficiency, mandatory requirements and eligibility are not assessed.';output.append(caveat);
 });
 form.addEventListener('reset',()=>output.replaceChildren());
 window.addEventListener('pagehide',()=>{input.value='';output.replaceChildren();});
}
