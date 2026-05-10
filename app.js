// ===== LOGIN SYSTEM =====
var selectedLoginUser=null;

function initLoginScreen(){
  renderLoginUsers();
  createParticles();
  document.getElementById('loginOverlay').classList.remove('fade-out');
  document.getElementById('loginOverlay').style.display='flex';
}

function renderLoginUsers(){
  var grid=document.getElementById('loginUserGrid');
  var html='';
  team.forEach(function(m){
    var hasPin=m.pin&&m.pin.length===4;
    var pinLabel=hasPin?'🔒 PIN Set':'🔓 No PIN – Tap to enter';
    html+='<div class="login-user-card" onclick="selectLoginUser(\''+m.id+'\')">'+
      avatarHtml(m, 'login-user-avatar')+
      '<div class="login-user-name">'+m.name+'</div>'+
      '<div class="login-user-role">'+(m.role||'Team Member')+'</div>'+
      '<div class="login-pin-status '+(hasPin?'has-pin':'no-pin')+'">'+pinLabel+'</div>'+
    '</div>';
  });
  grid.innerHTML=html;
}

function selectLoginUser(id){
  selectedLoginUser=id;
  var m=getTeamMember(id);
  if(!m)return;
  // If user has no PIN set, log in directly
  if(!m.pin||m.pin.length<4){
    loginSuccess(m,true);
    return;
  }
  // Show selected user avatar + name
  document.getElementById('loginSelectedUser').innerHTML=
    avatarHtml(m, 'login-sel-avatar')+
    '<div class="login-sel-name">'+m.name+'</div>';
  // Switch to PIN step
  document.getElementById('loginSelectStep').classList.add('hidden');
  document.getElementById('loginPinStep').classList.remove('hidden');
  // Clear & focus first PIN digit
  clearPinInputs();
  setTimeout(function(){document.querySelectorAll('.pin-digit')[0].focus();},100);
}

function loginSuccess(m,isFirstTime){
  loggedIn=true;
  currentUser=m.id;
  persist();
  var overlay=document.getElementById('loginOverlay');
  overlay.classList.add('fade-out');
  setTimeout(function(){
    overlay.style.display='none';
    refreshAll();
    checkLeadNotifications(m.id);
    if(isFirstTime){
      showToast('Welcome, '+m.name+'! Please set a PIN for secure login.','success');
      setTimeout(function(){showSetPinModal();},600);
    } else {
      showToast('Welcome back, '+m.name+'! 🎉','success');
    }
  },500);
}

function checkLeadNotifications(uid){
  var currentM=getTeamMember(uid);
  var isSuper=currentM && currentM.isSuperAdmin;
  
  var myLeads=leads.filter(function(l){return l.assignee===uid && l.stage!=='won' && l.stage!=='lost';});
  var banner=document.getElementById('taskNotification');
  var nbText=document.getElementById('nbText');
  var nbBtn=banner.querySelector('.nb-btn');
  
  if(isSuper && resetRequests.length > 0){
    nbText.innerHTML='<strong>Security Alert:</strong> '+resetRequests.length+' team members have requested a PIN reset.';
    nbBtn.textContent='Reset PINs';
    nbBtn.onclick=function(){ navigateTo('team', document.querySelector('[data-page="team"]')); };
    banner.classList.remove('hidden');
    banner.style.background='linear-gradient(135deg, #d32f2f, #b71c1c)';
  } else if(myLeads.length>0){
    nbText.textContent='Welcome back! You have '+myLeads.length+' active leads assigned to you.';
    nbBtn.textContent='View Leads';
    nbBtn.onclick=viewMyLeads;
    banner.classList.remove('hidden');
    banner.style.background='linear-gradient(135deg,var(--accent),var(--accent2))';
  } else {
    banner.classList.add('hidden');
  }
}

function viewMyLeads(){
  navigateTo('leads', document.querySelector('[data-page="leads"]'));
  document.getElementById('filterAssignee').value=currentUser;
  renderLeads();
  closeNotification();
}

function handleResetRequest(id, approve){
  if(approve){
    var m=getTeamMember(id);
    if(!m)return;
    var newPin=generatePin();
    m.pin=newPin;
    var idx=resetRequests.indexOf(id);
    if(idx>-1) resetRequests.splice(idx,1);
    persist();
    refreshAll();
    alert('PIN for '+m.name+' has been reset to: '+newPin+'\n\nPlease share this with them securely.');
  } else {
    var idx=resetRequests.indexOf(id);
    if(idx>-1) resetRequests.splice(idx,1);
    persist();
    refreshAll();
  }
}

function closeNotification(){
  document.getElementById('taskNotification').classList.add('hidden');
}

function showSetPinModal(){
  document.getElementById('setPinForm').reset();
  document.getElementById('setPinError').classList.add('hidden');
  openModal('setPinModal');
  setTimeout(function(){document.getElementById('newPin1').focus();},200);
}

function saveNewPin(e){
  e.preventDefault();
  var p1=document.getElementById('newPin1').value.trim();
  var p2=document.getElementById('newPin2').value.trim();
  if(p1.length!==4||!/^[0-9]{4}$/.test(p1)){
    document.getElementById('setPinError').textContent='PIN must be exactly 4 digits.';
    document.getElementById('setPinError').classList.remove('hidden');
    return;
  }
  if(p1!==p2){
    document.getElementById('setPinError').textContent='PINs do not match. Try again.';
    document.getElementById('setPinError').classList.remove('hidden');
    return;
  }
  // Check uniqueness
  var conflict=team.find(function(m){return m.pin===p1&&m.id!==currentUser;});
  if(conflict){
    document.getElementById('setPinError').textContent='This PIN is already used by '+conflict.name+'.';
    document.getElementById('setPinError').classList.remove('hidden');
    return;
  }
  // Save
  var m=getTeamMember(currentUser);
  if(m){m.pin=p1;persist();}
  closeModal('setPinModal');
  showToast('PIN set successfully! 🔒','success');
}

function generatePin(){
  return String(Math.floor(1000+Math.random()*9000));
}

function forgotPin(){
  if(!selectedLoginUser)return;
  var m=getTeamMember(selectedLoginUser);
  if(!m)return;
  
  // Check if already requested
  if(resetRequests.indexOf(m.id) > -1){
    alert('A reset request for '+m.name+' is already pending. Please contact the Master Admin.');
    return;
  }
  
  if(!confirm('Request Master Admin to reset your PIN?'))return;
  
  resetRequests.push(m.id);
  persist();
  alert('Your PIN reset request has been sent to the Master Admin. Please wait for them to reset it.');
  backToUserSelect();
  renderLoginUsers();
}

function resetPinForMember(id){
  var m=getTeamMember(id);
  if(!m)return;
  if(!m.email){
    // No email — generate PIN and show it directly
    if(!confirm('No email on file for '+m.name+'.\nGenerate a new PIN and show it on screen?'))return;
    var newPin=generatePin();
    m.pin=newPin;
    persist();refreshAll();
    alert('New PIN for '+m.name+': '+newPin+'\n\nPlease share this with them securely.');
    showToast('PIN reset for '+m.name,'success');
    return;
  }
  if(!confirm('Reset PIN for '+m.name+'?\nA new PIN will be generated and emailed to:\n'+m.email))return;
  var newPin=generatePin();
  m.pin=newPin;
  persist();refreshAll();
  sendPinEmail(m,newPin);
  showToast('New PIN sent to '+m.email+' ✉️','success');
}

function sendPinEmail(member,pin){
  var subject=encodeURIComponent('Starseed Montessori CRM — Your New Login PIN');
  var body=encodeURIComponent(
    'Hello '+member.name+',\n\n'+
    'Your login PIN for the Starseed Montessori CRM has been reset.\n\n'+
    '🔐 Your New PIN: '+pin+'\n\n'+
    'Please keep this PIN secure and do not share it with anyone.\n'+
    'You can change your PIN from the Team page after logging in.\n\n'+
    'Best regards,\n'+
    'Starseed Montessori School CRM'
  );
  window.open('mailto:'+member.email+'?subject='+subject+'&body='+body,'_blank');
}

function backToUserSelect(){
  selectedLoginUser=null;
  document.getElementById('loginPinStep').classList.add('hidden');
  document.getElementById('loginSelectStep').classList.remove('hidden');
  document.getElementById('pinError').classList.add('hidden');
  clearPinInputs();
}

function clearPinInputs(){
  document.querySelectorAll('.pin-digit').forEach(function(inp){
    inp.value='';inp.classList.remove('error');
  });
}

function setupPinInputs(){
  var digits=document.querySelectorAll('.pin-digit');
  digits.forEach(function(inp,i){
    inp.addEventListener('input',function(e){
      var val=this.value.replace(/[^0-9]/g,'');
      this.value=val;
      if(val&&i<3)digits[i+1].focus();
      // Auto-submit when all 4 digits entered
      if(i===3&&val){
        setTimeout(function(){attemptLogin();},150);
      }
    });
    inp.addEventListener('keydown',function(e){
      if(e.key==='Backspace'&&!this.value&&i>0){
        digits[i-1].focus();
        digits[i-1].value='';
      }
      if(e.key==='Enter') attemptLogin();
    });
    // Paste support
    inp.addEventListener('paste',function(e){
      e.preventDefault();
      var paste=(e.clipboardData||window.clipboardData).getData('text').replace(/[^0-9]/g,'');
      for(var j=0;j<4&&j<paste.length;j++){
        digits[j].value=paste[j];
      }
      if(paste.length>=4){
        digits[3].focus();
        setTimeout(function(){attemptLogin();},150);
      } else if(paste.length>0){
        digits[Math.min(paste.length,3)].focus();
      }
    });
  });
}

function attemptLogin(){
  if(!selectedLoginUser)return;
  var pin='';
  document.querySelectorAll('.pin-digit').forEach(function(inp){pin+=inp.value;});
  if(pin.length<4)return;
  var m=getTeamMember(selectedLoginUser);
  if(!m)return;
  if(m.pin===pin){
    loginSuccess(m,false);
  } else {
    // Wrong PIN
    document.getElementById('pinError').classList.remove('hidden');
    document.querySelectorAll('.pin-digit').forEach(function(inp){inp.classList.add('error');});
    setTimeout(function(){
      clearPinInputs();
      document.querySelectorAll('.pin-digit')[0].focus();
    },600);
  }
}

function lockScreen(){
  loggedIn=false;
  selectedLoginUser=null;
  backToUserSelect();
  renderLoginUsers();
  closeNotification();
  var overlay=document.getElementById('loginOverlay');
  overlay.style.display='flex';
  overlay.classList.remove('fade-out');
}

function createParticles(){
  var container=document.getElementById('loginParticles');
  container.innerHTML='';
  var colors=['rgba(99,102,241,.6)','rgba(139,92,246,.5)','rgba(59,130,246,.5)','rgba(16,185,129,.4)','rgba(245,158,11,.4)'];
  for(var i=0;i<20;i++){
    var p=document.createElement('div');
    p.className='login-particle';
    var size=Math.random()*6+3;
    p.style.width=size+'px';
    p.style.height=size+'px';
    p.style.left=Math.random()*100+'%';
    p.style.background=colors[Math.floor(Math.random()*colors.length)];
    p.style.animationDuration=(Math.random()*6+4)+'s';
    p.style.animationDelay=(Math.random()*6)+'s';
    container.appendChild(p);
  }
}

function updateCloudStatus(status, title) {
  var el = document.getElementById('cloudStatus');
  if (!el) return;
  el.className = 'cloud-status ' + status;
  if (title) el.title = title;
}

// Update the sync handler in data.js to call this if needed, 
// but for now we'll set it to online if crmDB.isMigrated()
function initAppStatus() {
  if (window.db) {
    updateCloudStatus('online', 'Cloud Database Connected');
  } else {
    updateCloudStatus('offline', 'Connecting to Cloud...');
  }
}

async function forceSyncNow() {
  var currentM = getTeamMember(currentUser);
  if (!currentM || !currentM.isSuperAdmin) {
    showToast('Only Admin can force sync', 'error');
    return;
  }
  
  if (!confirm('Force upload all local data to Cloud? This will overwrite existing cloud data if any.')) return;
  
  // Show Progress Overlay
  const overlay = document.getElementById('syncOverlay');
  const bar = document.getElementById('syncProgressBar');
  const text = document.getElementById('syncStatusText');
  
  function updateProgress(pct, msg) {
    if (bar) bar.style.width = pct + '%';
    if (text) text.textContent = Math.round(pct) + '% Complete — ' + msg;
  }

  overlay.classList.remove('hidden');
  updateProgress(0, 'Connecting to Cloud...');

  try {
    console.log('☁️ Force sync initiated...');
    localStorage.setItem('crm_migrated', 'true');
    
    // Ensure activities exists
    const safeActivities = activities || [];
    const totalSteps = team.length + leads.length + safeActivities.length;
    let completed = 0;

    // Small delay to let UI show overlay
    await new Promise(r => setTimeout(r, 500));

    // 1. Sync Team
    if (team.length > 0) {
      console.log('👥 Syncing team...');
      updateProgress((completed/totalSteps)*100, 'Uploading Team Profile...');
      await crmDB.saveBatch('team', team);
      completed += team.length;
    }

    // 2. Sync Leads in Chunks
    if (leads.length > 0) {
      console.log('🎯 Syncing leads...');
      const chunkSize = 25; // Smaller chunks for smoother progress
      for (let i = 0; i < leads.length; i += chunkSize) {
        const chunk = leads.slice(i, i + chunkSize);
        const currentPct = (completed / totalSteps) * 100;
        updateProgress(currentPct, `Uploading Leads (${i}/${leads.length})...`);
        await crmDB.saveBatch('leads', chunk);
        completed += chunk.length;
      }
    }

    // 3. Sync Activities
    if (safeActivities.length > 0) {
      console.log('📝 Syncing activities...');
      updateProgress((completed/totalSteps)*100, 'Uploading Activity History...');
      const activitiesWithIds = safeActivities.map((a, i) => ({id: 'act_'+i, ...a}));
      await crmDB.saveBatch('activities', activitiesWithIds);
      completed += safeActivities.length;
    }

    updateProgress(100, 'All data secured in cloud!');
    setTimeout(() => {
      overlay.classList.add('hidden');
      showToast('Cloud Sync Successful! ☁️', 'success');
      initAppStatus();
      if (typeof refreshAll === 'function') refreshAll();
    }, 1500);

  } catch (e) {
    console.error('❌ Sync failed:', e);
    overlay.classList.add('hidden');
    alert('Sync Error: ' + e.message + '\n\nPlease check your internet connection and try again.');
    updateCloudStatus('offline', 'Sync Failed');
  }
}

// ===== NAVIGATION =====
function navigateTo(page,el){
  document.querySelectorAll('.page').forEach(function(p){p.classList.remove('active');});
  document.getElementById('page-'+page).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(function(n){n.classList.remove('active');});
  if(el)el.classList.add('active');
  document.getElementById('pageTitle').textContent=page.charAt(0).toUpperCase()+page.slice(1);
  refreshAll();
}

function toggleSidebar(){document.getElementById('sidebar').classList.toggle('open');}

// ===== TOAST =====
function showToast(msg,type){
  var t=document.getElementById('toast');
  t.textContent=msg;t.className='toast '+(type||'success');
  t.classList.remove('hidden');
  setTimeout(function(){t.classList.add('hidden');},2500);
}

// ===== MODAL HELPERS =====
function openModal(id){document.getElementById(id).classList.remove('hidden');}
function closeModal(id){document.getElementById(id).classList.add('hidden');}

// ===== USER MENU =====
function toggleUserMenu(){ /* disabled - badge is display only */ }
function updateUserBadge(){
  var m=getTeamMember(currentUser);
  if(!m)return;
  var av = document.getElementById('currentUserAvatar');
  if(m.photo){
    av.style.background = 'url('+m.photo+') center/cover';
    av.textContent = '';
  } else {
    av.style.background = m.color;
    av.textContent = m.name.charAt(0);
    av.style.color = '#fff';
  }
  document.getElementById('currentUserName').textContent=m.name;
}

// ===== BULK IMPORT =====
function downloadCSVTemplate() {
  var headers = "Parent Name,Student Name,WhatsApp,Class/Grade,Source,Stage,Campaign,Notes\n";
  var sample = "Ali Khan,Zain Ali,+92 300 1234567,Grade 1,meta,new,Admissions 2026,Needs a callback\n";
  var blob = new Blob([headers + sample], { type: 'text/csv' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'leads_template.csv';
  a.click();
}

function parseCSV(csv) {
  var lines = csv.split(/\r?\n/);
  var result = [];
  var headers = lines[0].split(',').map(function(h) { return h.trim().replace(/^"|"$/g, ''); });
  
  for (var i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    var obj = {};
    var currentLine = lines[i];
    var cells = [];
    var inQuotes = false;
    var currentCell = '';
    
    for (var c = 0; c < currentLine.length; c++) {
      var char = currentLine[c];
      if (char === '"' && currentLine[c+1] === '"') {
        currentCell += '"';
        c++;
      } else if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        cells.push(currentCell);
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    cells.push(currentCell);
    
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = cells[j] ? cells[j].trim() : '';
    }
    result.push(obj);
  }
  return result;
}

function handleCSVUpload(e) {
  var file = e.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(event) {
    var text = event.target.result;
    var data = parseCSV(text);
    var count = 0;
    data.forEach(function(row) {
       if (!row['Parent Name'] && !row['WhatsApp'] && !row['Phone']) return;
       var lead = {
         id: genId(),
         parentName: row['Parent Name'] || '',
         studentName: row['Student Name'] || '',
         phone: row['WhatsApp'] || row['Phone'] || '',
         whatsapp: row['WhatsApp'] || row['Phone'] || '',
         classGrade: row['Class/Grade'] || '',
         source: mapSource(row['Source']),
         stage: mapStage(row['Stage']),
         campaign: row['Campaign'] || '',
         followupDate: '',
         notes: row['Notes'] || '',
         assignee: currentUser,
         createdAt: new Date().toISOString()
       };
       lead.leadNo = getNextLeadNumber();
       leads.unshift(lead);
       count++;
    });
    if (count > 0) {
      addActivity(count + ' leads imported from CSV');
      persist();
      refreshAll();
      showToast(count + ' leads successfully imported!', 'success');
    } else {
      showToast('No valid leads found in CSV', 'error');
    }
    document.getElementById('csvUploadInput').value = '';
  };
  reader.readAsText(file);
}

function mapSource(s) {
  var val = (s || '').toLowerCase().trim();
  var sources = ['meta','instagram','referral','walk-in','other'];
  return sources.indexOf(val) > -1 ? val : 'meta';
}

function mapStage(s) {
  var val = (s || '').toLowerCase().trim();
  var stages = STAGES.map(function(st){ return st.id; });
  return stages.indexOf(val) > -1 ? val : 'new';
}

// ===== BACKUP EXPORT / IMPORT =====
function downloadBackup() {
  var data = {
    team: team,
    leads: leads,
    activities: activities
  };
  var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  var dateStr = new Date().toISOString().split('T')[0];
  a.download = 'crm_backup_' + dateStr + '.json';
  a.click();
  showToast('Backup downloaded successfully', 'success');
}

function handleBackupImport(e) {
  var file = e.target.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = async function(event) {
    try {
      var data = JSON.parse(event.target.result);
      if (data.team && data.leads) {
        team = data.team;
        leads = data.leads;
        activities = data.activities || [];
        
        showToast('Importing data...', 'info');
        
        // Save locally
        localStorage.setItem('crm_migrated', 'true');
        persist();
        
        // IMPORTANT: Sync to Cloud immediately if we are on a real server (like WordPress)
        if (window.db && location.protocol !== 'file:') {
          try {
            showToast('Syncing to Cloud...', 'info');
            if (team.length > 0) await crmDB.saveBatch('team', team);
            if (leads.length > 0) await crmDB.saveBatch('leads', leads);
            showToast('Database restored and synced to cloud! ☁️', 'success');
          } catch (syncErr) {
            console.error('Cloud sync failed after import:', syncErr);
            showToast('Restored locally, but cloud sync failed.', 'warning');
          }
        } else {
          showToast('Database restored locally!', 'success');
        }
        
        refreshAll();
      } else {
        showToast('Invalid backup file structure.', 'error');
      }
    } catch (err) {
      showToast('Failed to read backup file.', 'error');
    }
    document.getElementById('backupUploadInput').value = '';
  };
  reader.readAsText(file);
}

// ===== ADD / EDIT LEAD =====
function openAddLead(){
  document.getElementById('modalTitle').textContent='Add New Lead';
  document.getElementById('leadForm').reset();
  document.getElementById('fLeadId').value='';
  populateAssigneeSelect('fAssignee');
  openModal('leadModal');
}

function editLead(id){
  var l=leads.find(function(x){return x.id===id;});
  if(!l)return;
  document.getElementById('modalTitle').textContent='Edit Lead';
  document.getElementById('fLeadId').value=l.id;
  document.getElementById('fParentName').value=l.parentName;
  document.getElementById('fStudentName').value=l.studentName||'';
  document.getElementById('fWhatsapp').value=l.whatsapp||l.phone||'';
  document.getElementById('fClass').value=l.classGrade||'';
  document.getElementById('fSource').value=l.source;
  document.getElementById('fStage').value=l.stage;
  document.getElementById('fCampaign').value=l.campaign||'';
  document.getElementById('fFollowupDate').value=l.followupDate||'';
  document.getElementById('fNotes').value=l.notes||'';
  populateAssigneeSelect('fAssignee');
  document.getElementById('fAssignee').value=l.assignee;
  openModal('leadModal');
}

function saveLead(e){
  e.preventDefault();
  var id=document.getElementById('fLeadId').value;
  var data={
    parentName:document.getElementById('fParentName').value.trim(),
    studentName:document.getElementById('fStudentName').value.trim(),
    phone:document.getElementById('fWhatsapp').value.trim(),
    whatsapp:document.getElementById('fWhatsapp').value.trim(),
    classGrade:document.getElementById('fClass').value.trim(),
    source:document.getElementById('fSource').value,
    stage:document.getElementById('fStage').value,
    assignee:document.getElementById('fAssignee').value,
    campaign:document.getElementById('fCampaign').value.trim(),
    followupDate:document.getElementById('fFollowupDate').value,
    notes:document.getElementById('fNotes').value.trim()
  };
  if(id){
    var idx=leads.findIndex(function(x){return x.id===id;});
    if(idx>-1){data.id=id;data.createdAt=leads[idx].createdAt;leads[idx]=data;}
    addActivity('Lead updated: '+data.parentName);
    showToast('Lead updated!','success');
  } else {
    data.id=genId();
    data.leadNo=getNextLeadNumber();
    data.createdAt=new Date().toISOString();
    leads.unshift(data);
    addActivity('New lead added: '+data.parentName+' ('+data.leadNo+')');
    showToast('Lead added!','success');
  }
  persist();closeModal('leadModal');refreshAll();
}

function getNextLeadNumber(){
  var max=1000;
  leads.forEach(function(l){
    if(l.leadNo){
      var num=parseInt(l.leadNo.replace('L-',''));
      if(num>max)max=num;
    }
  });
  return 'L-'+(max+1);
}

function ensureLeadNumbers(){
  var changed=false;
  // We process from oldest to newest to maintain sequence if possible
  var sorted = leads.slice().sort(function(a,b){ return new Date(a.createdAt) - new Date(b.createdAt); });
  sorted.forEach(function(l){
    if(!l.leadNo){
      l.leadNo = getNextLeadNumber();
      changed=true;
    }
  });
  if(changed) persist();
}

function deleteLead(id){
  var currentM=getTeamMember(currentUser);
  if(!currentM||!currentM.isSuperAdmin){ showToast('Only Admin can delete leads','error'); return; }
  if(!confirm('Delete this lead?'))return;
  var l=leads.find(function(x){return x.id===id;});
  leads=leads.filter(function(x){return x.id!==id;});
  if(l)addActivity('Lead deleted: '+l.parentName);
  
  // Firestore sync
  if(window.db && localStorage.getItem('crm_migrated')){
    window.fs.deleteDoc(window.fs.doc(db, 'leads', id)).catch(e => console.error(e));
  }
  
  persist();refreshAll();showToast('Lead deleted','error');
}

// ===== LEAD DETAIL =====
function openDetail(id){
  var l=leads.find(function(x){return x.id===id;});
  if(!l)return;
  var m=getTeamMember(l.assignee);
  var s=getStage(l.stage);
  var h='<div class="stage-selector">';
  STAGES.forEach(function(st){
    var cls=st.id===l.stage?'stage-opt badge-'+st.id+' active':'stage-opt badge-'+st.id;
    h+='<span class="'+cls+'" onclick="changeStageFromDetail(\''+l.id+'\',\''+st.id+'\')">'+st.label+'</span>';
  });
  h+='</div>';
  h+='<div class="detail-section-title"><span>📊 Primary Information</span></div>';
  h+='<div class="detail-grid"><div>';
  h+=detailField('Lead ID',l.leadNo||'-');
  h+=detailField('Parent Name',l.parentName);
  h+=detailField('Student Name',l.studentName||'-');
  h+=detailField('WhatsApp / Phone',l.whatsapp||l.phone||'-');
  h+='</div><div>';
  h+=detailField('Class / Grade',l.classGrade||'-');
  h+=detailField('Lead Source',l.source);
  h+=detailField('Campaign',l.campaign||'-');
  h+=detailField('Assigned To',m?m.name:'-');
  h+='</div></div>';

  h+='<div class="detail-section-title"><span>🛠️ Lead Metadata</span></div>';
  h+='<div class="detail-grid"><div>';
  h+=detailField('Created Date',fmtDate(l.createdAt));
  h+='</div><div>';
  h+=detailField('Follow-Up Date',l.followupDate?fmtDate(l.followupDate):'Not set');
  h+='</div></div>';

  if(l.notes) {
    h+='<div class="detail-section-title"><span>📝 Interaction Notes</span></div>';
    h+='<div class="detail-notes">'+l.notes+'</div>';
  }

  h+='<div class="detail-actions">';
  var wa=l.whatsapp||l.phone;
  var currentM=getTeamMember(currentUser);
  var isSuper=currentM&&currentM.isSuperAdmin;
  if(wa) h+='<a href="https://wa.me/'+wa.replace(/[^0-9]/g,'')+'" target="_blank" class="whatsapp-btn">💬 WhatsApp</a>';
  h+='<a href="tel:'+l.phone+'" class="call-btn">📞 Call Now</a>';
  h+='<button class="btn-primary" onclick="closeModal(\'detailModal\');editLead(\''+l.id+'\')">✏️ Edit Details</button>';
  if(isSuper) h+='<button class="btn-danger" style="margin-left:auto" onclick="closeModal(\'detailModal\');deleteLead(\''+l.id+'\')">🗑️ Delete</button>';
  h+='</div>';
  document.getElementById('detailTitle').textContent=l.parentName + ' (' + (l.leadNo||'#') + ')';
  document.getElementById('detailBody').innerHTML=h;
  openModal('detailModal');
}

function detailField(label,val){return '<div class="detail-field"><label>'+label+'</label><span>'+val+'</span></div>';}

function changeStageFromDetail(lid,stage){
  var l=leads.find(function(x){return x.id===lid;});
  if(!l)return;
  var old=getStage(l.stage).label;
  l.stage=stage;
  addActivity(l.parentName+' moved to '+getStage(stage).label);
  persist();openDetail(lid);refreshAll();
  showToast('Stage updated!','success');
}

// ===== TEAM MODAL =====
function openAddTeamMember(){
  document.getElementById('teamModalTitle').textContent='Add Team Member';
  document.getElementById('teamForm').reset();
  document.getElementById('tMemberId').value='';
  var sa=document.getElementById('tSuperAdmin');
  if(sa){sa.value='false';sa.disabled=false;}
  document.getElementById('tPhoto').value='';
  document.getElementById('tPhotoBase64').value='';
  document.getElementById('tPhotoPreview').style.display='none';
  renderColorPicker('');
  openModal('teamModal');
}
function editTeamMember(id){
  var m=getTeamMember(id);if(!m)return;
  var currentM=getTeamMember(currentUser);
  var isSuper=currentM&&currentM.isSuperAdmin;
  document.getElementById('teamModalTitle').textContent='Edit Team Member';
  document.getElementById('tMemberId').value=m.id;
  document.getElementById('tName').value=m.name;
  document.getElementById('tRole').value=m.role||'';
  document.getElementById('tPhone').value=m.phone||'';
  document.getElementById('tEmail').value=m.email||'';
  document.getElementById('tPin').value=m.pin||'';
  var sa=document.getElementById('tSuperAdmin');
  if(sa){sa.value=m.isSuperAdmin?'true':'false';sa.disabled=!isSuper;}
  document.getElementById('tPhoto').value='';
  document.getElementById('tPhotoBase64').value=m.photo||'';
  if(m.photo){
    document.getElementById('tPhotoPreview').src=m.photo;
    document.getElementById('tPhotoPreview').style.display='block';
  }else{
    document.getElementById('tPhotoPreview').style.display='none';
  }
  renderColorPicker(m.color);
  openModal('teamModal');
}
function saveTeamMember(e){
  e.preventDefault();
  var id=document.getElementById('tMemberId').value;
  var sel=document.querySelector('.cp-swatch.selected');
  var color=sel?sel.dataset.color:COLORS[0];
  var pinVal=document.getElementById('tPin').value.trim();
  // Check PIN uniqueness (no two members with same PIN)
  var pinConflict=team.find(function(m){return m.pin===pinVal&&m.id!==id;});
  if(pinConflict){
    showToast('PIN already in use by '+pinConflict.name+'! Choose a different PIN.','error');
    return;
  }
  var sa=document.getElementById('tSuperAdmin');
  var isSuperAdmin=sa?(sa.value==='true'):false;
  var photoVal=document.getElementById('tPhotoBase64').value;
  var data={name:document.getElementById('tName').value.trim(),role:document.getElementById('tRole').value.trim(),phone:document.getElementById('tPhone').value.trim(),email:document.getElementById('tEmail').value.trim(),color:color,pin:pinVal,isSuperAdmin:isSuperAdmin,photo:photoVal};
  if(id){
    var idx=team.findIndex(function(x){return x.id===id;});
    if(idx>-1){
      data.id=id;
      var currentM=getTeamMember(currentUser);
      if(currentM&&!currentM.isSuperAdmin){ data.isSuperAdmin=team[idx].isSuperAdmin; }
      team[idx]=data;
    }
    showToast('Member updated!','success');
  } else {
    data.id=genId();team.push(data);
    showToast('Member added!','success');
  }
  persist();closeModal('teamModal');refreshAll();
}
function deleteTeamMember(id){
  var currentM=getTeamMember(currentUser);
  if(!currentM||!currentM.isSuperAdmin){ showToast('Only Super Admin can remove members','error'); return; }
  if(!confirm('Remove this team member?'))return;
  team=team.filter(function(x){return x.id!==id;});
  leads.forEach(function(l){if(l.assignee===id)l.assignee=team.length?team[0].id:'';});

  // Firestore sync
  if(window.db && localStorage.getItem('crm_migrated')){
    window.fs.deleteDoc(window.fs.doc(db, 'team', id)).catch(e => console.error(e));
  }

  persist();refreshAll();showToast('Member removed','error');
}
function renderColorPicker(selected){
  var cp=document.getElementById('colorPicker');
  cp.innerHTML=COLORS.map(function(c){
    var cls=c===selected?'cp-swatch selected':'cp-swatch';
    return '<div class="'+cls+'" style="background:'+c+'" data-color="'+c+'" onclick="selectColor(this)"></div>';
  }).join('');
}
function selectColor(el){
  document.querySelectorAll('.cp-swatch').forEach(function(s){s.classList.remove('selected');});
  el.classList.add('selected');
}

// ===== HELPERS =====
function populateAssigneeSelect(selectId){
  var sel=document.getElementById(selectId);
  sel.innerHTML=team.map(function(m){return '<option value="'+m.id+'">'+m.name+'</option>';}).join('');
}
function populateFilterAssignee(){
  var sel=document.getElementById('filterAssignee');
  if(!sel)return;
  sel.innerHTML='<option value="">All Team</option>'+team.map(function(m){return '<option value="'+m.id+'">'+m.name+'</option>';}).join('');
}
function renderSidebarTeam(){
  var c=document.getElementById('sidebarTeamAvatars');
  c.innerHTML=team.map(function(m){return avatarHtml(m, 'avatar');}).join('');
}



// ===== INIT =====
document.addEventListener('DOMContentLoaded',function(){
  var pInp=document.getElementById('tPhoto');
  if(pInp){
    pInp.addEventListener('change',function(){
      if(this.files&&this.files[0]){
        var file = this.files[0];
        var r=new FileReader();
        r.onload=function(e){
          var img = new Image();
          img.onload = function() {
            var canvas = document.createElement('canvas');
            var ctx = canvas.getContext('2d');
            var maxSize = 150;
            var width = img.width;
            var height = img.height;
            if (width > height) {
              if (width > maxSize) { height *= maxSize / width; width = maxSize; }
            } else {
              if (height > maxSize) { width *= maxSize / height; height = maxSize; }
            }
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);
            var compressedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            
            document.getElementById('tPhotoPreview').src = compressedDataUrl;
            document.getElementById('tPhotoPreview').style.display='block';
            document.getElementById('tPhotoBase64').value = compressedDataUrl;
          };
          img.src = e.target.result;
        };
        r.readAsDataURL(file);
      }
    });
  }
  // Show login screen
  initLoginScreen();
  setupPinInputs();
  initAppStatus();
  ensureLeadNumbers();
  refreshAll();
  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(function(o){
    o.addEventListener('click',function(e){if(e.target===o)o.classList.add('hidden');});
  });
  // Close user menu on outside click
  document.addEventListener('click',function(e){
    if(!e.target.closest('.user-badge')&&!e.target.closest('.user-menu')){
      document.getElementById('userMenu').classList.add('hidden');
    }
  });
});
