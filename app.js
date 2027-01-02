(() => {
  'use strict';
  const STORAGE_KEY = 'powersAssetsProspectDesk.v1';
  const STATUS = [
    'New','Researching','Ready to Contact','Connection Request Sent','Connected','Message Sent','Replied',
    'Meeting Booked','Requirement Confirmed','Terms Agreed','Sourcing','Introduction Made','Closed Won','Closed Lost','Not a Fit'
  ];
  let prospects = [];
  let pendingBackupRestore = null;
  let pendingCsvRows = [];
  let currentView = 'dashboard';
  let activeLeadId = null;
  let activeContactIndex = 0;
  let toastTimer = null;
  const selectedProspectIds = new Set();
  const GMAIL_REPLY_LABEL = 'PA Prospect Replies';

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const safeUrl = (url) => {
    const value = String(url || '').trim();
    return /^(https?:\/\/|mailto:|tel:)/i.test(value) ? value : '';
  };
  const nowISO = () => new Date().toISOString();
  const todayISO = () => new Date().toISOString().slice(0,10);
  const dateLabel = (value) => {
    if (!value) return 'Not scheduled';
    const d = new Date(`${value}T12:00:00`);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  };
  const initials = (name) => String(name || 'PA').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase() || 'PA';
  const activeStatuses = new Set(['Closed Won','Closed Lost','Not a Fit']);
  const isDue = (lead) => !!lead.nextFollowUp && lead.nextFollowUp <= todayISO() && !activeStatuses.has(lead.status);
  const getContact = (lead, index=0) => (lead.contacts && lead.contacts[index]) || {name:'Company contact',role:'Ask for the correct decision-maker',email:lead.email||'',phone:lead.phone||'',linkedin:lead.linkedin||'',message:lead.message||''};
  const getMessage = (lead, contact) => contact?.message || lead.message || `Hello,\n\nI represent Powers Assets, a business development and real estate sourcing initiative. I would appreciate the opportunity to understand whether ${lead.company} has any current or anticipated property requirements and whether external sourcing introductions are considered.\n\nKind regards,\nDon Powers\nPowers Assets\nAssets • Markets • Growth`;
  const emailUrl = (lead, contact) => {
    if (!contact?.email) return '';
    const subject = contact.messageSubject || `${lead.company} — property sourcing enquiry`;
    const body = getMessage(lead, contact);
    return `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  const statusClass = (status) => {
    if (['Ready to Contact','Requirement Confirmed','Terms Agreed','Closed Won'].includes(status)) return 'status-ready';
    if (['Researching','New'].includes(status)) return 'status-research';
    return 'status-progress';
  };
  const priorityClass = (priority) => priority === 'High' ? 'priority-high' : '';
  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({version:1, updatedAt:nowISO(), prospects}));
      updateNavCounts();
      if (window.PACloud && typeof window.PACloud.scheduleSync === "function") window.PACloud.scheduleSync(prospects);
    } catch (error) {
      console.error(error);
      toast('Could not save. Export a backup and check device storage.');
    }
  };
  const load = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        prospects = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.prospects) ? parsed.prospects : []);
      } else {
        prospects = JSON.parse(JSON.stringify(INITIAL_PROSPECTS || []));
        save();
      }
    } catch (error) {
      console.error(error);
      prospects = JSON.parse(JSON.stringify(INITIAL_PROSPECTS || []));
      toast('Saved data could not be read. Starter records loaded; import your latest backup if you have one.');
    }
    prospects.forEach(lead => {
      lead.contacts = Array.isArray(lead.contacts) ? lead.contacts : [];
      if(lead.doNotContact) lead.contacts.forEach(contact=>{contact.watchEmail=false;});
      lead.activities = Array.isArray(lead.activities) ? lead.activities : [];
      lead.status = lead.status || 'New';
      lead.priority = lead.priority || 'Medium';
    });
    updateNavCounts();
  };
  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function updateNavCounts() {
    $('navLeadCount').textContent = prospects.length;
    $('navDueCount').textContent = prospects.filter(isDue).length;
    const watched = getWatchedContacts().length;
    if ($('navWatchCount')) $('navWatchCount').textContent = watched;
  }
  function showView(view) {
    currentView = view;
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
    document.querySelectorAll('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
    render();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function render() {
    renderDashboard();
    renderPipeline();
    renderFollowups();
    renderEmailWatch();
  }
  function sortedProspects(list) {
    const order = {High:0,Medium:1,Low:2};
    return [...list].sort((a,b) => (order[a.priority]??1)-(order[b.priority]??1) || String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')) || a.company.localeCompare(b.company));
  }
  function renderDashboard() {
    const active = prospects.filter(p => !activeStatuses.has(p.status));
    $('statTotal').textContent = prospects.length;
    $('statReady').textContent = prospects.filter(p => p.status === 'Ready to Contact').length;
    $('statDue').textContent = prospects.filter(isDue).length;
    $('statConfirmed').textContent = prospects.filter(p => ['Requirement Confirmed','Terms Agreed','Sourcing','Introduction Made','Closed Won'].includes(p.status)).length;
    $('priorityList').innerHTML = sortedProspects(active).slice(0,5).map(p => `
      <div class="compact-item" data-open="${esc(p.id)}"><div class="company-mark">${esc(initials(p.company))}</div><div class="compact-copy"><strong>${esc(p.company)}</strong><small>${esc(p.country)} · ${esc(p.sector)}</small></div><span class="priority-label">${esc(p.priority)}</span></div>`).join('') || '<div class="empty-state">Add your first prospect to begin.</div>';
    const due = sortedProspects(prospects.filter(isDue)).slice(0,5);
    const unscheduled = sortedProspects(active.filter(p => !p.nextFollowUp && ['Ready to Contact','Message Sent','Replied','Connected'].includes(p.status))).slice(0,3);
    const tasks = due.length ? due : unscheduled;
    $('dashboardTasks').innerHTML = tasks.map(p => `<div class="task-item" data-open="${esc(p.id)}"><span class="task-dot ${isDue(p)?'overdue':''}"></span><div class="task-main"><strong>${esc(p.company)}</strong><small>${isDue(p)?'Follow-up due':'No follow-up date — schedule next action'}</small></div><span class="task-date">${dateLabel(p.nextFollowUp)}</span></div>`).join('') || '<div class="empty-state">No follow-ups due. Add dates when you contact prospects.</div>';
  }
  function populateStatusFilter() {
    const select = $('statusFilter');
    if (select.options.length > 1) return;
    STATUS.forEach(status => { const opt=document.createElement('option'); opt.value=status; opt.textContent=status; select.appendChild(opt); });
    const formStatus = $('fStatus');
    STATUS.forEach(status => { const opt=document.createElement('option'); opt.value=status; opt.textContent=status; formStatus.appendChild(opt); });
  }
  function getFilteredProspects() {
    const query = ($('searchInput')?.value || '').toLowerCase().trim();
    const country = $('countryFilter')?.value || '';
    const status = $('statusFilter')?.value || '';
    const priority = $('priorityFilter')?.value || '';
    const response = $('responseFilter')?.value || '';
    return sortedProspects(prospects).filter(p => {
      const haystack = [p.company,p.country,p.city,p.sector,p.summary,p.primaryName,p.firstLine,...(p.contacts||[]).flatMap(c=>[c.name,c.role,c.email,c.watchAddress])].join(' ').toLowerCase();
      const responseMatch = !response || (response === '__none' ? !p.responseType : p.responseType === response);
      return (!query || haystack.includes(query)) && (!country || p.country === country) && (!status || p.status === status) && (!priority || p.priority === priority) && responseMatch;
    });
  }
  function updateBulkToolbar(visibleList=getFilteredProspects()) {
    const count = selectedProspectIds.size;
    $('selectedCount').textContent = `${count} selected`;
    $('bulkActionsBtn').disabled = count === 0;
    $('clearSelectionBtn').disabled = count === 0;
    const visibleIds = visibleList.map(p=>p.id);
    const selectedVisible = visibleIds.filter(id=>selectedProspectIds.has(id)).length;
    $('selectVisible').checked = visibleIds.length > 0 && selectedVisible === visibleIds.length;
    $('selectVisible').indeterminate = selectedVisible > 0 && selectedVisible < visibleIds.length;
  }
  function renderPipeline() {
    const list = getFilteredProspects();
    $('resultCount').textContent = `${list.length} prospect${list.length===1?'':'s'}`;
    $('pipelineList').innerHTML = list.map(p => `
      <article class="prospect-card" data-open="${esc(p.id)}">
        <div class="prospect-card-select"><label><input type="checkbox" data-prospect-select="${esc(p.id)}" ${selectedProspectIds.has(p.id)?'checked':''}><span>Select</span></label></div>
        <div class="prospect-top"><div class="company-mark">${esc(initials(p.company))}</div><div class="prospect-title"><h3>${esc(p.company)}</h3><p>${esc(p.city || p.country)} · ${esc(p.sector)}</p></div><span class="card-chevron">›</span></div>
        <div class="prospect-meta"><span class="tag ${statusClass(p.status)}">${esc(p.status)}</span><span class="tag ${priorityClass(p.priority)}">${esc(p.priority)} priority</span><span class="tag">${esc(p.qualification || 'Unqualified')}</span>${p.responseType?`<span class="tag response-tag">${esc(p.responseType)}</span>`:''}${p.doNotContact?'<span class="tag dnc-tag">Do not contact</span>':''}</div>
        <div class="prospect-signal">${esc(p.summary || p.signal || 'No research summary added yet.')}</div>
        <div class="prospect-foot"><span>${esc(p.contacts?.[0]?.name || 'Contact not identified')}</span><span>${p.nextFollowUp ? `Next: ${dateLabel(p.nextFollowUp)}` : 'No follow-up date'}</span></div>
      </article>`).join('') || '<div class="panel empty-state">No prospects match these filters.</div>';
    updateBulkToolbar(list);
  }
  function getContactRows() {
    const rows=[];
    prospects.forEach(lead=>{
      const contacts = lead.contacts?.length ? lead.contacts : [getContact(lead,0)];
      contacts.forEach((contact,index)=>{
        const address = String(contact.watchAddress || contact.email || '').trim();
        if (contact.email || address) rows.push({lead,contact,index,address});
      });
    });
    return rows;
  }
  function getWatchedContacts() {
    return getContactRows().filter(row=>!row.lead.doNotContact && row.contact.watchEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(row.contact.watchAddress || row.contact.email || '').trim()));
  }
  function getMutableContact(lead,index) {
    if(!Array.isArray(lead.contacts)) lead.contacts=[];
    if(!lead.contacts[index]) lead.contacts[index]={...getContact(lead,index)};
    return lead.contacts[index];
  }
  function getGmailFilterQuery() {
    const addresses=[...new Set(getWatchedContacts().map(row=>String(row.contact.watchAddress || row.contact.email).trim().toLowerCase()))];
    return addresses.length ? `{${addresses.map(address=>`from:${address}`).join(' ')}}` : '';
  }
  function renderEmailWatch() {
    const rows=getContactRows();
    const watched=getWatchedContacts();
    $('watchedCount').textContent = `${watched.length} watched`;
    $('copyGmailQuery').disabled = watched.length===0;
    $('openGmailSearch').disabled = watched.length===0;
    $('emailWatchList').innerHTML = rows.map(({lead,contact,index,address})=>`
      <div class="watch-row">
        <label class="watch-check"><input type="checkbox" data-watch-email="${esc(lead.id)}" data-watch-index="${index}" ${contact.watchEmail && !lead.doNotContact?'checked':''} ${lead.doNotContact?'disabled':''}><span></span></label>
        <div class="watch-row-main"><strong>${esc(contact.name||'Company contact')}</strong><small>${esc(lead.company)} · ${esc(contact.role||'Role not recorded')}</small><span class="watch-recipient">Sent to: ${esc(contact.email||'No outbound email saved')}</span>${lead.doNotContact?'<span class="watch-optout">Do not contact is enabled — this sender is excluded.</span>':''}
          <label class="watch-address-label">Reply sender address to watch<input type="email" data-watch-address="${esc(lead.id)}" data-watch-index="${index}" value="${esc(address)}" placeholder="reply-sender@company.com" ${lead.doNotContact?'disabled':''}></label>
        </div>
      </div>`).join('') || '<div class="empty-state">No contact email addresses are saved yet. Add a verified email address to a prospect contact first.</div>';
  }
  function renderFollowups() {
    const due = sortedProspects(prospects.filter(isDue));
    const upcoming = sortedProspects(prospects.filter(p => p.nextFollowUp && p.nextFollowUp > todayISO() && !activeStatuses.has(p.status))).sort((a,b)=>a.nextFollowUp.localeCompare(b.nextFollowUp));
    const unscheduled = sortedProspects(prospects.filter(p => !p.nextFollowUp && !activeStatuses.has(p.status)));
    const done = prospects.filter(p => activeStatuses.has(p.status)).length;
    $('followupSummary').innerHTML = `<div class="summary-chip"><strong>${due.length}</strong><small>Due / overdue</small></div><div class="summary-chip"><strong>${upcoming.length}</strong><small>Upcoming</small></div><div class="summary-chip"><strong>${unscheduled.length}</strong><small>Without a date</small></div><div class="summary-chip"><strong>${done}</strong><small>Closed / disqualified</small></div>`;
    const sections = [
      {title:'Due now / overdue',items:due,over:true},
      {title:'Upcoming',items:upcoming},
      {title:'Needs a follow-up date',items:unscheduled}
    ];
    $('followupList').innerHTML = sections.map(section => `<div class="followup-section"><h3 class="followup-section-title">${section.title} <span>${section.items.length}</span></h3>${section.items.map(p=>`<div class="task-item" data-open="${esc(p.id)}"><span class="task-dot ${section.over?'overdue':''}"></span><div class="task-main"><strong>${esc(p.company)}</strong><small>${esc(p.contacts?.[0]?.name || 'No named contact')} · ${esc(p.status)}</small></div><span class="task-date">${section.over ? `Due ${dateLabel(p.nextFollowUp)}` : dateLabel(p.nextFollowUp)}</span></div>`).join('') || '<div class="empty-state">Nothing here right now.</div>'}</div>`).join('');
  }
  function openLead(id, contactIndex=0) {
    const lead = prospects.find(p=>p.id===id);
    if (!lead) return;
    activeLeadId = id;
    activeContactIndex = Math.max(0,Math.min(contactIndex,(lead.contacts?.length||1)-1));
    $('detailContent').innerHTML = detailHTML(lead);
    $('detailDialog').showModal();
  }
  function detailHTML(lead) {
    const contacts = lead.contacts?.length ? lead.contacts : [{name:'Company contact',role:'Use company channel',email:lead.email||'',phone:lead.phone||'',linkedin:lead.linkedin||'',message:lead.message||''}];
    const contact = getContact(lead,activeContactIndex);
    const email = lead.doNotContact ? '' : emailUrl(lead,contact);
    const sources = (lead.sources||[]).map(url=>`<a class="muted-link" target="_blank" rel="noopener" href="${esc(safeUrl(url))}">${esc(url)}</a>`).join('<br>');
    const contactCards = contacts.map((c,i)=>{
      const e=lead.doNotContact?'':emailUrl(lead,c); const links=[];
      if(!lead.doNotContact && e) links.push(`<a class="action-btn primary" href="${esc(e)}">✉ Open email draft</a>`);
      if(!lead.doNotContact && c.linkedin) links.push(`<a class="action-btn" target="_blank" rel="noopener" href="${esc(safeUrl(c.linkedin))}">in LinkedIn profile</a>`);
      if(!lead.doNotContact && c.phone) links.push(`<a class="action-btn" href="tel:${esc(c.phone.replace(/[^+\d]/g,''))}">☎ Call</a>`);
      if(!lead.doNotContact && !e && !c.linkedin && lead.companyLinkedIn) links.push(`<a class="action-btn" target="_blank" rel="noopener" href="${esc(safeUrl(lead.companyLinkedIn))}">Company LinkedIn</a>`);
      return `<div class="contact-card"><strong>${esc(c.name || 'Company contact')}</strong><small>${esc(c.role || 'Role not recorded')}</small>${c.email?`<div class="detail-value">${esc(c.email)} ${!lead.doNotContact?`<button class="text-btn" data-copy="${esc(c.email)}">Copy</button>`:''}</div>`:'<div class="detail-value">No direct public email verified</div>'}${c.phone?`<div class="detail-value">${esc(c.phone)}</div>`:''}<div class="contact-links">${links.join('')||'<span class="tag">Use company contact route</span>'}${!lead.doNotContact?`<button class="action-btn" data-contact-index="${i}">View message</button>`:''}<button class="action-btn" data-edit-contact="${i}">Edit contact</button></div></div>`;
    }).join('');
    const history = (lead.activities||[]).slice().reverse().map(a=>`<div class="history-item"><strong>${esc(a.type)}</strong><small>${dateLabel((a.date||'').slice(0,10))}${a.date?` · ${esc(new Date(a.date).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}`:''}</small><p>${esc(a.note||'')}</p></div>`).join('') || '<div class="empty-state">No activity recorded yet.</div>';
    return `<div class="detail-header"><button class="close-btn detail-close" data-close="detailDialog">×</button><p class="eyebrow">${esc(lead.country)} · ${esc(lead.sector)}</p><h2>${esc(lead.company)}</h2><p>${esc(lead.city||'Location not specified')} · ${esc(lead.qualification||'Qualification not set')}</p></div>
      <div class="detail-body">
        <div class="detail-actions"><button class="action-btn primary" data-edit="${esc(lead.id)}">✎ Edit record</button><button class="action-btn" data-log="${esc(lead.id)}">＋ Log interaction</button>${!lead.doNotContact?`<button class="action-btn" data-copy="${esc(getMessage(lead,contact))}">▣ Copy message</button>${lead.companyLinkedIn?`<a class="action-btn" target="_blank" rel="noopener" href="${esc(safeUrl(lead.companyLinkedIn))}">Company LinkedIn</a>`:''}`:''}${lead.website?`<a class="action-btn" target="_blank" rel="noopener" href="${esc(safeUrl(lead.website))}">Website</a>`:''}${!lead.doNotContact && lead.contactPage?`<a class="action-btn" target="_blank" rel="noopener" href="${esc(safeUrl(lead.contactPage))}">Contact page / source</a>`:''}</div>
        ${lead.doNotContact?'<div class="notice dnc-notice"><strong>Do not contact is enabled.</strong> Outbound email, phone, LinkedIn and message-copy actions are disabled for this prospect. You can still retain records and log inbound activity.</div>':''}
        <div class="detail-columns">
          <div>
            <section class="detail-card"><h3>Company relevance</h3><p>${esc(lead.summary||lead.signal||'No company relevance recorded.')}</p><span class="detail-label">Demand signal</span><div class="detail-value">${esc(lead.signal||'Not recorded')}</div><span class="detail-label">Signal date</span><div class="detail-value">${dateLabel(lead.signalDate)}</div><span class="detail-label">Potential property assets</span><div class="detail-value">${esc(lead.assets||'Not recorded')}</div><span class="detail-label">Internal qualification</span><div class="detail-value">${esc(lead.qualification||'Not set')}</div></section>
            <section class="detail-card"><div class="panel-heading"><h3>Contacts and routes</h3><button class="text-btn" data-add-contact="${esc(lead.id)}">＋ Add contact</button></div>${contactCards}</section>
            <section class="detail-card"><h3>Client property requirement</h3><p>Only treat this as a real brief once the client has confirmed the requirement.</p><span class="detail-label">Requirement status</span><div class="detail-value">${esc(lead.requirement?.status||'Not discussed')}</div><span class="detail-label">Asset type</span><div class="detail-value">${esc(lead.requirement?.assetType||'Not confirmed')}</div><span class="detail-label">Location</span><div class="detail-value">${esc(lead.requirement?.location||'Not confirmed')}</div><span class="detail-label">Purchase / lease</span><div class="detail-value">${esc(lead.requirement?.transaction||'Not specified')}</div><span class="detail-label">Size / budget / required date</span><div class="detail-value">${esc([lead.requirement?.size,lead.requirement?.budget,lead.requirement?.timeline].filter(Boolean).join(' · ')||'Not confirmed')}</div><span class="detail-label">Specifications</span><div class="detail-value">${esc(lead.requirement?.specifications||'Not confirmed')}</div></section>
            <section class="detail-card"><h3>Research sources</h3><div class="detail-value">${sources||'No sources recorded.'}</div></section>
          </div>
          <div>
            <section class="detail-card"><h3>Pipeline control</h3><div class="inline-form"><label>Status <select class="status-select" id="detailStatus">${STATUS.map(s=>`<option ${lead.status===s?'selected':''}>${esc(s)}</option>`).join('')}</select></label><label>Priority <select id="detailPriority"><option ${lead.priority==='High'?'selected':''}>High</option><option ${lead.priority==='Medium'?'selected':''}>Medium</option><option ${lead.priority==='Low'?'selected':''}>Low</option></select></label></div><div class="inline-form" style="margin-top:12px"><label>Next follow-up <input type="date" id="detailFollowUp" value="${esc(lead.nextFollowUp||'')}"></label><button class="action-btn" id="saveQuickFields">Save</button></div><span class="detail-label">Last contact</span><div class="detail-value">${dateLabel(lead.lastContact)}</div><span class="detail-label">Latest response classification</span><div class="detail-value">${esc(lead.responseType||'Not classified')}</div></section>
            ${lead.doNotContact?'<section class="detail-card"><h3>Outreach disabled</h3><p>The saved draft is retained for historical reference only; do not send it while this flag is enabled.</p></section>':`<section class="detail-card"><h3>Selected outreach draft</h3><div class="inline-form" style="margin-bottom:10px"><label>Message for <select id="contactPicker">${contacts.map((c,i)=>`<option value="${i}" ${i===activeContactIndex?'selected':''}>${esc(c.name||`Contact ${i+1}`)}</option>`).join('')}</select></label></div><div class="draft-box">${esc(getMessage(lead,contact))}</div><div class="contact-links" style="margin-top:10px">${email?`<a class="action-btn primary" href="${esc(email)}">✉ Open prepared email</a>`:`<button class="action-btn primary" data-copy="${esc(getMessage(lead,contact))}">▣ Copy for LinkedIn</button>`}<button class="action-btn" data-copy="${esc(getMessage(lead,contact))}">Copy draft</button></div></section>`}
            <section class="detail-card"><h3>Activity history</h3>${history}</section>
            <section class="detail-card"><h3>Internal notes</h3><p>${esc(lead.notes||'No notes yet.')}</p></section>
          </div>
        </div>
      </div>`;
  }
  function openLeadForm(id=null) {
    const lead = id ? prospects.find(p=>p.id===id) : null;
    $('leadForm').reset(); $('leadId').value = lead?.id || '';
    $('leadDialogTitle').textContent = lead ? 'Edit prospect' : 'Add prospect';
    if (lead) {
      const c = getContact(lead,0);
      $('fCompany').value=lead.company||''; $('fCountry').value=lead.country||'Nigeria'; $('fCity').value=lead.city||''; $('fSector').value=lead.sector||'';
      $('fPriority').value=lead.priority||'Medium'; $('fStatus').value=lead.status||'New'; $('fQualification').value=lead.qualification||'Potential opportunity';
      $('fWebsite').value=lead.website||''; $('fCompanyLinkedIn').value=lead.companyLinkedIn||''; $('fContact').value=c.name||''; $('fRole').value=c.role||''; $('fLinkedIn').value=c.linkedin||'';
      $('fEmail').value=c.email||''; $('fPhone').value=c.phone||''; $('fContactPage').value=lead.contactPage||''; $('fSignal').value=lead.signal||lead.summary||''; $('fSignalDate').value=lead.signalDate||'';
      $('fAssets').value=lead.assets||''; $('fFirstLine').value=lead.firstLine||''; $('fMessage').value=getMessage(lead,c); $('fFollowUp').value=lead.nextFollowUp||''; $('fLastContact').value=lead.lastContact||'';
      $('fSources').value=(lead.sources||[]).join('\n'); $('fNotes').value=lead.notes||''; $('fDoNotContact').checked=!!lead.doNotContact;
      const req=lead.requirement||{}; $('fReqStatus').value=req.status||'Not discussed'; $('fReqAssetType').value=req.assetType||''; $('fReqLocation').value=req.location||''; $('fReqTransaction').value=req.transaction||'Not specified'; $('fReqSize').value=req.size||''; $('fReqBudget').value=req.budget||''; $('fReqTimeline').value=req.timeline||''; $('fReqSpecs').value=req.specifications||'';
    } else {
      $('fStatus').value='New'; $('fCountry').value='Nigeria'; $('fPriority').value='Medium'; $('fQualification').value='Potential opportunity';
    }
    $('leadDialog').showModal();
  }
  function saveLeadForm(event) {
    event.preventDefault();
    const id=$('leadId').value; const index=prospects.findIndex(p=>p.id===id); const current=index>=0?prospects[index]:null;
    const priorContact=current?.contacts?.[0]||{}; const contact={...priorContact,name:$('fContact').value.trim(),role:$('fRole').value.trim(),linkedin:$('fLinkedIn').value.trim(),email:$('fEmail').value.trim(),emailType:priorContact.emailType||'User-entered — verify before use',phone:$('fPhone').value.trim(),messageSubject:priorContact.messageSubject||`${$('fCompany').value.trim()} — property sourcing enquiry`,message:$('fMessage').value.trim()};
    const record={...(current||{}),id:id||`PA-${$('fCountry').value==='UAE'?'AE':'NG'}-${Date.now().toString().slice(-6)}`,company:$('fCompany').value.trim(),country:$('fCountry').value,city:$('fCity').value.trim(),sector:$('fSector').value.trim(),priority:$('fPriority').value,status:$('fStatus').value,qualification:$('fQualification').value,website:$('fWebsite').value.trim(),companyLinkedIn:$('fCompanyLinkedIn').value.trim(),contactPage:$('fContactPage').value.trim(),signal:$('fSignal').value.trim(),summary:$('fSignal').value.trim(),signalDate:$('fSignalDate').value,assets:$('fAssets').value.trim(),firstLine:$('fFirstLine').value.trim(),nextFollowUp:$('fFollowUp').value,lastContact:$('fLastContact').value,requirement:{status:$('fReqStatus').value,assetType:$('fReqAssetType').value.trim(),location:$('fReqLocation').value.trim(),transaction:$('fReqTransaction').value,size:$('fReqSize').value.trim(),budget:$('fReqBudget').value.trim(),timeline:$('fReqTimeline').value,specifications:$('fReqSpecs').value.trim()},notes:$('fNotes').value.trim(),sources:$('fSources').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),contacts:[contact,...(current?.contacts||[]).slice(1)],activities:current?.activities||[],doNotContact:$('fDoNotContact').checked,updatedAt:nowISO()};
    if (!record.contacts[0].name && !record.contacts[0].email && !record.contacts[0].linkedin) record.contacts=[];
    if(record.doNotContact) record.contacts.forEach(c=>{c.watchEmail=false;});
    if (index>=0) prospects[index]=record; else {record.createdAt=nowISO();prospects.unshift(record);}
    save(); $('leadDialog').close(); render(); toast(current?'Prospect updated.':'Prospect added.');
    if (activeLeadId===id) openLead(id);
  }
  function openContactForm(leadId, index=null) {
    const lead=prospects.find(p=>p.id===leadId); if(!lead)return;
    $('contactForm').reset(); $('contactLeadId').value=leadId; $('contactIndex').value=index===null?'':String(index);
    const contact=index===null?null:getContact(lead,index);
    $('contactDialogTitle').textContent=contact?'Edit contact':'Add contact';
    $('cName').value=contact?.name||''; $('cRole').value=contact?.role||''; $('cEmail').value=contact?.email||''; $('cWatchAddress').value=contact?.watchAddress||''; $('cPhone').value=contact?.phone||''; $('cLinkedIn').value=contact?.linkedin||''; $('cSubject').value=contact?.messageSubject||`${lead.company} — property sourcing enquiry`; $('cMessage').value=contact?.message||getMessage(lead,contact);
    $('contactDialog').showModal();
  }
  function saveContactForm(event) {
    event.preventDefault();
    const lead=prospects.find(p=>p.id===$('contactLeadId').value); if(!lead)return;
    const index=$('contactIndex').value; const oldContact=index===''?{}:(lead.contacts||[])[Number(index)]||{}; const contact={...oldContact,name:$('cName').value.trim(),role:$('cRole').value.trim(),email:$('cEmail').value.trim(),watchAddress:$('cWatchAddress').value.trim(),watchEmail:!lead.doNotContact&&!!oldContact.watchEmail,emailType:'User-entered — verify before use',phone:$('cPhone').value.trim(),linkedin:$('cLinkedIn').value.trim(),messageSubject:$('cSubject').value.trim(),message:$('cMessage').value.trim()};
    lead.contacts=lead.contacts||[];
    if(index==='') lead.contacts.push(contact); else lead.contacts[Number(index)]=contact;
    lead.updatedAt=nowISO(); save(); $('contactDialog').close(); openLead(lead.id,index===''?lead.contacts.length-1:Number(index)); render(); toast(index===''?'Contact added.':'Contact updated.');
  }

  function openLog(id) {
    $('logForm').reset(); $('logLeadId').value=id; $('logFollowUp').value=''; $('logDialog').showModal();
  }
  function saveLog(event) {
    event.preventDefault();
    const lead=prospects.find(p=>p.id===$('logLeadId').value); if(!lead)return;
    const date=nowISO(); lead.activities=lead.activities||[]; lead.activities.push({date,type:$('logType').value,note:$('logNote').value.trim()});
    lead.lastContact=todayISO(); if($('logFollowUp').value) lead.nextFollowUp=$('logFollowUp').value;
    if ($('logType').value==='Connection request sent') lead.status='Connection Request Sent';
    if ($('logType').value==='Connection accepted') lead.status='Connected';
    if (['Email sent','LinkedIn message sent','Follow-up sent'].includes($('logType').value)) lead.status='Message Sent';
    if ($('logType').value==='Reply received') { lead.status='Replied'; lead.responseType='Reply received — not classified'; }
    if ($('logType').value==='Automatic acknowledgement received') lead.responseType='Automatic acknowledgement received';
    if ($('logType').value==='Human response received') { lead.responseType='Human response received'; if(!['Requirement Confirmed','Terms Agreed','Sourcing','Introduction Made','Closed Won'].includes(lead.status)) lead.status='Replied'; }
    if ($('logType').value==='Delivery failed / bounced') lead.responseType='Delivery failed / bounced';
    if ($('logType').value==='Meeting booked') lead.status='Meeting Booked';
    if ($('logType').value==='Requirement confirmed') lead.status='Requirement Confirmed';
    lead.updatedAt=date; save(); $('logDialog').close(); render(); openLead(lead.id); toast('Interaction recorded.');
  }
  function openBulkDialog() {
    const targets=prospects.filter(p=>selectedProspectIds.has(p.id));
    if(!targets.length){toast('Select at least one prospect first.');return;}
    $('bulkTargetSummary').textContent=`This update will be recorded separately for ${targets.length} selected prospect${targets.length===1?'':'s'}.`;
    $('bulkForm').reset(); $('bulkDateWrap').hidden=true; $('bulkNoteWrap').hidden=true;
    $('bulkDialog').showModal();
  }
  function updateBulkFields() {
    $('bulkDateWrap').hidden = $('bulkAction').value !== 'followup';
    $('bulkNoteWrap').hidden = $('bulkAction').value !== 'note';
  }
  function applyBulkAction(event) {
    event.preventDefault();
    const action=$('bulkAction').value;
    const targets=prospects.filter(p=>selectedProspectIds.has(p.id));
    if(!targets.length)return;
    if(action==='followup' && !$('bulkDate').value){toast('Choose a follow-up date.');return;}
    if(action==='note' && !$('bulkNote').value.trim()){toast('Enter the note to append.');return;}
    const now=nowISO();
    targets.forEach(lead=>{
      lead.activities=lead.activities||[];
      let type='', note='';
      if(action==='auto') { type='Automatic acknowledgement received'; note='Bulk update: automated acknowledgement recorded. This is not a human response or confirmed requirement.'; lead.responseType='Automatic acknowledgement received'; }
      if(action==='human') { type='Human response received'; note='Bulk update: human response recorded; review the actual email and add conversation details.'; lead.responseType='Human response received'; if(!['Requirement Confirmed','Terms Agreed','Sourcing','Introduction Made','Closed Won'].includes(lead.status)) lead.status='Replied'; }
      if(action==='failed') { type='Delivery failed / bounced'; note='Bulk update: email delivery failure recorded. Verify the address or use another official route.'; lead.responseType='Delivery failed / bounced'; }
      if(action==='followup') { type='Follow-up scheduled'; note=`Bulk update: follow-up date set to ${$('bulkDate').value}.`; lead.nextFollowUp=$('bulkDate').value; }
      if(action==='note') { type='Internal note added'; note=$('bulkNote').value.trim(); lead.notes=[lead.notes,note].filter(Boolean).join('\n\n'); }
      lead.activities.push({date:now,type,note}); lead.updatedAt=now;
    });
    selectedProspectIds.clear(); save(); $('bulkDialog').close(); render();
    toast(`Updated ${targets.length} prospect${targets.length===1?'':'s'}; individual histories preserved.`);
  }
  function handleWatchChange(event) {
    const target=event.target;
    if(target.matches('[data-watch-email]')){
      const lead=prospects.find(p=>p.id===target.dataset.watchEmail);
      if(!lead)return;
      if(lead.doNotContact){toast('This prospect is marked Do not contact.');renderEmailWatch();return;}
      const contact=getMutableContact(lead,Number(target.dataset.watchIndex));
      contact.watchEmail=target.checked;
      if(target.checked && !contact.watchAddress) contact.watchAddress=contact.email||'';
      lead.updatedAt=nowISO(); save(); renderEmailWatch();
      toast(target.checked?'Sender added to reply watchlist.':'Sender removed from reply watchlist.');
      return;
    }
    if(target.matches('[data-watch-address]')){
      const lead=prospects.find(p=>p.id===target.dataset.watchAddress);
      if(!lead)return;
      if(lead.doNotContact){toast('This prospect is marked Do not contact.');renderEmailWatch();return;}
      const contact=getMutableContact(lead,Number(target.dataset.watchIndex));
      contact.watchAddress=target.value.trim(); lead.updatedAt=nowISO(); save(); renderEmailWatch();
      toast('Reply sender address saved.');
    }
  }
  function openGmailSearch() {
    const query=getGmailFilterQuery();
    if(!query){toast('Select at least one valid reply sender first.');return;}
    window.open(`https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`,'_blank','noopener');
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(String(text)); toast('Copied to clipboard.'); }
    catch { const ta=document.createElement('textarea'); ta.value=String(text); document.body.appendChild(ta); ta.select(); try{document.execCommand('copy');toast('Copied to clipboard.');}catch{toast('Copy failed. Select and copy the text manually.');} ta.remove(); }
  }
  function download(name, content, type) {
    const blob=new Blob([content],{type}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function exportBackup() {
    const backup={app:'Powers Assets Prospect Desk',version:1,exportedAt:nowISO(),prospects};
    download(`powers-assets-backup-${todayISO()}.json`,JSON.stringify(backup,null,2),'application/json'); toast('Backup exported. Keep a second copy somewhere safe.');
  }
  function csvCell(value) { return `"${String(value??'').replace(/"/g,'""')}"`; }
  function parseCSV(text) {
    const rows=[];let row=[];let value='';let quoted=false;
    const source=String(text||'').replace(/^\uFEFF/,'');
    for(let i=0;i<source.length;i++){
      const ch=source[i];
      if(quoted){
        if(ch==='"'&&source[i+1]==='"'){value+='"';i++;}
        else if(ch==='"')quoted=false;
        else value+=ch;
      }else if(ch==='"'&&value==='')quoted=true;
      else if(ch===','){row.push(value);value='';}
      else if(ch==='\n'||ch==='\r'){
        if(ch==='\r'&&source[i+1]==='\n')i++;
        row.push(value);value='';
        if(row.some(cell=>String(cell).trim()))rows.push(row);
        row=[];
      }else value+=ch;
    }
    row.push(value);if(row.some(cell=>String(cell).trim()))rows.push(row);
    return rows;
  }
  function normaliseCsvHeader(value){return String(value||'').replace(/^\uFEFF/,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
  function importCSV(file){
    if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const grid=parseCSV(String(reader.result||''));
        if(grid.length<2)throw new Error('The CSV file has no data rows.');
        const headers=grid[0].map(normaliseCsvHeader);
        const aliases={
          id:['id'],company:['company','companyname','business','businessname'],country:['country','market'],city:['city','location'],
          sector:['sector','industry','category'],priority:['priority'],status:['status','pipelinestatus','stage'],
          qualification:['qualification'],responseType:['responseclassification','responsetype'],contact:['contact','contactname','primarycontact'],
          role:['role','title','contactrole'],email:['email','publicbusinessemail'],phone:['phone','telephone'],linkedin:['personlinkedin','linkedin','contactlinkedin'],
          companyLinkedIn:['companylinkedin'],website:['website','companywebsite'],signal:['signal','demandsignal','summary'],
          signalDate:['signaldate'],assets:['assets','potentialassets','potentialpropertyassets'],firstLine:['firstline','personalisedfirstline'],
          message:['message','outreachmessage'],nextFollowUp:['nextfollowup','followupdate'],lastContact:['lastcontact'],
          notes:['notes','internalnotes'],sources:['sources','sourceurls'],doNotContact:['donotcontact','dnc','optout']
        };
        const indexes={};Object.entries(aliases).forEach(([key,names])=>indexes[key]=headers.findIndex(h=>names.includes(h)));
        if(indexes.company<0)throw new Error('A Company or Business column is required.');
        const read=(cells,key)=>indexes[key]>=0?String(cells[indexes[key]]??'').trim():'';
        const yes=value=>['yes','true','1','y','do not contact','opt out','optout'].includes(String(value||'').trim().toLowerCase());
        pendingCsvRows=grid.slice(1).map((cells,index)=>{
          const company=read(cells,'company');if(!company)return null;
          const email=read(cells,'email');const doNotContact=yes(read(cells,'doNotContact'));
          const contact={name:read(cells,'contact'),role:read(cells,'role'),email,phone:read(cells,'phone'),linkedin:read(cells,'linkedin'),messageSubject:company+' — property sourcing enquiry',message:read(cells,'message'),watchEmail:false,watchAddress:''};
          const id=read(cells,'id');const status=read(cells,'status');const priority=read(cells,'priority');
          return {
            id:id||'PA-CSV-'+Date.now().toString(36)+'-'+index,company,country:read(cells,'country')||'Other',city:read(cells,'city'),
            sector:read(cells,'sector'),priority:['High','Medium','Low'].includes(priority)?priority:'Medium',
            status:STATUS.includes(status)?status:'New',qualification:read(cells,'qualification')||'Potential opportunity',
            responseType:read(cells,'responseType'),companyLinkedIn:read(cells,'companyLinkedIn'),website:read(cells,'website'),
            signal:read(cells,'signal'),summary:read(cells,'signal'),signalDate:read(cells,'signalDate'),assets:read(cells,'assets'),
            firstLine:read(cells,'firstLine'),nextFollowUp:read(cells,'nextFollowUp'),lastContact:read(cells,'lastContact'),
            notes:read(cells,'notes'),sources:read(cells,'sources').split(/\s*\|\s*/).filter(Boolean),
            doNotContact,contacts:(contact.name||contact.role||email||contact.phone||contact.linkedin||contact.message)?[contact]:[],
            activities:[{date:nowISO(),type:'CSV import',note:'Imported from CSV file.'}],createdAt:nowISO(),updatedAt:nowISO()
          };
        }).filter(Boolean);
        if(!pendingCsvRows.length)throw new Error('No rows with a business/company name were found.');
        const keyOf=p=>[p.company,p.country,p.city].map(x=>String(x||'').trim().toLowerCase()).join('|');
        const existingKeys=new Set(prospects.filter(p=>p.company&&p.country&&p.city).map(keyOf));
        const duplicateCount=pendingCsvRows.filter(p=>prospects.some(old=>old.id===p.id)||(p.company&&p.country&&p.city&&existingKeys.has(keyOf(p)))).length;
        $('csvImportSummary').textContent=pendingCsvRows.length+' valid rows found · '+duplicateCount+' likely existing matches will be skipped. Review the sample before importing.';
        $('csvImportPreview').innerHTML='<div class="table-wrap"><table class="import-preview-table"><thead><tr><th>COMPANY</th><th>COUNTRY</th><th>CONTACT / EMAIL</th><th>STATUS</th></tr></thead><tbody>'+pendingCsvRows.slice(0,8).map(p=>'<tr><td>'+esc(p.company)+'</td><td>'+esc(p.country)+'</td><td>'+esc(p.contacts[0]?.name||'—')+'<br><small>'+esc(p.contacts[0]?.email||'No email')+'</small></td><td>'+esc(p.status)+'</td></tr>').join('')+'</tbody></table></div>'+(pendingCsvRows.length>8?'<p class="small-note">Showing 8 of '+pendingCsvRows.length+' rows.</p>':'');
        $('csvImportDialog').showModal();
      }catch(error){toast('CSV import failed: '+error.message);}
      finally{$('csvImportFile').value='';}
    };
    reader.onerror=()=>toast('Could not read the CSV file.');
    reader.readAsText(file);
  }
  function applyCsvImport(){
    if(!pendingCsvRows.length)return;
    const knownIds=new Set(prospects.map(p=>p.id));
    const keyOf=p=>[p.company,p.country,p.city].map(x=>String(x||'').trim().toLowerCase()).join('|');
    const knownKeys=new Set(prospects.filter(p=>p.company&&p.country&&p.city).map(keyOf));
    let added=0,skipped=0;
    pendingCsvRows.forEach(p=>{
      const key=keyOf(p);
      if(knownIds.has(p.id)||(p.company&&p.country&&p.city&&knownKeys.has(key))){skipped++;return;}
      prospects.push(p);knownIds.add(p.id);if(p.company&&p.country&&p.city)knownKeys.add(key);added++;
    });
    pendingCsvRows=[];save();render();$('csvImportDialog').close();
    toast('CSV import complete: '+added+' added, '+skipped+' possible duplicates skipped.');
  }
  function exportCSV(list=prospects,name=`powers-assets-prospects-${todayISO()}.csv`) {
    const headers=['ID','Company','Country','City','Sector','Priority','Status','Qualification','Response Classification','Contact','Role','Email','Phone','Person LinkedIn','Company LinkedIn','Website','Signal','Signal Date','Assets','First Line','Message','Next Follow-up','Last Contact','Notes','Sources','Do Not Contact'];
    const rows=list.map(p=>{const c=getContact(p,0);return [p.id,p.company,p.country,p.city,p.sector,p.priority,p.status,p.qualification,p.responseType||'',c.name,c.role,c.email,c.phone,c.linkedin,p.companyLinkedIn,p.website,p.signal,p.signalDate,p.assets,p.firstLine,getMessage(p,c),p.nextFollowUp,p.lastContact,p.notes,(p.sources||[]).join(' | '),p.doNotContact?'Yes':'No'];});
    download(name,[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8'); toast('CSV exported.');
  }
  function importBackup(file) {
    if(!file)return;
    const reader=new FileReader(); reader.onload=()=>{
      try{
        const parsed=JSON.parse(reader.result);const list=Array.isArray(parsed)?parsed:parsed.prospects;
        if(!Array.isArray(list))throw new Error('The file does not contain a prospect list.');
        if(list.some(p=>!p||typeof p!=='object'||!p.company))throw new Error('One or more records are invalid or missing a company name.');
        pendingBackupRestore=list.map((p,i)=>({...p,id:p.id||'PA-RESTORE-'+Date.now().toString(36)+'-'+i,contacts:Array.isArray(p.contacts)?p.contacts.map(c=>({...c,watchEmail:p.doNotContact?false:!!c.watchEmail})):[],activities:Array.isArray(p.activities)?p.activities:[]}));
        $('restoreSummary').textContent='Backup contains '+pendingBackupRestore.length+' prospects. Merge keeps the records on this device and adds non-matching entries. Replace first downloads a safety backup.';
        $('restoreDialog').showModal();
      }catch(err){toast('Could not import backup: '+err.message);}finally{$('importFile').value='';}
    };reader.onerror=()=>toast('Could not read the backup file.');reader.readAsText(file);
  }
  function applyBackupRestore(event){
    event.preventDefault();if(!pendingBackupRestore)return;
    const mode=new FormData(event.currentTarget).get('restoreMode')||'merge';const incoming=pendingBackupRestore;
    if(mode==='replace'){
      const safety={app:'Powers Assets Prospect Desk',version:1,exportedAt:nowISO(),prospects};
      download('powers-assets-safety-before-restore-'+todayISO()+'.json',JSON.stringify(safety,null,2),'application/json');
      prospects=incoming.map(p=>({...p,contacts:Array.isArray(p.contacts)?p.contacts.map(c=>({...c,watchEmail:p.doNotContact?false:!!c.watchEmail})):[],activities:Array.isArray(p.activities)?p.activities:[]}));
    }else{
      const ids=new Set(prospects.map(p=>p.id));
      const keys=new Set(prospects.filter(p=>p.company&&p.country&&p.city).map(p=>[p.company,p.country,p.city].map(x=>String(x||'').trim().toLowerCase()).join('|')));
      let added=0,skipped=0;
      incoming.forEach(p=>{
        const key=[p.company,p.country,p.city].map(x=>String(x||'').trim().toLowerCase()).join('|');
        if(ids.has(p.id)||(p.company&&p.country&&p.city&&keys.has(key))){skipped++;return;}
        prospects.push({...p,contacts:Array.isArray(p.contacts)?p.contacts.map(c=>({...c,watchEmail:p.doNotContact?false:!!c.watchEmail})):[],activities:Array.isArray(p.activities)?p.activities:[]});
        ids.add(p.id);if(p.company&&p.country&&p.city)keys.add(key);added++;
      });
      toast('Backup merged: '+added+' added, '+skipped+' existing matches skipped.');
    }
    pendingBackupRestore=null;save();render();$('restoreDialog').close();
    toast(mode==='replace'?'Backup restored. A safety copy was downloaded.':'Backup import completed.');
  }
  function exportFollowups() {
    const list=prospects.filter(p=>!activeStatuses.has(p.status)).sort((a,b)=>(a.nextFollowUp||'9999').localeCompare(b.nextFollowUp||'9999'));
    exportCSV(list,`powers-assets-followups-${todayISO()}.csv`);
  }
  function handleClick(event) {
    if(event.target.closest('[data-prospect-select]')) return;
    const viewBtn=event.target.closest('[data-view]'); if(viewBtn){showView(viewBtn.dataset.view);return;}
    const goto=event.target.closest('[data-goto]');if(goto){showView(goto.dataset.goto);return;}
    const close=event.target.closest('[data-close]');if(close){$(close.dataset.close).close();return;}
    const open=event.target.closest('[data-open]');if(open){openLead(open.dataset.open);return;}
    const edit=event.target.closest('[data-edit]');if(edit){$('detailDialog').close();openLeadForm(edit.dataset.edit);return;}
    const log=event.target.closest('[data-log]');if(log){openLog(log.dataset.log);return;}
    const addContact=event.target.closest('[data-add-contact]');if(addContact){openContactForm(addContact.dataset.addContact);return;}
    const editContact=event.target.closest('[data-edit-contact]');if(editContact){openContactForm(activeLeadId,Number(editContact.dataset.editContact));return;}
    const copy=event.target.closest('[data-copy]');if(copy){copyText(copy.dataset.copy);return;}
    const contactIndex=event.target.closest('[data-contact-index]');if(contactIndex){openLead(activeLeadId,Number(contactIndex.dataset.contactIndex));return;}
    if(event.target.closest('#bulkActionsBtn')){openBulkDialog();return;}
    if(event.target.closest('#clearSelectionBtn')){selectedProspectIds.clear();renderPipeline();return;}
    if(event.target.closest('#copyGmailQuery')){const q=getGmailFilterQuery();if(q)copyText(q);else toast('Select at least one valid sender address.');return;}
    if(event.target.closest('#openGmailSearch')){openGmailSearch();return;}
  }
  function handleDetailChange(event) {
    if(event.target.id==='contactPicker'){openLead(activeLeadId,Number(event.target.value));return;}
    if(event.target.id==='saveQuickFields'){
      const lead=prospects.find(p=>p.id===activeLeadId);if(!lead)return;
      lead.status=$('detailStatus').value;lead.priority=$('detailPriority').value;lead.nextFollowUp=$('detailFollowUp').value;lead.updatedAt=nowISO();save();render();openLead(lead.id);toast('Pipeline details saved.');
    }
  }
  function bind() {
    document.addEventListener('click',handleClick);
    $('detailContent').addEventListener('click',handleDetailChange);
    $('detailContent').addEventListener('change',handleDetailChange);
    $('pipelineList').addEventListener('change',event=>{const input=event.target.closest('[data-prospect-select]');if(!input)return;input.checked?selectedProspectIds.add(input.dataset.prospectSelect):selectedProspectIds.delete(input.dataset.prospectSelect);updateBulkToolbar();});
    $('selectVisible').addEventListener('change',event=>{const list=getFilteredProspects();list.forEach(p=>event.target.checked?selectedProspectIds.add(p.id):selectedProspectIds.delete(p.id));renderPipeline();});
    $('emailWatchList').addEventListener('change',handleWatchChange);
    $('bulkAction').addEventListener('change',updateBulkFields);
    $('bulkForm').addEventListener('submit',applyBulkAction);
    $('addLeadTop').addEventListener('click',()=>openLeadForm());
    $('addLeadPipeline').addEventListener('click',()=>openLeadForm());
    $('leadForm').addEventListener('submit',saveLeadForm);
    $('logForm').addEventListener('submit',saveLog);
    $('contactForm').addEventListener('submit',saveContactForm);
    $('exportBtn').addEventListener('click',exportBackup);
    $('importBtn').addEventListener('click',()=>$('importFile').click());
    $('importFile').addEventListener('change',e=>importBackup(e.target.files?.[0]));
    $('csvImportBtn').addEventListener('click',()=>$('csvImportFile').click());
    $('csvImportFile').addEventListener('change',e=>importCSV(e.target.files?.[0]));
    $('csvImportConfirm').addEventListener('click',applyCsvImport);
    $('restoreForm').addEventListener('submit',applyBackupRestore);
    $('csvBtn').addEventListener('click',()=>exportCSV());
    $('exportFollowups').addEventListener('click',exportFollowups);
    ['searchInput','countryFilter','statusFilter','priorityFilter','responseFilter'].forEach(id=>$(id).addEventListener(id==='searchInput'?'input':'change',renderPipeline));
    document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>$(el.dataset.close).close()));
  }
  function init() {
    populateStatusFilter(); load(); bind(); render();
    window.addEventListener("pa-cloud-apply-remote", event => {
      const records = event.detail && event.detail.prospects;
      if (!Array.isArray(records)) return;
      prospects = records;
      updateNavCounts();
      render();
    });
    window.addEventListener("pa-cloud-capture-prospect", event => {
      const record = event.detail;
      if (!record || !record.company) return;
      const duplicate = prospects.find(p => (record.placeId && p.placeId === record.placeId) ||
        (String(p.company || "").trim().toLowerCase() === String(record.company).trim().toLowerCase() &&
         String(p.country || "").trim().toLowerCase() === String(record.country || "").trim().toLowerCase() &&
         String(p.city || "").trim().toLowerCase() === String(record.city || "").trim().toLowerCase()));
      if (duplicate) {
        toast(record.company + " is already in your prospect list.");
        openLead(duplicate.id);
        return;
      }
      record.id = record.id || "PA-PLACE-" + Date.now().toString(36);
      record.createdAt = record.createdAt || nowISO();
      record.updatedAt = record.updatedAt || nowISO();
      record.contacts = Array.isArray(record.contacts) ? record.contacts : [];
      record.activities = Array.isArray(record.activities) ? record.activities : [];
      prospects.unshift(record);
      save();
      render();
      showView("pipeline");
      toast(record.company + " added to prospects.");
    });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('Service worker not registered',err));
    if (location.protocol==='file:') toast('For offline installation, publish this folder to GitHub Pages first.');
  }
  init();
})();
