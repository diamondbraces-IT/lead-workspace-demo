'use strict';

// Recheck saved case state under a shared lock before submitting a reviewed change.
function commitLatestCaseState(form,change){
  const commit=()=>{
    if(!form.isConnected||!task.open)return;
    const latest=loadData();
    if(latest.reviewVersion===1)data=prepareWorkspace(latest);
    change();
  };
  if(navigator.locks)return navigator.locks.request('diamond-demo-cases',commit);
  commit();
}

function showPlanRequests(cases){
  const eligible=cases.filter(l=>treatmentState(l)==='Request plan'&&!openPlanRequest(l));
  const single=cases.length===1;
  const title=single?'Contact doctor':'Request doctor plans';
  if(single&&!eligible.length){
    const lead=cases[0],pending=openPlanRequest(lead);
    taskView(title,`<p>${safe(lead.name)} · ${safe(treatmentState(lead))}</p>${pending?`<button class="button" data-review-request="${safe(pending.id)}">Open demo doctor request</button>`:''}`);
    return;
  }
  const patients=single?`<p class="dialog-context">${safe(cases[0].name)}</p>`:
    `<p class="dialog-context">${eligible.length} of ${cases.length} selected leads need a doctor’s plan.</p>
    <ul class="plan-recipients">${cases.map(l=>{
      const ready=eligible.includes(l);
      return `<li><span><strong>${safe(l.name)}</strong>${ready?`<small>${safe(treatingDoctor(l))}</small>`:''}</span>
        <span class="plan-outcome">${ready?'Will send':openPlanRequest(l)?'Already requested':safe(treatmentState(l))}</span></li>`;
    }).join('')}</ul>`;
  if(!eligible.length){
    taskView(title,patients+'<div class="dialog-actions"><button class="button" data-dismiss>Done</button></div>');
    return;
  }
  const recipient=single?`<label>To<input readonly value="${safe(treatingDoctor(cases[0]))}"></label>`:'';
  const submit=single?'Send request':`Send ${eligible.length} ${eligible.length===1?'request':'requests'}`;
  taskView(title,`${patients}<form data-task="doctor" data-ids="${eligible.map(l=>l.id).join(',')}" data-selected="${cases.length}">
    ${recipient}<label>Subject<input name="subject" required value="Treatment plan requested"></label>
    <label>Message<textarea name="body" rows="4" required>Please review the submitted photos and provide a treatment plan.</textarea></label>
    <small class="quiet">Each demo email includes one patient’s record link.</small>${buttonRow(submit)}</form>`);
}

function savePlanRequests(form){
  const fields=new FormData(form),subject=String(fields.get('subject')||'').trim(),body=String(fields.get('body')||'').trim();
  if(!subject||!body){toast('Enter a subject and message');return;}
  let sent=0;
  for(const lead of collectCases(form.dataset.ids.split(','))){
    if(treatmentState(lead)!=='Request plan'||openPlanRequest(lead))continue;
    const id=crypto.randomUUID(),to=treatingDoctor(lead);
    data.requests.push({id,type:'doctor',lead:lead.id,to,actor:actingUser(),subject,body,closed:false,link:demoLink('doctor',id)});
    lead.planRequested=true;
    track(lead,'doctor','Requested a treatment plan from '+to);
    sent++;
  }
  const skipped=Number(form.dataset.selected)-sent;
  task.close();selectedLeads.clear();
  updateViews(`${sent} plan ${sent===1?'request':'requests'} sent${skipped?' · '+skipped+' skipped':''}`);
}

function chartClaimed(number,lead){
  return data.leads.some(l=>l.id!==lead.id&&!l.removed&&!l.mergedInto&&l.chart===number);
}

function chartResults(lead,query){
  const term=query.trim().toLowerCase();
  const matches=data.orthoCharts.filter(chart=>term
    ? [chart.number,chart.name,chart.dob].some(value=>String(value||'').toLowerCase().includes(term))
    : chart.name.toLowerCase()===lead.name.toLowerCase()||chart.dob&&chart.dob===lead.dob);
  if(!matches.length)return '<p class="quiet">No matching charts. Try another name or chart number.</p>';
  const rows=matches.slice(0,25).map(chart=>{
    const taken=chartClaimed(chart.number,lead);
    return `<label class="chart-option"><input type="radio" name="chart" value="${safe(chart.number)}" ${taken?'disabled':''}>
      <span><strong>${safe(chart.name)}</strong><small>${safe(chart.number)} · DOB ${safe(chart.dob||'unknown')}${taken?' · Already linked':''}</small></span></label>`;
  }).join('');
  return rows+(matches.length>25?`<p class="quiet">Showing 25 of ${matches.length} matches. Refine your search.</p>`:'');
}

function showChartLink(lead){
  if(ui.role!=='admin'||!canView(lead))return;
  const context=`<p class="dialog-context">${safe(lead.name)} · DOB ${safe(lead.dob||'unknown')}</p>`;
  if(lead.chart){
    const current=data.orthoCharts.find(chart=>chart.number===lead.chart);
    const identity=current?`${safe(current.name)} · DOB ${safe(current.dob||'unknown')}`:'Chart details unavailable';
    taskView('Manage Ortho2 chart',`${context}<form data-chart-action="unlink" data-lead="${lead.id}" data-expected="${safe(lead.chart)}">
      <div class="chart-current"><small>Linked Ortho2 chart</small><strong>${safe(lead.chart)}</strong><span>${identity}</span></div>
      ${buttonRow('Unlink chart')}</form>`);
    return;
  }
  taskView('Link Ortho2 chart',`${context}<form data-chart-action="link" data-lead="${lead.id}" data-expected="">
    <label>Find an Ortho2 chart<input type="search" name="chartSearch" placeholder="Patient name, DOB or chart number" autocomplete="off"></label>
    <div class="chart-options" role="radiogroup" aria-label="Matching Ortho2 charts">${chartResults(lead,'')}</div>
    <div class="dialog-actions"><button type="button" class="button" data-dismiss>Cancel</button><button class="button primary" type="submit" disabled>Link chart</button></div></form>`);
}

document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-manage-chart]');
  if(button&&ui.role==='admin')showChartLink(leadBy(button.dataset.manageChart));
});
document.addEventListener('input',e=>{
  const input=e.target;
  if(input.name!=='chartSearch'||ui.role!=='admin')return;
  const form=input.form,lead=leadBy(form.dataset.lead);
  if(!canView(lead))return;
  form.querySelector('.chart-options').innerHTML=chartResults(lead,input.value);
  form.querySelector('[type=submit]').disabled=true;
});
document.addEventListener('change',e=>{
  if(e.target.name==='chart'&&e.target.form?.dataset.chartAction==='link'){
    e.target.form.querySelector('[type=submit]').disabled=false;
  }
});
document.addEventListener('submit',e=>{
  const form=e.target,action=form.dataset.chartAction;
  if(!action)return;
  e.preventDefault();
  commitLatestCaseState(form,()=>{
    const lead=leadBy(form.dataset.lead);
    if(ui.role!=='admin'||!canView(lead)){task.close();return;}
    if((lead.chart||'')!==form.dataset.expected){
      showChartLink(lead);toast('The chart link changed. Review the current link.');return;
    }
    if(action==='unlink'&&lead.chart){
      const previous=lead.chart;lead.chart='';
      track(lead,'chart','Unlinked Ortho2 chart '+previous);
      updateViews('Chart unlinked');showChartLink(lead);return;
    }
    const number=new FormData(form).get('chart');
    const target=data.orthoCharts.find(chart=>chart.number===number);
    if(action!=='link'||lead.chart||!target)return;
    if(chartClaimed(number,lead)){showChartLink(lead);toast('That chart is already linked to another lead.');return;}
    lead.chart=number;track(lead,'chart','Linked Ortho2 chart '+number);
    task.close();updateViews('Ortho2 chart linked');
  });
});
