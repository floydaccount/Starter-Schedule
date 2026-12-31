// What the page is working on, shared by every module.
// It is one object because a module can't reassign a variable it imports.
export const FIRST_YEAR = 2026;

export const state = {
  role: '',                 // 'admin' or 'starter' once logged in
  allNames: [],             // every starter, sorted
  year: Math.max(new Date().getFullYear(), FIRST_YEAR),
  requestsCache: {},        // days off, by "name|month"
  schedAssignments: {},     // the Scheduler's month, by "month|date|course|slot"
  schedRequests: {},        // days off for the Scheduler's month, by name
  schedLoad: null,          // the month the Scheduler holds: {month, year, done}. Only a month that is done may be saved
  sheetsScheduleCache: {},  // months already read for Hours by Starter, by "month|year"
  currentReqView: 'calendar',
  currentReqData: {}        // days off on the View All Requests screen, by name
};
