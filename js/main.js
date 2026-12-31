// The page starts here: which control does what. Controls that a module draws are connected by that module.
import { renderCourseNotes } from './course-notes.js';
import { uploadExcel } from './csv-upload.js';
import { loadAndRenderCalendar } from './days-off.js';
import { downloadExcel } from './excel-download.js';
import { renderHours } from './hours.js';
import { doLogin } from './login.js';
import { showNamesView } from './names.js';
import { hideRequestsView, printRequestsView, renderRequestsView, showRequestsView, switchReqView } from './requests-view.js';
import { loadScheduler, saveSchedule, switchSchedView } from './scheduler.js';
import { loadRoster } from './starters.js';
import { switchView } from './tabs.js';
import { upClose, upSubmit } from './up-screen.js';
import { showUploadView, upFileChosen } from './upload.js';
import { changeYear } from './year.js';

function on(id, event, handler){ document.getElementById(id).addEventListener(event, handler); }

// Login
on('login-btn', 'click', function(){ doLogin(); });
on('pw', 'keydown', function(e){ if(e.key==='Enter') doLogin(); });

// Header
on('year-select', 'change', function(){ changeYear(this.value); });
['search','person','requests','scheduler'].forEach(function(v){ on('tab-'+v, 'click', function(){ switchView(v); }); });
on('names-retry', 'click', function(){ loadRoster(); });

// Schedule tab (login.js connects the starter, month and course filters)
on('hours-month', 'change', function(){ renderHours(); });
on('hours-starter', 'change', function(){ renderHours(); });
on('notes-month', 'change', function(){ renderCourseNotes(); });

// Request Days Off tab
on('req-load', 'click', function(){ loadAndRenderCalendar(); });

// Scheduler tab
on('sched-load', 'click', function(){ loadScheduler(); });
on('sched-save', 'click', function(){ saveSchedule(); });
on('sched-requests', 'click', function(){ showRequestsView(); });
on('sched-upload', 'click', function(){ showUploadView(); });
on('sched-names', 'click', function(){ showNamesView(); });
on('subtab-cal', 'click', function(){ switchSchedView('calendar'); });
on('subtab-list', 'click', function(){ switchSchedView('list'); });

// View All Requests screen
on('req-view-month', 'change', function(){ renderRequestsView(); });
on('req-print', 'click', function(){ printRequestsView(); });
on('excel-btn', 'click', function(){ downloadExcel(); });
on('upload-input', 'change', function(){ uploadExcel(this); });
on('req-back', 'click', function(){ hideRequestsView(); });
on('req-subtab-cal', 'click', function(){ switchReqView('calendar'); });
on('req-subtab-matrix', 'click', function(){ switchReqView('matrix'); });

// Upload Schedule and Clean Up Names screen
on('up-back', 'click', function(){ upClose(); });
on('up-form', 'submit', function(e){ e.preventDefault(); upSubmit(); });
on('up-choose', 'click', function(){ document.getElementById('up-file').click(); });
on('up-file', 'change', function(){ upFileChosen(this); });
