"use strict";

const masterDocumentTitles = {
  plan: "Audit Plan IMS", notice: "Surat Pemberitahuan Audit", assignment: "Surat Tugas Auditor", lkpk: "LKPK | AUDIT IMS PLN INDONESIA POWER"
};
const unitTypes = ["UBP", "UBH", "HO", "Sub Unit"];

function auditUnitCatalog() {
  return [...unitMaster, ...(state.samples.units || [])];
}

function certificationBodyOptions() {
  return [...certBodies, ...(state.samples.organizations || []).map(row => row.name)];
}

function auditCycleOptions() {
  return [...auditCycles, ...(state.samples.auditCycles || [])];
}

function rosterForCertificationBody(body) {
  if (Object.hasOwn(externalRoster, body)) return externalRoster[body];
  return state.samples.organizations?.find(row => row.name === body)?.actors || [];
}

function registerPreviewOrganization(row) {
  for (const [index, actor] of row.actors.entries()) {
    const prefix = index === 0 ? "lead" : "anggota";
    accounts[actor] = { name: row.names[index], email: prefix + "-" + row.id + "@sertifikasi.example", group: "external",
      initials: row.names[index].split(/\s+/).slice(0, 2).map(word => word[0]).join("") };
    roles[actor] = "Auditor eksternal " + row.name + " · " + (index === 0 ? "Lead" : "Anggota");
  }
}

function auditClauseCatalog(standard) {
  const added = (state.samples.clauses || []).filter(row => row.standard === standard);
  const known = new Map(bankQuestions(standard).map(([number]) => [number, ""]));
  for (const clause of added) known.set(clause.number, clause.description);
  return [...known];
}

function auditorProfile(actor) {
  const seeds = { auditor: { unit: "PLT-A", area: "Operasi" }, internal: { unit: "HO", area: "Sistem Manajemen" } };
  const seed = seeds[actor] || { unit: "PLT-A", area: "Sistem Manajemen" };
  return state.samples.auditorProfiles?.[actor] || { ...seed, standards: [...new Set(state.samples.certificates.filter(cert => cert.actor === actor).map(cert => cert.standard))] };
}

function agendaPattern(type, duration) {
  const custom = state.samples.agendaPatterns?.[type + ":" + duration];
  const base = samplePlanTemplates[type] || samplePlanTemplates.unit;
  return custom ? { label: base.label, tasks: custom } : { label: base.label, tasks: base.tasks.slice(0, duration).map((task, index) =>
    index + 1 === duration ? "Konsolidasi temuan dan closing" : task) };
}

function masterDocumentTemplate(key) {
  return state.samples.documentTemplates?.[key] || { title: masterDocumentTitles[key], description: "", version: 1 };
}

function catalogPanels(admin) {
  const units = auditUnitCatalog().map(unit => {
    const parent = unit.parent ? " · Induk " + unit.parent : "";
    return `<article class="dash-item"><div><h3>${escapeHTML(unit.name)}</h3><p class="meta">${escapeHTML(unit.code + " · " + unit.type + " · " + unit.city + parent)}</p></div></article>`;
  }).join("");
  const profiles = [...new Map([...auditTeamCandidates("internal"), ...auditTeamCandidates("auditor")])].map(([actor, name]) => {
    const profile = auditorProfile(actor);
    return `<article class="dash-item"><div><h3>${escapeHTML(name)}</h3><p class="meta">${escapeHTML([profile.unit, profile.area, ...profile.standards].join(" · "))}</p></div>
      ${admin ? actionLink("Ubah profil auditor", "catalog-auditor", actor, "small") : ""}</article>`;
  }).join("");
  const patterns = Object.entries(samplePlanTemplates).map(([type, template]) => `<article class="dash-item"><div><h3>${escapeHTML(template.label)}</h3>
    <p class="meta">Pola berdasarkan durasi</p></div><div class="actions">${admin ? [2, 3, 4].map(days =>
      actionLink("Ubah pola " + days + " hari", "catalog-agenda", type + ":" + days, "small")).join("") : ""}</div></article>`).join("");
  const templates = Object.keys(masterDocumentTitles).map(key => {
    const template = masterDocumentTemplate(key);
    return `<article class="dash-item"><div><h3>${escapeHTML(template.title)}</h3><p class="meta">Versi ${template.version}</p></div>
      ${admin ? actionLink("Ubah template", "catalog-template", key, "small") : ""}</article>`;
  }).join("");
  const ref = `<div class="panel-body">${facts([["Jenis audit", "Internal · Eksternal"], ["Lembaga sertifikasi", escapeHTML(certificationBodyOptions().join(" · "))],
    ["Jenis siklus", escapeHTML(auditCycleOptions().join(" · "))], ["Role", escapeHTML(Object.keys(roles).filter(key => !documentRoles.includes(key)).map(key => roles[key]).join(" · "))]], "inline")}
    ${admin ? '<div class="actions">' + button("Tambah lembaga contoh", "catalog-organization", "small") + button("Tambah kode siklus", "catalog-cycle", "small") + "</div>" : ""}</div>`;
  return panel("Master Unit", units + (admin ? `<div class="panel-body">${button("Tambah unit", "catalog-unit", "small")}</div>` : "")) +
    panel("Master Auditor Internal", profiles) + panel("Referensi Jenis Audit", ref) +
    panel("Pola Agenda Audit Plan", patterns) + panel("Template Dokumen Audit", templates);
}

function addCatalogUnit() {
  const units = auditUnitCatalog();
  return openDialog("Tambah unit", simulation, textField("code", "Kode unit") + textField("unit-name", "Nama unit") +
    selectValues("type", "Jenis unit", unitTypes, "UBP") + textField("city", "Kota atau lokasi") +
    selectValues("parent", "Induk (wajib untuk Sub Unit)", [["", "Pilih induk"], ...units.filter(unit => unit.type !== "Sub Unit").map(unit => [unit.code, unit.name])], ""),
    "Simpan unit", data => {
      const code = data.get("code").trim().toUpperCase();
      const name = data.get("unit-name").trim();
      const city = data.get("city").trim();
      const type = data.get("type");
      const parent = type === "Sub Unit" ? data.get("parent") : "";
      if (!/^[A-Z0-9_-]+$/.test(code) || !name || !city || units.some(unit => unit.code === code)) return dialogError("Isi lokasi, nama, dan kode unit yang unik.");
      if (type === "Sub Unit" && !units.some(unit => unit.code === parent && unit.type !== "Sub Unit")) return dialogError("Pilih unit induk.");
      (state.samples.units ??= []).push({ code, name, type, city, parent });
      commit("Unit dapat dipilih pada Audit Plan dan audit eksternal.");
    });
}

function addCatalogClause() {
  return openDialog("Tambah klausul", simulation, selectValues("standard", "Standar", extraStandards(), "ISO 9001") +
    textField("number", "Nomor klausul") + textarea("description", "Uraian singkat"), "Simpan klausul", data => {
      const standard = data.get("standard");
      const number = data.get("number").trim();
      const description = data.get("description").trim();
      if (!number || !description || (state.samples.clauses || []).some(row => row.standard === standard && row.number === number)) {
        return dialogError("Isi nomor klausul yang unik per standar dan uraian singkat.");
      }
      (state.samples.clauses ??= []).push({ standard, number, description });
      commit("Klausul tersimpan di master.");
    });
}

function addCatalogQuestion() {
  const choices = extraStandards().flatMap(standard => auditClauseCatalog(standard).map(([number]) =>
    [JSON.stringify([standard, number]), standard + " · " + number]));
  return openDialog("Tambah pertanyaan audit", simulation, selectValues("reference", "Standar dan klausul", choices, choices[0][0]) +
    selectValues("area", "Area/Fungsi", auditAreas(), "Sistem Manajemen") + textarea("question", "Pertanyaan"), "Simpan pertanyaan", data => {
      const question = data.get("question").trim();
      if (!question || !choices.some(([value]) => value === data.get("reference"))) return dialogError("Pilih klausul dan isi pertanyaan.");
      const [scheme, clause] = JSON.parse(data.get("reference"));
      state.samples.questionAdditions.push({ scheme, clause, question, area: data.get("area") });
      commit("Pertanyaan akan dipakai pada checklist berikutnya.");
    });
}

function editCatalogAuditor(actor) {
  const current = auditorProfile(actor);
  return openDialog("Profil auditor internal", escapeHTML(auditPersonName(actor)),
    selectValues("home", "Unit asal", auditUnitCatalog().map(unit => [unit.code, unit.name]), current.unit) +
    selectValues("area", "Bidang tempat bertugas", auditAreas(), current.area) +
    masterCheckboxes("standard", "Kompetensi per standar", extraStandards(), current.standards), "Simpan profil", data => {
      (state.samples.auditorProfiles ??= {})[actor] = { unit: data.get("home"), area: data.get("area"), standards: data.getAll("standard") };
      commit("Profil auditor tersimpan.");
    });
}

function editCatalogAgenda(id) {
  const [type, days] = id.split(":");
  const duration = Number(days);
  if (!Object.hasOwn(samplePlanTemplates, type) || ![2, 3, 4].includes(duration)) return;
  const pattern = agendaPattern(type, duration);
  return openDialog("Ubah pola agenda", pattern.label + " · " + duration + " hari",
    pattern.tasks.map((task, i) => textField("task-" + i, "Hari " + (i + 1), task)).join(""), "Simpan pola", data => {
      const tasks = pattern.tasks.map((_, i) => data.get("task-" + i).trim());
      if (tasks.some(task => !task)) return dialogError("Isi kegiatan setiap hari.");
      (state.samples.agendaPatterns ??= {})[type + ":" + duration] = tasks;
      commit("Pola tersimpan dan akan digunakan saat menyiapkan Audit Plan baru.");
    });
}

function editCatalogTemplate(key) {
  const current = masterDocumentTemplate(key);
  return openDialog("Ubah template dokumen", "Versi " + current.version, textField("title", "Judul dokumen", current.title) +
    optionalInput("description", "Keterangan template (opsional)", current.description), "Simpan versi", data => {
      const title = data.get("title").trim();
      if (!title) return dialogError("Isi judul template.");
      const description = data.get("description").trim();
      (state.samples.documentTemplates ??= {})[key] = { title, description, version: current.version + 1 };
      commit("Versi template tersimpan.");
    });
}

function catalogAction(action, id) {
  if (role !== "admin") return;
  if (action === "catalog-organization") return openDialog("Tambah lembaga sertifikasi contoh", simulation, textField("org", "Nama lembaga") +
    textField("lead-name", "Nama Lead Auditor contoh") + textField("member-name", "Nama anggota contoh"), "Simpan lembaga", data => {
      const name = data.get("org").trim();
      const names = [data.get("lead-name").trim(), data.get("member-name").trim()];
      if (!name || names.some(value => !value) || certificationBodyOptions().some(item => item.toLowerCase() === name.toLowerCase())) {
        return dialogError("Isi nama lembaga unik dan kedua nama auditor contoh.");
      }
      const organizations = state.samples.organizations ??= [];
      const id = "lembaga-" + (organizations.length + 1);
      const row = { id, name, names, actors: [id + "-lead", id + "-anggota"] };
      organizations.push(row);
      registerPreviewOrganization(row);
      commit("Lembaga dan akun contoh tersedia untuk penugasan.");
    });
  if (action === "catalog-cycle") return openDialog("Tambah kode siklus audit", simulation, textField("cycle-code", "Kode siklus"), "Simpan kode", data => {
    const value = data.get("cycle-code").trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,12}$/.test(value) || auditCycleOptions().includes(value)) return dialogError("Gunakan kode unik berisi 1–12 huruf, angka, atau tanda hubung.");
    (state.samples.auditCycles ??= []).push(value);
    commit("Kode tersedia saat pengaturan jadwal.");
  });
  if (action === "catalog-unit") return addCatalogUnit();
  if (action === "catalog-clause") return addCatalogClause();
  if (action === "catalog-question") return addCatalogQuestion();
  if (action === "catalog-auditor" && [...auditTeamCandidates("internal"), ...auditTeamCandidates("auditor")].some(([actor]) => actor === id)) return editCatalogAuditor(id);
  if (action === "catalog-agenda" && id) return editCatalogAgenda(id);
  if (action === "catalog-template" && Object.hasOwn(masterDocumentTitles, id)) return editCatalogTemplate(id);
}
