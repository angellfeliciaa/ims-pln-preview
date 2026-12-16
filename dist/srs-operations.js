"use strict";

const unitMaster = [
  { code: "PLT-A", name: "Unit Pembangkit A", type: "UBP", city: "Jakarta" },
  { code: "PLT-B", name: "Unit Pembangkit B", type: "UBP", city: "Bandung" },
  { code: "UBH-01", name: "Unit Bisnis Pemeliharaan", type: "UBH", city: "Surabaya" },
  { code: "PLTA-01", name: "PLTA Sub Unit", type: "Sub Unit", city: "Purwakarta", parent: "PLT-A" },
  { code: "HO", name: "Head Office", type: "HO", city: "Jakarta" }
];
const areaMaster = ["Operasi", "Pemeliharaan", "Logistik & Warehouse", "Keuangan", "Sistem Manajemen", "Lingkungan", "K3"];
const certBodies = ["PT Sucofindo", "BSI", "Chesna Certification"];
const externalRoster = {
  "PT Sucofindo": ["external", "externalMember"],
  BSI: ["externalBsi", "externalBsiMember"],
  "Chesna Certification": ["externalChesna", "externalChesnaMember"]
};
const auditCycles = ["NS", "SI", "SII", "R"];
const auditDetails = ["Online", "Stage I", "Stage II", "Sub Unit"];
const planDetails = { documents: "Dokumentasi terkait", facilities: "Fasilitas", distribution: "Distribusi laporan" };
const exampleProgram = { id: "PRG-2026-01", title: "Audit IMS Semester II", start: "2026-07-01", end: "2026-12-31",
  objectives: "Menilai kesesuaian penerapan IMS.", scope: "Audit internal unit dan Head Office.", status: "Draf", letter: "", noticeLetter: "",
  documents: "Prosedur IMS, checklist, dan laporan audit sebelumnya.", facilities: "Ruang rapat dan akses area audit.", distribution: "SMT HO, SMT Unit, MR Unit, dan tim audit." };

function initialUnit() {
  const audit = createAuditScenario();
  Object.assign(audit.draft, { unitCodes: ["PLT-A"], city: "Jakarta", end: "2026-12-09", week: 50, areas: ["Operasi", "Sistem Manajemen"] });
  return { id: "AUD-2026-042", programId: exampleProgram.id, audit, findings: [], finalized: false };
}

function prepareWorkspace(data) {
  if (!data.auditUnits) {
    const row = initialUnit();
    if (data.audit) {
      row.audit = data.audit;
      row.findings = data.findings || [];
      row.finalized = Boolean(data.finalized);
    }
    row.audit.draft.week ||= auditWeek(row.audit.draft.date);
    row.audit.draft.city ||= unitMaster.find(unit => unit.name === row.audit.draft.unit)?.city || "";
    row.audit.draft.areas ||= ["Operasi", "Sistem Manajemen"];
    data.auditUnits = [row];
    data.programs = [{ ...exampleProgram, letter: row.audit.letter, noticeLetter: row.audit.noticeLetter, status: row.audit.phase === "planning" ? "Draf" : "Ditetapkan" }];
    data.activeUnit = row.id;
  }
  if (!data.auditUnits.some(row => row.id === data.activeUnit)) data.activeUnit = data.auditUnits[0].id;
  if (!data.externalAudits) {
    const prior = data.external || createExternalScenario();
    data.externalAudits = [{ id: "EXT-2026-012", unit: "Unit Pembangkit A", city: "Jakarta", standards: ["ISO 9001"], body: certBodies[0], access: true, ...prior }];
    data.activeExternal = data.externalAudits[0].id;
  }
  if (!data.externalAudits.some(row => row.id === data.activeExternal)) data.activeExternal = data.externalAudits[0].id;
  data.agendaImports ||= [];
  data.auditLog ||= [];
  data.directory ||= { people: {}, profiles: [] };
  for (const key of ["audit", "findings", "finalized"]) {
    delete data[key];
    Object.defineProperty(data, key, {
      get() { return data.auditUnits.find(row => row.id === data.activeUnit)[key]; },
      set(value) { data.auditUnits.find(row => row.id === data.activeUnit)[key] = value; },
      configurable: true
    });
  }
  delete data.external;
  Object.defineProperty(data, "external", { configurable: true, get() {
    return data.externalAudits.find(row => row.id === data.activeExternal);
  } });
  data.samples = { ...sampleSettings(), ...data.samples };
  const units = [...unitMaster, ...(data.samples.units || [])];
  const unitCodes = name => units.filter(unit => name?.split(" & ").includes(unit.name)).map(unit => unit.code);
  for (const { audit } of data.auditUnits) audit.draft.unitCodes ??= unitCodes(audit.draft.unit);
  for (const row of data.externalAudits) row.unitCodes ??= unitCodes(row.unit);
  data.samples.certificates ||= [
    { actor: "internal", standard: "ISO 9001", number: "DUMMY-9001-001", area: "Sistem Manajemen", issuer: "Lembaga Pelatihan Contoh", issue: "2025-11-01", expiry: "2027-01-05" },
    { actor: "internal", standard: "ISO 14001", number: "DUMMY-14001-002", area: "Lingkungan", issuer: "Lembaga Pelatihan Contoh", issue: "2024-02-01", expiry: "2028-12-31" },
    { actor: "auditor", standard: "ISO 9001", number: "DUMMY-9001-003", area: "Operasi", issuer: "Lembaga Pelatihan Contoh", issue: "2024-01-01", expiry: "2026-01-01" }
  ];
  return data;
}

function programFor(row = activeUnitRecord()) {
  return state.programs.find(program => program.id === row.programId);
}

function activeUnitRecord() {
  return state.auditUnits.find(row => row.id === state.activeUnit);
}

function auditIdentifier(external = false) {
  return external ? state.external.id : state.activeUnit;
}

function auditWeek(date) {
  if (!date) return 1;
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  return Math.min(52, Math.ceil((1 + (day - Date.UTC(day.getUTCFullYear(), 0, 1)) / 86400000) / 7));
}

function auditDateLabel(draft) {
  return draft.tentative ? "Tentatif · W" + draft.week : formatScheduleDate(draft.date) + (draft.end && draft.end !== draft.date ? " – " + formatScheduleDate(draft.end) : "");
}

function formatScheduleDate(value) {
  return value ? displayDate(value) : "—";
}

function externalMeta() {
  const row = state.external;
  return escapeHTML([row.id, row.unit, row.standards.join(", "), row.body].join(" · "));
}

function canReadAuditUnit(row) {
  if (!previewScopeAllows(row.id)) return false;
  if (role === "planner") return true;
  if (row.audit.phase === "planning") return false;
  if (["internal", "auditor"].includes(role)) {
    const draft = row.audit.draft;
    const id = activeIdentity || role;
    if (draft.leadId) return role === "internal" ? draft.leadId === id : draft.teamIds.includes(id) && draft.leadId !== id;
    return auditTeamMemberIds(draft).includes(id);
  }
  if (directoryPerson()) return true;
  return role === "corporate" || Boolean(accounts[role]?.unitCodes?.some(code => row.audit.draft.unitCodes?.includes(code)));
}

function visibleAuditUnits() {
  return state.auditUnits.filter(canReadAuditUnit);
}

function externalTeam(row = state.external) {
  const preset = rosterForCertificationBody(row.body);
  return row.leadActor ? [row.leadActor, ...(row.members || [])] : preset;
}

function isExternalActor(actor = role) {
  return accounts[actor]?.group === "external";
}

function externalLead(row = state.external) {
  return externalTeam(row)[0];
}

function externalTeamFields(row) {
  const roster = rosterForCertificationBody(row.body).map(actor => [actor, accounts[actor].name]);
  return selectValues("lead", "Lead Auditor eksternal", roster, externalLead(row)) +
    masterCheckboxes("members", "Anggota tim", roster, externalTeam(row).slice(1));
}

function readExternalTeam(row, data) {
  const roster = rosterForCertificationBody(row.body);
  const lead = data.get("lead");
  if (!roster.includes(lead)) return null;
  return { leadActor: lead, members: data.getAll("members").filter(actor => actor !== lead && roster.includes(actor)) };
}

function externalAccessAt(row) {
  if (!state.samples.externalAccess || !row.access || row.status === "draft" || !externalTeam(row).includes(role)) return false;
  return (!row.accessUntil || auditToday() <= row.accessUntil) && (!row.accessFrom || auditToday() >= row.accessFrom);
}

function visibleExternalAudits() {
  if (directoryPerson()) {
    return state.externalAudits.filter(row => previewScopeAllows(row.id) &&
      (role === "planner" || ["auditee", "reviewerUnit", "smt", "corporate"].includes(role) && row.status !== "draft") &&
      previewExternalReadable(row));
  }
  return state.externalAudits.filter(row => role === "planner" || isExternalActor() && externalAccessAt(row) ||
    row.status !== "draft" && (role === "corporate" || accounts[role]?.unitCodes?.some(code => row.unitCodes?.includes(code))));
}

function withAuditUnit(row, read) {
  const previous = state.activeUnit;
  state.activeUnit = row.id;
  try { return read(); }
  finally { state.activeUnit = previous; }
}

function auditFindingTarget(row) {
  if (!row) return;
  if (row.audit) return withAuditUnit(row, () =>
    ["lkpk", "fieldwork", ...(row.finalized ? ["internal-follow"] : [])].find(canOpen));
  if (row.status !== "draft" && visibleExternalAudits().some(entry => entry.id === row.id)) return "external-detail";
}

function unitDetailTarget(row, route) {
  return withAuditUnit(row, () => route && canOpen(route) ? route :
    internalTask()?.route || ["audit-plan", "assignment", "lkpk", "internal-follow"].find(canOpen));
}

function openAuditUnit(id, route, finding) {
  const row = visibleAuditUnits().find(entry => entry.id === id);
  if (!row) return;
  const target = unitDetailTarget(row, route);
  if (!target) return notify("Detail audit belum tersedia untuk peran Anda.");
  state.activeUnit = id;
  go(target, finding);
}

function openExternalUnit(id, finding) {
  if (!visibleExternalAudits().some(row => row.id === id)) return;
  state.activeExternal = id;
  go("external-detail", finding);
}

function programAndUnitsView() {
  const assigned = visibleAuditUnits();
  const programs = directoryPerson() ? state.programs.filter(program => assigned.some(row => row.programId === program.id)) : state.programs;
  const groups = programs.map(program => {
    const rows = assigned.filter(row => row.programId === program.id);
    if (!rows.length && role !== "planner") return "";
    const cards = rows.map(({ id, audit, findings }) =>
      '<article class="dash-item"><div><h3>' + escapeHTML(audit.draft.unit) + '</h3><p class="meta">' +
      escapeHTML(id + " · " + auditDateLabel(audit.draft) + " · " + audit.draft.scheme.join(", ")) + '</p>' +
      badge(auditPhaseLabel({ audit, findings }), audit.phase === "closed" && !openObservationCount({ audit, findings }) ? "success" : "") + '</div>' +
      actionLink("Buka Audit Unit", "ops-open-unit", id, "small") + '</article>').join("");
    const controls = role === "planner" ? '<div class="panel-body actions">' +
      actionLink("Atur program", "ops-edit-program", program.id, "small") +
      actionLink("Tambah Audit Unit", "ops-add-unit", program.id, "small") + '</div>' : "";
    return panel(escapeHTML(program.id + " · " + program.title), cards + controls, program.status === "Draft" ? "Draf" : program.status);
  }).join("");
  return header("Program & Rencana Audit", "Daftar Audit Unit internal dan agenda tahunan",
    role === "planner" ? button("Buat Program Audit", "ops-new-program", "primary") : "") +
    '<div class="stack">' + groups + panel("Agenda 52 Weeks", annualAgenda()) + '</div>';
}

function selectValues(key, label, list, selected, help = "") {
  const options = list.map(entry => {
    const [value, text] = Array.isArray(entry) ? entry : [entry, entry];
    return '<option value="' + escapeHTML(value) + '"' + (value === selected ? " selected" : "") + '>' + escapeHTML(text) + '</option>';
  }).join("");
  return field(key, label, '<select name="' + key + '" id="' + key + '">' + options + '</select>', help);
}

function optionalInput(key, label, value, type = "text") {
  return field(key, label, '<input id="' + key + '" name="' + key + '" type="' + type + '" maxlength="120" value="' + escapeHTML(value || "") + '">');
}

function scheduleFields(draft) {
  return '<label class="check-option"><input name="tentative" type="checkbox" value="yes"' + (draft.tentative ? " checked" : "") + '> Jadwal masih tentatif</label>' +
    '<div class="form-row" data-schedule-dates' + (draft.tentative ? ' hidden' : '') + '>' + optionalInput("date", "Tanggal mulai", draft.date, "date") +
    optionalInput("end", "Tanggal selesai", draft.end || draft.date, "date") + '</div>' +
    '<div data-schedule-week' + (draft.tentative ? '' : ' hidden') + '>' +
    selectValues("week", "Minggu pelaksanaan", Array.from({ length: 52 }, (_, i) => [String(i + 1), "W" + (i + 1)]), String(draft.week || 1)) + '</div>' +
    '<details class="optional-schedule"' + (draft.cycle || draft.details ? ' open' : '') + '><summary>Rincian jadwal opsional</summary>' +
    '<div class="form-row">' + selectValues("cycle", "Siklus", [["", "Tidak ditentukan"], ...auditCycleOptions()], draft.cycle || "") +
    selectValues("details", "Keterangan", [["", "Tidak ada"], ...auditDetails], draft.details || "") + '</div></details>';
}

function readSchedule(data, onError = dialogError) {
  const tentative = data.has("tentative");
  const date = tentative ? "" : data.get("date");
  const end = tentative ? "" : data.get("end") || date;
  const week = tentative ? Number(data.get("week")) : auditWeek(date);
  if (!tentative && !date || date && end < date) {
    onError("Isi tanggal mulai dan pastikan tanggal selesai tidak mendahului tanggal mulai.", "date");
    return null;
  }
  return { date, end, tentative, week, cycle: data.get("cycle") || "", details: data.get("details") || "" };
}

function editProgram(program) {
  const draft = program || { ...exampleProgram, title: "", objectives: "", scope: "", documents: "", facilities: "", distribution: "" };
  const details = Object.entries(planDetails).map(([key, label]) => field(key, label,
    `<textarea id="${key}" name="${key}" maxlength="300">${escapeHTML(draft[key] || "")}</textarea>`)).join("");
  return openDialog(program ? "Atur Program Audit" : "Buat Program Audit", "Program internal dapat memuat beberapa Audit Unit.",
    textField("title", "Nama program", draft.title) + textField("start", "Awal periode", draft.start, "date") +
    textField("end", "Akhir periode", draft.end, "date") + textarea("objectives", "Sasaran", draft.objectives) +
    textarea("scope", "Lingkup", draft.scope) + details, "Simpan program", data => {
    const record = Object.fromEntries([...data].map(([key, value]) => [key, value.trim()]));
    if (!record.title || !record.scope || !record.objectives || record.start > record.end) return dialogError("Lengkapi nama, periode, sasaran, dan lingkup.");
    if (program) Object.assign(program, record);
    else {
      record.id = "PRG-" + record.start.slice(0, 4) + "-" + String(state.programs.length + 1).padStart(2, "0");
      state.programs.push({ ...record, status: "Draf", letter: "", noticeLetter: "" });
    }
    commit("Program disimpan.");
  });
}

function addAuditUnit(program) {
  const audit = createAuditScenario();
  const draft = audit.draft;
  draft.title = program.title;
  draft.date = program.start;
  draft.end = program.start;
  draft.week = auditWeek(draft.date);
  const unit = unitMaster[1];
  Object.assign(draft, { unit: unit.name, city: unit.city, unitCodes: [unit.code], areas: ["Operasi", "Sistem Manajemen"] });
  const id = "AUD-" + program.start.slice(0, 4) + "-" + String(42 + state.auditUnits.length).padStart(3, "0");
  state.auditUnits.push({ id, programId: program.id, audit, findings: [], finalized: false });
  state.activeUnit = id;
  screen = "audit-plan";
  commit("Draf Audit Unit ditambahkan.");
}

function programMissing(row, program) {
  const { draft, saved } = row.audit;
  const missing = [];
  if (!saved) missing.push("Audit Plan");
  if (!draft.scheme.length) missing.push("standar");
  if (!draft.lead || !draft.team.split(",").some(name => name.trim() === draft.lead)) missing.push("Lead Auditor");
  if (draft.leadId && (!auditTeamCandidates("internal", row).some(([id]) => id === draft.leadId) ||
      auditTeamMemberIds(draft).some(id => id !== draft.leadId && !auditTeamCandidates("auditor", row).some(([key]) => key === id)))) missing.push("penugasan akun tim untuk cakupan Audit Unit");
  if (!draft.tentative && !draft.date) missing.push("tanggal atau penanda tentatif");
  if (draft.date && (draft.date < program.start || (draft.end || draft.date) > program.end)) missing.push("jadwal dalam periode program");
  if (!program.letter || !program.noticeLetter) missing.push("surat pemberitahuan dan surat tugas");
  return missing;
}

function setProgramAndSend() {
  const program = programFor();
  const rows = state.auditUnits.filter(row => row.programId === program.id && row.audit.phase === "planning");
  const needsLetters = !program.letter || !program.noticeLetter;
  const missing = rows.map(row => [row, programMissing(row, program).filter(issue => issue !== "surat pemberitahuan dan surat tugas")])
    .filter(([, gaps]) => gaps.length);
  if (!rows.length) return notify("Program sudah ditetapkan.");
  if (missing.length || needsLetters) {
    return openDialog("Program belum lengkap", escapeHTML(program.title),
      (needsLetters ? '<div class="validation-action"><p>Isi nomor surat pemberitahuan dan surat tugas dari AMS.</p>' +
        button("Isi nomor surat AMS", "plan-letters", "primary") + '</div>' : '') +
      missing.map(([row, gaps]) => '<div class="validation-action"><p><strong>' + escapeHTML(row.audit.draft.unit) +
        '</strong> · ' + escapeHTML(gaps.join(", ")) + '</p>' +
        actionLink("Perbaiki Audit Unit", "ops-fix-unit", row.id, "small") + '</div>').join(""), "", () => {});
  }
  return openDialog("Tetapkan dan Kirim", escapeHTML(program.title), "<p>Audit Unit yang dikirim: " + rows.length + "</p>", "Tetapkan dan Kirim", () => {
    for (const row of rows) {
      row.audit.checklist = buildAuditChecklist(row.audit.draft);
      row.audit.phase = "scheduled";
      row.audit.letter = program.letter;
      row.audit.noticeLetter = program.noticeLetter;
      auditNotice(["smt", "reviewerUnit", "internal", "auditor", "corporate"], "Program audit ditetapkan", row.id + " · " + row.audit.draft.unit);
    }
    program.status = "Ditetapkan";
    screen = "assignment";
    commit("Program dikirim. LKPK dan checklist dibuat untuk setiap Audit Unit.");
  });
}

function fmtDay(date) {
  return date ? date.replaceAll("-", "/") : "—";
}

function agendaRows() {
  const fromUnit = state.auditUnits.filter(row => !["planning", "cancelled"].includes(row.audit.phase)).flatMap(({ id, audit }) => {
    const d = audit.draft;
    return d.scheme.map(standard => [d.week || auditWeek(d.date), d.unit, standard, "Internal", "", d.cycle || "", d.date || "",
      d.end || d.date || "", d.tentative ? "Ya" : "Tidak", d.details || "", id, auditPhase[audit.phase][0]]);
  });
  const fromExternal = state.externalAudits.filter(row => row.status !== "draft").flatMap(row => row.standards.map(standard =>
    [row.week || auditWeek(row.date), row.unit, standard, "Eksternal", row.body, row.cycle || "", row.date || "", row.end || row.date || "",
      row.tentative ? "Ya" : "Tidak", row.details || "", row.id, states[row.status].text]));
  const merged = [...state.agendaImports, ...fromUnit, ...fromExternal];
  const keys = new Map();
  for (const row of merged) keys.set([row[0], row[1], row[2], row[3], row[4], row[5], row[6]].join("|"), row);
  return [...keys.values()].sort((a, b) => Number(a[0]) - Number(b[0]) || a[1].localeCompare(b[1]));
}
const agendaHeaders = ["Minggu", "Unit", "Standar", "Jenis Audit", "Lembaga", "Siklus", "Tanggal Mulai", "Tanggal Selesai", "Tentatif", "Keterangan", "Audit Unit ID", "Status"];

function agendaRowsForAccount() {
  if (!directoryPerson() && ["planner", "corporate"].includes(role)) return agendaRows();
  const ids = new Set([...visibleAuditUnits(), ...visibleExternalAudits()].map(audit => audit.id));
  return agendaRows().filter(row => ids.has(row[10]));
}

function filteredAgenda() {
  const { unit, type, scheme } = state.samples.agendaFilter || {};
  return agendaRowsForAccount().filter(row =>
    (!unit || row[1] === unit) && (!type || row[3] === type) && (!scheme || row[2] === scheme));
}

function annualAgendaView() {
  const rows = filteredAgenda();
  const hasFilter = Object.values(state.samples.agendaFilter || {}).some(Boolean);
  const occupied = new Set(rows.map(row => Number(row[0])));
  const weeks = '<details class="panel-body"><summary>Cakupan 52 minggu</summary><div class="week-grid">' +
    Array.from({ length: 52 }, (_, i) => badge("W" + (i + 1), occupied.has(i + 1) ? "success" : "")).join("") + '</div></details>';
  const body = rows.map(row => '<tr><td>W' + row[0] + '</td><td>' + escapeHTML(row[1]) + '</td><td>' +
    escapeHTML(row[2]) + '</td><td>' + badge(escapeHTML(row[3] + (row[4] ? " · " + row[4] : "")), row[3] === "Internal" ? "success" : "warning") +
    '</td><td>' + escapeHTML(row[5] || "—") + '</td><td>' +
    escapeHTML(row[8] === "Ya" ? "Tentatif" : fmtDay(row[6]) + (row[7] && row[7] !== row[6] ? " – " + fmtDay(row[7]) : "")) +
    '</td><td>' + escapeHTML(row[9] || "—") + '</td></tr>').join("");
  return '<div class="table-wrap"><table><thead><tr>' + ["Minggu", "Unit", "Standar", "Jenis / Lembaga", "Siklus", "Jadwal", "Keterangan"].map(label =>
    '<th scope="col">' + label + '</th>').join("") + '</tr></thead><tbody>' +
    (body || '<tr><td colspan="7">' + (hasFilter ? "Tidak ada jadwal yang cocok dengan filter." : "Belum ada jadwal audit dalam cakupan Anda.") + '</td></tr>') + '</tbody></table></div>' + weeks +
    '<div class="panel-body actions">' + button("Filter jadwal", "audit-agenda-filter", "small") +
    button("Ekspor Excel", "ops-agenda-xlsx", "small") + button("Ekspor PDF", "ops-agenda-pdf", "small") +
    (role === "planner" ? button("Unduh template Excel", "ops-agenda-template", "small") + button("Impor Excel", "ops-agenda-import", "small") : "") + '</div>';
}

const initialAgendaInput = [
  [10, "Unit Pembangkit B", "ISO 14001", "Internal", "", "", "2026-03-04", "2026-03-05", "Tidak", ""],
  [40, "Unit Bisnis Pemeliharaan", "ISO 9001", "Eksternal", "BSI", "SI", "", "", "Ya", "Stage I"]
];

function validAgendaDate(input) {
  if (/^\d{5}(?:\.0+)?$/.test(input)) return new Date(Date.UTC(1899, 11, 30) + Number(input) * 86400000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return "";
  const date = new Date(input + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === input ? input : "";
}

function parseAgendaInput(rows) {
  const required = agendaHeaders.slice(0, 10);
  const header = rows[0]?.map(val => String(val || "").trim().toLowerCase());
  const indices = required.map(label => header?.indexOf(label.toLowerCase()) ?? -1);
  if (indices.includes(-1)) throw Error("Gunakan kolom pada template Agenda 52 Weeks.");
  const result = [];
  for (const [i, input] of rows.slice(1).entries()) {
    if (input.every(cell => !String(cell || "").trim())) continue;
    const row = indices.map(index => String(input[index] || "").trim());
    const week = Number(row[0].replace(/^W/i, ""));
    row[3] = row[3].replace(/^Audit\s+/i, "");
    row[8] = /^(ya|yes|tentatif)$/i.test(row[8]) ? "Ya" : "Tidak";
    const start = validAgendaDate(row[6]);
    const end = row[7] ? validAgendaDate(row[7]) : start;
    if (!Number.isInteger(week) || week < 1 || week > 52 || !row[1] || !row[2] ||
        !["Internal", "Eksternal"].includes(row[3]) || row[3] === "Eksternal" && !row[4] ||
        row[8] === "Tidak" && (!start || !end || end < start)) throw Error("Periksa minggu, unit, standar, lembaga, dan tanggal pada baris " + (i + 2) + ".");
    result.push([week, ...row.slice(1, 6), row[8] === "Ya" ? "" : start, row[8] === "Ya" ? "" : end, row[8], row[9], "", "Impor awal"]);
  }
  if (!result.length) throw Error("Workbook belum memiliki baris agenda.");
  return result;
}

function importAgenda() {
  return openDialog("Impor Agenda 52 Weeks", "Gunakan lembar pertama dari template Excel.",
    field("workbook", "Berkas Excel", '<input id="workbook" name="workbook" type="file" accept=".xlsx" required>', "Maksimum 4 MB"),
    "Impor agenda", async data => {
      const file = data.get("workbook");
      if (!file?.name || !/\.xlsx$/i.test(file.name) || file.size > 4 * 1024 * 1024) return dialogError("Pilih file XLSX maksimal 4 MB.");
      try {
        const rows = parseAgendaInput(await readFirstSheet(file));
        state.agendaImports = rows;
        commit(rows.length + " baris agenda terimpor. Jadwal Audit Unit yang ditetapkan tetap tersedia.");
      } catch (error) {
        return dialogError(error.message || "Workbook tidak dapat dibaca.");
      }
    });
}

function auditSummary(externalOnly = false) {
  const internal = visibleAuditUnits().filter(row => row.audit.phase !== "planning").map(row => ({
    id: row.id, unit: row.audit.draft.unit, type: "Internal", body: "", date: auditDateLabel(row.audit.draft), week: row.audit.draft.week,
    programId: row.programId, start: row.audit.draft.date, end: row.audit.draft.end || row.audit.draft.date,
    status: auditPhaseLabel(row), lkpk: row.audit.lkpk.stage, items: row.findings, standards: row.audit.draft.scheme, follow: row.audit.followups
  }));
  const external = visibleExternalAudits().filter(row => row.status !== "draft").map(row => ({
    id: row.id, unit: row.unit, type: "Eksternal", body: row.body, date: auditDateLabel(row), week: row.week, start: row.date, end: row.end || row.date,
    status: states[row.status].text, lkpk: row.lkpk.stage, items: row.findings, standards: row.standards
  }));
  const { program, from, through } = state.samples.reportFilter || {};
  const records = externalOnly ? external : program ? internal : [...internal, ...external];
  return records.filter(row => (row.type !== "Internal" || !program || row.programId === program) &&
    (!from || row.end && row.end >= from) && (!through || row.start && row.start <= through));
}

function summaryRows(externalOnly = false) {
  return auditSummary(externalOnly).flatMap(row => row.standards.map(standard => {
    const relevant = row.items.filter(item => item.iso.split(" · ")[0] === standard);
    const counts = ["NC Major", "NC Minor", "Observasi"].map(category => relevant.filter(item => item.category === category).length);
    const nc = relevant.filter(item => ["NC Major", "NC Minor"].includes(item.category));
    return [row.id, row.unit, row.type, row.body, row.week ? "W" + row.week : "", row.date, row.status,
      row.lkpk === "final" ? "Terbit" : "Dalam proses", standard, ...counts,
      row.follow ? nc.filter(item => row.follow[item.id]?.status === "verified").length + "/" + nc.length : "—"];
  }));
}
const summaryHeaders = ["Audit Unit", "Unit", "Jenis", "Lembaga", "Minggu", "Jadwal", "Status", "LKPK", "Standar", "NC Major", "NC Minor", "Observasi", "NC Closed"];

function summaryPanel(externalOnly = false) {
  const scope = externalOnly ? "external" : "all";
  const records = auditSummary(externalOnly);
  const rows = summaryRows(externalOnly);
  const units = new Map(visibleAuditUnits().map(row => [row.id, row]));
  const auditLinks = new Map(records.map(row => {
    const internal = row.type === "Internal" ? units.get(row.id) : null;
    const action = internal ? unitDetailTarget(internal) && "ops-open-unit" : "ops-open-external";
    const html = action ? actionLink(escapeHTML(row.id), action, row.id, "small quiet record-link") : escapeHTML(row.id);
    return [row.id, html];
  }));
  const { program, from, through } = state.samples.reportFilter || {};
  const labels = [!externalOnly && program ? state.programs.find(row => row.id === program)?.title || program : "",
    from ? "Mulai " + displayDate(from) : "", through ? "Sampai " + displayDate(through) : ""].filter(Boolean);
  const filters = '<div class="report-toolbar"><div class="actions">' +
    actionLink("Filter laporan", "ops-report-filter", scope, "small") +
    (labels.length ? actionLink("Hapus filter", "ops-clear-report-filter", scope, "quiet small") : '') + '</div><div class="actions">' +
    (rows.length ? actionLink("Unduh laporan", "ops-summary-options", scope, "small") : '') + '</div>' +
    (labels.length ? '<p class="report-filters">Filter aktif: ' + labels.map(escapeHTML).join(" · ") + '</p>' : '') + '</div>';
  const table = '<div class="table-wrap report-table" role="region" aria-label="Tabel rekap audit per standar" tabindex="0"><table><thead><tr>' +
    summaryHeaders.map(item => '<th scope="col">' + item + '</th>').join("") + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map((item, index) => '<td>' + (index === 0 ? auditLinks.get(item) : escapeHTML(item || "—")) +
      '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
  const cards = '<div class="mobile-report">' + records.map(row => {
    const counts = ["NC Major", "NC Minor", "Observasi"].map(category =>
      [category, String(row.items.filter(item => item.category === category).length)]);
    const rowStandards = rows.filter(entry => entry[0] === row.id && entry[2] === row.type);
    return '<article class="mobile-report-card"><div class="task-caption">' + badge(escapeHTML(row.status), ["Selesai", "LKPK terbit"].includes(row.status) ? "success" : "neutral") +
      '<span class="meta">' + escapeHTML(row.type) + '</span></div><h3>' + escapeHTML(row.unit) + '</h3><div class="task-caption">' +
      auditLinks.get(row.id) + '<span class="meta">' + escapeHTML([row.body, row.date].filter(Boolean).join(" · ")) +
      '</span></div>' + facts(counts, "inline report-counts") +
      '<details><summary>Rincian per standar</summary>' + rowStandards.map(entry => '<div class="report-standard"><strong>' + escapeHTML(entry[8]) +
        '</strong><p class="meta">' + escapeHTML("LKPK " + entry[7] + " · NC Major " + entry[9] + " · NC Minor " + entry[10] +
          " · Observasi " + entry[11] + " · NC selesai " + entry[12]) + '</p></div>').join("") + '</details></article>';
  }).join("") + '</div>';
  const empty = '<div class="report-empty"><strong>' + (labels.length ? "Tidak ada audit yang cocok dengan filter." : "Belum ada audit yang ditetapkan.") +
    '</strong><p>' + (labels.length ? "Ubah atau hapus filter untuk melihat cakupan yang lebih luas." : "Audit akan muncul setelah jadwal ditetapkan.") + '</p></div>';
  return panel(externalOnly ? "Rekap audit eksternal" : "Rekap audit per unit dan standar", filters + (rows.length ? table + cards : empty));
}

const findingsHeaders = ["Audit Unit", "Unit", "No. Temuan", "Kategori", "Standar/Klausul", "Uraian", "PIC", "Tenggat"];

function reportFindings(externalOnly = false) {
  return auditSummary(externalOnly).flatMap(row => row.items.filter(item => item.category !== "Dibatalkan").map(item =>
    [row.id, row.unit, row.id + "-" + item.id, item.category, item.iso, item.title, item.pic, item.due]));
}

function reportView() {
  const audits = new Map([...visibleAuditUnits(), ...visibleExternalAudits()].map(row => [row.id, row]));
  const rows = reportFindings().filter(row => row[3] === "NC Major").map(row => {
    const finding = row[2].slice(row[0].length + 1);
    const number = auditFindingTarget(audits.get(row[0])) ?
      actionLink(escapeHTML(row[2]), "ops-open-finding", row[0] + ":" + finding, "small quiet record-link") : escapeHTML(row[2]);
    return '<article class="dash-item"><div><h3>' + escapeHTML(row[5]) + '</h3><div class="task-caption">' + number +
      '<p class="meta">' + escapeHTML([row[1], row[4], row[6], row[7]].join(" · ")) + '</p></div></div></article>';
  }).join("");
  return header("Laporan konsolidasi", "Rekap program audit internal dan jadwal audit eksternal") +
    '<div class="stack">' + summaryPanel() + panel("Daftar NC Major", rows || '<div class="report-empty">Belum ada NC Major pada cakupan ini.</div>') + '</div>';
}

function auditLogBefore() {
  return {
    programs: state.programs,
    units: state.auditUnits,
    external: state.externalAudits,
    agenda: state.agendaImports,
    settings: { directory: state.directory, email: state.samples.emailEnabled, access: state.samples.externalAccess, bank: state.samples.questionAdditions,
      discussionDays: state.samples.discussionDays, units: state.samples.units, clauses: state.samples.clauses,
      auditorProfiles: state.samples.auditorProfiles, agendaPatterns: state.samples.agendaPatterns, documentTemplates: state.samples.documentTemplates,
      organizations: state.samples.organizations, auditCycles: state.samples.auditCycles,
      standards: state.samples.extraStandards, areas: state.samples.extraAreas, equivalence: state.samples.equivalence,
      certificates: state.samples.certificates, reminders: state.samples.certDays }
  };
}

function recordAuditChanges(message) {
  const current = auditLogBefore();
  const next = structuredClone(current);
  if (!storedAuditSnapshot || !role) { storedAuditSnapshot = next; return; }
  const logs = [];
  const at = new Date().toISOString();
  const add = (path, before, after) => logs.push({ path, actor: actingName(), role: currentPreviewRoleName(), at, message: message || "Data diperbarui", before, after });
  const compare = (before, after, path) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    if (before && after && typeof before === "object" && typeof after === "object" && !Array.isArray(before) && !Array.isArray(after)) {
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) compare(before[key], after[key], path + "." + key);
      return;
    }
    add(path, before, after);
  };
  const compareRows = (before, after, group) => {
    const ids = new Set([...before, ...after].map(row => row.id));
    for (const id of ids) compare(before.find(row => row.id === id), after.find(row => row.id === id), group + " " + id);
  };
  for (const key of ["programs", "units", "external"]) compareRows(storedAuditSnapshot[key], current[key], key);
  for (const key of ["agenda", "settings"]) compare(storedAuditSnapshot[key], current[key], key);
  if (logs.length) state.auditLog.unshift(...logs);
  storedAuditSnapshot = next;
}

function auditLogPage() {
  const rows = state.auditLog.map(entry => '<article class="panel-body"><details><summary>' +
    escapeHTML(entry.message + " · " + entry.actor + " · " + localeAuditTime(entry.at)) + '</summary><p class="meta">' +
    escapeHTML(entry.role + " · " + entry.path) + '</p>' + facts([
      ["Sebelum", escapeHTML(JSON.stringify(entry.before) || "—")], ["Sesudah", escapeHTML(JSON.stringify(entry.after) || "—")]
    ]) + '</details></article>').join("");
  return header("Audit Log", "Riwayat perubahan, persetujuan, dan unduhan", badge(simulation)) + panel("Aktivitas", rows || '<div class="panel-body">Belum ada aktivitas.</div>');
}

function recordPreviewDownload(filename) {
  if (!role) return;
  state.auditLog.unshift({ path: filename, actor: actingName(), role: currentPreviewRoleName(), at: new Date().toISOString(),
    message: "Unduhan berkas audit", after: filename });
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
}
function lkpkHeader(external, lkpk) {
  const row = external ? state.external : state.audit.draft;
  return { unit: row.unit, auditDate: lkpk.header?.auditDate || auditDateLabel(row),
    scope: lkpk.header?.scope || (external ? "Audit sertifikasi " + row.body : row.focus),
    lead: external ? accounts[externalLead(row)].name : row.lead || "—",
    team: external ? externalTeam(row).map(actor => accounts[actor].name).join(", ") : row.team,
    location: row.city || "Lokasi unit belum ditetapkan", standards: external ? row.standards : row.scheme };
}

function lkpkPrintData(external, lkpk) {
  const header = lkpkHeader(external, lkpk);
  const standards = external ? state.external.standards : state.audit.draft.scheme;
  const groups = groupedLkpkFindings(caseFindings(external).filter(item => item.category !== "Dibatalkan"), standards).map(([standard, items]) => ({
    standard, groups: [
      { title: "Tabel A - Ketidaksesuaian", rows: items.filter(item => item.category !== "Observasi") },
      { title: "Tabel B - Observasi", rows: items.filter(item => item.category === "Observasi") }
    ].map(group => ({ ...group, rows: group.rows.map(item => ({ ...structuredClone(item),
      reviewer: findingAuditorName(item, external) })) }))
  }));
  return { ...header, groups, reference: auditIdentifier(external), version: lkpk.version, template: { ...masterDocumentTemplate("lkpk") },
    approvals: ["smt", ...lkpkRoute(external)].map(actor => {
      const record = lkpk.approvals[actor];
      return [actor === "smt" ? "Setuju dan berkomitmen" : lkpkActionLabel(actor), record.name, record.role || roles[actor],
        localeAuditTime(record.at), lkpkApprovedVersion(lkpk, actor) ?? "tidak tercatat"];
    }) };
}

function makeLkpkPdf(sheet) {
  const pdfText = value => String(value ?? "—").normalize("NFKD").replace(/[^\x20-\x7e]/g, " ").replace(/[\\()]/g, "\\$&");
  const pages = [];
  let y, lines;
  const textAt = (value, x, y, font = "F1", size = 10) => lines.push("BT /" + font + " " + size + " Tf " + x + " " + y + " Td (" + pdfText(value) + ") Tj ET");
  function newPage() {
    lines = [];
    pages.push(lines);
    lines.push("0.12 0.25 0.32 rg 40 773 515 35 re f 1 1 1 rg");
    textAt((sheet.template?.title || masterDocumentTitles.lkpk).slice(0, 68), 51, 786, "F2", 13);
    lines.push("0.11 0.17 0.20 rg");
    textAt(sheet.reference + "  |  Rev. 03  |  Versi " + sheet.version + "  |  SIMULASI", 40, 755, "F1", 9);
    y = 738;
  }
  function heading(name) {
    if (y < 78) newPage();
    lines.push("0.9 0.95 0.97 rg 40 " + (y - 3) + " 515 17 re f 0.11 0.17 0.20 rg");
    textAt(name, 47, y + 2, "F2", 10);
    y -= 21;
  }
  function row(label, value) {
    const parts = String(value || "-").match(/.{1,72}(?:\s|$)|.{1,72}/g) || ["-"];
    const height = Math.max(24, parts.length * 12 + 10);
    if (y - height < 45) newPage();
    const bottom = y - height;
    lines.push("0.74 0.80 0.83 RG 0.45 w 40 " + bottom + " 515 " + height + " re S", "180 " + y + " m 180 " + bottom + " l S");
    textAt(label, 47, y - 14, "F2", 9);
    parts.forEach((line, i) => textAt(line.trim(), 187, y - 14 - i * 12, "F1", 9));
    y = bottom;
  }
  newPage();
  heading("IDENTITAS AUDIT UNIT");
  if (sheet.template?.description) row("Keterangan", sheet.template.description);
  for (const [label, value] of [["Unit", sheet.unit], ["Tanggal audit", sheet.auditDate], ["Lingkup", sheet.scope],
    ["Kriteria standar", sheet.standards.join(", ")], ["Lead Auditor", sheet.lead], ["Tim auditor", sheet.team]]) row(label, value);
  y -= 13;
  for (const entry of sheet.groups) {
    heading(entry.standard);
    for (const group of entry.groups.filter(group => group.rows.length)) {
      heading(group.title);
      for (const f of group.rows) {
        row("No. temuan", sheet.reference + "-" + f.id + " | " + f.category);
        row("Klausul / auditor", f.iso + " | " + f.reviewer);
        row("Uraian temuan", f.title);
        row("PIC / batas waktu", f.pic + " | " + (f.due || "-"));
        if (f.evidence) row("Bukti temuan", f.evidence);
        const d = f.lkpk || {};
        if (f.category === "Observasi") row("(8) Rencana perbaikan", d.action);
        else {
          row("(9) Penyebab", d.cause);
          row("(10) Koreksi & bukti", d.correction + (d.correctionEvidence ? " | " + d.correctionEvidence : ""));
          row("(11) Tindakan & bukti", d.action + (d.evidence ? " | " + d.evidence : ""));
          row("(12) Catatan auditor", d.auditorNote);
        }
        y -= 10;
      }
    }
    const findings = entry.groups.flatMap(group => group.rows);
    row("Rekap per standar", ["NC Major", "NC Minor", "Observasi"].map(label => label + " " + findings.filter(item => item.category === label).length).join(" | "));
    y -= 12;
  }
  heading("BLOK PENGESAHAN");
  row("Lokasi", sheet.location);
  for (const [label, name, role, at, version] of sheet.approvals) {
    row(label, "Disetujui | " + name + " | " + role + " | " + at + (version ? " | Versi " + version : ""));
  }
  if (sheet.followUp) {
    y -= 13;
    heading("STATUS TINDAK LANJUT TERKINI");
    for (const [number, status] of sheet.followUp) row(number, status);
  }
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count " + pages.length + " /Kids [" +
    pages.map((_, i) => (5 + i * 2) + " 0 R").join(" ") + "] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"];
  for (const [i, commands] of pages.entries()) {
    lines = commands;
    textAt((i + 1) + "/" + pages.length, 528, 25, "F1", 8);
    const stream = commands.join("\n");
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " +
      (6 + i * 2) + " 0 R >>", "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
  }
  let output = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f "];
  for (const [i, object] of objects.entries()) {
    offsets.push(String(output.length).padStart(10, "0") + " 00000 n ");
    output += (i + 1) + " 0 obj\n" + object + "\nendobj\n";
  }
  const xref = output.length;
  return new Blob([output + "xref\n0 " + offsets.length + "\n" + offsets.join("\n") + "\ntrailer\n<< /Size " + offsets.length +
    " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n"], { type: "application/pdf" });
}

function extraStandards() {
  return [...schemes, ...(state.samples.extraStandards || [])];
}

function auditAreas() {
  return [...areaMaster, ...(state.samples.extraAreas || [])];
}

function masterCheckboxes(name, label, values, current) {
  return '<fieldset class="field"><legend>' + label + '</legend><div class="check-list">' + values.map(entry => {
    const [value, text] = Array.isArray(entry) ? entry : [entry, entry];
    return '<label class="check-option"><input type="checkbox" name="' + name + '" value="' + escapeHTML(value) + '"' +
      (current.includes(value) ? " checked" : "") + '> ' + escapeHTML(text) + '</label>';
  }).join("") + '</div></fieldset>';
}

function auditTeamWarning(draft, row) {
  const warnings = [];
  const assigned = auditTeamMemberIds(draft);
  for (const actor of assigned) {
    const name = auditPersonName(actor);
    const profile = auditorProfile(actor);
    const certs = state.samples.certificates.filter(cert => cert.actor === actor);
    for (const standard of draft.scheme) {
      const matching = certs.filter(cert => cert.standard === standard);
      if (!profile.standards.includes(standard)) warnings.push(name + " · kompetensi " + standard + " belum tercatat.");
      else if (!matching.length) warnings.push(name + " · sertifikat " + standard + " belum tercatat.");
      else if (matching.every(cert => cert.expiry < (draft.date || auditToday()))) warnings.push(name + " · sertifikat " + standard + " kedaluwarsa.");
    }
    const assignment = draft.areaAssignments || {};
    if (draft.unitCodes?.includes(profile.unit) && assignment[profile.area] === actor) warnings.push(name + " · ditugaskan pada bidang asal " + profile.area + ".");
    if (draft.date) {
      const clash = state.auditUnits.find(other => other.id !== row.id && !["cancelled", "postponed"].includes(other.audit.phase) &&
        other.audit.draft.date && other.audit.draft.date <= (draft.end || draft.date) && (other.audit.draft.end || other.audit.draft.date) >= draft.date &&
        auditTeamMemberIds(other.audit.draft).includes(actor));
      if (clash) warnings.push(name + " · jadwal beririsan dengan " + clash.id + ".");
    }
  }
  return warnings;
}

function assignAreas() {
  const draft = state.audit.draft;
  const options = auditTeamMemberIds(draft).map(actor => [actor, auditPersonName(actor)]).filter(([, name]) => name);
  const areas = draft.areas || [];
  return openDialog("Penugasan per Area/Fungsi", currentAuditMeta(), areas.map((area, i) =>
    selectValues("area-" + i, escapeHTML(area), [["", "Belum ditugaskan"], ...options], draft.areaAssignments?.[area] || "")).join(""), "Simpan penugasan", data => {
    draft.areaAssignments = Object.fromEntries(areas.flatMap((area, i) => {
      const selected = data.get("area-" + i);
      return selected ? [[area, selected]] : [];
    }));
    commit("Penugasan Area/Fungsi tersimpan.");
  });
}

function editStandardsAfterScheduling() {
  const a = state.audit;
  const fields = masterCheckboxes("standard", "Standar audit", extraStandards(), a.draft.scheme) +
    textarea("reason", "Alasan perubahan") + (a.phase === "fieldwork" ?
    '<label class="check-option"><input type="checkbox" name="ack" required> Konfirmasi perubahan standar saat audit berlangsung.</label>' : "");
  return openDialog("Ubah standar Audit Unit", currentAuditMeta(), fields, "Simpan perubahan", data => {
    const selected = data.getAll("standard");
    const reason = data.get("reason").trim();
    if (!selected.length || !reason) return dialogError("Pilih standar dan isi alasan.");
    if (a.phase === "fieldwork" && !data.has("ack")) return dialogError("Konfirmasi perubahan terlebih dahulu.");
    if (state.findings.some(item => item.category !== "Dibatalkan" && !selected.includes(item.iso.split(" · ")[0]))) {
      return dialogError("Selesaikan temuan aktif pada standar yang akan dilepas sebelum menyimpan.");
    }
    const history = a.standardHistory ??= [];
    history.push({ before: [...a.draft.scheme], after: selected, reason, by: accounts[role].name, at: new Date().toISOString() });
    a.draft.scheme = selected;
    const old = a.checklist?.items || [];
    a.checklist = buildAuditChecklist(a.draft);
    for (const item of a.checklist.items) {
      const previous = old.find(row => JSON.stringify(row.ids) === JSON.stringify(item.ids) && row.question === item.question);
      if (previous) Object.assign(item, { result: previous.result, note: previous.note, findingId: previous.findingId });
    }
    auditNotice(["smt", "reviewerUnit", "internal", "auditor", "corporate"], "Standar Audit Unit diperbarui", auditIdentifier());
    commit("Standar diperbarui dan checklist disesuaikan.");
  });
}

function changeAuditSchedule(action) {
  const audit = state.audit;
  const draft = audit.draft;
  const postponeOrCancel = ["ops-postpone", "ops-cancel"].includes(action);
  const labels = { "ops-postpone": ["Tunda audit", "postponed"], "ops-cancel": ["Batalkan audit", "cancelled"], "ops-reschedule": ["Jadwalkan ulang", "scheduled"] };
  const [title, phase] = labels[action];
  return openDialog(title, currentAuditMeta(), (postponeOrCancel ? "" : scheduleFields(draft)) + textarea("reason", "Alasan"), "Simpan perubahan", data => {
    const reason = data.get("reason").trim();
    if (!reason) return dialogError("Isi alasan perubahan jadwal.");
    const schedule = postponeOrCancel ? {} : readSchedule(data);
    if (!schedule) return;
    const program = programFor();
    if (schedule.date && (schedule.date < program.start || schedule.end > program.end)) return dialogError("Jadwal berada di luar periode program.");
    const history = audit.scheduleHistory ??= [];
    const before = auditDateLabel(draft);
    Object.assign(draft, schedule);
    history.push({ version: history.length + 2, beforeLabel: before, afterLabel: auditDateLabel(draft), phase,
      reason, by: accounts[role].name, at: new Date().toISOString() });
    audit.phase = phase;
    audit.preparation.notice = false;
    auditNotice(["smt", "reviewerUnit", "internal", "auditor", "corporate"], title, auditIdentifier() + " · " + draft.unit);
    commit("Perubahan jadwal tersimpan.");
  });
}

function addExternalAudit() {
  const orgs = certificationBodyOptions().map(name => [name, name]);
  const day = auditToday();
  return openDialog("Buat Audit Unit eksternal", "Audit eksternal dapat berdiri sendiri atau dikelompokkan per lembaga.",
    selectValues("unit", "Unit", auditUnitCatalog().map(unit => [unit.code, unit.name]), "PLT-A") + selectValues("body", "Lembaga sertifikasi", orgs, certBodies[0]) +
    masterCheckboxes("standard", "Standar audit", extraStandards(), ["ISO 9001"]) + scheduleFields({ date: day, end: day }) +
    '<label class="check-option"><input name="group" type="checkbox" value="yes"> Kelompokkan per lembaga</label>', "Simpan draf", data => {
    const schedule = readSchedule(data);
    const standards = data.getAll("standard");
    if (!schedule || !standards.length) return schedule ? dialogError("Pilih minimal satu standar.") : false;
    const unit = auditUnitCatalog().find(row => row.code === data.get("unit"));
    const id = "EXT-2026-" + String(12 + state.externalAudits.length).padStart(3, "0");
    const body = data.get("body");
    state.externalAudits.push({ ...createExternalScenario(), ...schedule, id, unit: unit.name, unitCodes: [unit.code], city: unit.city, standards, body,
      group: data.has("group"), access: true, configured: true });
    state.activeExternal = id;
    screen = "external-detail";
    commit("Draf Audit Unit eksternal dibuat.");
  });
}

function certificateNotices() {
  const days = state.samples.certDays ?? 30;
  const today = state.samples.deadlineAsOf || auditToday();
  for (const cert of state.samples.certificates) {
    const left = (Date.parse(cert.expiry) - Date.parse(today)) / 86400000;
    const key = cert.number + "|" + cert.expiry;
    if (left >= 0 && left <= days && !state.samples.notices.some(item => item.certKey === key)) {
      auditNotice([cert.actor, "planner"], "Sertifikat auditor mendekati kedaluwarsa", cert.standard + " · " + cert.number + " · " + cert.expiry);
      state.samples.notices[0].certKey = key;
    }
  }
}

function addCertificate() {
  const form = selectValues("actor", "Auditor", [...new Map([...auditTeamCandidates("internal"), ...auditTeamCandidates("auditor")])], "auditor") +
    selectValues("standard", "Standar", extraStandards(), "ISO 9001") +
    textField("number", "Nomor sertifikat") + textField("issuer", "Lembaga penerbit") +
    textField("issue", "Tanggal terbit", auditToday(), "date") + textField("expiry", "Tanggal kedaluwarsa", "", "date") +
    field("file", "Berkas sertifikat", '<input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx">', "Opsional · maksimum 8 MB");
  return openDialog("Tambah sertifikat auditor", simulation, form, "Simpan sertifikat", async data => {
    const record = Object.fromEntries([...data].filter(([key]) => key !== "file"));
    if (record.expiry < record.issue) return dialogError("Tanggal kedaluwarsa harus sesudah tanggal terbit.");
    if (state.samples.certificates.some(cert => cert.actor === record.actor && cert.number === record.number)) return dialogError("Nomor sertifikat sudah tercatat.");
    const file = await storeAuditEvidence(data.get("file"));
    if (file === false) return;
    state.samples.certificates.push({ ...record, file });
    certificateNotices();
    commit("Sertifikat disimpan.");
  });
}

function adminControls() {
  const certs = state.samples.certificates.map((cert, i) => '<article class="dash-item"><div><h3>' + escapeHTML(auditPersonName(cert.actor) + " · " + cert.standard) +
    '</h3><p class="meta">' + escapeHTML(cert.number + " · " + cert.issuer + " · " + cert.expiry) + '</p></div>' +
    (cert.file ? actionLink("Unduh", "ops-cert-download", i, "small") : "") + '</article>').join("");
  return panel("Sertifikasi auditor", certs + '<div class="panel-body actions">' +
    button("Tambah sertifikat", "ops-add-cert", "small") + button("Atur pengingat sertifikat", "ops-cert-days", "small") + '</div>') +
    panel("Notifikasi email", '<div class="panel-body">' + facts([["Konfigurasi", state.samples.emailEnabled ? "Aktif (simulasi)" : "Nonaktif"], ["Isi", "Tautan ke LKPK"]], "inline") +
      button(state.samples.emailEnabled ? "Nonaktifkan email" : "Aktifkan email contoh", "ops-email", "small") + '</div>') +
    panel("Waktu respons sanggahan", '<div class="panel-body">' + facts([["Batas respons", (state.samples.discussionDays ?? 3) + " hari kerja"]], "inline") +
      button("Atur batas respons", "ops-discussion-days", "small") + '</div>');
}

function opsAction(action, id) {
  if (action === "ops-open-unit") return openAuditUnit(id);
  if (action === "ops-task") return openAuditUnit(...id.split(":"));
  if (action === "ops-open-external") return openExternalUnit(id);
  if (action === "ops-open-finding") {
    const [auditId, findingId] = id.split(":");
    const row = [...visibleAuditUnits(), ...visibleExternalAudits()].find(entry => entry.id === auditId);
    if (!row?.findings.some(item => item.id === findingId && item.category !== "Dibatalkan")) return;
    const target = auditFindingTarget(row);
    if (!target) return notify("Detail temuan belum tersedia untuk peran Anda.");
    if (row.audit) return openAuditUnit(auditId, target, findingId);
    return openExternalUnit(auditId, findingId);
  }
  if (action === "ops-fix-unit" && role === "planner" && !directoryPerson() &&
      visibleAuditUnits().some(row => row.id === id && row.audit.phase === "planning" && row.programId === programFor().id)) {
    if (dialog.open) dialog.close();
    return openAuditUnit(id, "plan-editor");
  }
  if (action === "ops-cert-download" && role === "admin") return downloadAuditEvidence(state.samples.certificates[Number(id)]?.file);
  if (action === "ops-clear-report-filter" && canOpen("audit-report")) {
    state.samples.reportFilter = id === "external" ? { program: state.samples.reportFilter?.program || "" } : {};
    return commit("Filter laporan dihapus.");
  }
  if (action === "ops-summary-options" && canOpen("audit-report")) {
    const external = id === "external";
    const choices = (label, prefix) => '<div class="validation-action"><strong>' + label + '</strong><div class="actions">' +
      actionLink("Excel", prefix + "-xlsx", id, "small") + actionLink("PDF", prefix + "-pdf", id, "small") + '</div></div>';
    return openDialog("Unduh laporan", "Pilih jenis laporan dan format berkas.",
      choices("Rekap audit", "ops-summary") + (!external && reportFindings().length ? choices("Daftar temuan", "ops-findings") : ''), "", () => {});
  }
  if (action === "ops-report-filter" && canOpen("audit-report")) {
    const { program, from, through } = state.samples.reportFilter || {};
    const programsForAccount = directoryPerson() ? [programFor()] : state.programs;
    const programs = [["", "Semua program"], ...programsForAccount.map(row => [row.id, row.title])];
    return openDialog("Filter laporan", "Gunakan program untuk audit internal atau periode pelaksanaan untuk audit eksternal.",
      (id === "external" ? "" : selectValues("program", "Program internal", programs, program || "")) +
      optionalInput("from", "Periode mulai", from, "date") + optionalInput("through", "Periode sampai", through, "date"), "Terapkan filter", data => {
        const start = data.get("from");
        const end = data.get("through");
        if (start && end && start > end) return dialogError("Periode mulai harus sebelum akhir periode.");
        state.samples.reportFilter = { program: id === "external" ? program || "" : data.get("program") || "", from: start, through: end };
        commit();
      });
  }
  if (["ops-findings-xlsx", "ops-findings-pdf"].includes(action) && canOpen("audit-report")) {
    const name = "Daftar-Temuan-IMS";
    const rows = [findingsHeaders, ...reportFindings()];
    if (action.endsWith("xlsx")) return downloadXlsx(name, rows);
    return downloadSamplePDF(name + ".pdf", "Daftar Temuan IMS", rows.map(row => row.join(" | ")));
  }
  if (["ops-summary-xlsx", "ops-summary-pdf"].includes(action) && ["planner", "corporate", "smt", "reviewerUnit", "auditor", "internal"].includes(role)) {
    const external = id === "external";
    const dashboard = id === "dashboard";
    const name = external ? "Rekap-Audit-Eksternal" : dashboard ? "Ringkasan-Dasbor-Audit" : "Laporan-Konsolidasi-Audit";
    const major = reportFindings(external).filter(row => row[3] === "NC Major");
    const rows = [summaryHeaders, ...summaryRows(external), [], ["Daftar NC Major"], findingsHeaders, ...major];
    if (action.endsWith("xlsx")) return downloadXlsx(name, rows);
    return downloadSamplePDF(name + ".pdf", name.replaceAll("-", " "), rows.map(row => row.join(" | ")));
  }
  if (action.startsWith("ops-agenda-") && ["planner", "corporate", "smt", "reviewerUnit", "auditor", "internal"].includes(role)) {
    if (action === "ops-agenda-xlsx") return downloadXlsx("Agenda-52-Weeks", [agendaHeaders, ...filteredAgenda()]);
    if (action === "ops-agenda-pdf") return downloadSamplePDF("Agenda-52-Weeks.pdf", "Agenda 52 Weeks", filteredAgenda().map(row => row.slice(0, 10).join(" | ")));
    if (role === "planner" && action === "ops-agenda-template") return downloadXlsx("Template-Agenda-52-Weeks", [agendaHeaders, ...initialAgendaInput]);
    if (role === "planner" && action === "ops-agenda-import") return importAgenda();
  }
  if (role === "planner") {
    const program = state.programs.find(row => row.id === id);
    if (action === "ops-new-program") return editProgram();
    if (action === "ops-edit-program" && program) return editProgram(program);
    if (action === "ops-add-unit" && program) return addAuditUnit(program);
    if (action === "ops-add-external") return addExternalAudit();
    if (action === "ops-equivalence") {
      const values = extraStandards().flatMap(scheme => [...new Set(bankQuestions(scheme).map(q => q[0]))].map(clause =>
        [scheme + "|" + clause, scheme + " · " + clause]));
      return openDialog("Petakan klausul setara", "Pilih sedikitnya dua klausul dari standar berbeda.",
        masterCheckboxes("reference", "Klausul yang dikelompokkan", values, []) +
        selectValues("area", "Area/Fungsi", auditAreas(), "Operasi") + textarea("prompt", "Pertanyaan pemeriksaan gabungan"), "Simpan pemetaan", data => {
          const sources = data.getAll("reference").map(value => value.split("|"));
          const prompt = data.get("prompt").trim();
          if (!prompt || sources.length < 2 || new Set(sources.map(([standard]) => standard)).size !== sources.length) {
            return dialogError("Pilih dua atau lebih klausul dari standar berbeda dan isi pertanyaan pemeriksaan.");
          }
          const exists = [sampleEquivalence, ...(state.samples.equivalence || [])].some(group =>
            group.sources.some(([scheme, clause]) => sources.some(([s, c]) => s === scheme && c === clause)));
          if (exists) return dialogError("Salah satu klausul sudah dipetakan dalam kelompok lain.");
          (state.samples.equivalence ??= []).push({ sources, prompt, area: data.get("area") });
          commit("Pemetaan akan digunakan pada checklist berikutnya.");
        });
    }
    if (["ops-postpone", "ops-cancel", "ops-reschedule"].includes(action) && ["scheduled", "postponed", "cancelled"].includes(state.audit.phase)) return changeAuditSchedule(action);
    if (action === "ops-standards" && ["scheduled", "fieldwork"].includes(state.audit.phase)) return editStandardsAfterScheduling();
  }
  if (action === "ops-assign-areas" && role === "internal" && ["scheduled", "fieldwork"].includes(state.audit.phase)) return assignAreas();
  if (role !== "admin") return;
  if (action === "ops-add-cert") return addCertificate();
  if (action === "ops-cert-days") {
    return openDialog("Pengingat sertifikat", "Notifikasi masuk ke akun auditor dan SMT HO.",
      field("days", "Hari sebelum kedaluwarsa", '<input id="days" name="days" type="number" min="1" max="365" required value="' + (state.samples.certDays ?? 30) + '">'),
      "Simpan", data => {
        state.samples.certDays = Number(data.get("days"));
        certificateNotices();
        commit("Pengaturan pengingat tersimpan.");
      });
  }
  if (action === "ops-email") {
    state.samples.emailEnabled = !state.samples.emailEnabled;
    return commit("Pengaturan notifikasi email diperbarui.");
  }
  if (action === "ops-discussion-days") {
    return openDialog("Atur batas respons sanggahan", "Batas ini menampilkan indikator pada diskusi temuan.",
      field("days", "Hari kerja", '<input id="days" name="days" type="number" min="1" max="365" required value="' + (state.samples.discussionDays ?? 3) + '">'),
      "Simpan", data => {
        const days = Number(data.get("days"));
        if (!Number.isInteger(days) || days < 1 || days > 365) return dialogError("Masukkan bilangan bulat antara 1 dan 365.");
        state.samples.discussionDays = days;
        commit("Batas respons disimpan.");
      });
  }
  if (["ops-add-standard", "ops-add-area"].includes(action)) {
    const area = action === "ops-add-area";
    const label = area ? "Area/Fungsi" : "Standar";
    return openDialog("Tambah " + label, simulation, textField("name", "Nama " + label), "Simpan", data => {
      const name = data.get("name").trim();
      if (!name || (area ? auditAreas() : extraStandards()).some(item => item.toLowerCase() === name.toLowerCase())) return dialogError("Isi nama unik.");
      const key = area ? "extraAreas" : "extraStandards";
      (state.samples[key] ??= []).push(name);
      commit(label + " ditambahkan.");
    });
  }
}


