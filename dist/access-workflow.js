"use strict";

const profileActors = ["planner", "internal", "auditor", "auditee", "smt", "reviewerUnit", "corporate"];
const permissionModules = {
  plan: "Perencanaan dan agenda",
  field: "Persiapan dan pelaksanaan",
  lkpk: "LKPK dan temuan",
  follow: "Tindak lanjut internal",
  report: "Ringkasan dan laporan"
};
const routeModule = {
  program: "plan", "audit-plan": "plan", assignment: "field", fieldwork: "field", "audit-checklist": "field",
  lkpk: "lkpk", closing: "lkpk", "internal-follow": "follow", "audit-report": "report", "corporate-review": "report"
};
const accessFlags = { R: "Baca", RW: "Tulis", C: "Komentar", A: "Persetujuan" };
const sampleAdPeople = [
  { username: "dara.putri", name: "Dara Putri", email: "dara.putri@pln.example", position: "PIC Operasi" },
  { username: "bagas.ramadhan", name: "Bagas Ramadhan", email: "bagas.ramadhan@pln.example", position: "SMT Unit" }
];

let activeIdentity = "";
let activeGrant = "";

function previewDirectory() {
  return state.directory ??= { people: {}, profiles: [] };
}

function accessIsAdmin() {
  return !activeIdentity.startsWith("test-") && ["admin", "itd"].includes(role);
}

function directoryPerson(id = activeIdentity) {
  return typeof id === "string" && id.startsWith("test-") ? previewDirectory().people[id] : null;
}

function previewLoginAccounts() {
  const managed = Object.entries(previewDirectory().people).filter(([, user]) => user.active && user.grants.length);
  return [...Object.entries(accounts), ...managed.map(([id, user]) => [id, {
    name: user.name, email: user.email, group: "internal", initials: user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("")
  }])];
}

function previewIdentityLabel(id) {
  return directoryPerson(id)?.name || roles[id] || "";
}

function currentPreviewRoleName() {
  const grant = currentPreviewContext();
  return grant ? resolvePreviewGrant(grant).name : roles[role];
}

function previewIdentityRecord() {
  const user = directoryPerson();
  return user ? { name: user.name, initials: user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("") } : accounts[role];
}

function actingName(actor = role) {
  return actor === role ? directoryPerson()?.name || accounts[actor]?.name || "" : accounts[actor]?.name || "";
}

function auditPersonName(id) {
  return directoryPerson(id)?.name || accounts[id]?.name || "";
}

function auditTeamCandidates(actor, row) {
  const assigned = Object.entries(previewDirectory().people).filter(([, person]) => person.active && person.grants.some(grant =>
    resolvePreviewGrant(grant)?.actor === actor && (!row || previewGrantMatches(grant, row))));
  return [[actor, accounts[actor].name], ...assigned.map(([id, person]) => [id, person.name])];
}

function auditTeamMemberIds(draft) {
  if (draft.teamIds) return draft.teamIds;
  const names = draft.team.split(",").map(name => name.trim());
  return ["internal", "auditor"].filter(actor => names.includes(accounts[actor].name));
}

function previewProfile(id) {
  return previewDirectory().profiles.find(profile => profile.id === id);
}

function resolvePreviewGrant(grant) {
  if (profileActors.includes(grant.profile)) return { actor: grant.profile, name: roles[grant.profile], permissions: null };
  const profile = previewProfile(grant.profile);
  return profile && { actor: profile.actor, name: profile.name, permissions: profile.permissions };
}

function currentPreviewContext() {
  const person = directoryPerson();
  if (!person) return null;
  const grant = person.grants.find(item => item.id === activeGrant);
  return grant && resolvePreviewGrant(grant) ? grant : null;
}

function previewGrantMatches(grant, row) {
  if (!row) return false;
  const units = row.audit ? row.audit.draft.unitCodes : row.unitCodes;
  return Boolean(grant.audit === row.id || grant.unit && units?.includes(grant.unit));
}

function previewGrantScope(grant) {
  return grant.unit ? "Unit " + grant.unit : "Audit " + grant.audit;
}

function previewScopeAllows(id) {
  const person = directoryPerson();
  if (!person) return true;
  const current = currentPreviewContext();
  return Boolean(current && previewGrantMatches(current, [...state.auditUnits, ...state.externalAudits].find(row => row.id === id)));
}

function previewPermits(module, flag = "R", row = activeUnitRecord()) {
  if (!directoryPerson()) return true;
  const current = currentPreviewContext();
  if (!current || !module) return false;
  if (!previewGrantMatches(current, row)) return false;
  const matched = directoryPerson().grants.filter(grant => previewGrantMatches(grant, row) && resolvePreviewGrant(grant));
  return matched.some(grant => {
    const profile = resolvePreviewGrant(grant);
    if (!profile.permissions) return true;
    const permissions = profile.permissions[module] || [];
    return permissions.includes(flag) || (flag === "R" && permissions.length > 0);
  });
}

function previewRouteAllowed(target) {
  if (!directoryPerson()) return true;
  if (["dashboard", "sample-guide", "sample-notices", "external-list"].includes(target)) return true;
  if (target === "external-detail") return previewExternalReadable(state.external);
  if (target === "docs") return previewPermits("lkpk", "R", state.external);
  return previewPermits(routeModule[target], "R");
}

function previewExternalReadable(row) {
  return previewPermits("lkpk", "R", row) || !["closing", "final"].includes(row.status) && previewPermits("plan", "R", row);
}

function previewActionPermission(action) {
  if (/^lkpk-(approve|agree|reject)$/.test(action)) return ["lkpk", "A"];
  if (action === "lkpk-comment") return ["lkpk", "C"];
  if (/^lkpk-(edit|inputs|share|resend|copy|header)$/.test(action)) return ["lkpk", "RW"];
  if (action.startsWith("lkpk-")) return ["lkpk", "R"];
  if (/^internal-(confirm|return)$/.test(action)) return ["follow", "A"];
  if (action === "internal-submit") return ["follow", "RW"];
  if (action.startsWith("internal-")) return ["follow", "R"];
  if (["audit-field-comment","audit-eval"].includes(action)) return ["field", "C"];
  if (/^(audit-(request|support-upload|support-more|start|receive|briefing|field-notes|load-examples)|checklist-(item|finding|link)|start-closing|new-finding)$/.test(action)) return ["field", "RW"];
  if (action.startsWith("audit-support-") || action.startsWith("audit-meeting-") || action === "checklist-group") return ["field", "R"];
  if (/^(plan-(edit|session|session-add|revise|revise-session|letters|send)|ops-(new-program|edit-program|add-unit|postpone|cancel|reschedule|standards))$/.test(action)) return ["plan", "RW"];
  if (action === "ops-assign-areas") return ["field", "RW"];
  if (action === "audit-plan-pdf" || action === "audit-letter" || action === "audit-agenda-filter" || action.startsWith("ops-agenda-")) return ["plan", "R"];
  if (action.startsWith("ops-summary-") || action.startsWith("ops-findings-") || ["ops-report-filter", "ops-clear-report-filter"].includes(action)) return ["report", "R"];
  return null;
}

function previewActionAllowed(action, externalRow) {
  if (!directoryPerson()) return true;
  if (["plan-send", "plan-letters", "ops-new-program", "ops-edit-program", "ops-add-unit", "ops-agenda-import", "ops-agenda-template"].includes(action)) return false;
  if (["logout", "toggle-nav", "start-tour", "sample-switch", "sample-open-notice", "preview-role", "ops-open-unit", "ops-open-external", "ops-task",
    "ops-open-finding", "checklist-filter", "clear-audit-filters"].includes(action)) return true;
  if (externalRow || ["external-detail", "docs"].includes(screen)) {
    const row = externalRow || state.external;
    if (["repository-history", "repository-pdf"].includes(action)) return previewPermits("lkpk", "R", row);
    if (action === "upload") return previewPermits("lkpk", "RW", row);
    if (action === "external-plan-download") return previewPermits("plan", "R", row);
    if (["external-schedule", "external-reschedule"].includes(action)) return previewPermits("plan", "RW", row);
    if (action.startsWith("lkpk-")) return previewPermits(...previewActionPermission(action), row);
  }
  const access = previewActionPermission(action);
  return access ? previewPermits(...access) : false;
}

function selectPreviewRole(id) {
  const user = directoryPerson();
  const grant = user?.grants.find(item => item.id === id);
  const profile = grant && resolvePreviewGrant(grant);
  const row = grant && [...state.auditUnits, ...state.externalAudits].find(item => previewGrantMatches(grant, item));
  if (!user?.active || !profile || !row && !grant.unit) return false;
  role = profile.actor;
  activeGrant = grant.id;
  if (row?.audit) state.activeUnit = row.id;
  else if (row) state.activeExternal = row.id;
  return true;
}

function restorePreviewSession() {
  try {
    activeIdentity = sessionStorage.getItem(sessionKey) || "";
    if (Object.hasOwn(accounts, activeIdentity)) {
      role = activeIdentity;
      return;
    }
    const person = directoryPerson();
    if (person?.active) {
      const grant = sessionStorage.getItem(sessionKey + ":grant");
      if (selectPreviewRole(grant) || person.grants.some(item => selectPreviewRole(item.id))) return;
    }
  } catch {}
  activeIdentity = "";
  activeGrant = "";
  role = null;
}

function savePreviewSession() {
  try {
    sessionStorage.setItem(sessionKey, activeIdentity);
    if (activeGrant) sessionStorage.setItem(sessionKey + ":grant", activeGrant);
    else sessionStorage.removeItem(sessionKey + ":grant");
  } catch {}
}

function choosePreviewRole() {
  const person = directoryPerson();
  const choices = person?.grants.flatMap(grant => {
    const profile = resolvePreviewGrant(grant);
    if (!profile) return [];
    return [[grant.id, profile.name + " · " + previewGrantScope(grant)]];
  }) || [];
  if (!choices.length) return;
  return openDialog("Pilih peran dan cakupan", "Tugas dan tindakan mengikuti penugasan akun contoh.",
    selectValues("grant", "Penugasan", choices, activeGrant), "Gunakan penugasan", data => {
      if (!selectPreviewRole(data.get("grant"))) return dialogError("Penugasan tidak tersedia.");
      savePreviewSession();
      screen = "dashboard";
      commit("Penugasan dibuka.");
    });
}

function accessManagement() {
  const directory = previewDirectory();
  const profiles = directory.profiles.map(profile =>
    '<article class="dash-item"><div><h3>' + escapeHTML(profile.name) + '</h3><p class="meta">' +
    escapeHTML("Acuan tugas: " + roles[profile.actor]) + '</p><p>' +
    escapeHTML(Object.entries(profile.permissions).map(([key, flags]) => permissionModules[key] + ": " + (flags.join(", ") || "—")).join(" · ")) +
    '</p></div>' + actionLink("Ubah peran", "access-profile", profile.id, "small") + '</article>').join("");
  const people = Object.entries(directory.people).map(([id, person]) =>
    '<article class="dash-item"><div><h3>' + escapeHTML(person.name) + '</h3><p class="meta">' + escapeHTML([person.email, person.username, person.position].filter(Boolean).join(" · ")) + '</p>' +
    '<p>' + (person.active ? badge("Aktif", "success") : badge("Nonaktif")) + " " + person.grants.length + ' penugasan</p>' +
    '<ul class="plain-list">' + person.grants.map(grant => '<li><strong>' + escapeHTML(resolvePreviewGrant(grant)?.name || "Peran tidak tersedia") +
      '</strong><span>' + escapeHTML(previewGrantScope(grant)) + '</span></li>').join("") + '</ul></div><div class="actions">' +
    actionLink("Atur penugasan", "access-assign", id, "small") + (role === "admin" ?
      actionLink("Ubah akun", "access-user", id, "small") + actionLink("Atur ulang penugasan", "access-reset", id, "small") : "") + '</div></article>').join("");
  return header("Manajemen Akun dan Hak Akses", "Kelola akun, peran khusus, dan penugasan pada Audit Unit contoh.", badge(simulation)) +
    '<div class="stack">' + panel("Akun contoh tambahan", people || '<div class="panel-body">Belum ada akun tambahan. Buat satu akun dan tetapkan penugasan untuk mencobanya.</div>') +
    panel("Peran khusus", profiles || '<div class="panel-body">Belum ada peran khusus. Tetapkan akses baca, tulis, komentar, atau persetujuan per bagian.</div>') +
    '</div>' + actions("", (role === "admin" ? button("Tambah akun contoh", "access-user") + button("Sinkronkan dari AD contoh", "access-ad-sync") : "") + button("Buat peran khusus", "access-profile", "primary"));
}

function editPreviewUser(id) {
  const directory = previewDirectory();
  const prior = id ? directory.people[id] : null;
  if (id && !prior) return;
  return openDialog(prior ? "Ubah akun contoh" : "Tambah akun contoh", "Akun muncul di pilihan akun contoh setelah aktif dan mendapat penugasan.",
    textField("name", "Nama tampilan", prior?.name || "") + textField("account-email", "Email contoh", prior?.email || "", "email") +
    '<label class="check-option"><input type="checkbox" name="active"' + (prior?.active === false ? "" : " checked") + '> Aktifkan akun</label>',
    "Simpan akun", data => {
      const name = data.get("name").trim();
      const email = data.get("account-email").trim().toLowerCase();
      const used = Object.values(accounts).some(account => account.email === email) ||
        Object.entries(directory.people).some(([key, person]) => key !== id && person.email === email);
      if (!name || !/^[^@\s]+@[a-z0-9.-]+\.example$/.test(email) || used) return dialogError("Isi nama dan alamat unik dengan domain .example, misalnya test@pln.example.");
      const key = id || "test-" + (directory.latest = (directory.latest || 0) + 1);
      directory.people[key] = { ...prior, name, email, active: data.has("active"), grants: prior?.grants || [] };
      commit("Akun contoh disimpan.");
    });
}

function editPreviewProfile(id) {
  const directory = previewDirectory();
  const current = id ? previewProfile(id) : null;
  if (id && !current) return;
  const choices = profileActors.map(actor => [actor, roles[actor]]);
  const content = Object.entries(permissionModules).map(([key, title]) =>
    masterCheckboxes("access-" + key, title, Object.entries(accessFlags).map(([flag, label]) => [flag, label]),
      current?.permissions?.[key] || (key === "plan" ? ["R"] : []))).join("");
  return openDialog(current ? "Ubah peran khusus" : "Buat peran khusus", "Acuan tugas menetapkan giliran dalam alur audit. Hak yang dipilih membatasi tindakan pada penugasan contoh.",
    textField("name", "Nama peran", current?.name || "") + selectValues("actor", "Acuan tugas", choices, current?.actor || "planner") + content,
    "Simpan peran", data => {
      const name = data.get("name").trim();
      if (!name || directory.profiles.some(profile => profile.id !== id && profile.name.toLowerCase() === name.toLowerCase())) return dialogError("Gunakan nama peran yang unik.");
      const permissions = Object.fromEntries(Object.keys(permissionModules).map(key => [key, data.getAll("access-" + key)]));
      if (!Object.values(permissions).some(flags => flags.length)) return dialogError("Pilih sedikitnya satu hak akses.");
      const actor = data.get("actor");
      if (!profileActors.includes(actor)) return dialogError("Pilih acuan tugas.");
      const next = { id: id || "profil-" + (directory.latestProfile = (directory.latestProfile || 0) + 1), actor, name, permissions };
      if (current) Object.assign(current, next);
      else directory.profiles.push(next);
      commit("Peran khusus disimpan.");
    });
}

function managePreviewAssignments(id) {
  const user = directoryPerson(id);
  if (!user) return;
  const scopes = [...state.auditUnits.map(row => ["audit:" + row.id, "Audit internal · " + row.id + " · " + row.audit.draft.unit]),
    ...state.externalAudits.map(row => ["audit:" + row.id, "Audit eksternal · " + row.id + " · " + row.unit]),
    ...auditUnitCatalog().map(unit => ["unit:" + unit.code, "Unit · " + unit.name])];
  const profiles = [...profileActors.map(actor => [actor, roles[actor]]), ...previewDirectory().profiles.map(profile => [profile.id, profile.name + " (khusus)"])];
  const existing = user.grants.map(grant => [grant.id, (resolvePreviewGrant(grant)?.name || "Peran") + " · " + previewGrantScope(grant)]);
  const content = (existing.length ? masterCheckboxes("keep", "Pertahankan penugasan", existing, existing.map(row => row[0])) : "") +
    selectValues("profile", "Tambah peran", [["", "Pilih peran jika ingin menambah"], ...profiles], "") +
    selectValues("scope", "Cakupan penugasan", scopes, "audit:" + state.activeUnit);
  return openDialog("Atur penugasan akun contoh", escapeHTML(user.name), content, "Simpan penugasan", data => {
    const next = user.grants.filter(grant => data.getAll("keep").includes(grant.id));
    const profile = data.get("profile");
    const scope = data.get("scope");
    if (profile && (!profiles.some(([id]) => id === profile) || !scopes.some(([id]) => id === scope))) {
      return dialogError("Pilih peran dan cakupan yang tersedia.");
    }
    if (profile) {
      const [type, key] = scope.split(":");
      const grantId = profile + ":" + (type === "unit" ? scope : key);
      if (!next.some(item => item.id === grantId)) next.push({ id: grantId, profile, [type]: key });
    }
    user.grants = next;
    commit("Penugasan akun disimpan.");
  });
}

function accessAction(action, id) {
  if (!accessIsAdmin()) return;
  if (action === "access-profile") return editPreviewProfile(id);
  if (action === "access-assign") return managePreviewAssignments(id);
  if (role !== "admin") return;
  if (action === "access-user") return editPreviewUser(id);
  if (action === "access-ad-sync") return syncPreviewDirectory();
  if (action === "access-reset" && directoryPerson(id)) {
    const user = directoryPerson(id);
    return openDialog("Atur ulang penugasan", escapeHTML(user.name), "<p>Semua penugasan pada akun ini akan dilepas. Tambahkan kembali penugasan dari halaman ini bila diperlukan.</p>",
      "Lepas semua penugasan", () => { user.grants = []; commit("Penugasan akun dikosongkan."); });
  }
}

function syncPreviewDirectory() {
  const choices = sampleAdPeople.map(person => [person.username, person.name + " · " + person.position]);
  return openDialog("Sinkronkan akun dari AD contoh", "Profil dummy memuat nama, email, username, dan jabatan.",
    selectValues("username", "Profil direktori", choices, choices[0][0]), "Sinkronkan profil", data => {
      const profile = sampleAdPeople.find(person => person.username === data.get("username"));
      if (!profile) return dialogError("Pilih profil contoh.");
      const directory = previewDirectory();
      const existing = Object.entries(directory.people).find(([, person]) => person.email === profile.email);
      const key = existing?.[0] || "test-" + (directory.latest = (directory.latest || 0) + 1);
      directory.people[key] = { active: true, grants: [], ...existing?.[1], ...profile };
      commit("Atribut akun contoh disinkronkan.");
    });
}

