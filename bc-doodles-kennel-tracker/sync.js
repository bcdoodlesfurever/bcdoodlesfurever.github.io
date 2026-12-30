/* BC Doodles Kennel Tracker — optional shared sync (Kevin + Krista).
 *
 * Design (chosen for safety with two non-technical users on phones):
 * - Local-first: localStorage stays the working copy. The tracker is fully
 *   usable signed out, offline, or with no Firebase config at all.
 * - One Firestore document per record (trackerRecords/{collection}__{id}),
 *   wrapping the record plus updatedAt/updatedBy/deviceId. Last write wins
 *   PER RECORD, so Kevin editing a lead while Krista edits a dog never
 *   clobbers the other device — unlike a single whole-database document,
 *   where the later save would silently erase the other person's changes.
 * - Push is diff-based: on every local save we compare records against the
 *   last-synced baseline and only write what changed (deletions included).
 *   Applying a remote change updates the baseline first, so echoes of our
 *   own writes are recognised and never bounce back.
 * - First sign-in never silently overwrites: cloud empty -> upload local;
 *   local empty -> download cloud; both have records and they differ ->
 *   the user is asked to merge (union by record id, newer stamp wins) or
 *   cancel, which pauses sync and changes nothing.
 * - Access is controlled by firestore.rules (email allowlist). The Firebase
 *   web config in sync-config.js is public by design; the rules are the lock.
 *
 * The Firebase SDK is loaded from Google's CDN only when a config has been
 * pasted in, so the local-only tracker pays no download cost.
 */
(function () {
  "use strict";

  var SDK_VERSION = "10.14.1";
  var DEVICE_KEY = "bcDoodlesKennelTracker.deviceId";
  var COLLECTIONS_FALLBACK = ["dogs", "heats", "breedings", "litters", "vet", "guardians", "leads"];

  var api = null;            // hooks supplied by app.js
  var state = {
    status: "local",         // local | signed-out | syncing | synced | paused | error
    user: null,
    lastSyncedAt: null,
    message: "",
    auth: null,
    db: null,
    unsubscribers: [],
    baseline: null,          // {collection: {id: jsonString}} last known cloud state
    settingsBaseline: null,  // jsonString of last known cloud settings
    dirtyAt: {},             // "collection:id" -> ms timestamp of local unsynced edit
    pushTimer: null,
    started: false
  };

  /* ---------- pure helpers (unit-tested) ---------- */

  function configEnabled(cfg) {
    return !!(cfg && typeof cfg === "object" &&
      cfg.apiKey && String(cfg.apiKey).indexOf("PASTE") !== 0 &&
      cfg.projectId && String(cfg.projectId).indexOf("PASTE") !== 0 &&
      cfg.authDomain && String(cfg.authDomain).indexOf("PASTE") !== 0);
  }

  function recordDocId(collection, id) {
    // Firestore ids cannot contain "/"; imported record ids are arbitrary.
    return collection + "__" + encodeURIComponent(String(id)).replace(/%/g, "~");
  }

  function recordJson(record) {
    return JSON.stringify(record || null);
  }

  function countRecords(data, collections) {
    return collections.reduce(function (n, c) {
      return n + (data && Array.isArray(data[c]) ? data[c].length : 0);
    }, 0);
  }

  function setsIdentical(local, cloud, collections) {
    for (var i = 0; i < collections.length; i++) {
      var c = collections[i];
      var l = {}, k;
      (local[c] || []).forEach(function (r) { l[r.id] = recordJson(r); });
      var cloudList = cloud[c] || [];
      if (cloudList.length !== Object.keys(l).length) return false;
      for (var j = 0; j < cloudList.length; j++) {
        k = cloudList[j].record ? cloudList[j].record.id : cloudList[j].id;
        var rec = cloudList[j].record || cloudList[j];
        if (l[k] !== recordJson(rec)) return false;
      }
    }
    return true;
  }

  /* Decide what first sign-in should do. cloud is {collection: [wrapper]},
     wrapper = {record, updatedAt, ...}. Never returns an overwrite action
     when both sides hold differing records. */
  function decideInitialSync(local, cloud, collections) {
    var localCount = countRecords(local, collections);
    var cloudCount = collections.reduce(function (n, c) {
      return n + (cloud && Array.isArray(cloud[c]) ? cloud[c].length : 0);
    }, 0);
    if (cloudCount === 0 && localCount === 0) return { action: "in-sync", localCount: 0, cloudCount: 0 };
    if (cloudCount === 0) return { action: "upload", localCount: localCount, cloudCount: 0 };
    if (localCount === 0) return { action: "download", localCount: 0, cloudCount: cloudCount };
    if (setsIdentical(local, cloud, collections)) {
      return { action: "in-sync", localCount: localCount, cloudCount: cloudCount };
    }
    return { action: "merge-prompt", localCount: localCount, cloudCount: cloudCount };
  }

  /* Union merge by record id. Conflict: the side with the newer updatedAt
     stamp wins; an unstamped local record loses to a stamped cloud record
     (its age is unknown); two unstamped records keep the local copy, since
     the person merging is looking at this device. Nothing is deleted. */
  function mergeRecordSets(local, cloud, collections) {
    var merged = {}, added = 0, updated = 0, keptLocal = 0;
    collections.forEach(function (c) {
      var byId = {}, order = [];
      (local[c] || []).forEach(function (r) {
        if (!r || !r.id) return;
        if (!byId[r.id]) order.push(r.id);
        byId[r.id] = { record: r, updatedAt: r._syncUpdatedAt || 0 };
      });
      (cloud[c] || []).forEach(function (w) {
        var rec = w && w.record ? w.record : w;
        if (!rec || !rec.id) return;
        var cloudStamp = (w && w.updatedAt) || rec._syncUpdatedAt || 0;
        if (!byId[rec.id]) {
          added++;
          order.push(rec.id);
          byId[rec.id] = { record: rec, updatedAt: cloudStamp };
        } else if (recordJson(byId[rec.id].record) === recordJson(rec)) {
          byId[rec.id].updatedAt = Math.max(byId[rec.id].updatedAt, cloudStamp);
        } else if (cloudStamp > byId[rec.id].updatedAt) {
          updated++;
          byId[rec.id] = { record: rec, updatedAt: cloudStamp };
        } else {
          keptLocal++;
        }
      });
      merged[c] = order.map(function (id) { return byId[id].record; });
    });
    return { data: merged, added: added, updated: updated, keptLocal: keptLocal };
  }

  /* Diff current local data against the last-synced baseline.
     Returns {upserts: [{collection, record}], deletes: [{collection, id}]}. */
  function diffRecords(baseline, data, collections) {
    var upserts = [], deletes = [];
    collections.forEach(function (c) {
      var base = (baseline && baseline[c]) || {};
      var seen = {};
      (data[c] || []).forEach(function (r) {
        if (!r || !r.id) return;
        seen[r.id] = true;
        if (base[r.id] !== recordJson(r)) upserts.push({ collection: c, record: r });
      });
      Object.keys(base).forEach(function (id) {
        if (!seen[id]) deletes.push({ collection: c, id: id });
      });
    });
    return { upserts: upserts, deletes: deletes };
  }

  function baselineFromData(data, collections) {
    var base = {};
    collections.forEach(function (c) {
      base[c] = {};
      (data[c] || []).forEach(function (r) { if (r && r.id) base[c][r.id] = recordJson(r); });
    });
    return base;
  }

  function baselineFromCloud(cloud, collections) {
    var base = {};
    collections.forEach(function (c) {
      base[c] = {};
      (cloud[c] || []).forEach(function (w) {
        var rec = w && w.record ? w.record : w;
        if (rec && rec.id) base[c][rec.id] = recordJson(rec);
      });
    });
    return base;
  }

  /* ---------- status UI ---------- */

  function statusText() {
    switch (state.status) {
      case "synced": return "Synced" + (state.user ? " as " + state.user.email : "") +
        (state.lastSyncedAt ? " · " + new Date(state.lastSyncedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");
      case "syncing": return "Syncing…";
      case "signed-out": return "Sync is set up — sign in on the Backup page to share records between devices.";
      case "paused": return "Sync paused — nothing was changed. Sign out and back in to choose again.";
      case "error": return "Sync problem — records are safe on this device. " + state.message;
      default: return "Local only — records stay in this browser on this device.";
    }
  }

  function paintStatus() {
    var el = typeof document !== "undefined" && document.getElementById("sync-status");
    if (el) el.textContent = statusText();
    var card = typeof document !== "undefined" && document.getElementById("sync-card-body");
    if (card && api) renderCardBody(card);
  }

  function setStatus(status, message) {
    state.status = status;
    state.message = message || "";
    paintStatus();
  }

  /* ---------- device id ---------- */

  function deviceId() {
    try {
      var id = localStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = "device-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (e) { return "unknown-device"; }
  }

  /* ---------- SDK loading ---------- */

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error("Could not load the sync library. Check your connection.")); };
      document.head.appendChild(s);
    });
  }

  function loadSdk() {
    var base = "https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/";
    return loadScript(base + "firebase-app-compat.js")
      .then(function () { return loadScript(base + "firebase-auth-compat.js"); })
      .then(function () { return loadScript(base + "firebase-firestore-compat.js"); });
  }

  /* ---------- cloud reads/writes ---------- */

  function collections() { return api ? api.collections : COLLECTIONS_FALLBACK; }

  function fetchCloud() {
    var cloud = {};
    collections().forEach(function (c) { cloud[c] = []; });
    return state.db.collection("trackerRecords").get().then(function (snap) {
      snap.forEach(function (doc) {
        var w = doc.data();
        if (w && cloud[w.collection] && w.record) cloud[w.collection].push(w);
      });
      return state.db.collection("trackerMeta").doc("settings").get();
    }).then(function (doc) {
      return { records: cloud, settings: doc.exists ? doc.data() : null };
    });
  }

  function wrapper(collection, record) {
    return {
      collection: collection,
      recordId: record.id,
      record: record,
      updatedAt: Date.now(),
      updatedBy: state.user ? state.user.email : "",
      deviceId: deviceId()
    };
  }

  function pushDiff() {
    if (!state.user || !state.baseline || state.status === "paused") return Promise.resolve();
    var data = api.getData();
    var diff = diffRecords(state.baseline, data, collections());
    var settingsJson = recordJson(data.settings || {});
    var settingsChanged = settingsJson !== state.settingsBaseline;
    if (!diff.upserts.length && !diff.deletes.length && !settingsChanged) {
      if (state.status !== "synced") setStatus("synced");
      return Promise.resolve();
    }
    setStatus("syncing");
    var batch = state.db.batch();
    diff.upserts.forEach(function (u) {
      batch.set(state.db.collection("trackerRecords").doc(recordDocId(u.collection, u.record.id)),
        wrapper(u.collection, u.record));
    });
    diff.deletes.forEach(function (d) {
      batch.delete(state.db.collection("trackerRecords").doc(recordDocId(d.collection, d.id)));
    });
    if (settingsChanged) {
      batch.set(state.db.collection("trackerMeta").doc("settings"), {
        settings: data.settings || {},
        updatedAt: Date.now(),
        updatedBy: state.user.email,
        deviceId: deviceId()
      });
    }
    return batch.commit().then(function () {
      // Recompute baseline from what we just pushed; records edited during
      // the push stay dirty and go out on the next debounce.
      diff.upserts.forEach(function (u) { state.baseline[u.collection][u.record.id] = recordJson(u.record); });
      diff.deletes.forEach(function (d) { delete state.baseline[d.collection][d.id]; });
      if (settingsChanged) state.settingsBaseline = settingsJson;
      state.lastSyncedAt = Date.now();
      setStatus("synced");
      schedulePush();
    }).catch(function (err) {
      setStatus("error", friendlyError(err));
    });
  }

  function schedulePush() {
    if (!state.user || state.status === "paused") return;
    if (state.pushTimer) clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(function () { pushDiff(); }, 1500);
  }

  function friendlyError(err) {
    var code = err && err.code ? String(err.code) : "";
    if (code.indexOf("permission-denied") !== -1) {
      return "This account is not on the allowlist in the Firestore rules (see SETUP-SYNC.md).";
    }
    if (code.indexOf("unavailable") !== -1 || code.indexOf("network") !== -1) {
      return "No connection right now; changes will sync when you are back online.";
    }
    return "Sync will retry on the next change.";
  }

  /* ---------- applying remote changes ---------- */

  function isEditingForm() {
    var el = document.activeElement;
    return !!(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) &&
      document.getElementById("app") && document.getElementById("app").contains(el));
  }

  function applyRemoteChange(change) {
    var w = change.doc.data();
    if (!w || !w.collection || !w.record || !w.record.id) return false;
    var c = w.collection, id = w.record.id;
    if (!state.baseline[c]) state.baseline[c] = {};
    var data = api.getData();
    var local = null;
    (data[c] || []).forEach(function (r) { if (r.id === id) local = r; });
    var key = c + ":" + id;

    if (change.type === "removed") {
      delete state.baseline[c][id];
      if (!local) return false;
      if (state.dirtyAt[key]) return false; // edited here since; push resurrects it
      data[c] = data[c].filter(function (r) { return r.id !== id; });
      return true;
    }
    var remoteJson = recordJson(w.record);
    if (state.baseline[c][id] === remoteJson) return false; // echo of our own write
    if (local && recordJson(local) === remoteJson) {
      state.baseline[c][id] = remoteJson;
      return false;
    }
    // Local unsynced edit newer than the remote stamp wins; it will push.
    if (state.dirtyAt[key] && w.updatedAt && state.dirtyAt[key] > w.updatedAt) return false;
    state.baseline[c][id] = remoteJson;
    delete state.dirtyAt[key];
    if (local) {
      data[c] = data[c].map(function (r) { return r.id === id ? w.record : r; });
    } else {
      data[c] = (data[c] || []).concat([w.record]);
    }
    return true;
  }

  function startListeners() {
    stopListeners();
    var unsub = state.db.collection("trackerRecords").onSnapshot(function (snap) {
      var changed = false;
      snap.docChanges().forEach(function (change) {
        if (applyRemoteChange(change)) changed = true;
      });
      if (changed) {
        api.saveLocal();
        state.lastSyncedAt = Date.now();
        if (state.status !== "error") setStatus("synced");
        if (isEditingForm()) {
          api.toast("Records updated from the other device. Finish this form, then check the list.");
        } else {
          api.render();
        }
      }
    }, function (err) { setStatus("error", friendlyError(err)); });
    state.unsubscribers.push(unsub);

    var unsubSettings = state.db.collection("trackerMeta").doc("settings").onSnapshot(function (doc) {
      if (!doc.exists) return;
      var w = doc.data();
      var remoteJson = recordJson(w.settings || {});
      if (remoteJson === state.settingsBaseline) return;
      state.settingsBaseline = remoteJson;
      var data = api.getData();
      // Settings merge gently: earliest first use, latest backup.
      var s = w.settings || {};
      if (s.firstUsedAt && (!data.settings.firstUsedAt || s.firstUsedAt < data.settings.firstUsedAt)) {
        data.settings.firstUsedAt = s.firstUsedAt;
      }
      if (s.lastBackupAt && (!data.settings.lastBackupAt || s.lastBackupAt > data.settings.lastBackupAt)) {
        data.settings.lastBackupAt = s.lastBackupAt;
      }
      api.saveLocal();
    }, function () { /* settings listener errors are non-fatal */ });
    state.unsubscribers.push(unsubSettings);
  }

  function stopListeners() {
    state.unsubscribers.forEach(function (u) { try { u(); } catch (e) {} });
    state.unsubscribers = [];
  }

  /* ---------- first sign-in reconciliation ---------- */

  function reconcile(user) {
    setStatus("syncing");
    return fetchCloud().then(function (cloud) {
      var local = api.getData();
      var decision = decideInitialSync(local, cloud.records, collections());

      if (decision.action === "merge-prompt") {
        var ok = confirm(
          "Both this device and the shared records already have data.\n\n" +
          "This device: " + decision.localCount + " records\n" +
          "Shared (cloud): " + decision.cloudCount + " records\n\n" +
          "Merge them together? Records are combined by id and nothing is deleted. " +
          "Where the same record differs, the newer version wins.\n\n" +
          "Cancel pauses sync and changes nothing on either side.");
        if (!ok) {
          setStatus("paused");
          return;
        }
        var result = mergeRecordSets(local, cloud.records, collections());
        collections().forEach(function (c) { local[c] = result.data[c]; });
        api.saveLocal();
        state.baseline = baselineFromCloud(cloud.records, collections());
        state.settingsBaseline = cloud.settings ? recordJson(cloud.settings.settings || {}) : null;
        startListeners();
        return pushDiff().then(function () {
          api.toast("Records merged: " + result.added + " added from the other device, " +
            result.updated + " updated.");
          api.render();
        });
      }

      if (decision.action === "download") {
        collections().forEach(function (c) {
          local[c] = (cloud.records[c] || []).map(function (w) { return w.record; });
        });
        if (cloud.settings && cloud.settings.settings) {
          local.settings.lastBackupAt = cloud.settings.settings.lastBackupAt || local.settings.lastBackupAt;
          local.settings.firstUsedAt = cloud.settings.settings.firstUsedAt || local.settings.firstUsedAt;
        }
        api.saveLocal();
        state.baseline = baselineFromCloud(cloud.records, collections());
        state.settingsBaseline = cloud.settings ? recordJson(cloud.settings.settings || {}) : recordJson(local.settings || {});
        startListeners();
        state.lastSyncedAt = Date.now();
        setStatus("synced");
        api.toast("Shared records downloaded to this device.");
        api.render();
        return;
      }

      // upload or in-sync: baseline is whatever the cloud already has
      // (empty for upload), then push the diff.
      state.baseline = baselineFromCloud(cloud.records, collections());
      state.settingsBaseline = cloud.settings ? recordJson(cloud.settings.settings || {}) : null;
      startListeners();
      return pushDiff();
    }).catch(function (err) {
      setStatus("error", friendlyError(err));
    });
  }

  /* ---------- Backup-page card ---------- */

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCardBody(el) {
    if (!configEnabled(window.KENNEL_FIREBASE_CONFIG)) {
      el.innerHTML = "<p class=\"muted\">Shared sync is not set up yet, so records stay in this " +
        "browser only. Setup takes about 15 minutes once — see <strong>SETUP-SYNC.md</strong> " +
        "in the tracker folder. Until then, keep downloading backups.</p>";
      return;
    }
    if (state.user) {
      el.innerHTML =
        "<p>Signed in as <strong>" + esc(state.user.email) + "</strong>. " +
        "Records sync between Kevin's and Krista's devices automatically.</p>" +
        "<p class=\"muted\" id=\"sync-card-status\">" + esc(statusText()) + "</p>" +
        "<div class=\"btn-row\">" +
        "<button class=\"btn\" type=\"button\" id=\"sync-now\">Sync now</button>" +
        "<button class=\"btn secondary\" type=\"button\" id=\"sync-signout\">Sign out</button></div>" +
        "<p class=\"muted small\">Signing out keeps the records on this device; they just stop syncing.</p>";
      document.getElementById("sync-now").addEventListener("click", function () {
        if (state.status === "paused") { reconcile(state.user); return; }
        pushDiff();
      });
      document.getElementById("sync-signout").addEventListener("click", function () {
        state.auth.signOut();
      });
      return;
    }
    el.innerHTML =
      "<p class=\"muted\">Sign in to share these records between Kevin's and Krista's phones. " +
      "Use the account created during setup (see SETUP-SYNC.md). " +
      "The first sign-in on the device that already has the records uploads them; " +
      "the other device downloads them. Nothing is overwritten without asking.</p>" +
      "<form id=\"sync-signin\">" +
      "<label class=\"f\">Email<input type=\"email\" id=\"sync-email\" autocomplete=\"username\" required></label>" +
      "<label class=\"f\">Password<input type=\"password\" id=\"sync-password\" autocomplete=\"current-password\" required></label>" +
      "<p class=\"small\" id=\"sync-signin-msg\" role=\"status\">" + esc(state.message || "") + "</p>" +
      "<div class=\"btn-row\"><button class=\"btn\" type=\"submit\">Sign in and sync</button>" +
      "<button class=\"btn secondary\" type=\"button\" id=\"sync-reset\">Forgot password</button></div></form>";
    document.getElementById("sync-signin").addEventListener("submit", function (e) {
      e.preventDefault();
      var email = document.getElementById("sync-email").value.trim().toLowerCase();
      var password = document.getElementById("sync-password").value;
      setStatus("syncing");
      state.auth.signInWithEmailAndPassword(email, password).catch(function (err) {
        setStatus("signed-out", signInError(err));
        var msg = document.getElementById("sync-signin-msg");
        if (msg) msg.textContent = signInError(err);
      });
    });
    document.getElementById("sync-reset").addEventListener("click", function () {
      var email = document.getElementById("sync-email").value.trim().toLowerCase();
      if (!email) { api.toast("Type your email first, then tap Forgot password."); return; }
      state.auth.sendPasswordResetEmail(email).then(function () {
        api.toast("Password reset email sent to " + email + ".");
      }).catch(function (err) { api.toast(signInError(err)); });
    });
  }

  function signInError(err) {
    var code = err && err.code ? String(err.code) : "";
    if (/invalid-credential|wrong-password|user-not-found/.test(code)) {
      return "Wrong email or password. Check both, or use Forgot password.";
    }
    if (code.indexOf("too-many-requests") !== -1) return "Too many tries. Wait a few minutes and try again.";
    if (code.indexOf("operation-not-allowed") !== -1) {
      return "Email/password sign-in is not turned on in Firebase yet (SETUP-SYNC.md step 3).";
    }
    if (code.indexOf("network") !== -1) return "No connection. Try again when you are back online.";
    return "Sign-in did not work. Check the email and password and try again.";
  }

  /* ---------- public API ---------- */

  function init(hooks) {
    api = hooks;
    if (state.started) { paintStatus(); return; }
    state.started = true;
    if (!configEnabled(window.KENNEL_FIREBASE_CONFIG)) {
      setStatus("local");
      return;
    }
    setStatus("syncing");
    loadSdk().then(function () {
      var app = window.firebase.initializeApp(window.KENNEL_FIREBASE_CONFIG);
      state.auth = window.firebase.auth(app);
      state.db = window.firebase.firestore(app);
      state.auth.onAuthStateChanged(function (user) {
        state.user = user;
        if (user) {
          reconcile(user);
        } else {
          stopListeners();
          state.baseline = null;
          state.settingsBaseline = null;
          state.dirtyAt = {};
          setStatus("signed-out");
        }
        paintStatus();
      });
      window.addEventListener("online", schedulePush);
    }).catch(function (err) {
      setStatus("error", err.message || "Sync library could not load.");
    });
  }

  function onLocalSave(data) {
    if (!state.user || !state.baseline || state.status === "paused") return;
    // Stamp locally-dirty records so a stale remote change cannot win.
    var diff = diffRecords(state.baseline, data, collections());
    var now = Date.now();
    diff.upserts.forEach(function (u) { state.dirtyAt[u.collection + ":" + u.record.id] = now; });
    schedulePush();
  }

  window.KennelSync = {
    init: init,
    onLocalSave: onLocalSave,
    isEnabled: function () { return configEnabled(window.KENNEL_FIREBASE_CONFIG); },
    isSignedIn: function () { return !!state.user; },
    statusText: statusText,
    renderCard: function () {
      return "<div class=\"card\"><h3>Shared sync (Kevin + Krista)</h3>" +
        "<div id=\"sync-card-body\"></div></div>";
    },
    paintCard: function () {
      var el = document.getElementById("sync-card-body");
      if (el) renderCardBody(el);
    },
    _test: {
      configEnabled: configEnabled,
      recordDocId: recordDocId,
      decideInitialSync: decideInitialSync,
      mergeRecordSets: mergeRecordSets,
      diffRecords: diffRecords,
      baselineFromData: baselineFromData,
      baselineFromCloud: baselineFromCloud,
      countRecords: countRecords
    }
  };
})();
