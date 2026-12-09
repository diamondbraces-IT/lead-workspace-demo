'use strict';

const AGENT = 'Maya Reed';

const ADMIN = 'Admin';

const AGENTS = [AGENT, 'Nina Lewis','Noel Diaz'];

function prepareTeamWorkspace(db) {
  prepareTeam(db);
  for (const lead of db.leads) {
    const sample = sampleIntakesByChart[lead.chart];
    if (sample && !lead.intake) {
      lead.intake = {
        ...sample, source: 'Website', sourceFormName: 'Test Intake',
        insuranceProvider: 'Sample Insurance', insuranceMemberId: 'TEST-' + lead.chart.slice(3)
      };
    }
  }
  if (db.leads.some(lead => lead.chart === 'TEST-CHART')) return db;

  // Synthetic patient from the CRM's scripts/fixtures/ortho2-patient.tsx.
  const id = Math.max(...db.leads.map(lead => lead.id)) + 1;
  db.leads.push({
    id, name: 'Sample Patient', chart: 'TEST-CHART', dob: '2001-05-06',
    emailAddress: 'sample@example.invalid', phone: '+19295550199', address: 'Sample Office',
    owner: AGENT, bucket: 'scheduled', submitted: '2026-09-10', entered: '2026-09-10',
    appointment: '2026-10-01', due: '', lastContact: null,
    notes: [], sms: [], email: [], feedback: null,
    intake: {
      zipCode: '10001', preferredLanguage: 'English', treatmentInterest: 'Braces',
      chiefComplaint: 'Crowding', insuranceProvider: 'Sample Insurance',
      insuranceMemberId: 'TEST-123', insuranceStatus: '', source: 'Website', sourceFormName: 'Test Intake'
    }
  });
  return db;
}

function prepareTeam(db) {
  if (db.teamVersion === 1) return db;
  for (const lead of db.leads) {
    lead.owner = AGENT;
    for (const channel of ['sms','email']) {
      for (const message of lead[channel]) {
        message.owner = AGENT;
        if (message.direction === 'out') message.actor = AGENT;
      }
    }
    for (const note of lead.notes) note.actor = AGENT;
  }
  const groups = [
    ['Nina Lewis', 'Alex Monroe|Hannah Silva|Sam Owens|Emery Cole|Jules Taylor|Eva Price|Silas Wade|Daniel Hughes|Sarah Nelson|Eli Barnes|Max Walsh|Ariel Quinn|Jenna King|Kian Lane'],
    ['Noel Diaz', 'Luca Price|Riley Hayes|Sara Flynn|Miles Green|Nina Turner|Kai Soto|Ana Mills|Owen Reed|Anna Burke|Wyatt Stone'],
    [null, 'Jamie Parker|Ari Hudson|Morgan Wells|Casey Bryant']
  ];
  const seed = db.leads[0];
  let next = Math.max(...db.leads.map(l => l.id)) + 1;
  for (const [owner, names] of groups) {
    names.split('|').forEach((name, i) => {
      const id = next++;
      const elapsedDays = owner ? 4 + i * 2 : i < 2 ? 1 : 0;
      const bucket = owner ? ['active','active','active','scheduled','sfa','followup','started','started','promo'][i % 9] : 'active';
      const submitted = dayFrom(-elapsedDays);
      const entered = owner && bucket !== 'active' ? dayFrom(-Math.min(elapsedDays,i+1)) : submitted;
      const appointment = bucket === 'scheduled' ? dayFrom(i % 4) : '';
      const dueDate = appointment ? dayFrom(1,appointment) : ['sfa','followup'].includes(bucket) ? dayFrom(1) : '';
      const lastContact = clockAgo(owner ? 4 + i * 5 : 0);
      const sms = owner ? [{direction:'out', actor:owner, owner, at:lastContact, body:'Hello ' + name.split(' ')[0] + ', when would you like to visit our office?'}] : [];
      db.leads.push({...seed, id, name, owner, bucket, submitted, entered, appointment, due:dueDate, lastContact,
        chart:'DB-' + (41020 + id), phone:'(212) 555-' + String(100+id).padStart(4,'0'),
        address:['Brooklyn, NY','Queens, NY','Manhattan, NY'][i%3],
        dob: (1992+i%13)+'-04-'+String(3+i).padStart(2,'0'),
        emailAddress:name.toLowerCase().replace(' ','.')+'@example.com', sms, email:[], notes:[], feedback:null});
    });
  }
  db.events = [];
  for (const lead of db.leads) {
    if (!lead.owner) continue;
    const assignedAt = Date.parse(lead.submitted + 'T08:00:00Z');
    db.events.push({kind:'assigned', lead:lead.id, at:assignedAt, actor:ADMIN, owner:lead.owner, detail:'Assigned to ' + lead.owner});
    if (['scheduled','started'].includes(lead.bucket)) {
      db.events.push({kind:lead.bucket, lead:lead.id, at:Date.parse(lead.entered+'T09:00:00Z'), actor:lead.owner, owner:lead.owner, detail:'Moved to '+bucketName(lead.bucket)});
    }
  }
  for (const [i, agent] of AGENTS.slice(1).entries()) {
    const lead = db.leads.find(l => l.owner === agent);
    db.calls.push({id:10+i, lead:lead.id, day:DEMO_DAY, time:i===0?'10:00':'13:00', kind:'Video consultation'});
  }
  db.teamVersion = 1;
  return db;
}

function canView(lead) {
  return !!lead && !lead.removed && !lead.mergedInto && (ui.role === 'admin' || lead.owner === AGENT);
}

function scopeLeads() {
  return data.leads.filter(l => canView(l) && l.owner && (!ui.agent || ui.role !== 'admin' || l.owner === ui.agent));
}

function actingUser() {
  return ui.role === 'admin' ? ADMIN : AGENT;
}

function track(lead,kind,detail) {
  data.events.push({lead:lead.id,at:NOW,actor:actingUser(),owner:lead.owner,kind,detail});
}

function communicationRows() {
  const rows = [];
  for (const lead of data.leads) {
    for (const channel of ['sms','email']) {
      for (const m of lead[channel]) {
        rows.push({lead:lead.id, kind:channel, at:m.at, actor:m.direction==='in'?lead.name:m.actor,
          owner:m.owner, direction:m.direction, automated:!!m.automated, detail:(channel==='sms'?'SMS':'Email')+(m.direction==='in'?' received':' sent')});
      }
    }
  }
  return rows;
}
