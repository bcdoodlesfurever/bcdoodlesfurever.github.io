(function () {
"use strict";

/* BC Doodles Kennel Tracker, static edition.
   Records are kept in this browser's localStorage. Optional shared sync
   (sync.js, off until sync-config.js is filled in — see SETUP-SYNC.md)
   mirrors them to Firestore so Kevin and Krista can share one set of
   records. Signed out or unconfigured, nothing leaves this device. */

var STORAGE_KEY = "bcDoodlesKennelTracker.v1";
var FORMAT = "bc-doodles-kennel-tracker-backup";
var VERSION = 1;
var COLLECTIONS = ["dogs", "heats", "breedings", "litters", "vet", "guardians", "leads"];
var GESTATION_DAYS = 63;
var BACKUP_REMINDER_DAYS = 14;
var UPCOMING_DAYS = 60;

var BREEDS = ["Cavapoo", "Cavalier King Charles Spaniel", "Bernedoodle", "Dachshund", "Saint Berdoodle", "Poodle", "Yorkie", "Maltipoo", "Shih Tzu", "Other", "Unknown"];
var SEXES = ["female", "male", "unknown"];
var ROLES = ["dam", "sire", "outside sire", "retired", "puppy", "other", "unknown"];
var LOCATIONS = ["At home", "Guardian home", "Outside (not ours)", "Unknown"];
var BREEDING_STATUSES = ["planned", "bred", "confirmed pregnant", "not pregnant", "whelped", "unknown"];
var LITTER_STATUSES = ["expected", "born", "puppies gone home", "unknown"];
var VET_TYPES = ["vaccine", "deworm", "check", "test", "surgery", "other"];
var GUARDIAN_STATUSES = ["lead", "screening", "active", "paused", "ended", "not interested", "unknown"];
var LEAD_STATUSES = ["new", "contacted", "screening", "approved", "waitlist", "deposit paid", "placed", "puppy gone home", "not interested", "unknown"];
var LEAD_TYPES = ["puppy", "guardian"];
var LEAD_TYPE_LABELS = { puppy: "Puppy buyer", guardian: "Guardian home" };
var LEAD_SOURCES = ["Website waitlist", "Yelp", "Facebook", "Google", "Text", "Phone", "Referral", "Other"];
var LEAD_BREEDS = ["Cavapoo", "Bernedoodle", "Dachshund", "Saint Berdoodle", "Not sure yet", "Other"];
var RISK_LEVELS = ["none", "low", "medium", "high"];
var PUPPY_STATUSES = ["available", "reserved", "sold", "gone home", "keeping", "unknown"];

/* ---------- storage ---------- */

function emptyData() {
  var d = { settings: { lastBackupAt: null, firstUsedAt: null } };
  COLLECTIONS.forEach(function (c) { d[c] = []; });
  return d;
}

var storageOk = true;
var data = load();

function load() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    return normalize(JSON.parse(raw));
  } catch (e) {
    storageOk = false;
    return emptyData();
  }
}

function normalize(obj) {
  var d = emptyData();
  if (!obj || typeof obj !== "object") return d;
  COLLECTIONS.forEach(function (c) {
    if (Array.isArray(obj[c])) d[c] = obj[c].filter(function (r) { return r && typeof r === "object"; });
  });
  if (obj.settings && typeof obj.settings === "object") {
    d.settings.lastBackupAt = obj.settings.lastBackupAt || null;
    d.settings.firstUsedAt = obj.settings.firstUsedAt || null;
  }
  d.dogs.forEach(function (dog) { if (!Array.isArray(dog.healthTests)) dog.healthTests = []; });
  d.guardians.forEach(function (g) { if (!Array.isArray(g.checkIns)) g.checkIns = []; });
  /* Older litters have only a puppy count; per-puppy records are optional. */
  d.litters.forEach(function (l) {
    if (!Array.isArray(l.puppies)) l.puppies = [];
    l.puppies = l.puppies.filter(function (p) { return p && typeof p === "object"; });
  });
  /* Leads added before puppy buyers were tracked were guardian leads. */
  d.leads.forEach(function (l) { if (!l.type) l.type = "guardian"; });
  return d;
}

function save() {
  try {
    if (!data.settings.firstUsedAt) data.settings.firstUsedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    storageOk = true;
    if (window.KennelSync && window.KennelSync.onLocalSave) {
      try { window.KennelSync.onLocalSave(data); } catch (e) { /* sync never blocks saving */ }
    }
    return true;
  } catch (e) {
    storageOk = false;
    toast("Could not save in this browser. Download a backup now so nothing is lost.");
    return false;
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function findById(coll, id) {
  if (!id) return null;
  for (var i = 0; i < data[coll].length; i++) if (data[coll][i].id === id) return data[coll][i];
  return null;
}

/* ---------- dates ---------- */

function pad(n) { return (n < 10 ? "0" : "") + n; }

function todayISO() {
  var d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function isISO(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); }

function toUTC(iso) {
  var p = iso.split("-");
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}

function fromUTC(ms) {
  var d = new Date(ms);
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

function addDays(iso, n) {
  if (!isISO(iso)) return "";
  return fromUTC(toUTC(iso) + n * 86400000);
}

function daysBetween(a, b) {
  if (!isISO(a) || !isISO(b)) return null;
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDate(iso) {
  if (!isISO(iso)) return "Not set";
  var p = iso.split("-");
  return MONTHS[+p[1] - 1] + " " + (+p[2]) + ", " + p[0];
}

function fmtDateTime(isoStr) {
  if (!isoStr) return "Never";
  var d = new Date(isoStr);
  if (isNaN(d.getTime())) return "Never";
  return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
}

function dueFromBreeding(firstDate) { return addDays(firstDate, GESTATION_DAYS); }

/* ---------- helpers ---------- */

function esc(s) {
  if (s === null || s === undefined) return "";
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function val(x) { return x === null || x === undefined || x === "" ? "Unknown" : String(x); }

function dogName(id) {
  var d = findById("dogs", id);
  return d ? (d.name || "Unnamed dog") : "";
}

function sireLabel(rec) {
  if (rec.sireId && dogName(rec.sireId)) return dogName(rec.sireId);
  if (rec.sireName) return rec.sireName;
  return "sire unknown";
}

function damLabel(rec) {
  if (rec.damId && dogName(rec.damId)) return dogName(rec.damId);
  if (rec.damName) return rec.damName;
  return "Dam unknown";
}

function guardianForDog(dogId) {
  if (!dogId) return null;
  for (var i = 0; i < data.guardians.length; i++) if (data.guardians[i].dogId === dogId) return data.guardians[i];
  return null;
}

function byDate(key) {
  return function (a, b) {
    var x = a[key] || "9999", y = b[key] || "9999";
    return x < y ? -1 : x > y ? 1 : 0;
  };
}

function toast(msg) {
  var t = document.getElementById("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.hidden = true; }, 3200);
}

function go(hash) { location.hash = hash; }

/* ---------- form builders ---------- */

function field(label, name, value, type, opts) {
  opts = opts || {};
  var id = "f_" + name;
  var hint = opts.hint ? '<span class="hint">' + esc(opts.hint) + "</span>" : "";
  var cls = opts.full ? ' class="full"' : "";
  var input;
  if (type === "textarea") {
    input = '<textarea id="' + id + '" name="' + name + '">' + esc(value) + "</textarea>";
  } else if (type === "select") {
    var options = opts.options.slice();
    var v = value === null || value === undefined ? "" : String(value);
    if (opts.blank !== false && options.indexOf("") === -1) options.unshift("");
    if (v && options.indexOf(v) === -1) options.push(v);
    input = '<select id="' + id + '" name="' + name + '">' + options.map(function (o) {
      var text = o === "" ? (opts.blankLabel || "Not set") : (opts.labels && opts.labels[o]) || o;
      return '<option value="' + esc(o) + '"' + (o === v ? " selected" : "") + ">" + esc(text) + "</option>";
    }).join("") + "</select>";
  } else if (type === "dogselect") {
    var list = data.dogs.slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
    if (opts.filter) list = list.filter(opts.filter);
    var cur = value || "";
    var found = false;
    input = '<select id="' + id + '" name="' + name + '"><option value="">' + esc(opts.blankLabel || "Not set") + "</option>" +
      list.map(function (d) {
        if (d.id === cur) found = true;
        return '<option value="' + esc(d.id) + '"' + (d.id === cur ? " selected" : "") + ">" + esc(d.name || "Unnamed dog") + "</option>";
      }).join("") +
      (cur && !found ? '<option value="' + esc(cur) + '" selected>(dog no longer on file)</option>' : "") +
      "</select>";
  } else {
    input = '<input id="' + id + '" name="' + name + '" type="' + (type || "text") + '" value="' + esc(value) + '"' +
      (opts.required ? " required" : "") + (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") +
      (type === "number" ? ' min="' + (opts.min !== undefined ? opts.min : 0) + '" step="1" inputmode="numeric"' : "") + ">";
  }
  return "<label" + cls + ' class="f' + (opts.full ? " full" : "") + '">' + esc(label) + input + hint + "</label>";
}

function readForm(form) {
  var out = {};
  Array.prototype.forEach.call(form.elements, function (el) {
    if (!el.name) return;
    var v = el.value;
    if (typeof v === "string") v = v.trim();
    if (el.type === "number") v = v === "" ? null : Number(v);
    out[el.name] = v;
  });
  return out;
}

/* ---------- upcoming dates ---------- */

function upcomingItems() {
  var today = todayISO();
  var end = addDays(today, UPCOMING_DAYS);
  var items = [];
  function add(date, kind, title, detail, href, extra) {
    if (!isISO(date)) return;
    if (date > end) return;
    /* Overdue items stay visible until resolved, however old they are.
       Only future items are capped at UPCOMING_DAYS. */
    items.push({ date: date, kind: kind, title: title, detail: detail || "", href: href, overdue: date < today, extra: extra });
  }

  data.breedings.forEach(function (b) {
    var st = (b.status || "").toLowerCase();
    if (st === "whelped" || st === "not pregnant") return;
    var due = b.dueDate || dueFromBreeding(b.firstDate);
    if (!due) return;
    var linked = data.litters.some(function (l) { return l.breedingId === b.id && l.whelpDate; });
    if (linked) return;
    add(due, "Due date", damLabel(b) + " x " + sireLabel(b), "63 days from first breeding " + fmtDate(b.firstDate) + ".", "#/breedings/" + b.id);
  });

  data.litters.forEach(function (l) {
    var name = (l.name ? l.name : damLabel(l) + " litter");
    if (!l.whelpDate && l.dueDate) {
      var coveredByBreeding = l.breedingId && data.breedings.some(function (b) { return b.id === l.breedingId; });
      var sameDamBreeding = data.breedings.some(function (b) { return b.damId && b.damId === l.damId && (b.dueDate || dueFromBreeding(b.firstDate)) === l.dueDate && ["whelped", "not pregnant"].indexOf((b.status || "").toLowerCase()) === -1; });
      if (!coveredByBreeding && !sameDamBreeding) add(l.dueDate, "Due date", name, l.notes || "", "#/litters/" + l.id);
    }
    if (l.goHomeStart || l.goHomeEnd) {
      var st = l.goHomeStart || l.goHomeEnd;
      var window = l.goHomeStart && l.goHomeEnd && l.goHomeStart !== l.goHomeEnd ? fmtDate(l.goHomeStart) + " to " + fmtDate(l.goHomeEnd) : fmtDate(st);
      if ((l.status || "") !== "puppies gone home") add(st, "Go-home window", name, "Go-home window: " + window + ".", "#/litters/" + l.id);
    } else if (l.whelpDate && (l.status || "") !== "puppies gone home") {
      add(addDays(l.whelpDate, 56), "Go-home window", name, "Estimated as 8 weeks after whelping.", "#/litters/" + l.id);
    }
  });

  data.vet.forEach(function (v) {
    if (!v.nextDue) return;
    add(v.nextDue, "Vet due", (dogName(v.dogId) || "Dog not set") + ": " + (v.title || v.type || "vet record"), v.notes || "", "#/vet/" + v.id);
  });

  data.guardians.forEach(function (g) {
    var st = (g.status || "").toLowerCase();
    if (st === "ended" || st === "not interested") return;
    add(g.nextCheckIn, "Check-in", g.name || "Guardian", (g.dogId && dogName(g.dogId) ? "Dog: " + dogName(g.dogId) + ". " : "") + "Next check-in.", "#/guardians/" + g.id);
  });

  data.leads.forEach(function (l) {
    var st = (l.status || "").toLowerCase();
    if (st === "not interested" || st === "puppy gone home") return;
    var detail = [LEAD_TYPE_LABELS[l.type] || "Lead", l.breed, l.source ? "via " + l.source : "", l.phone, l.email].filter(Boolean).join(" · ");
    add(l.followUpDate, "Follow up", l.name || "Unnamed lead", detail, "#/leads/" + l.id);
  });

  items.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  return items;
}

function attentionItems() {
  var out = [];
  data.guardians.forEach(function (g) {
    var risk = (g.riskLevel || "").toLowerCase();
    var flags = (g.redFlags || "").trim();
    var st = (g.status || "").toLowerCase();
    if (st === "ended" || st === "not interested") return;
    if (risk === "high" || risk === "medium" || flags) {
      out.push({ title: g.name || "Guardian", detail: (risk && risk !== "none" ? "Risk: " + risk + ". " : "") + flags, href: "#/guardians/" + g.id, tag: risk === "high" ? "red" : "amber", tagLabel: "Guardian" });
    }
  });
  /* New leads have no date yet, so they surface here; overdue lead
     follow-ups surface under Upcoming and overdue and stay there. */
  data.leads
    .filter(function (l) { return (l.status || "").toLowerCase() === "new"; })
    .sort(function (a, b) { return (b.inquiryDate || "") < (a.inquiryDate || "") ? -1 : 1; })
    .forEach(function (l) {
      var detail = ["New " + (LEAD_TYPE_LABELS[l.type] || "lead").toLowerCase() + " lead", l.breed, l.source ? "via " + l.source : "", l.inquiryDate ? "inquired " + fmtDate(l.inquiryDate) : "", l.phone || l.email].filter(Boolean).join(" · ");
      out.push({ title: l.name || "Unnamed lead", detail: detail + " — not contacted yet.", href: "#/leads/" + l.id, tag: "amber", tagLabel: "Lead" });
    });
  return out;
}

function backupStatus() {
  var today = todayISO();
  var last = data.settings.lastBackupAt;
  var hasRecords = COLLECTIONS.some(function (c) { return data[c].length > 0; });
  if (!hasRecords) return { remind: false, text: "" };
  if (!last) return { remind: true, text: "You have not downloaded a backup yet. Records live only in this browser, so download a backup to keep them safe." };
  var days = daysBetween(last.slice(0, 10), today);
  try { days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000); } catch (e) {}
  if (days >= BACKUP_REMINDER_DAYS) return { remind: true, text: "Your last backup was " + days + " days ago (" + fmtDateTime(last) + "). A fresh backup keeps your records safe if this browser's data is cleared." };
  return { remind: false, text: "" };
}

/* ---------- views ---------- */

var app = document.getElementById("app");

function renderDashboard() {
  var today = todayISO();
  var end = addDays(today, UPCOMING_DAYS);
  var dams = data.dogs.filter(function (d) { return d.role === "dam"; }).length;
  var sires = data.dogs.filter(function (d) { return d.role === "sire" || d.role === "outside sire"; }).length;
  var withGuardians = data.dogs.filter(function (d) { return d.location === "Guardian home" || d.guardianId; }).length;
  var up = upcomingItems();
  var att = attentionItems();
  var bk = backupStatus();

  var h = '<div class="page-head"><div><h1>Kennel home</h1><p class="lead">Upcoming dates for the next ' + UPCOMING_DAYS + " days, through " + fmtDate(end) + ". Today is " + fmtDate(today) + ".</p></div></div>";
  if (!storageOk) h += '<div class="notice warn">This browser is not allowing saved storage, so changes may be lost when the page closes. Download a backup before leaving.</div>';
  if (bk.remind) h += '<div class="notice warn" id="backup-reminder">' + esc(bk.text) + ' <a href="#/backup">Go to Backup</a></div>';
  h += '<div class="stats">' +
    '<div class="stat"><div class="n">' + dams + '</div><div class="l">Dams on file</div></div>' +
    '<div class="stat"><div class="n">' + sires + '</div><div class="l">Sires and outside sires</div></div>' +
    '<div class="stat"><div class="n">' + withGuardians + '</div><div class="l">Dogs with guardians</div></div>' +
    '<div class="stat"><div class="n">' + data.dogs.length + '</div><div class="l">Dogs on file</div></div>' +
    '<div class="stat"><div class="n">' + data.leads.filter(function (l) { return l.type !== "guardian" && ["not interested", "puppy gone home"].indexOf((l.status || "").toLowerCase()) === -1; }).length + '</div><div class="l">Open puppy leads</div></div>' +
    '<div class="stat"><div class="n">' + data.leads.filter(function (l) { return (l.status || "").toLowerCase() === "new"; }).length + '</div><div class="l">New leads to contact</div></div>' +
    "</div>";

  h += "<h2>Needs attention</h2>";
  if (!att.length) h += '<div class="empty">No guardian red flags, medium or high risk homes, or new leads waiting right now.</div>';
  else h += '<div class="list">' + att.map(function (a) {
    return '<a class="item" href="' + a.href + '"><div><span class="tag ' + a.tag + '">' + esc(a.tagLabel || "Guardian") + '</span><span class="title">' + esc(a.title) + '</span><div class="meta">' + esc(a.detail) + "</div></div></a>";
  }).join("") + "</div>";

  h += "<h2>Upcoming and overdue</h2>";
  if (!up.length) h += '<div class="empty">Nothing due in the next ' + UPCOMING_DAYS + " days.</div>";
  else h += '<div class="list" id="upcoming-list">' + up.map(function (u) {
    return '<a class="item" href="' + u.href + '"><div><span class="tag' + (u.overdue ? " red" : "") + '">' + (u.overdue ? "Overdue: " : "") + esc(u.kind) + '</span><span class="title">' + esc(u.title) + '</span>' +
      (u.detail ? '<div class="meta">' + esc(u.detail) + "</div>" : "") + '</div><div class="right">' + esc(fmtDate(u.date)) + "</div></a>";
  }).join("") + "</div>";

  var total = COLLECTIONS.reduce(function (n, c) { return n + data[c].length; }, 0);
  if (!total) {
    h += '<h2>Getting started</h2><div class="card"><p>This tracker starts empty. Add your dogs, or restore a backup file if you have one.</p><div class="btn-row"><a class="btn" href="#/dogs/new">Add dog</a> <a class="btn secondary" href="#/backup">Restore from backup</a></div></div>';
  }
  app.innerHTML = h;
}

/* Dogs */

var dogFilters = { q: "", breed: "", role: "", location: "" };

function renderDogs() {
  var list = data.dogs.slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
  var breeds = [];
  data.dogs.forEach(function (d) { if (d.breed && breeds.indexOf(d.breed) === -1) breeds.push(d.breed); });
  breeds.sort();
  var h = '<div class="page-head"><div><h1>Dogs</h1><p class="lead">Search and filter by breed, role and location.</p></div><a class="btn" href="#/dogs/new">Add dog</a></div>';
  h += '<div class="card filters">' +
    '<label class="f">Search<input id="dog-q" type="search" placeholder="Name or notes" value="' + esc(dogFilters.q) + '"></label>' +
    '<label class="f">Breed<select id="dog-breed"><option value="">Any breed</option>' + breeds.map(function (b) { return '<option' + (b === dogFilters.breed ? " selected" : "") + ">" + esc(b) + "</option>"; }).join("") + "</select></label>" +
    '<label class="f">Role<select id="dog-role"><option value="">Any role</option>' + ROLES.map(function (b) { return '<option' + (b === dogFilters.role ? " selected" : "") + ">" + esc(b) + "</option>"; }).join("") + "</select></label>" +
    "</div>";
  h += '<div class="list" id="dog-list"></div>';
  app.innerHTML = h;

  function draw() {
    var q = dogFilters.q.toLowerCase();
    var shown = list.filter(function (d) {
      if (dogFilters.breed && d.breed !== dogFilters.breed) return false;
      if (dogFilters.role && d.role !== dogFilters.role) return false;
      if (q && ((d.name || "") + " " + (d.notes || "") + " " + (d.callName || "")).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var el = document.getElementById("dog-list");
    if (!list.length) { el.innerHTML = '<div class="empty">No dogs yet. Use Add dog to start.</div>'; return; }
    if (!shown.length) { el.innerHTML = '<div class="empty">No dogs match these filters.</div>'; return; }
    el.innerHTML = shown.map(function (d) {
      var meta = [d.sex, d.role, d.breed].filter(Boolean).join(" · ");
      var loc = d.location && d.location !== "Unknown" ? d.location + (d.guardianId && findById("guardians", d.guardianId) ? ": " + findById("guardians", d.guardianId).name : "") : "";
      return '<a class="item" href="#/dogs/' + esc(d.id) + '"><div><div class="title">' + esc(d.name || "Unnamed dog") + '</div><div class="meta">' + esc(meta || "Details still blank") + (loc ? " · " + esc(loc) : "") + "</div></div></a>";
    }).join("");
  }
  document.getElementById("dog-q").addEventListener("input", function (e) { dogFilters.q = e.target.value; draw(); });
  document.getElementById("dog-breed").addEventListener("change", function (e) { dogFilters.breed = e.target.value; draw(); });
  document.getElementById("dog-role").addEventListener("change", function (e) { dogFilters.role = e.target.value; draw(); });
  draw();
}

function dogForm(dog, isNew) {
  var g = dog.guardianId || "";
  var h = '<a class="back" href="#/dogs' + (isNew ? "" : "/" + esc(dog.id)) + '">Back to ' + (isNew ? "dogs" : "dog") + "</a>";
  h += "<h1>" + (isNew ? "Add dog" : "Edit " + esc(dog.name || "dog")) + "</h1>";
  h += '<form class="card grid" id="dog-form" novalidate>' +
    field("Name", "name", dog.name, "text", { required: true }) +
    field("Call name", "callName", dog.callName) +
    field("Breed", "breed", dog.breed, "select", { options: BREEDS }) +
    field("Sex", "sex", dog.sex, "select", { options: SEXES }) +
    field("Role", "role", dog.role, "select", { options: ROLES }) +
    field("Birth date", "birthDate", dog.birthDate, "date") +
    field("Color or coat", "color", dog.color) +
    field("Microchip", "microchip", dog.microchip) +
    field("Location", "location", dog.location, "select", { options: LOCATIONS }) +
    '<label class="f">Guardian home<select id="f_guardianId" name="guardianId"><option value="">Not set</option>' +
      data.guardians.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === g ? " selected" : "") + ">" + esc(x.name || "Unnamed guardian") + "</option>"; }).join("") +
    "</select></label>" +
    field("Status notes", "status", dog.status, "text", { hint: "For example: active, retired, last litter planned." }) +
    field("Notes", "notes", dog.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save dog</button> <a class="btn secondary" href="#/dogs' + (isNew ? "" : "/" + esc(dog.id)) + '">Cancel</a></div>' +
    "</form>";
  app.innerHTML = h;
  document.getElementById("dog-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.name) { toast("Please enter a name."); return; }
    Object.keys(f).forEach(function (k) { dog[k] = f[k]; });
    if (isNew) { dog.id = uid(); dog.healthTests = []; data.dogs.push(dog); }
    save();
    toast("Dog saved.");
    go("#/dogs/" + dog.id);
  });
}

function renderDog(id) {
  var dog = findById("dogs", id);
  if (!dog) return notFound("dog");
  var guardian = dog.guardianId ? findById("guardians", dog.guardianId) : guardianForDog(dog.id);
  var h = '<a class="back" href="#/dogs">Back to dogs</a>';
  h += '<div class="page-head"><div><h1>' + esc(dog.name || "Unnamed dog") + '</h1><p class="lead">' + esc([dog.sex, dog.role, dog.breed].filter(Boolean).join(" · ") || "Details still blank") + '</p></div><a class="btn secondary" href="#/dogs/' + esc(dog.id) + '/edit">Edit dog</a></div>';
  h += '<div class="card kv">' +
    kv("Birth date", dog.birthDate ? fmtDate(dog.birthDate) : "Unknown") +
    kv("Color or coat", val(dog.color)) +
    kv("Microchip", val(dog.microchip)) +
    kv("Location", val(dog.location)) +
    kv("Guardian", guardian ? '<a href="#/guardians/' + esc(guardian.id) + '">' + esc(guardian.name) + "</a>" : "None on file", true) +
    kv("Status", val(dog.status)) +
    "</div>";
  if (dog.notes) h += '<div class="card"><div class="k muted small">Notes</div>' + nl2br(dog.notes) + "</div>";

  // Health testing
  h += '<div class="section-head"><h2>Health testing</h2><a class="btn small secondary" href="#/dogs/' + esc(dog.id) + '/tests/new">Add test</a></div>';
  h += '<div class="notice info small">This app does not give veterinary advice. Confirm care, testing and treatment with your veterinarian.</div>';
  var tests = (dog.healthTests || []).slice().sort(byDate("date")).reverse();
  if (!tests.length) h += '<div class="empty">No health testing recorded.</div>';
  else h += '<div class="sub-list">' + tests.map(function (t) {
    return '<div class="sub-item"><div><strong>' + esc(t.test || "Test") + "</strong>" + (t.result ? ": " + esc(t.result) : "") + '<div class="meta muted small">' + esc(t.date ? fmtDate(t.date) : "Date unknown") + (t.notes ? " · " + esc(t.notes) : "") + "</div></div>" +
      '<a class="btn small secondary" href="#/dogs/' + esc(dog.id) + "/tests/" + esc(t.id) + '">Edit</a></div>';
  }).join("") + "</div>";

  // Heats and breedings for dams
  if (dog.sex !== "male") {
    var heats = data.heats.filter(function (x) { return x.dogId === dog.id; }).sort(byDate("startDate")).reverse();
    h += '<div class="section-head"><h2>Heat cycles</h2><a class="btn small secondary" href="#/heats/new?dog=' + esc(dog.id) + '">Log heat</a></div>';
    h += heatEstimateHtml(dog.id);
    if (!heats.length) h += '<div class="empty">No heat cycles recorded.</div>';
    else h += '<div class="sub-list">' + heats.map(function (x) {
      return '<div class="sub-item"><div><strong>' + esc(fmtDate(x.startDate)) + "</strong>" + (x.endDate ? " to " + esc(fmtDate(x.endDate)) : "") + (x.notes ? '<div class="meta muted small">' + esc(x.notes) + "</div>" : "") + "</div>" +
        '<a class="btn small secondary" href="#/heats/' + esc(x.id) + '">Edit</a></div>';
    }).join("") + "</div>";

    var brs = data.breedings.filter(function (x) { return x.damId === dog.id; }).sort(byDate("firstDate")).reverse();
    h += '<div class="section-head"><h2>Breedings</h2><a class="btn small secondary" href="#/breedings/new?dog=' + esc(dog.id) + '">Add breeding</a></div>';
    if (!brs.length) h += '<div class="empty">No breedings recorded.</div>';
    else h += '<div class="list">' + brs.map(breedingItem).join("") + "</div>";
  }

  var lits = data.litters.filter(function (l) { return l.damId === dog.id || l.sireId === dog.id; });
  h += '<div class="section-head"><h2>Litters</h2></div>';
  if (!lits.length) h += '<div class="empty">No litters recorded.</div>';
  else h += '<div class="list">' + lits.map(litterItem).join("") + "</div>";

  var vets = data.vet.filter(function (v) { return v.dogId === dog.id; }).sort(byDate("date")).reverse();
  h += '<div class="section-head"><h2>Vet records</h2><a class="btn small secondary" href="#/vet/new?dog=' + esc(dog.id) + '">Add record</a></div>';
  if (!vets.length) h += '<div class="empty">No vet records.</div>';
  else h += '<div class="list">' + vets.map(vetItem).join("") + "</div>";

  h += '<div class="danger-zone"><button class="btn danger" id="del-dog" type="button">Delete dog</button></div>';
  app.innerHTML = h;
  document.getElementById("del-dog").addEventListener("click", function () {
    if (!confirm("Delete " + (dog.name || "this dog") + "? Their health testing entries are removed too. Linked breedings, litters and vet records stay, but will show the dog as no longer on file.")) return;
    data.dogs = data.dogs.filter(function (d) { return d.id !== dog.id; });
    save(); toast("Dog deleted."); go("#/dogs");
  });
}

function kv(k, v, raw) { return '<div><span class="k">' + esc(k) + '</span><span>' + (raw ? v : esc(v)) + "</span></div>"; }
function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }
function notFound(what) { app.innerHTML = '<h1>Not found</h1><p class="lead">That ' + esc(what) + ' is not in this browser\'s records.</p><a class="btn secondary" href="#/home">Go home</a>'; }

function testForm(dogId, testId) {
  var dog = findById("dogs", dogId);
  if (!dog) return notFound("dog");
  var isNew = testId === "new";
  var t = isNew ? { test: "", date: "", result: "", notes: "" } : (dog.healthTests || []).filter(function (x) { return x.id === testId; })[0];
  if (!t) return notFound("health test");
  app.innerHTML = '<a class="back" href="#/dogs/' + esc(dog.id) + '">Back to ' + esc(dog.name) + "</a><h1>" + (isNew ? "Add health test" : "Edit health test") + "</h1>" +
    '<form class="card grid" id="test-form">' +
    field("Test", "test", t.test, "text", { placeholder: "For example: hips, eyes, DNA panel", required: true }) +
    field("Date", "date", t.date, "date") +
    field("Result", "result", t.result) +
    field("Notes", "notes", t.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save test</button> <a class="btn secondary" href="#/dogs/' + esc(dog.id) + '">Cancel</a>' +
    (isNew ? "" : ' <button class="btn danger" type="button" id="del-test">Delete test</button>') + "</div></form>";
  document.getElementById("test-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.test) { toast("Please enter the test name."); return; }
    Object.keys(f).forEach(function (k) { t[k] = f[k]; });
    if (isNew) { t.id = uid(); dog.healthTests = dog.healthTests || []; dog.healthTests.push(t); }
    save(); toast("Health test saved."); go("#/dogs/" + dog.id);
  });
  var del = document.getElementById("del-test");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this health test?")) return;
    dog.healthTests = dog.healthTests.filter(function (x) { return x.id !== t.id; });
    save(); toast("Health test deleted."); go("#/dogs/" + dog.id);
  });
}

/* Heats and breedings */

function heatEstimate(dogId) {
  var starts = data.heats.filter(function (h) { return h.dogId === dogId && isISO(h.startDate); }).map(function (h) { return h.startDate; }).sort();
  if (!starts.length) return null;
  var interval = 183;
  var note = "Only one heat is logged, so the next heat uses the default 6 month interval.";
  if (starts.length > 1) {
    var gaps = [];
    for (var i = 1; i < starts.length; i++) gaps.push(daysBetween(starts[i - 1], starts[i]));
    interval = Math.round(gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length);
    note = "Based on her average interval of " + interval + " days.";
  }
  return { date: addDays(starts[starts.length - 1], interval), note: note };
}

function heatEstimateHtml(dogId) {
  var e = heatEstimate(dogId);
  if (!e) return "";
  return '<p class="small muted">Estimated next heat: ' + esc(fmtDate(e.date)) + ". " + esc(e.note) + "</p>";
}

function breedingItem(b) {
  var due = b.dueDate || dueFromBreeding(b.firstDate);
  return '<a class="item" href="#/breedings/' + esc(b.id) + '"><div><div class="title">' + esc(damLabel(b)) + " x " + esc(sireLabel(b)) + '</div><div class="meta">First breeding: ' + esc(b.firstDate ? fmtDate(b.firstDate) : "unknown") + (b.status ? " · " + esc(b.status) : "") + '</div></div><div class="right">' + (due ? "Due " + esc(fmtDate(due)) : "Due date unknown") + "</div></a>";
}

function renderBreedings() {
  var h = '<div class="page-head"><div><h1>Heats and breedings</h1><p class="lead">Due dates are 63 days from the first breeding date.</p></div><div class="btn-row"><a class="btn secondary" href="#/heats/new">Log heat</a><a class="btn" href="#/breedings/new">Add breeding</a></div></div>';
  var brs = data.breedings.slice().sort(byDate("firstDate")).reverse();
  h += "<h2>Breedings</h2>";
  h += brs.length ? '<div class="list">' + brs.map(breedingItem).join("") + "</div>" : '<div class="empty">No breedings recorded.</div>';

  h += "<h2>Heat cycles</h2><p class=\"small muted\">Next heat is estimated from her average interval. With only one heat, the default is 6 months.</p>";
  var dams = data.dogs.filter(function (d) { return d.sex !== "male" && (d.role === "dam" || data.heats.some(function (x) { return x.dogId === d.id; })); });
  var orphanHeats = data.heats.filter(function (x) { return !findById("dogs", x.dogId); });
  if (!dams.length && !orphanHeats.length) h += '<div class="empty">No dams or heat cycles recorded.</div>';
  dams.forEach(function (d) {
    var heats = data.heats.filter(function (x) { return x.dogId === d.id; }).sort(byDate("startDate")).reverse();
    h += '<div class="card"><div class="section-head" style="margin-top:0"><h3><a href="#/dogs/' + esc(d.id) + '">' + esc(d.name) + '</a></h3><a class="btn small secondary" href="#/heats/new?dog=' + esc(d.id) + '">Log heat</a></div>';
    h += heatEstimateHtml(d.id);
    h += heats.length ? '<div class="sub-list">' + heats.map(heatRow).join("") + "</div>" : '<div class="muted small">No heat cycles recorded.</div>';
    h += "</div>";
  });
  if (orphanHeats.length) h += '<div class="card"><h3>Heats with no dog on file</h3><div class="sub-list">' + orphanHeats.map(heatRow).join("") + "</div></div>";
  app.innerHTML = h;
}

function heatRow(x) {
  return '<div class="sub-item"><div><strong>' + esc(x.startDate ? fmtDate(x.startDate) : "Start unknown") + "</strong>" + (x.endDate ? " to " + esc(fmtDate(x.endDate)) : "") + (x.notes ? '<div class="meta muted small">' + esc(x.notes) + "</div>" : "") + "</div>" +
    '<a class="btn small secondary" href="#/heats/' + esc(x.id) + '">Edit</a></div>';
}

function heatForm(id, presetDog) {
  var isNew = id === "new";
  var x = isNew ? { dogId: presetDog || "", startDate: "", endDate: "", notes: "" } : findById("heats", id);
  if (!x) return notFound("heat cycle");
  app.innerHTML = '<a class="back" href="#/breedings">Back to heats and breedings</a><h1>' + (isNew ? "Log heat" : "Edit heat") + "</h1>" +
    '<form class="card grid" id="heat-form">' +
    field("Dam", "dogId", x.dogId, "dogselect", { filter: function (d) { return d.sex !== "male"; } }) +
    field("Start date", "startDate", x.startDate, "date", { required: true }) +
    field("End date", "endDate", x.endDate, "date") +
    field("Notes", "notes", x.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save heat</button> <a class="btn secondary" href="#/breedings">Cancel</a>' +
    (isNew ? "" : ' <button class="btn danger" type="button" id="del-heat">Delete heat</button>') + "</div></form>";
  document.getElementById("heat-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.dogId) { toast("Please choose the dam."); return; }
    if (!f.startDate) { toast("Please enter the heat start date."); return; }
    Object.keys(f).forEach(function (k) { x[k] = f[k]; });
    if (isNew) { x.id = uid(); data.heats.push(x); }
    save(); toast("Heat saved."); go("#/breedings");
  });
  var del = document.getElementById("del-heat");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this heat cycle?")) return;
    data.heats = data.heats.filter(function (h) { return h.id !== x.id; });
    save(); toast("Heat deleted."); go("#/breedings");
  });
}

function breedingForm(id, presetDog) {
  var isNew = id === "new";
  var b = isNew ? { damId: presetDog || "", sireId: "", sireName: "", firstDate: "", lastDate: "", method: "", status: "bred", dueDate: "", progesteroneNotes: "", notes: "" } : findById("breedings", id);
  if (!b) return notFound("breeding");
  var due = b.dueDate || dueFromBreeding(b.firstDate);
  var h = '<a class="back" href="#/breedings">Back to heats and breedings</a><h1>' + (isNew ? "Add breeding" : esc(damLabel(b)) + " x " + esc(sireLabel(b))) + "</h1>";
  h += '<div class="card" id="due-box"><div class="due-preview" id="due-preview">' + (due ? "Due date: " + esc(fmtDate(due)) + " (63 days from first breeding)" : "Due date: enter the first breeding date") + "</div></div>";
  h += '<form class="card grid" id="breeding-form">' +
    field("Dam", "damId", b.damId, "dogselect", { filter: function (d) { return d.sex !== "male"; } }) +
    field("Sire from list", "sireId", b.sireId, "dogselect", { filter: function (d) { return d.sex !== "female"; } }) +
    field("Outside sire name", "sireName", b.sireName, "text", { hint: "Use if the sire is not on the dog list." }) +
    field("First breeding date", "firstDate", b.firstDate, "date") +
    field("Last breeding date", "lastDate", b.lastDate, "date") +
    field("Method", "method", b.method, "select", { options: ["natural", "AI fresh", "AI chilled", "AI frozen", "unknown"] }) +
    field("Status", "status", b.status, "select", { options: BREEDING_STATUSES }) +
    field("Due date override", "dueDateOverride", b.dueDateOverride || "", "date", { hint: "Leave blank to use 63 days from the first breeding." }) +
    field("Progesterone notes", "progesteroneNotes", b.progesteroneNotes, "textarea") +
    field("Notes", "notes", b.notes, "textarea") +
    '<div class="full form-actions"><button class="btn" type="submit">Save breeding</button> <a class="btn secondary" href="#/breedings">Cancel</a>' +
    (isNew ? "" : ' <button class="btn danger" type="button" id="del-breeding">Delete breeding</button>') + "</div></form>";
  app.innerHTML = h;
  var form = document.getElementById("breeding-form");
  function preview() {
    var f = readForm(form);
    var d = f.dueDateOverride || dueFromBreeding(f.firstDate);
    document.getElementById("due-preview").textContent = d ? "Due date: " + fmtDate(d) + (f.dueDateOverride ? " (override)" : " (63 days from first breeding)") : "Due date: enter the first breeding date";
  }
  form.addEventListener("input", preview);
  form.addEventListener("change", preview);
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(form);
    if (!f.damId) { toast("Please choose the dam."); return; }
    b.damId = f.damId; b.sireId = f.sireId; b.sireName = f.sireName; b.firstDate = f.firstDate; b.lastDate = f.lastDate;
    b.method = f.method; b.status = f.status; b.progesteroneNotes = f.progesteroneNotes; b.notes = f.notes;
    b.dueDateOverride = f.dueDateOverride || "";
    b.dueDate = b.dueDateOverride || dueFromBreeding(b.firstDate) || "";
    if (isNew) { b.id = uid(); data.breedings.push(b); }
    save(); toast("Breeding saved."); go("#/breedings");
  });
  var del = document.getElementById("del-breeding");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this breeding?")) return;
    data.breedings = data.breedings.filter(function (x) { return x.id !== b.id; });
    save(); toast("Breeding deleted."); go("#/breedings");
  });
}

/* Litters */

/* Per-puppy records live inside their litter, like health tests inside a
   dog. Older litters may have only puppyCount and no puppies list. */
function litterPuppies(l) { return Array.isArray(l.puppies) ? l.puppies : []; }

function litterPuppyCount(l) {
  var pups = litterPuppies(l);
  if (pups.length) return pups.length;
  return l.puppyCount !== null && l.puppyCount !== undefined && l.puppyCount !== "" ? Number(l.puppyCount) : null;
}

function puppyStatusCounts(l) {
  var counts = {};
  litterPuppies(l).forEach(function (p) {
    var s = (p.status || "unknown").toLowerCase();
    counts[s] = (counts[s] || 0) + 1;
  });
  return PUPPY_STATUSES.filter(function (s) { return counts[s]; })
    .map(function (s) { return counts[s] + " " + s; }).join(" · ");
}

function syncPuppyCount(l) {
  if (litterPuppies(l).length) l.puppyCount = l.puppies.length;
}

function litterTitle(l) {
  if (l.name) return l.name;
  return damLabel(l) + " x " + sireLabel(l);
}

function litterItem(l) {
  var right = l.whelpDate ? "Born " + fmtDate(l.whelpDate) : l.dueDate ? "Due " + fmtDate(l.dueDate) : "Dates unknown";
  var n = litterPuppyCount(l);
  var count = n !== null && !isNaN(n) ? n + (n === 1 ? " puppy" : " puppies") : "puppy count unknown";
  var summary = puppyStatusCounts(l);
  return '<a class="item" href="#/litters/' + esc(l.id) + '"><div><div class="title">' + esc(litterTitle(l)) + '</div><div class="meta">' + esc(count) + (summary ? " · " + esc(summary) : "") + (l.status ? " · " + esc(l.status) : "") + '</div></div><div class="right">' + esc(right) + "</div></a>";
}

function puppyItem(l, p) {
  var bal = leadBalance(p);
  var meta = [
    p.sex && p.sex !== "unknown" ? p.sex : "",
    p.colour,
    p.status,
    p.buyer ? "Buyer: " + p.buyer : "",
    p.depositPaid ? "Deposit " + money(p.depositPaid) : "",
    bal !== null && bal > 0 ? "Balance " + money(bal) : "",
    p.microchip ? "Chip " + p.microchip : ""
  ].filter(Boolean).join(" · ");
  var tag = (p.status || "").toLowerCase() === "available" ? '<span class="tag green">Available</span>'
    : (p.status || "").toLowerCase() === "reserved" ? '<span class="tag amber">Reserved</span>' : "";
  return '<a class="item" href="#/litters/' + esc(l.id) + "/puppies/" + esc(p.id) + '"><div>' + tag +
    '<span class="title">' + esc(p.name || "Unnamed puppy") + '</span>' +
    (meta ? '<div class="meta">' + esc(meta) + "</div>" : "") + "</div></a>";
}

function renderLitters() {
  var h = '<div class="page-head"><div><h1>Litters</h1><p class="lead">Expected and born litters, with go-home windows.</p></div><a class="btn" href="#/litters/new">Add litter</a></div>';
  var ls = data.litters.slice().sort(function (a, b) {
    var x = a.whelpDate || a.dueDate || "", y = b.whelpDate || b.dueDate || "";
    return x < y ? 1 : x > y ? -1 : 0;
  });
  h += ls.length ? '<div class="list">' + ls.map(litterItem).join("") + "</div>" : '<div class="empty">No litters recorded.</div>';
  app.innerHTML = h;
}

function renderLitter(id) {
  var l = findById("litters", id);
  if (!l) return notFound("litter");
  var goHome = l.goHomeStart || l.goHomeEnd ? (l.goHomeStart && l.goHomeEnd && l.goHomeStart !== l.goHomeEnd ? fmtDate(l.goHomeStart) + " to " + fmtDate(l.goHomeEnd) : fmtDate(l.goHomeStart || l.goHomeEnd)) : (l.whelpDate ? fmtDate(addDays(l.whelpDate, 56)) + " (estimated)" : "Not set");
  var n = litterPuppyCount(l);
  var h = '<a class="back" href="#/litters">Back to litters</a>';
  h += '<div class="page-head"><div><h1>' + esc(litterTitle(l)) + '</h1><p class="lead">' + esc(l.status || "") + '</p></div><a class="btn secondary" href="#/litters/' + esc(l.id) + '/edit">Edit litter</a></div>';
  h += '<div class="card kv">' +
    kv("Dam", damLabel(l)) + kv("Sire", sireLabel(l)) +
    kv("Due date", l.dueDate ? fmtDate(l.dueDate) : "Not set") +
    kv("Whelp date", l.whelpDate ? fmtDate(l.whelpDate) : "Not set") +
    kv("Puppies", n !== null && !isNaN(n) ? String(n) : "Unknown") +
    kv("Go-home window", goHome) + "</div>";
  if (l.notes) h += '<div class="card"><div class="muted small">Notes</div>' + nl2br(l.notes) + "</div>";

  var pups = litterPuppies(l);
  var summary = puppyStatusCounts(l);
  h += '<div class="section-head"><h2>Puppies' + (summary ? ' <span class="muted small">' + esc(summary) + "</span>" : "") + '</h2><a class="btn small" href="#/litters/' + esc(l.id) + '/puppies/new">Add puppy</a></div>';
  h += pups.length
    ? '<div class="list">' + pups.map(function (p) { return puppyItem(l, p); }).join("") + "</div>"
    : '<div class="empty">No individual puppies recorded yet. Add each puppy to track sex, colour, status, buyer, deposit and microchip.</div>';

  h += '<div class="danger-zone"><button class="btn danger" id="del-litter" type="button">Delete litter</button></div>';
  app.innerHTML = h;
  document.getElementById("del-litter").addEventListener("click", function () {
    if (!confirm("Delete this litter" + (pups.length ? " and its " + pups.length + " puppy records" : "") + "?")) return;
    data.litters = data.litters.filter(function (x) { return x.id !== l.id; });
    save(); toast("Litter deleted."); go("#/litters");
  });
}

function puppyForm(litterId, puppyId) {
  var l = findById("litters", litterId);
  if (!l) return notFound("litter");
  var isNew = puppyId === "new";
  var p = isNew
    ? { name: "", sex: "unknown", colour: "", status: "available", buyer: "", price: null, depositPaid: null, microchip: "", notes: "" }
    : litterPuppies(l).filter(function (x) { return x.id === puppyId; })[0];
  if (!p) return notFound("puppy");
  var bal = leadBalance(p);
  app.innerHTML = '<a class="back" href="#/litters/' + esc(l.id) + '">Back to ' + esc(litterTitle(l)) + "</a><h1>" + (isNew ? "Add puppy" : esc(p.name || "Puppy")) + "</h1>" +
    '<form class="card grid" id="puppy-form">' +
    field("Name or identifier", "name", p.name, "text", { required: true, placeholder: "For example: Purple collar, or Maple" }) +
    field("Sex", "sex", p.sex, "select", { options: SEXES, blank: false }) +
    field("Colour", "colour", p.colour, "text", { placeholder: "For example: black and white tuxedo" }) +
    field("Status", "status", p.status, "select", { options: PUPPY_STATUSES, blank: false }) +
    field("Buyer name", "buyer", p.buyer, "text", { placeholder: "Family this puppy is going to" }) +
    field("Microchip", "microchip", p.microchip, "text") +
    field("Price ($)", "price", p.price, "number") +
    field("Deposit paid ($)", "depositPaid", p.depositPaid, "number", { hint: bal !== null ? "Balance owing: " + money(Math.max(bal, 0)) : "Balance shows here once a price is set." }) +
    field("Notes", "notes", p.notes, "textarea", { full: true, hint: "Weights, vet visits, temperament, go-home paperwork." }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save puppy</button> <a class="btn secondary" href="#/litters/' + esc(l.id) + '">Cancel</a>' +
    (isNew ? "" : ' <button class="btn danger" type="button" id="del-puppy">Delete puppy</button>') + "</div></form>";
  document.getElementById("puppy-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.name) { toast("Please enter a name or identifier."); return; }
    Object.keys(f).forEach(function (k) { p[k] = f[k]; });
    if (isNew) { p.id = uid(); l.puppies = litterPuppies(l); l.puppies.push(p); }
    syncPuppyCount(l);
    save(); toast("Puppy saved."); go("#/litters/" + l.id);
  });
  var del = document.getElementById("del-puppy");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this puppy record?")) return;
    l.puppies = litterPuppies(l).filter(function (x) { return x.id !== p.id; });
    syncPuppyCount(l);
    save(); toast("Puppy deleted."); go("#/litters/" + l.id);
  });
}

function litterForm(id) {
  var isNew = id === "new";
  var l = isNew ? { name: "", damId: "", damName: "", sireId: "", sireName: "", breedingId: "", dueDate: "", whelpDate: "", puppyCount: null, goHomeStart: "", goHomeEnd: "", status: "expected", notes: "", puppies: [] } : findById("litters", id);
  if (!l) return notFound("litter");
  var h = '<a class="back" href="#/litters' + (isNew ? "" : "/" + esc(l.id)) + '">Back</a><h1>' + (isNew ? "Add litter" : "Edit litter") + "</h1>";
  h += '<form class="card grid" id="litter-form">' +
    field("Litter name", "name", l.name, "text", { hint: "Optional." }) +
    field("Status", "status", l.status, "select", { options: LITTER_STATUSES }) +
    field("Dam", "damId", l.damId, "dogselect", { filter: function (d) { return d.sex !== "male"; } }) +
    field("Dam name if not on list", "damName", l.damName) +
    field("Sire from list", "sireId", l.sireId, "dogselect", { filter: function (d) { return d.sex !== "female"; } }) +
    field("Sire name if not on list", "sireName", l.sireName) +
    '<label class="f">Linked breeding<select name="breedingId" id="f_breedingId"><option value="">Not set</option>' +
      data.breedings.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === l.breedingId ? " selected" : "") + ">" + esc(damLabel(b) + " x " + sireLabel(b) + (b.firstDate ? ", " + fmtDate(b.firstDate) : "")) + "</option>"; }).join("") +
    "</select><span class=\"hint\">Choosing a breeding fills the due date if it is blank.</span></label>" +
    field("Due date", "dueDate", l.dueDate, "date") +
    field("Whelp date", "whelpDate", l.whelpDate, "date") +
    field("Puppy count", "puppyCount", litterPuppies(l).length ? l.puppies.length : l.puppyCount, "number", { hint: litterPuppies(l).length ? "Counted from the puppy records on this litter." : "Or add each puppy on the litter page and the count follows." }) +
    field("Go-home window start", "goHomeStart", l.goHomeStart, "date", { hint: "Leave blank to estimate 8 weeks after whelping." }) +
    field("Go-home window end", "goHomeEnd", l.goHomeEnd, "date") +
    field("Notes", "notes", l.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save litter</button> <a class="btn secondary" href="#/litters' + (isNew ? "" : "/" + esc(l.id)) + '">Cancel</a></div></form>';
  app.innerHTML = h;
  var form = document.getElementById("litter-form");
  form.elements.breedingId.addEventListener("change", function () {
    var b = findById("breedings", form.elements.breedingId.value);
    if (!b) return;
    if (!form.elements.dueDate.value) form.elements.dueDate.value = b.dueDate || dueFromBreeding(b.firstDate) || "";
    if (!form.elements.damId.value && b.damId) form.elements.damId.value = b.damId;
    if (!form.elements.sireId.value && b.sireId) form.elements.sireId.value = b.sireId;
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(form);
    Object.keys(f).forEach(function (k) { l[k] = f[k]; });
    syncPuppyCount(l);
    if (isNew) { l.id = uid(); data.litters.push(l); }
    save(); toast("Litter saved."); go("#/litters/" + l.id);
  });
}

/* Vet */

function vetItem(v) {
  return '<a class="item" href="#/vet/' + esc(v.id) + '"><div><div class="title">' + esc(v.title || v.type || "Vet record") + '</div><div class="meta">' + esc(dogName(v.dogId) || "Dog not set") + " · " + esc(v.type || "") + " · " + esc(v.date ? fmtDate(v.date) : "date unknown") + '</div></div><div class="right">' + (v.nextDue ? "Next due " + esc(fmtDate(v.nextDue)) : "") + "</div></a>";
}

function renderVet() {
  var h = '<div class="page-head"><div><h1>Vet records</h1><p class="lead">Vaccines, deworming, checks and tests.</p></div><a class="btn" href="#/vet/new">Add record</a></div>';
  h += '<div class="notice info small">This app does not give veterinary advice. Confirm care, testing and treatment with your veterinarian.</div>';
  var vs = data.vet.slice().sort(byDate("date")).reverse();
  h += vs.length ? '<div class="list">' + vs.map(vetItem).join("") + "</div>" : '<div class="empty">No vet records yet.</div>';
  app.innerHTML = h;
}

function vetForm(id, presetDog) {
  var isNew = id === "new";
  var v = isNew ? { dogId: presetDog || "", title: "", date: "", type: "", notes: "", nextDue: "" } : findById("vet", id);
  if (!v) return notFound("vet record");
  app.innerHTML = '<a class="back" href="#/vet">Back to vet records</a><h1>' + (isNew ? "Add vet record" : "Edit vet record") + "</h1>" +
    '<form class="card grid" id="vet-form">' +
    field("Dog", "dogId", v.dogId, "dogselect") +
    field("Type", "type", v.type, "select", { options: VET_TYPES }) +
    field("Title", "title", v.title, "text", { placeholder: "For example: rabies vaccine" }) +
    field("Date", "date", v.date, "date") +
    field("Next due date", "nextDue", v.nextDue, "date", { hint: "Shows on the dashboard when it is within 60 days." }) +
    field("Notes", "notes", v.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save record</button> <a class="btn secondary" href="#/vet">Cancel</a>' +
    (isNew ? "" : ' <button class="btn danger" type="button" id="del-vet">Delete record</button>') + "</div></form>";
  document.getElementById("vet-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.dogId) { toast("Please choose the dog."); return; }
    if (!f.type && !f.title) { toast("Please choose a type or enter a title."); return; }
    Object.keys(f).forEach(function (k) { v[k] = f[k]; });
    if (isNew) { v.id = uid(); data.vet.push(v); }
    save(); toast("Vet record saved."); go("#/vet");
  });
  var del = document.getElementById("del-vet");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this vet record?")) return;
    data.vet = data.vet.filter(function (x) { return x.id !== v.id; });
    save(); toast("Vet record deleted."); go("#/vet");
  });
}

/* Guardians and leads */

function guardianItem(g) {
  var owed = g.littersOwed, done = g.littersCompleted;
  var meta = [g.status, g.city, g.dogId && dogName(g.dogId) ? "Dog: " + dogName(g.dogId) : ""].filter(Boolean).join(" · ");
  var litters = (owed !== null && owed !== undefined && owed !== "") || (done !== null && done !== undefined && done !== "") ? "Litters: " + (done || 0) + " completed of " + (owed === null || owed === undefined || owed === "" ? "unknown" : owed) + " owed" : "";
  var risk = (g.riskLevel || "").toLowerCase();
  return '<a class="item" href="#/guardians/' + esc(g.id) + '"><div>' + (risk === "high" || risk === "medium" || (g.redFlags || "").trim() ? '<span class="tag ' + (risk === "high" ? "red" : "amber") + '">Check</span>' : "") + '<span class="title">' + esc(g.name || "Unnamed guardian") + '</span><div class="meta">' + esc(meta) + (litters ? " · " + esc(litters) : "") + '</div></div><div class="right">' + (g.nextCheckIn ? "Check-in " + esc(fmtDate(g.nextCheckIn)) : "") + "</div></a>";
}

function renderGuardians() {
  var h = '<div class="page-head"><div><h1>Guardian homes</h1><p class="lead">Contracts, check-ins, breeding commitments and red flags.</p></div><div class="btn-row"><a class="btn secondary" href="#/leads/new?type=guardian">Add lead</a><a class="btn" href="#/guardians/new">Add guardian home</a></div></div>';
  var gs = data.guardians.slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
  h += gs.length ? '<div class="list">' + gs.map(guardianItem).join("") + "</div>" : '<div class="empty">No guardian homes recorded.</div>';
  h += '<div class="section-head"><h2>Guardian leads</h2><a class="btn small secondary" href="#/leads/new?type=guardian">Add lead</a></div>';
  var ls = data.leads.filter(function (l) { return l.type === "guardian"; }).sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); });
  h += ls.length ? '<div class="list">' + ls.map(function (l) {
    return '<a class="item" href="#/leads/' + esc(l.id) + '"><div><div class="title">' + esc(l.name || "Unnamed lead") + '</div><div class="meta">' + esc([l.status, l.city, l.inquiryDate ? "Inquired " + fmtDate(l.inquiryDate) : ""].filter(Boolean).join(" · ")) + "</div></div></a>";
  }).join("") + "</div>" : '<div class="empty">No guardian leads recorded.</div>';
  app.innerHTML = h;
}

function renderGuardian(id) {
  var g = findById("guardians", id);
  if (!g) return notFound("guardian home");
  var h = '<a class="back" href="#/guardians">Back to guardians</a>';
  h += '<div class="page-head"><div><h1>' + esc(g.name || "Unnamed guardian") + '</h1><p class="lead">' + esc([g.status, g.city].filter(Boolean).join(" · ")) + '</p></div><a class="btn secondary" href="#/guardians/' + esc(g.id) + '/edit">Edit guardian home</a></div>';
  if ((g.redFlags || "").trim() || ["high", "medium"].indexOf((g.riskLevel || "").toLowerCase()) !== -1) h += '<div class="notice warn"><strong>Red flags:</strong> ' + esc(g.riskLevel ? "Risk " + g.riskLevel + ". " : "") + nl2br(g.redFlags || "None noted.") + "</div>";
  h += '<div class="card kv">' +
    kv("Dog placed", g.dogId && dogName(g.dogId) ? dogName(g.dogId) : "Not set") +
    kv("Phone", val(g.phone)) +
    kv("Email", val(g.email)) +
    kv("City", val(g.city)) +
    kv("Start date", g.startDate ? fmtDate(g.startDate) : "Not set") +
    kv("Contract signed", g.contractSignedDate ? fmtDate(g.contractSignedDate) : "Not signed or unknown") +
    kv("Litters owed", g.littersOwed !== null && g.littersOwed !== undefined && g.littersOwed !== "" ? String(g.littersOwed) : "Unknown") +
    kv("Litters completed", g.littersCompleted !== null && g.littersCompleted !== undefined && g.littersCompleted !== "" ? String(g.littersCompleted) : "Unknown") +
    kv("Next check-in", g.nextCheckIn ? fmtDate(g.nextCheckIn) : "Not set") +
    kv("Risk level", val(g.riskLevel)) + "</div>";
  if (g.phone || g.email) h += '<div class="btn-row">' +
    (g.phone ? '<a class="btn secondary" href="tel:' + esc(g.phone.replace(/[^0-9+]/g, "")) + '">Call</a><a class="btn secondary" href="sms:' + esc(g.phone.replace(/[^0-9+]/g, "")) + '">Text</a>' : "") +
    (g.email ? '<a class="btn secondary" href="mailto:' + esc(g.email) + '">Email</a>' : "") + "</div>";
  if (g.notes) h += '<div class="card"><div class="muted small">Notes</div>' + nl2br(g.notes) + "</div>";

  h += '<div class="section-head"><h2>Check-ins</h2></div>';
  h += '<form class="card grid" id="checkin-form">' + field("Check-in date", "date", todayISO(), "date") + field("Notes", "notes", "", "textarea") +
    '<div class="full form-actions"><button class="btn" type="submit">Add check-in</button></div></form>';
  var cis = (g.checkIns || []).slice().sort(byDate("date")).reverse();
  h += cis.length ? '<div class="sub-list">' + cis.map(function (c) {
    return '<div class="sub-item"><div><strong>' + esc(c.date ? fmtDate(c.date) : "Date unknown") + "</strong>" + (c.notes ? '<div class="small">' + nl2br(c.notes) + "</div>" : "") + '</div><button class="btn small danger" type="button" data-del-ci="' + esc(c.id) + '">Delete</button></div>';
  }).join("") + "</div>" : '<div class="empty">No check-ins recorded.</div>';
  h += '<div class="danger-zone"><button class="btn danger" id="del-guardian" type="button">Delete guardian home</button></div>';
  app.innerHTML = h;
  document.getElementById("checkin-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.date) { toast("Please enter the check-in date."); return; }
    g.checkIns = g.checkIns || [];
    g.checkIns.push({ id: uid(), date: f.date, notes: f.notes });
    save(); toast("Check-in added."); renderGuardian(id);
  });
  Array.prototype.forEach.call(app.querySelectorAll("[data-del-ci]"), function (btn) {
    btn.addEventListener("click", function () {
      if (!confirm("Delete this check-in?")) return;
      g.checkIns = g.checkIns.filter(function (c) { return c.id !== btn.getAttribute("data-del-ci"); });
      save(); renderGuardian(id);
    });
  });
  document.getElementById("del-guardian").addEventListener("click", function () {
    if (!confirm("Delete this guardian home and its check-ins?")) return;
    data.guardians = data.guardians.filter(function (x) { return x.id !== g.id; });
    data.dogs.forEach(function (d) { if (d.guardianId === g.id) d.guardianId = ""; });
    save(); toast("Guardian home deleted."); go("#/guardians");
  });
}

function guardianForm(id) {
  var isNew = id === "new";
  var g = isNew ? { name: "", phone: "", email: "", city: "", dogId: "", status: "active", startDate: "", contractSignedDate: "", littersOwed: null, littersCompleted: null, nextCheckIn: "", riskLevel: "none", redFlags: "", notes: "", checkIns: [] } : findById("guardians", id);
  if (!g) return notFound("guardian home");
  app.innerHTML = '<a class="back" href="#/guardians' + (isNew ? "" : "/" + esc(g.id)) + '">Back</a><h1>' + (isNew ? "Add guardian home" : "Edit guardian home") + "</h1>" +
    '<form class="card grid" id="guardian-form">' +
    field("Guardian name", "name", g.name, "text", { required: true }) +
    field("Phone", "phone", g.phone, "tel") +
    field("Email", "email", g.email, "email") +
    field("City", "city", g.city) +
    field("Dog placed", "dogId", g.dogId, "dogselect") +
    field("Status", "status", g.status, "select", { options: GUARDIAN_STATUSES }) +
    field("Start date", "startDate", g.startDate, "date") +
    field("Contract signed date", "contractSignedDate", g.contractSignedDate, "date") +
    field("Litters owed", "littersOwed", g.littersOwed, "number") +
    field("Litters completed", "littersCompleted", g.littersCompleted, "number") +
    field("Next check-in date", "nextCheckIn", g.nextCheckIn, "date") +
    field("Risk level", "riskLevel", g.riskLevel, "select", { options: RISK_LEVELS, blank: false }) +
    field("Red-flag notes", "redFlags", g.redFlags, "textarea", { full: true, hint: "For example: missed check-ins, hesitation about breeding." }) +
    field("Notes", "notes", g.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save guardian home</button> <a class="btn secondary" href="#/guardians' + (isNew ? "" : "/" + esc(g.id)) + '">Cancel</a></div></form>';
  document.getElementById("guardian-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.name) { toast("Please enter the guardian name."); return; }
    Object.keys(f).forEach(function (k) { g[k] = f[k]; });
    if (isNew) { g.id = uid(); g.checkIns = []; data.guardians.push(g); }
    if (g.dogId) {
      var d = findById("dogs", g.dogId);
      if (d && !d.guardianId) { d.guardianId = g.id; if (!d.location || d.location === "Unknown") d.location = "Guardian home"; }
    }
    save(); toast("Guardian home saved."); go("#/guardians/" + g.id);
  });
}

/* Leads: puppy buyers and guardian-home inquiries in one list.
   Website waitlist inquiries arrive by email; paste one in on the Leads
   page and it is turned into a lead here. Nothing leaves this browser. */

function money(n) {
  if (n === null || n === undefined || n === "" || isNaN(Number(n))) return "";
  return "$" + Number(n).toLocaleString("en-CA");
}

function leadBalance(l) {
  var price = Number(l.price), dep = Number(l.depositPaid);
  if (!l.price || isNaN(price)) return null;
  return price - (isNaN(dep) ? 0 : dep);
}

function csvCell(v) {
  var s = v === null || v === undefined ? "" : String(v);
  /* Keep spreadsheet apps from treating a lead's text as a formula. */
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function leadsCsv(leads) {
  var cols = ["name", "type", "status", "source", "email", "phone", "breed", "timeline", "city", "inquiryDate", "followUpDate", "price", "depositPaid", "balance"];
  var rows = [cols.join(",")];
  (leads || []).forEach(function (l) {
    var bal = leadBalance(l);
    var row = {
      name: l.name, type: l.type, status: l.status, source: l.source,
      email: l.email, phone: l.phone, breed: l.breed, timeline: l.timeline,
      city: l.city, inquiryDate: l.inquiryDate, followUpDate: l.followUpDate,
      price: l.price, depositPaid: l.depositPaid,
      balance: bal === null ? "" : bal
    };
    rows.push(cols.map(function (c) { return csvCell(row[c]); }).join(","));
  });
  return rows.join("\r\n") + "\r\n";
}

function downloadLeadsCsv() {
  if (!data.leads.length) { toast("No leads to export yet."); return; }
  var blob = new Blob([leadsCsv(data.leads)], { type: "text/csv;charset=utf-8" });
  var a = document.createElement("a");
  var url = URL.createObjectURL(blob);
  a.href = url;
  a.download = "bc-doodles-leads-" + todayISO() + ".csv";
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  toast("Leads CSV downloaded.");
}

function leadItem(l) {
  var today = todayISO();
  var overdue = isISO(l.followUpDate) && l.followUpDate < today && ["not interested", "puppy gone home"].indexOf((l.status || "").toLowerCase()) === -1;
  var bal = leadBalance(l);
  var meta = [
    LEAD_TYPE_LABELS[l.type] || "Lead",
    l.status,
    l.breed,
    l.timeline ? "Wants: " + l.timeline : "",
    l.city,
    l.source ? "via " + l.source : "",
    l.inquiryDate ? "Inquired " + fmtDate(l.inquiryDate) : "",
    l.depositPaid ? "Deposit " + money(l.depositPaid) : "",
    bal !== null && bal > 0 ? "Balance " + money(bal) : ""
  ].filter(Boolean).join(" · ");
  var right = l.followUpDate ? (overdue ? "Follow up was " : "Follow up ") + fmtDate(l.followUpDate) : (l.phone || l.email || "");
  return '<a class="item" href="#/leads/' + esc(l.id) + '"><div>' +
    ((l.status || "").toLowerCase() === "new" ? '<span class="tag amber">New</span>' : "") +
    (overdue ? '<span class="tag red">Overdue</span>' : "") +
    '<span class="title">' + esc(l.name || "Unnamed lead") + '</span>' +
    '<div class="meta">' + esc(meta) + "</div></div>" +
    '<div class="right">' + esc(right) + "</div></a>";
}

var leadFilters = { q: "", type: "", status: "" };

function renderLeads() {
  var h = '<div class="page-head"><div><h1>Leads</h1><p class="lead">Puppy buyers and guardian-home inquiries from the website waitlist, Yelp, Facebook, Google, texts and calls — with follow-up dates, deposits and balances.</p></div>' +
    '<div class="btn-row"><button class="btn secondary" type="button" id="leads-csv">Download CSV</button><a class="btn" href="#/leads/new">Add lead</a></div></div>';

  h += '<div class="card"><h3>Paste a website inquiry</h3>' +
    '<p class="muted small">Copy the whole waitlist email (or a Yelp / Facebook message) and paste it here. Name, email, phone, breed, timeline and city are pulled out for you — check them on the next screen before saving.</p>' +
    '<form id="paste-form"><label class="f">Inquiry text<textarea id="paste-text" placeholder="Name: ...&#10;Email: ...&#10;Phone: ...&#10;Preferred breed: ...&#10;Timeline: ...&#10;City: ...&#10;Notes: ..."></textarea></label>' +
    '<div class="form-actions"><button class="btn secondary" type="submit">Turn into a lead</button></div></form></div>';

  h += '<div class="filters">' +
    '<label class="f">Search<input id="lead-q" type="search" value="' + esc(leadFilters.q) + '" placeholder="Name, city, breed, phone, email"></label>' +
    '<label class="f">Type<select id="lead-type"><option value="">All leads</option>' +
      LEAD_TYPES.map(function (t) { return '<option value="' + t + '"' + (leadFilters.type === t ? " selected" : "") + ">" + LEAD_TYPE_LABELS[t] + "</option>"; }).join("") + "</select></label>" +
    '<label class="f">Status<select id="lead-status"><option value="">Any status</option>' +
      LEAD_STATUSES.map(function (s) { return '<option' + (leadFilters.status === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></label>" +
    "</div>";
  h += '<div id="lead-list"></div>';
  app.innerHTML = h;

  function draw() {
    var q = leadFilters.q.toLowerCase();
    var shown = data.leads.filter(function (l) {
      if (leadFilters.type && l.type !== leadFilters.type) return false;
      if (leadFilters.status && (l.status || "") !== leadFilters.status) return false;
      if (!q) return true;
      return [l.name, l.city, l.breed, l.phone, l.email, l.source, l.notes].join(" ").toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      var rank = function (l) { return (l.status || "").toLowerCase() === "new" ? 0 : 1; };
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      var fa = a.followUpDate || "9999", fb = b.followUpDate || "9999";
      if (fa !== fb) return fa < fb ? -1 : 1;
      return (b.inquiryDate || "") < (a.inquiryDate || "") ? -1 : 1;
    });
    var el = document.getElementById("lead-list");
    el.innerHTML = shown.length ? '<div class="list">' + shown.map(leadItem).join("") + "</div>"
      : '<div class="empty">No leads match. Add one, or paste a website inquiry above.</div>';
  }
  draw();
  document.getElementById("leads-csv").addEventListener("click", downloadLeadsCsv);
  document.getElementById("lead-q").addEventListener("input", function (e) { leadFilters.q = e.target.value; draw(); });
  document.getElementById("lead-type").addEventListener("change", function (e) { leadFilters.type = e.target.value; draw(); });
  document.getElementById("lead-status").addEventListener("change", function (e) { leadFilters.status = e.target.value; draw(); });
  document.getElementById("paste-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = document.getElementById("paste-text").value.trim();
    if (!text) { toast("Paste the inquiry first."); return; }
    var parsed = parseInquiry(text);
    sessionStorage.setItem("bcDoodlesLeadDraft", JSON.stringify(parsed));
    go("#/leads/new?from=paste");
    if (location.hash === "#/leads/new?from=paste") render();
  });
}

/* Pull lead fields out of a pasted waitlist email or message.
   Handles the website form's labelled lines, FormSubmit table emails,
   and plain messages with an email address or phone number in them. */
function parseInquiry(text) {
  var out = { type: "puppy", source: "Website waitlist", status: "new", inquiryDate: todayISO(), notes: "" };
  var lines = text.split(/\r?\n/);
  var noteLines = [];
  var inNotes = false;
  var labelMap = {
    "name": "name", "full name": "name",
    "email": "email", "e-mail": "email",
    "phone": "phone", "phone number": "phone", "cell": "phone", "mobile": "phone",
    "inquiry type": "inquiryType", "type": "inquiryType",
    "preferred breed": "breed", "breed": "breed",
    "timeline": "timeline", "timing": "timeline",
    "city": "city", "location": "city",
    "preferred contact": "preferredContact",
    "source": "source", "how did you hear about us": "source"
  };
  lines.forEach(function (line) {
    var t = line.trim();
    if (!t) { if (inNotes) noteLines.push(""); return; }
    if (/^notes?:?$/i.test(t)) { inNotes = true; return; }
    var m = t.match(/^([A-Za-z][A-Za-z /_-]{1,30})\s*[:\t]\s*(.+)$/);
    if (m && !inNotes) {
      var label = m[1].trim().toLowerCase().replace(/_/g, " ");
      var value = m[2].trim();
      if (label === "notes" || label === "note") {
        inNotes = true;
        if (value) noteLines.push(value);
        return;
      }
      var key = labelMap[label];
      if (key && value && !/^(not provided|not specified|none)$/i.test(value)) {
        if (key === "inquiryType") {
          if (/guardian/i.test(value)) out.type = "guardian";
        } else if (key === "preferredContact") {
          noteLines.unshift("Preferred contact: " + value);
        } else if (!out[key]) out[key] = value;
        return;
      }
      if (key) return;
    }
    if (/new inquiry from/i.test(t)) return;
    // FormSubmit email boilerplate (table template) — not buyer words.
    if (/someone just submitted your form|here'?s what they had to say|bcdoodlesfurever\.github\.io/i.test(t)) return;
    if (/^name\s+value$/i.test(t.replace(/\t/g, " "))) return;
    noteLines.push(t);
  });
  if (!out.email) {
    var em = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (em) out.email = em[0];
  }
  if (!out.phone) {
    var ph = text.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/);
    if (ph) out.phone = ph[0].trim();
  }
  if (out.breed) {
    var b = LEAD_BREEDS.filter(function (x) { return x.toLowerCase() === String(out.breed).toLowerCase(); })[0];
    out.breed = b || out.breed;
  }
  if (/yelp/i.test(text)) out.source = "Yelp";
  else if (/facebook|messenger/i.test(text)) out.source = "Facebook";
  out.notes = noteLines.join("\n").trim();
  return out;
}

function leadForm(id, query) {
  query = query || {};
  var isNew = id === "new";
  var draft = null;
  if (isNew && query.from === "paste") {
    try { draft = JSON.parse(sessionStorage.getItem("bcDoodlesLeadDraft") || "null"); } catch (e) { draft = null; }
    sessionStorage.removeItem("bcDoodlesLeadDraft");
  }
  var l = isNew
    ? Object.assign({ name: "", type: query.type === "guardian" ? "guardian" : "puppy", status: "new", source: "", email: "", phone: "", breed: "", timeline: "", city: "", inquiryDate: todayISO(), followUpDate: "", price: null, depositPaid: null, litter: "", notes: "" }, draft || {})
    : findById("leads", id);
  if (!l) return notFound("lead");
  var bal = leadBalance(l);
  app.innerHTML = '<a class="back" href="#/leads">Back to leads</a><h1>' + (isNew ? "Add lead" : esc(l.name || "Lead")) + "</h1>" +
    (draft ? '<div class="notice info">Filled in from the pasted inquiry — check each field before saving.</div>' : "") +
    '<form class="card grid" id="lead-form">' +
    field("Name", "name", l.name, "text", { required: true }) +
    field("Lead type", "type", l.type, "select", { options: LEAD_TYPES, labels: LEAD_TYPE_LABELS, blank: false }) +
    field("Status", "status", l.status, "select", { options: LEAD_STATUSES }) +
    field("Source", "source", l.source, "select", { options: LEAD_SOURCES }) +
    field("Email", "email", l.email, "email") +
    field("Phone", "phone", l.phone, "tel") +
    field("Preferred breed", "breed", l.breed, "select", { options: LEAD_BREEDS }) +
    field("Timeline", "timeline", l.timeline, "text", { placeholder: "For example: hoping for a puppy this spring" }) +
    field("City", "city", l.city) +
    field("Inquiry date", "inquiryDate", l.inquiryDate, "date") +
    field("Follow up on", "followUpDate", l.followUpDate, "date", { hint: "Shows on the home page when it comes due." }) +
    field("Litter / puppy", "litter", l.litter, "text", { placeholder: "For example: Rosie litter, black female" }) +
    field("Puppy price ($)", "price", l.price, "number") +
    field("Deposit paid ($)", "depositPaid", l.depositPaid, "number", { hint: bal !== null ? "Balance owing: " + money(Math.max(bal, 0)) : "Balance shows here once a price is set." }) +
    field("Notes", "notes", l.notes, "textarea", { full: true }) +
    '<div class="full form-actions"><button class="btn" type="submit">Save lead</button> <a class="btn secondary" href="#/leads">Cancel</a>' +
    (!isNew && l.type === "guardian" ? ' <button class="btn secondary" type="button" id="lead-to-guardian">Make guardian home</button>' : "") +
    (!isNew ? ' <button class="btn danger" type="button" id="del-lead">Delete lead</button>' : "") + "</div></form>" +
    (!isNew && (l.phone || l.email) ? '<div class="btn-row">' +
      (l.phone ? '<a class="btn secondary" href="tel:' + esc(l.phone.replace(/[^0-9+]/g, "")) + '">Call</a><a class="btn secondary" href="sms:' + esc(l.phone.replace(/[^0-9+]/g, "")) + '">Text</a>' : "") +
      (l.email ? '<a class="btn secondary" href="mailto:' + esc(l.email) + '">Email</a>' : "") + "</div>" : "");
  document.getElementById("lead-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = readForm(e.target);
    if (!f.name) { toast("Please enter a name."); return; }
    Object.keys(f).forEach(function (k) { l[k] = f[k]; });
    if (isNew) { l.id = uid(); data.leads.push(l); }
    save(); toast("Lead saved."); go("#/leads");
  });
  var del = document.getElementById("del-lead");
  if (del) del.addEventListener("click", function () {
    if (!confirm("Delete this lead?")) return;
    data.leads = data.leads.filter(function (x) { return x.id !== l.id; });
    save(); toast("Lead deleted."); go("#/leads");
  });
  var conv = document.getElementById("lead-to-guardian");
  if (conv) conv.addEventListener("click", function () {
    if (!confirm("Create a guardian home from this lead? The lead stays on file.")) return;
    var g = { id: uid(), name: l.name, phone: l.phone || "", email: l.email || "", city: l.city || "", dogId: "", status: "screening", startDate: "", contractSignedDate: "", littersOwed: null, littersCompleted: null, nextCheckIn: l.followUpDate || "", riskLevel: "none", redFlags: "", notes: l.notes || "", checkIns: [] };
    data.guardians.push(g); save(); go("#/guardians/" + g.id + "/edit");
  });
}

/* Backup */

function backupObject() {
  var out = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), settings: { lastBackupAt: data.settings.lastBackupAt || null } };
  COLLECTIONS.forEach(function (c) { out[c] = data[c]; });
  return out;
}

function downloadBackup() {
  var now = new Date().toISOString();
  var prev = data.settings.lastBackupAt;
  data.settings.lastBackupAt = now;
  var blob = new Blob([JSON.stringify(backupObject(), null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  var url = URL.createObjectURL(blob);
  a.href = url;
  a.download = "bc-doodles-kennel-backup-" + todayISO() + ".json";
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
  if (!save()) data.settings.lastBackupAt = prev;
  toast("Backup downloaded.");
}

function validateBackup(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return "This file is not a kennel tracker backup.";
  if (obj.format && obj.format !== FORMAT) return "This file is not a kennel tracker backup.";
  if (obj.version !== undefined && obj.version !== null) {
    var v = Number(obj.version);
    if (!isFinite(v)) return "This backup file has a damaged version number, so it was not restored.";
    if (v > VERSION) return "This backup was made by a newer version of the tracker (backup version " + v + ", this tracker is version " + VERSION + "). Update the tracker first, then restore — nothing was changed.";
  }
  var hasAny = COLLECTIONS.some(function (c) { return Array.isArray(obj[c]); });
  if (!hasAny) return "This file does not contain any kennel tracker records.";
  for (var i = 0; i < COLLECTIONS.length; i++) {
    var c = COLLECTIONS[i];
    if (obj[c] !== undefined && !Array.isArray(obj[c])) return "The " + c + " section of this file is damaged.";
  }
  return "";
}

function prepareImported(obj) {
  var d = normalize(obj);
  COLLECTIONS.forEach(function (c) {
    d[c].forEach(function (r) { if (!r.id) r.id = uid(); });
  });
  d.breedings.forEach(function (b) { if (!b.dueDate && b.firstDate) b.dueDate = dueFromBreeding(b.firstDate); });
  d.litters.forEach(syncPuppyCount);
  return d;
}

function restoreBackup(obj) {
  var d = prepareImported(obj);
  d.settings.lastBackupAt = data.settings.lastBackupAt;
  d.settings.firstUsedAt = data.settings.firstUsedAt;
  data = d;
  save();
}

/* Merge an imported backup into current records, by record id.
   Imported records win where ids match; records that exist only in
   this browser are kept, so two devices can be combined safely. */
function mergeBackupData(current, obj) {
  var imported = prepareImported(obj);
  var merged = emptyData();
  merged.settings = {
    lastBackupAt: current.settings ? current.settings.lastBackupAt || null : null,
    firstUsedAt: current.settings ? current.settings.firstUsedAt || null : null
  };
  var added = 0, updated = 0;
  COLLECTIONS.forEach(function (c) {
    var byId = {};
    var order = [];
    (current[c] || []).forEach(function (r) {
      if (!r || typeof r !== "object") return;
      var rec = r;
      if (!rec.id) { rec = Object.assign({}, r, { id: uid() }); }
      if (!byId[rec.id]) order.push(rec.id);
      byId[rec.id] = rec;
    });
    imported[c].forEach(function (r) {
      if (byId[r.id]) updated++;
      else { added++; order.push(r.id); }
      byId[r.id] = r;
    });
    merged[c] = order.map(function (id) { return byId[id]; });
  });
  return { data: merged, added: added, updated: updated };
}

function mergeBackup(obj) {
  var result = mergeBackupData(data, obj);
  data = result.data;
  save();
  return result;
}

function renderBackup() {
  var counts = COLLECTIONS.map(function (c) { return data[c].length + " " + c; }).join(", ");
  var syncOn = !!(window.KennelSync && window.KennelSync.isEnabled());
  var h = '<h1>Backup and restore</h1><p class="lead">' + (syncOn
    ? 'Records are kept in this browser and, when signed in below, synced to your private shared copy so Kevin and Krista see the same records. Download a backup regularly anyway and keep the file somewhere safe.'
    : 'Your records are stored only in this browser, on this device. They are not uploaded to GitHub or anywhere else, and they do not sync to your phone or to Krista. Clearing browser data removes them, so download a backup regularly and keep the file somewhere safe.') + '</p>';
  if (window.KennelSync) h += window.KennelSync.renderCard();
  h += '<div class="card"><h3>Records in this browser</h3><p class="muted">' + esc(counts) + '</p><p>Last backup: <strong id="last-backup">' + esc(fmtDateTime(data.settings.lastBackupAt)) + "</strong></p>" +
    '<div class="btn-row"><button class="btn" type="button" id="download-backup">Download backup</button></div></div>';
  h += '<div class="card"><h3>Restore from backup</h3>' +
    '<p class="muted"><strong>Merge</strong> combines the backup with what is already here: records in the backup are added or updated, and nothing in this browser is deleted. Use merge to combine two devices. ' +
    '<strong>Replace</strong> throws away everything currently in this browser and uses only the backup.</p>' +
    '<label class="f">Backup file<input type="file" id="restore-file" accept="application/json,.json"></label>' +
    '<p class="small" id="restore-msg" role="status"></p>' +
    '<div class="btn-row"><button class="btn" type="button" id="merge-restore" disabled>Merge backup into this browser</button>' +
    '<button class="btn danger" type="button" id="replace-restore" disabled>Replace everything with backup</button></div></div>';
  h += '<div class="danger-zone"><h3>Clear all records</h3><p class="muted small">Removes every record from this browser. Download a backup first if you might need them.</p><button class="btn danger" type="button" id="clear-all">Clear all records</button></div>';
  app.innerHTML = h;
  if (window.KennelSync) window.KennelSync.paintCard();
  document.getElementById("download-backup").addEventListener("click", function () { downloadBackup(); renderBackup(); });

  var pendingBackup = null;
  var mergeBtn = document.getElementById("merge-restore");
  var replaceBtn = document.getElementById("replace-restore");
  function setPending(obj, msgText) {
    pendingBackup = obj;
    mergeBtn.disabled = !obj;
    replaceBtn.disabled = !obj;
    document.getElementById("restore-msg").textContent = msgText || "";
  }
  document.getElementById("restore-file").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    setPending(null, "");
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(String(reader.result)); } catch (err) { setPending(null, "That file could not be read as a backup."); e.target.value = ""; return; }
      var problem = validateBackup(obj);
      if (problem) { setPending(null, problem); e.target.value = ""; return; }
      var n = COLLECTIONS.reduce(function (s, c) { return s + (Array.isArray(obj[c]) ? obj[c].length : 0); }, 0);
      setPending(obj, "Backup ready: " + n + " records. Choose Merge to combine it with this browser, or Replace to use only the backup.");
    };
    reader.onerror = function () { setPending(null, "That file could not be read."); };
    reader.readAsText(file);
  });
  mergeBtn.addEventListener("click", function () {
    if (!pendingBackup) return;
    if (!confirm("Merge this backup into this browser? Records in the backup will be added or updated, and records that are only in this browser will be kept. Nothing is deleted.")) return;
    var result = mergeBackup(pendingBackup);
    toast("Backup merged: " + result.added + " added, " + result.updated + " updated.");
    go("#/home");
    if (location.hash === "#/home") render();
  });
  replaceBtn.addEventListener("click", function () {
    if (!pendingBackup) return;
    var n = COLLECTIONS.reduce(function (s, c) { return s + (Array.isArray(pendingBackup[c]) ? pendingBackup[c].length : 0); }, 0);
    if (!confirm("Replace everything in this browser with this backup? It has " + n + " records. Anything recorded here that is not in the backup will be lost.")) return;
    restoreBackup(pendingBackup);
    toast("Backup restored.");
    go("#/home");
    if (location.hash === "#/home") render();
  });
  document.getElementById("clear-all").addEventListener("click", function () {
    var syncWarn = (window.KennelSync && window.KennelSync.isSignedIn())
      ? " You are signed in to shared sync, so this also clears the shared copy on the other device." : "";
    if (!confirm("Clear all records from this browser?" + syncWarn + " This cannot be undone unless you have a backup.")) return;
    var last = data.settings.lastBackupAt;
    data = emptyData(); data.settings.lastBackupAt = last;
    save(); toast("All records cleared."); go("#/home");
  });
}

/* ---------- router ---------- */

function parseHash() {
  var h = location.hash.replace(/^#\/?/, "");
  var qi = h.indexOf("?");
  var query = {};
  if (qi !== -1) {
    h.slice(qi + 1).split("&").forEach(function (p) { var kv = p.split("="); query[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ""); });
    h = h.slice(0, qi);
  }
  return { parts: h.split("/").filter(Boolean).map(decodeURIComponent), query: query };
}

function render() {
  var r = parseHash();
  var p = r.parts;
  var top = p[0] || "home";
  switch (top) {
    case "home": renderDashboard(); break;
    case "dogs":
      if (!p[1]) renderDogs();
      else if (p[1] === "new") dogForm({}, true);
      else if (p[2] === "edit") { var d = findById("dogs", p[1]); if (d) dogForm(d, false); else notFound("dog"); }
      else if (p[2] === "tests" && p[3]) testForm(p[1], p[3]);
      else renderDog(p[1]);
      break;
    case "breedings":
      if (!p[1]) renderBreedings();
      else if (p[1] === "new") breedingForm("new", r.query.dog);
      else breedingForm(p[1]);
      break;
    case "heats":
      if (p[1] === "new") heatForm("new", r.query.dog);
      else if (p[1]) heatForm(p[1]);
      else renderBreedings();
      break;
    case "litters":
      if (!p[1]) renderLitters();
      else if (p[1] === "new") litterForm("new");
      else if (p[2] === "edit") litterForm(p[1]);
      else if (p[2] === "puppies" && p[3]) puppyForm(p[1], p[3]);
      else renderLitter(p[1]);
      break;
    case "vet":
      if (!p[1]) renderVet();
      else if (p[1] === "new") vetForm("new", r.query.dog);
      else vetForm(p[1]);
      break;
    case "guardians":
      if (!p[1]) renderGuardians();
      else if (p[1] === "new") guardianForm("new");
      else if (p[2] === "edit") guardianForm(p[1]);
      else renderGuardian(p[1]);
      break;
    case "leads":
      if (p[1]) leadForm(p[1], r.query); else renderLeads();
      break;
    case "backup": renderBackup(); break;
    default: notFound("page");
  }
  var navKey = top === "heats" || top === "breedings" ? "breedings" : top;
  Array.prototype.forEach.call(document.querySelectorAll(".nav a"), function (a) {
    a.classList.toggle("active", a.getAttribute("data-nav") === navKey);
  });
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();

/* Optional shared sync; a no-op until sync-config.js is filled in. */
if (window.KennelSync) {
  window.KennelSync.init({
    collections: COLLECTIONS,
    getData: function () { return data; },
    saveLocal: function () { save(); },
    render: render,
    toast: toast
  });
}

// Exposed for testing only; holds no data of its own.
window.KennelTracker = { dueFromBreeding: dueFromBreeding, addDays: addDays, parseInquiry: parseInquiry, upcomingItems: upcomingItems, attentionItems: attentionItems, validateBackup: validateBackup, mergeBackupData: mergeBackupData, leadsCsv: leadsCsv, litterPuppyCount: litterPuppyCount, puppyStatusCounts: puppyStatusCounts, FORMAT: FORMAT, VERSION: VERSION };
})();
