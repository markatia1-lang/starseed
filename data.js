// ===== DATA LAYER =====
var STAGES=[
  {id:'new',label:'New Lead',color:'#3b82f6'},
  {id:'calling',label:'Calling',color:'#f59e0b'},
  {id:'interested',label:'Interested',color:'#f97316'},
  {id:'followup',label:'Follow-Up',color:'#a855f7'},
  {id:'visit',label:'Visit Scheduled',color:'#7c3aed'},
  {id:'won',label:'Won 🏆',color:'#10b981'},
  {id:'lost',label:'Lost',color:'#ef4444'}
];
var COLORS=['#7c3aed','#3b82f6','#10b981','#f59e0b','#ef4444','#f97316','#ec4899','#06b6d4'];

var defaultTeam=[
  {id:'t1',name:'Naeem',role:'Manager',phone:'',email:'',color:'#7c3aed',pin:'1111',isSuperAdmin:true},
  {id:'t2',name:'Ahmed',role:'Sales Executive',phone:'',email:'',color:'#3b82f6',pin:'2222',isSuperAdmin:false},
  {id:'t3',name:'Ali',role:'Caller',phone:'',email:'',color:'#10b981',pin:'3333',isSuperAdmin:false},
  {id:'t4',name:'Sara',role:'Coordinator',phone:'',email:'',color:'#f59e0b',pin:'4444',isSuperAdmin:false}
];

var defaultLeads=[
  {id:'l1',parentName:'Kamran Malik',studentName:'Ayesha Kamran',phone:'+92 321 1234567',whatsapp:'+92 321 1234567',classGrade:'Grade 3',source:'meta',stage:'new',assignee:'t1',campaign:'Admissions 2025',followupDate:'2026-05-10',notes:'Interested in afternoon classes',createdAt:'2026-05-06T10:00:00'},
  {id:'l2',parentName:'Rizwan Shah',studentName:'Hassan Rizwan',phone:'+92 300 9876543',whatsapp:'',classGrade:'Grade 7',source:'meta',stage:'calling',assignee:'t2',campaign:'Summer Camp',followupDate:'2026-05-08',notes:'Called once, no answer',createdAt:'2026-05-05T14:00:00'},
  {id:'l3',parentName:'Fatima Noor',studentName:'Zainab Fatima',phone:'+92 333 5551234',whatsapp:'+92 333 5551234',classGrade:'Grade 1',source:'instagram',stage:'interested',assignee:'t3',campaign:'Admissions 2025',followupDate:'2026-05-09',notes:'Very interested, wants fee details',createdAt:'2026-05-04T09:00:00'},
  {id:'l4',parentName:'Usman Tariq',studentName:'Bilal Usman',phone:'+92 312 7778899',whatsapp:'',classGrade:'Grade 5',source:'referral',stage:'visit',assignee:'t1',campaign:'',followupDate:'2026-05-11',notes:'Visit scheduled for Monday',createdAt:'2026-05-03T16:00:00'},
  {id:'l5',parentName:'Amina Bibi',studentName:'Hira Amina',phone:'+92 345 1112233',whatsapp:'+92 345 1112233',classGrade:'Grade 9',source:'meta',stage:'won',assignee:'t4',campaign:'Admissions 2025',followupDate:'',notes:'Enrolled! Fee submitted.',createdAt:'2026-05-01T11:00:00'},
  {id:'l6',parentName:'Zahid Hussain',studentName:'Omar Zahid',phone:'+92 301 4445566',whatsapp:'',classGrade:'Grade 4',source:'walk-in',stage:'followup',assignee:'t2',campaign:'',followupDate:'2026-05-12',notes:'Needs scholarship info',createdAt:'2026-05-02T13:00:00'}
];

function loadData(key,def){try{var d=localStorage.getItem(key);return d?JSON.parse(d):def;}catch(e){return def;}}
function saveData(key,val){localStorage.setItem(key,JSON.stringify(val));}

var team=loadData('crm_team',defaultTeam);
team.forEach(function(m){ if(m.isSuperAdmin===undefined) m.isSuperAdmin=(m.id==='t1'); });
var leads=loadData('crm_leads',defaultLeads);
var activities=loadData('crm_activities',[]);
var resetRequests=loadData('crm_resets',[]);
var currentUser=loadData('crm_currentUser','t1');
var loggedIn=false;

function persist(){
  saveData('crm_team',team);
  saveData('crm_leads',leads);
  saveData('crm_activities',activities);
  saveData('crm_resets',resetRequests);
  saveData('crm_currentUser',currentUser);
}

function addActivity(text){
  activities.unshift({text:text,time:new Date().toISOString()});
  if(activities.length>50)activities=activities.slice(0,50);
  persist();
}

function getTeamMember(id){return team.find(function(m){return m.id===id;})||null;}
function getStage(id){return STAGES.find(function(s){return s.id===id;})||STAGES[0];}
function genId(){return 'id'+Date.now()+Math.random().toString(36).substr(2,5);}
function fmtDate(d){if(!d)return '-';var dt=new Date(d);return dt.toLocaleDateString('en-PK',{day:'numeric',month:'short',year:'numeric'});}
function fmtTime(d){if(!d)return '';var dt=new Date(d);return dt.toLocaleTimeString('en-PK',{hour:'2-digit',minute:'2-digit'});}
function timeAgo(d){var s=Math.floor((Date.now()-new Date(d).getTime())/1000);if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';return Math.floor(s/86400)+'d ago';}
function avatarHtml(m, cls){
  if(!m) return '';
  if(m.photo) return '<div class="'+cls+'" style="background:url(\''+m.photo+'\') center/cover;color:transparent" title="'+m.name+'"></div>';
  return '<div class="'+cls+'" style="background:'+m.color+';color:#fff" title="'+m.name+'">'+m.name.charAt(0)+'</div>';
}

// ===== FIREBASE SERVICE LAYER =====
window.crmDB = {
  isMigrated: () => localStorage.getItem('crm_migrated') === 'true',
  
  async init() {
    if (!window.db) return console.error('Firebase DB not found');
    
    // 1. Initial Data Fetch & Listeners (ALWAYS active)
    this.setupListeners();
    
    // 2. Handle Migration (Only for the primary machine with local data)
    setTimeout(() => this.migrateIfNeeded(), 1000);
  },

  setupListeners() {
    const { onSnapshot, collection } = window.fs;

    // Unified listener handler
    const sync = (col, callback) => {
      onSnapshot(collection(window.db, col), (snap) => {
        const data = [];
        snap.forEach(doc => data.push({ id: doc.id, ...doc.data() }));
        callback(data);
        if (typeof refreshAll === 'function') refreshAll();
      });
    };

    sync('team', (data) => { 
      if(data.length > 0) {
        team = data; 
      } else if (this.isMigrated() && team.length > 0 && !this._initialTeamSyncDone) {
        console.log('☁️ Cloud team empty. Syncing local team to cloud...');
        team.forEach(m => this.saveItem('team', m));
      }
      this._initialTeamSyncDone = true;
    });

    sync('leads', (data) => { 
      if(data.length > 0) {
        leads = data; 
      } else if (this.isMigrated() && leads.length > 0 && !this._initialLeadsSyncDone) {
        console.log('☁️ Cloud leads empty. Syncing local leads to cloud...');
        leads.forEach(l => this.saveItem('leads', l));
      }
      this._initialLeadsSyncDone = true;
    });

    sync('activities', (data) => { 
      if(data.length > 0) {
        activities = data.sort((a,b) => new Date(b.time) - new Date(a.time)).slice(0, 50); 
      } else if (this.isMigrated() && activities.length > 0 && !this._initialActSyncDone) {
        console.log('☁️ Cloud activities empty. Syncing local activities to cloud...');
        activities.forEach((a, i) => this.saveItem('activities', {id: 'act_'+i, ...a}));
      }
      this._initialActSyncDone = true;
    });
    sync('resets', (data) => { resetRequests = data.map(d => d.id); });
  },

  async migrateIfNeeded() {
    if (this.isMigrated()) return;

    const { getDocs, collection, doc, writeBatch } = window.fs;
    
    // Check if cloud already has data
    const snap = await getDocs(collection(window.db, 'leads'));
    if (!snap.empty) {
      console.log('☁️ Cloud data found. Switching to cloud mode.');
      localStorage.setItem('crm_migrated', 'true');
      return;
    }

    // Check if we have local data to migrate
    if (!localStorage.getItem('crm_leads') && !localStorage.getItem('crm_team')) {
      // If no local data, we just mark as migrated and move on
      localStorage.setItem('crm_migrated', 'true');
      return;
    }

    console.log('🚀 Migrating local data to Firestore...');
    try {
      const batch = writeBatch(window.db);
      team.forEach(m => batch.set(doc(window.db, 'team', m.id), m));
      leads.forEach(l => batch.set(doc(window.db, 'leads', l.id), l));
      activities.forEach((a, i) => batch.set(doc(window.db, 'activities', 'act_' + i), a));
      
      await batch.commit();
      localStorage.setItem('crm_migrated', 'true');
      if (typeof showToast === 'function') showToast('Cloud Sync Active! ☁️', 'success');
    } catch (e) {
      console.error('Migration failed:', e);
    }
  },

  async saveItem(col, item) {
    if (!this.isMigrated()) return;
    const { doc, setDoc } = window.fs;
    await setDoc(doc(window.db, col, item.id), item);
  },

  async saveBatch(col, items) {
    console.log(`📤 saveBatch started for ${col} (${items.length} items)`);
    // Remove isMigrated check for force sync to be safe
    const { doc, writeBatch } = window.fs;
    if (!window.db) throw new Error('Firebase Database not initialized');
    
    const batch = writeBatch(window.db);
    items.forEach(item => {
      if (item.id) {
        batch.set(doc(window.db, col, item.id), item);
      }
    });
    console.log(`🚀 Committing batch for ${col}...`);
    await batch.commit();
    console.log(`✅ Batch commit successful for ${col}`);
  },

  async deleteItem(col, id) {
    if (!this.isMigrated()) return;
    const { doc, deleteDoc } = window.fs;
    await deleteDoc(doc(window.db, col, id));
  }
};
const crmDB = window.crmDB;

// Override persist to use crmDB
const originalPersist = persist;
persist = function() {
  originalPersist();
  if (!crmDB.isMigrated()) return;
  
  // For small updates, we rely on individual saveItem calls in app.js
  // But we still push everything to be safe if called from legacy spots
  team.forEach(m => crmDB.saveItem('team', m));
  leads.forEach(l => crmDB.saveItem('leads', l));
};

// Auto-backup local data before any changes
function autoBackup() {
  if (localStorage.getItem('crm_backup_done')) return;
  const data = { team, leads, activities, resets: resetRequests, currentUser };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `crm_backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  localStorage.setItem('crm_backup_done', 'true');
}

autoBackup();
// crmDB.init() moved to index.html module script to ensure window.db is ready


