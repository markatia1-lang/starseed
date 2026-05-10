// ===== UI RENDERING =====

function renderDashboard(){
  var total=leads.length, won=0, lost=0, active=0, todayCount=0;
  var today=new Date().toDateString();
  leads.forEach(function(l){
    if(l.stage==='won')won++;
    else if(l.stage==='lost')lost++;
    else active++;
    if(new Date(l.createdAt).toDateString()===today)todayCount++;
  });
  var rate=total>0?Math.round(won/total*100):0;
  document.getElementById('statsGrid').innerHTML=
    statCard('Total Leads',total,'All time','var(--accent)')+
    statCard('Active',active,'In pipeline','var(--yellow)')+
    statCard('Won',won,'Enrolled','var(--green)')+
    statCard('Today',todayCount,'New today','var(--blue)')+
    statCard('Win Rate',rate+'%','Conversion','var(--orange)');
  // Recent leads
  var recent=leads.slice().sort(function(a,b){return new Date(b.createdAt)-new Date(a.createdAt);}).slice(0,5);
  var rl='';
  recent.forEach(function(l){
    var m=getTeamMember(l.assignee);
    var s=getStage(l.stage);
    var c=m?m.color:'#666';
    rl+='<div class="recent-row" onclick="openDetail(\''+l.id+'\')">';
    rl+='<div class="rl-avatar" style="background:'+c+'">'+l.parentName.charAt(0)+'</div>';
    rl+='<div class="rl-info"><div class="rl-name">'+l.parentName+' <span class="lead-no-badge">'+(l.leadNo||'')+'</span></div><div class="rl-phone">'+l.phone+'</div></div>';
    rl+='<span class="stage-badge badge-'+l.stage+'">'+s.label+'</span>';
    rl+='</div>';
  });
  document.getElementById('recentLeadsList').innerHTML=rl||'<p style="color:var(--text3);font-size:13px">No leads yet</p>';
  // Activity
  var af='';
  var acts=activities.slice(0,8);
  if(acts.length===0)acts=[{text:'Welcome to EduLeads CRM!',time:new Date().toISOString()}];
  acts.forEach(function(a){
    var fullDate = fmtDate(a.time) + ' · ' + fmtTime(a.time);
    af+='<div class="activity-item"><div class="activity-dot" style="background:var(--accent)"></div><div><div class="activity-text">'+a.text+'</div><div class="activity-time">'+timeAgo(a.time)+' ('+fullDate+')</div></div></div>';
  });
  document.getElementById('activityFeed').innerHTML=af;
  // Pipeline bar
  renderPipelineBar('dashboardPipelineBar');
  // Sales funnel
  renderFunnel();
  
  // Sync Tip if offline
  if (localStorage.getItem('crm_migrated') !== 'true' && leads.length > 6) {
    var tip = '<div class="sync-tip" style="background:var(--bg2); border:1px dashed var(--accent); padding:15px; border-radius:12px; margin-top:20px; display:flex; align-items:center; gap:12px;">' +
              '<span style="font-size:24px">☁️</span>' +
              '<div><div style="font-weight:600; color:var(--text)">Cloud Sync Available</div>' +
              '<div style="font-size:12px; color:var(--text3)">Your data is currently local. Click the cloud icon in the top bar to sync with WordPress.</div></div>' +
              '</div>';
    var dbBottom = document.querySelector('.dashboard-bottom');
    if (dbBottom) dbBottom.insertAdjacentHTML('afterend', tip);
  }
}

function statCard(label,value,sub,color){
  return '<div class="stat-card"><div class="stat-label">'+label+'</div><div class="stat-value" style="color:'+color+'">'+value+'</div><div class="stat-sub">'+sub+'</div></div>';
}

function renderPipelineBar(containerId){
  var counts={};
  STAGES.forEach(function(s){counts[s.id]=0;});
  leads.forEach(function(l){if(counts[l.stage]!==undefined)counts[l.stage]++;});
  var total=leads.length||1;
  var bar='<div class="pipeline-bar-wrap">';
  var legend='<div class="pb-legend">';
  STAGES.forEach(function(s){
    var pct=Math.round(counts[s.id]/total*100);
    if(pct>0) bar+='<div class="pb-seg" style="width:'+pct+'%;background:'+s.color+'" title="'+s.label+': '+counts[s.id]+'">'+counts[s.id]+'</div>';
    legend+='<div class="pbl-item"><div class="pbl-dot" style="background:'+s.color+'"></div>'+s.label+' ('+counts[s.id]+')</div>';
  });
  bar+='</div>';legend+='</div>';
  document.getElementById(containerId).innerHTML=bar+legend;
}

// ===== SALES FUNNEL =====
var activeFunnelStage=null;

function renderFunnel(){
  var funnelStages=[
    {id:'new',label:'New Lead',icon:'\ud83c\udd95',color:'#3b82f6'},
    {id:'calling',label:'Calling',icon:'\ud83d\udcde',color:'#f59e0b'},
    {id:'interested',label:'Interested',icon:'\u2b50',color:'#f97316'},
    {id:'followup',label:'Follow-Up',icon:'\ud83d\udd04',color:'#a855f7'},
    {id:'visit',label:'Visit Scheduled',icon:'\ud83c\udfeb',color:'#7c3aed'},
    {id:'won',label:'Won \ud83c\udfc6',icon:'\ud83c\udfc6',color:'#10b981'}
  ];

  var stageActual={};
  funnelStages.forEach(function(s){stageActual[s.id]=0;});
  var lostCount=0;
  leads.forEach(function(l){
    if(l.stage==='lost'){lostCount++;return;}
    if(stageActual[l.stage]!==undefined) stageActual[l.stage]++;
  });

  // Cumulative counts for funnel tapering
  var cumulativeCounts=[];
  var runningTotal=0;
  for(var i=funnelStages.length-1;i>=0;i--){
    runningTotal+=stageActual[funnelStages[i].id];
    cumulativeCounts[i]=runningTotal;
  }

  var totalActive=cumulativeCounts[0]||0;
  var totalAll=totalActive+lostCount;
  var maxCount=Math.max(totalAll,1);

  // Build funnel visual (left side)
  var fhtml='<div class="funnel-visual">';
  // Dark top cap
  fhtml+='<div class="funnel-cap"></div>';

  var totalStages=funnelStages.length;
  funnelStages.forEach(function(stage,idx){
    var count=cumulativeCounts[idx];
    var pct=totalAll>0?Math.round(count/totalAll*100):0;

    // Taper: top width goes from 100% down to ~25%
    var topWidthPct=100-((idx)*(75/totalStages));
    var bottomWidthPct=100-((idx+1)*(75/totalStages));
    var tierHeight=52;

    // Build CSS clip-path for trapezoid shape
    var leftTop=((100-topWidthPct)/2);
    var rightTop=leftTop+topWidthPct;
    var leftBot=((100-bottomWidthPct)/2);
    var rightBot=leftBot+bottomWidthPct;
    var clipPath='polygon('+leftTop+'% 0%, '+rightTop+'% 0%, '+rightBot+'% 100%, '+leftBot+'% 100%)';

    var isActive=activeFunnelStage===stage.id;
    var activeClass=isActive?' active':'';
    var delay=idx*0.08;

    fhtml+='<div class="funnel-tier'+activeClass+'" style="width:100%;height:'+tierHeight+'px;animation:funnelTierAppear .5s ease '+delay+'s both" onclick="funnelTierClick(\''+stage.id+'\')">';
    fhtml+='<div class="funnel-tier-shape" style="clip-path:'+clipPath+';background:'+stage.color+'"></div>';
    fhtml+='<div class="funnel-tier-content">';
    fhtml+='<span class="funnel-tier-label">'+stage.label+'</span>';
    fhtml+='<span class="funnel-tier-count">'+count+'</span>';
    if(pct>0) fhtml+='<span class="funnel-tier-pct">'+pct+'%</span>';
    fhtml+='</div>';
    fhtml+='</div>';
  });

  // Lost tag below funnel
  var lostActive=activeFunnelStage==='lost'?' active':'';
  var lostPct=totalAll>0?Math.round(lostCount/totalAll*100):0;
  fhtml+='<div class="funnel-lost-tag'+lostActive+'" onclick="funnelTierClick(\'lost\')">';
  fhtml+='<span class="funnel-lost-tag-icon">\u274c</span>';
  fhtml+='<span class="funnel-lost-tag-text">Lost</span>';
  fhtml+='<span class="funnel-lost-tag-count">'+lostCount+'</span>';
  if(lostPct>0) fhtml+='<span class="funnel-lost-tag-text">('+lostPct+'%)</span>';
  fhtml+='</div>';

  fhtml+='</div>';

  // Right side: detail panel or hint
  fhtml+='<div class="funnel-right">';
  if(activeFunnelStage){
    fhtml+=renderFunnelDetail(activeFunnelStage,funnelStages,stageActual,cumulativeCounts,lostCount,totalAll);
  } else {
    fhtml+='<div class="funnel-hint">';
    fhtml+='<span class="funnel-hint-icon">\ud83d\udc48</span>';
    fhtml+='<div class="funnel-hint-text">Click any stage in the funnel to see lead details</div>';
    fhtml+='</div>';
  }
  fhtml+='</div>';

  // Summary row below
  var wonCount=stageActual['won']||0;
  var overallConv=totalAll>0?Math.round(wonCount/totalAll*100):0;
  var activeInPipeline=totalActive-wonCount;

  fhtml+='</div>'; // close funnel-container flex

  fhtml+='<div class="funnel-summary">';
  fhtml+='<div class="funnel-summary-item"><div class="funnel-summary-val" style="color:var(--accent)">'+totalAll+'</div><div class="funnel-summary-label">Total Leads</div></div>';
  fhtml+='<div class="funnel-summary-item"><div class="funnel-summary-val" style="color:var(--yellow)">'+activeInPipeline+'</div><div class="funnel-summary-label">In Pipeline</div></div>';
  fhtml+='<div class="funnel-summary-item"><div class="funnel-summary-val" style="color:var(--green)">'+wonCount+'</div><div class="funnel-summary-label">Won / Enrolled</div></div>';
  fhtml+='<div class="funnel-summary-item"><div class="funnel-summary-val" style="color:'+(overallConv>=30?'var(--green)':'var(--orange)')+'">'+overallConv+'%</div><div class="funnel-summary-label">Overall Win Rate</div></div>';
  fhtml+='</div>';

  document.getElementById('funnelContainer').innerHTML=fhtml;
}

function funnelTierClick(stageId){
  if(activeFunnelStage===stageId){
    activeFunnelStage=null;
  } else {
    activeFunnelStage=stageId;
  }
  renderFunnel();
}

function renderFunnelDetail(stageId,funnelStages,stageActual,cumulativeCounts,lostCount,totalAll){
  var isLost=stageId==='lost';
  var stageInfo=isLost
    ?{id:'lost',label:'Lost',icon:'\u274c',color:'#ef4444'}
    :funnelStages.find(function(s){return s.id===stageId;});
  if(!stageInfo) return '';

  var stageLeads=leads.filter(function(l){return l.stage===stageId;});
  var count=stageLeads.length;

  var html='<div class="funnel-detail-panel">';
  // Header
  html+='<div class="funnel-detail-header">';
  html+='<div class="funnel-detail-dot" style="background:'+stageInfo.color+'"></div>';
  html+='<div class="funnel-detail-title">'+stageInfo.icon+' '+stageInfo.label+'</div>';
  html+='<div class="funnel-detail-count" style="color:'+stageInfo.color+'">'+count+'</div>';
  html+='<button class="funnel-detail-close" onclick="funnelTierClick(\''+stageId+'\')" title="Close">\u2715</button>';
  html+='</div>';

  // Stats row
  if(!isLost){
    var idx=funnelStages.findIndex(function(s){return s.id===stageId;});
    var cumCount=cumulativeCounts[idx]||0;
    var pctOfTotal=totalAll>0?Math.round(cumCount/totalAll*100):0;
    var convToNext='—';
    if(idx<funnelStages.length-1){
      var nextCum=cumulativeCounts[idx+1]||0;
      convToNext=cumCount>0?Math.round(nextCum/cumCount*100)+'%':'0%';
    }
    html+='<div class="funnel-detail-stats">';
    html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val" style="color:'+stageInfo.color+'">'+stageActual[stageId]+'</div><div class="funnel-detail-stat-label">At This Stage</div></div>';
    html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val">'+cumCount+'</div><div class="funnel-detail-stat-label">Reached Here</div></div>';
    html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val">'+pctOfTotal+'%</div><div class="funnel-detail-stat-label">Of Total</div></div>';
    if(idx<funnelStages.length-1){
      html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val" style="color:var(--accent)">'+convToNext+'</div><div class="funnel-detail-stat-label">→ Next Stage</div></div>';
    }
    html+='</div>';
  } else {
    var lostPct=totalAll>0?Math.round(lostCount/totalAll*100):0;
    html+='<div class="funnel-detail-stats">';
    html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val" style="color:var(--red)">'+lostCount+'</div><div class="funnel-detail-stat-label">Total Lost</div></div>';
    html+='<div class="funnel-detail-stat"><div class="funnel-detail-stat-val" style="color:var(--red)">'+lostPct+'%</div><div class="funnel-detail-stat-label">Of All Leads</div></div>';
    html+='</div>';
  }

  // Leads list
  if(stageLeads.length>0){
    html+='<div class="funnel-detail-leads">';
    stageLeads.forEach(function(l){
      var m=getTeamMember(l.assignee);
      var avatarColor=m?m.color:'#888';
      html+='<div class="funnel-detail-lead" onclick="openDetail(\''+l.id+'\')">';
      html+='<div class="funnel-detail-lead-avatar" style="background:'+avatarColor+'">'+l.parentName.charAt(0)+'</div>';
      html+='<div class="funnel-detail-lead-info">';
      html+='<div class="funnel-detail-lead-name">'+l.parentName+'</div>';
      html+='<div class="funnel-detail-lead-sub">\ud83d\udcde '+l.phone+(l.classGrade?' · '+l.classGrade:'')+'</div>';
      html+='</div>';
      if(l.leadNo) html+='<span class="funnel-detail-lead-no">'+l.leadNo+'</span>';
      html+='</div>';
    });
    html+='</div>';
  } else {
    html+='<div style="text-align:center;padding:24px;color:var(--text3);font-size:13px">No leads at this stage</div>';
  }

  html+='</div>';
  return html;
}

// ===== LEADS PAGE =====
var currentView='grid';
var searchQuery='';

function setView(v,btn){
  currentView=v;
  document.querySelectorAll('.view-btn').forEach(function(b){b.classList.remove('active');});
  if(btn)btn.classList.add('active');
  renderLeads();
}

function refreshAll(){
  var currentM=getTeamMember(currentUser);
  var isSuper=currentM&&currentM.isSuperAdmin;
  var navTeam=document.querySelector('.nav-item[data-page="team"]');
  if(navTeam) navTeam.style.display=isSuper?'flex':'none';

  document.querySelectorAll('.admin-only').forEach(function(el){
    var displayType = el.classList.contains('team-header') ? 'flex' : 'inline-flex';
    el.style.display = isSuper ? displayType : 'none';
  });

  renderDashboard();renderLeads();renderPipeline();renderTeam();renderReports();
  populateFilterAssignee();renderSidebarTeam();updateUserBadge();
  
  if (typeof renderLoginUsers === 'function' && !loggedIn) {
    renderLoginUsers();
  }
}

function handleSearch(q){searchQuery=q.toLowerCase();renderLeads();}

function renderLeads(){
  var fs=document.getElementById('filterStatus').value;
  var fa=document.getElementById('filterAssignee').value;
  var fo=document.getElementById('filterSource').value;
  var filtered=leads.filter(function(l){
    if(fs&&l.stage!==fs)return false;
    if(fa&&l.assignee!==fa)return false;
    if(fo&&l.source!==fo)return false;
    if(searchQuery){
      var hay=(l.parentName+l.studentName+l.phone+l.notes).toLowerCase();
      if(hay.indexOf(searchQuery)===-1)return false;
    }
    return true;
  });
  filtered.sort(function(a,b){return new Date(b.createdAt)-new Date(a.createdAt);});
  var container=document.getElementById('leadsContainer');
  if(currentView==='grid'){
    container.className='leads-grid';
    container.innerHTML=filtered.map(leadCardHTML).join('');
  } else {
    container.className='leads-list';
    container.innerHTML=filtered.map(leadListRowHTML).join('');
  }
  if(filtered.length===0) container.innerHTML='<p style="color:var(--text3);padding:40px;text-align:center">No leads found</p>';
}

function leadCardHTML(l){
  var s=getStage(l.stage);
  var m=getTeamMember(l.assignee);
  var currentM=getTeamMember(currentUser);
  var isSuper=currentM&&currentM.isSuperAdmin;
  var h='<div class="lead-card" data-stage="'+l.stage+'" onclick="openDetail(\''+l.id+'\')">';
  h+='<div class="lead-card-top"><div><div class="lead-name">'+l.parentName+' <span class="lead-no-badge">'+(l.leadNo||'')+'</span></div>';
  if(l.studentName) h+='<div class="lead-student">Student: '+l.studentName+'</div>';
  h+='</div><div class="lead-actions">';
  h+='<button class="icon-btn" onclick="event.stopPropagation();editLead(\''+l.id+'\')" title="Edit">✏️</button>';
  if(isSuper) h+='<button class="icon-btn" onclick="event.stopPropagation();deleteLead(\''+l.id+'\')" title="Delete">🗑️</button>';
  h+='</div></div>';
  h+='<div class="lead-phone">📞 '+l.phone+'</div>';
  h+='<div class="lead-meta">';
  h+='<span class="stage-badge badge-'+l.stage+'">'+s.label+'</span>';
  h+='<span class="source-badge">'+l.source+'</span>';
  if(m) h+='<span class="assignee-chip">'+avatarHtml(m, 'av-sm')+m.name+'</span>';
  h+='</div></div>';
  return h;
}

function leadListRowHTML(l){
  var s=getStage(l.stage);
  var m=getTeamMember(l.assignee);
  var h='<div class="lead-list-row" onclick="openDetail(\''+l.id+'\')">';
  h+='<span class="llr-no lead-no-badge" style="min-width:60px">'+(l.leadNo||'')+'</span>';
  h+='<span class="llr-name">'+l.parentName+'</span>';
  h+='<span class="llr-phone">'+l.phone+'</span>';
  h+='<span class="llr-class">'+(l.classGrade||'-')+'</span>';
  h+='<span class="llr-stage"><span class="stage-badge badge-'+l.stage+'">'+s.label+'</span></span>';
  if(m) h+='<span class="llr-assignee">'+avatarHtml(m, 'av-sm')+m.name+'</span>';
  else h+='<span class="llr-assignee">-</span>';
  h+='<span class="llr-source source-badge">'+l.source+'</span>';
  h+='<span class="llr-date">'+fmtDate(l.createdAt)+'</span>';
  h+='</div>';
  return h;
}

// ===== PIPELINE PAGE =====
function renderPipeline(){
  var board=document.getElementById('pipelineBoard');
  var html='';
  STAGES.forEach(function(s){
    var items=leads.filter(function(l){return l.stage===s.id;});
    html+='<div class="pipeline-col"><div class="col-header" style="border-top:3px solid '+s.color+'"><span>'+s.label+'</span><span class="col-count">'+items.length+'</span></div><div class="col-cards">';
    items.forEach(function(l){
      var m=getTeamMember(l.assignee);
      html+='<div class="pipeline-card" onclick="openDetail(\''+l.id+'\')">';
      html+='<div class="pc-name">'+l.parentName+' <span class="lead-no-badge">'+(l.leadNo||'')+'</span></div>';
      html+='<div class="pc-phone">📞 '+l.phone+'</div>';
      html+='<div class="pc-footer"><span class="pc-source">'+l.source+'</span>';
      if(m) html+='<span class="assignee-chip">'+avatarHtml(m, 'av-sm')+'</span>';
      html+='</div>';
      html+='<div class="stage-move">';
      var idx=STAGES.findIndex(function(st){return st.id===s.id;});
      if(idx>0) html+='<button class="move-btn" onclick="event.stopPropagation();moveLead(\''+l.id+'\',\''+STAGES[idx-1].id+'\')">← Back</button>';
      if(idx<STAGES.length-1) html+='<button class="move-btn" onclick="event.stopPropagation();moveLead(\''+l.id+'\',\''+STAGES[idx+1].id+'\')">Next →</button>';
      html+='</div></div>';
    });
    html+='</div></div>';
  });
  board.innerHTML=html;
}

function moveLead(lid,newStage){
  var l=leads.find(function(x){return x.id===lid;});
  if(!l)return;
  var old=getStage(l.stage).label;
  l.stage=newStage;
  var nw=getStage(newStage).label;
  addActivity(l.parentName+' moved from '+old+' to '+nw);
  persist();refreshAll();showToast('Lead moved to '+nw,'success');
}

// ===== TEAM PAGE =====
function renderTeam(){
  var currentM=getTeamMember(currentUser);
  var isSuper=currentM&&currentM.isSuperAdmin;
  var grid=document.getElementById('teamGrid');
  var html='';
  team.forEach(function(m){
    var assigned=leads.filter(function(l){return l.assignee===m.id;});
    var wonCount=assigned.filter(function(l){return l.stage==='won';}).length;
    html+='<div class="team-card">';
    html+=avatarHtml(m, 'tc-avatar');
    html+='<div class="tc-name">'+m.name+'</div>';
    html+='<div class="tc-role">'+(m.role||'Team Member')+'</div>';
    if(m.isSuperAdmin) html+='<div class="tc-role" style="color:var(--accent);font-weight:600;font-size:11px;margin-top:-2px">👑 Super Admin</div>';
    
    // PIN Reset Alert for Super Admin
    var isResetRequested = resetRequests.indexOf(m.id) > -1;
    if(isSuper && isResetRequested){
      html+='<div style="background:rgba(211,47,47,0.08);border:1px dashed #d32f2f;border-radius:10px;padding:12px;margin-bottom:14px;animation:pulse 2s infinite">';
      html+='<div style="font-size:11px;font-weight:700;color:#d32f2f;margin-bottom:8px">🔑 PIN RESET REQUESTED</div>';
      html+='<div style="display:flex;gap:8px">';
      html+='<button class="btn-primary btn-sm" style="flex:1;background:#d32f2f;font-size:10px;padding:5px" onclick="handleResetRequest(\''+m.id+'\',true)">Reset & Show</button>';
      html+='<button class="btn-ghost btn-sm" style="flex:1;font-size:10px;padding:5px" onclick="handleResetRequest(\''+m.id+'\',false)">Ignore</button>';
      html+='</div></div>';
    }

    html+='<div class="tc-stats"><div class="tc-stat"><div class="tc-stat-val">'+assigned.length+'</div><div class="tc-stat-lbl">Leads</div></div>';
    html+='<div class="tc-stat"><div class="tc-stat-val">'+wonCount+'</div><div class="tc-stat-lbl">Won</div></div></div>';
    if(m.phone) html+='<div class="tc-contact">📞 '+m.phone+'</div>';
    if(m.email) html+='<div class="tc-contact">✉️ '+m.email+'</div>';
    var pinStatus=m.pin&&m.pin.length===4?'<span class="tc-pin-badge has-pin">🔒 PIN Set</span>':'<span class="tc-pin-badge no-pin">🔓 No PIN</span>';
    html+='<div style="margin-bottom:12px">'+pinStatus+'</div>';
    html+='<div class="tc-actions">';
    if(isSuper||m.id===currentUser){
      html+='<button class="btn-ghost btn-sm" onclick="editTeamMember(\''+m.id+'\')">Edit</button>';
      html+='<button class="btn-ghost btn-sm" onclick="resetPinForMember(\''+m.id+'\')">🔑 Reset PIN</button>';
    }
    if(isSuper&&team.length>1&&m.id!==currentUser) html+='<button class="btn-danger" onclick="deleteTeamMember(\''+m.id+'\')">Remove</button>';
    html+='</div></div>';
  });
  if(isSuper) html+='<div class="add-member-card" onclick="openAddTeamMember()"><div class="add-icon">+</div><div>Add Team Member</div></div>';
  grid.innerHTML=html;
}

// ===== REPORTS PAGE =====
function renderReports(){
  var total=leads.length,won=0,lost=0;
  leads.forEach(function(l){if(l.stage==='won')won++;if(l.stage==='lost')lost++;});
  var rate=total?Math.round(won/total*100):0;
  document.getElementById('reportStats').innerHTML=
    statCard('Total Leads',total,'All time','var(--accent)')+
    statCard('Won',won,'Enrolled','var(--green)')+
    statCard('Lost',lost,'Not enrolled','var(--red)')+
    statCard('Win Rate',rate+'%','Conversion','var(--orange)');
  // Stage chart
  var sc='';
  STAGES.forEach(function(s){
    var c=leads.filter(function(l){return l.stage===s.id;}).length;
    var pct=total?Math.round(c/total*100):0;
    sc+=barRow(s.label,c,pct,s.color);
  });
  document.getElementById('stageChart').innerHTML=sc;
  // Source chart
  var sources=['meta','instagram','referral','walk-in','other'];
  var srcLabels={meta:'Meta Ads',instagram:'Instagram',referral:'Referral','walk-in':'Walk-In',other:'Other'};
  var srcColors={meta:'#3b82f6',instagram:'#ec4899',referral:'#10b981','walk-in':'#f59e0b',other:'#6b7280'};
  var so='';
  sources.forEach(function(s){
    var c=leads.filter(function(l){return l.source===s;}).length;
    var pct=total?Math.round(c/total*100):0;
    so+=barRow(srcLabels[s],c,pct,srcColors[s]);
  });
  document.getElementById('sourceChart').innerHTML=so;
  // Team chart
  var tc='';
  team.forEach(function(m){
    var c=leads.filter(function(l){return l.assignee===m.id;}).length;
    var pct=total?Math.round(c/total*100):0;
    tc+=barRow(m.name,c,pct,m.color);
  });
  document.getElementById('teamChart').innerHTML=tc;
  // Conversion
  var cv='';
  team.forEach(function(m){
    var assigned=leads.filter(function(l){return l.assignee===m.id;});
    var w=assigned.filter(function(l){return l.stage==='won';}).length;
    var r=assigned.length?Math.round(w/assigned.length*100):0;
    cv+=barRow(m.name,r+'%',r,m.color);
  });
  document.getElementById('conversionChart').innerHTML=cv;
}

function barRow(label,val,pct,color){
  return '<div class="bar-row"><span class="bar-label">'+label+'</span><div class="bar-track"><div class="bar-fill" style="width:'+Math.max(pct,2)+'%;background:'+color+'"></div></div><span class="bar-val">'+val+'</span></div>';
}
