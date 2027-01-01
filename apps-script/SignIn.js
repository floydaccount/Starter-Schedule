// Signing in. There is a password for starters, one for the scheduler, and the upload password, which also opens
// Tools. A person types all three in Script Properties.
// The page sends the password once and gets a key to send with every request. The key holds the role and when it
// runs out, signed with a secret that only this script knows, so nobody can make one up or change it.
// Until the Script Property REQUIRE_SIGN_IN is "yes", only uploads and Clean Up Names ask for a key or password.

var HOUR = 60 * 60 * 1000;
// From the least to the most: each role can also do what the ones above it here can.
var ROLES = {
  starter: {password: 'STARTER_PASSWORD', keyLasts: 60 * 24 * HOUR},
  scheduler: {password: 'SCHEDULER_PASSWORD', keyLasts: 12 * HOUR},
  tools: {password: 'ADMIN_PASSWORD', keyLasts: 12 * HOUR}
};
// What any key is good for. Uploads and Clean Up Names need the tools key. Everything else needs the scheduler's,
// also a request that someone adds later and forgets to list here.
var STARTER_ACTIONS = ['getSchedule', 'getYear', 'getCourseNotes', 'getRequests', 'getRoster', 'saveDaysOff'];
// How the page before signing in saved. Nothing else uses these, and that page has no key to send.
var OLD_PAGE_ACTIONS = ['submitRequest', 'clearMonth', 'appendEntries', 'saveCourseNote'];
// More than for uploads, because all the starters share these tries.
var MAX_WRONG_SIGN_INS = 20;

function signIn(request) {
  var typed = tidy(request.password);
  if (!rolePassword('starter') && !rolePassword('scheduler')) fail('NO_PASSWORD_SET', 'Signing in has not been set up yet: the passwords are missing.');
  // If two passwords are the same, this gives the role that can do more.
  var role = typed && Object.keys(ROLES).reverse().find(function(r) { return typed === rolePassword(r); });
  countTries('wrongSignIns', MAX_WRONG_SIGN_INS, Boolean(role));
  return {status: 'success', role: role, key: makeKey(role, Date.now() + ROLES[role].keyLasts)};
}

// The answer for a request that isn't allowed, or null if it is
function refusal(action, key) {
  return tidy(SETTINGS.REQUIRE_SIGN_IN).toLowerCase() === 'yes' ? keyRefusal(action, key) : null;
}

function keyRefusal(action, key) {
  var role = OLD_PAGE_ACTIONS.indexOf(action) < 0 && roleOf(key);
  if (!role) return out({status: 'error', code: 'SIGN_IN', message: 'Please sign in first. Nothing was changed.'});
  var needed = has(PASSWORD_ACTIONS, action) ? 'tools' : STARTER_ACTIONS.indexOf(action) < 0 ? 'scheduler' : 'starter';
  var order = Object.keys(ROLES);
  if (order.indexOf(role) >= order.indexOf(needed)) return null;
  return out({status: 'error', code: 'NOT_ALLOWED', message: (needed === 'tools' ? 'That needs the upload password.' : 'Only the scheduler can do that.') + ' Nothing was changed.'});
}

// ---------- Keys: "role.when it runs out.signature" ----------

function makeKey(role, expires) {
  return [role, expires, signature(role, expires, signInSecret())].join('.');
}

// The role a key stands for, or null if it is missing, made up or too old
function roleOf(key) {
  var parts = String(key || '').split('.');
  var role = parts[0], expires = parts[1];
  if (parts.length !== 3 || !has(ROLES, role) || !rolePassword(role) || !SETTINGS.SIGN_IN_SECRET) return null;
  return Number(expires) > Date.now() && parts[2] === signature(role, expires, SETTINGS.SIGN_IN_SECRET) ? role : null;
}

// The password is part of what is signed, so changing it ends every key made with the old one.
function signature(role, expires, secret) {
  var text = [role, expires, rolePassword(role)].join('|');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, secret, Utilities.Charset.UTF_8));
}

function rolePassword(role) {
  return tidy(SETTINGS[ROLES[role].password]);
}

// Made the first time someone signs in. Deleting this property signs everyone out.
function signInSecret() {
  return SETTINGS.SIGN_IN_SECRET || withLock(function() {
    var properties = PropertiesService.getScriptProperties();
    var secret = properties.getProperty('SIGN_IN_SECRET');
    if (!secret) properties.setProperty('SIGN_IN_SECRET', secret = Utilities.getUuid() + Utilities.getUuid());
    return secret;
  });
}
