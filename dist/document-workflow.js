"use strict";

function createDocumentScenario() {
  return {
    sequence: 2,
    records: [
      { id: "DOC-001", title: "Prosedur Pengendalian Dokumen", code: "IMS-PR-01", type: "Prosedur", stage: "draft",
        body: "1. Identifikasi kebutuhan perubahan dokumen.\n2. Ajukan draf kepada reviewer dan approver.\n3. Distribusikan versi resmi yang telah dipublikasikan.", attachment: "", note: "", live: null, archive: [] },
      { id: "DOC-002", title: "Pedoman Pemeriksaan Distribusi", code: "IMS-IK-02", type: "Instruksi Kerja", stage: "published",
          body: "Periksa daftar penerima dokumen yang berlaku di unit dan catat hasil pemeriksaan.", attachment: "", note: "",
        live: { version: 1, title: "Pedoman Pemeriksaan Distribusi", code: "IMS-IK-02", type: "Instruksi Kerja",
          body: "Periksa daftar penerima dokumen yang berlaku di unit dan catat hasil pemeriksaan.", attachment: "", publishedBy: "Document Controller" }, archive: [] }
    ],
    submissions: [], downloads: []
  };
}

const documentRoles = ["writer", "reviewer", "approver", "controller"];
const documentTitles = { library: "Pustaka Dokumen", "document-record": "Detail Dokumen", "digital-form": "Formulir Digital" };
const documentStages = {
  draft: ["Draf", "writer"], review: ["Menunggu review", "reviewer"], approval: ["Menunggu persetujuan", "approver"],
  publication: ["Siap dipublikasikan", "controller"], published: ["Terbit", ""]
};
let selectedDocument = "";

function canOpenDocuments(target) {
  if (!(target in documentTitles)) return false;
  return documentRoles.includes(role) || ["auditee", "smt"].includes(role);
}

function canSeeDraft(record) {
  return record.stage !== "published" && (role === "writer" || role === documentStages[record.stage][1]);
}

function visibleDocs() {
  return state.documentSystem.records.filter(r => canUsePublished(r) || canSeeDraft(r));
}

function canUsePublished(record) {
  return Boolean(record.live && (documentRoles.includes(role) || !record.recipients || record.recipients.includes(role)));
}

function canPrintPublished(record) {
  return canUsePublished(record) && (documentRoles.includes(role) || !record.printRecipients || record.printRecipients.includes(role));
}

function currentDocument() {
  const docs = visibleDocs();
  return docs.find(r => r.id === selectedDocument) ?? docs.find(canSeeDraft) ?? docs[0];
}

function documentTask() {
  if (!documentRoles.includes(role)) return null;
  const active = state.documentSystem.records.find(r => documentStages[r.stage][1] === role);
  const pending = state.documentSystem.records.find(r => r.stage !== "published" && (role === "writer" || canSeeDraft(r)));
  const work = active || pending;
  return {
    title: work ? escapeHTML(work.title) : "Pustaka dokumen", meta: work ? `${escapeHTML(work.code)} · ${escapeHTML(work.type)}` : "Dokumen IMS",
    route: "library", phase: work ? documentStages[work.stage][0] : "Versi resmi tersedia",
    tone: work ? "warning" : "success", status: active ? "action" : pending ? "waiting" : "complete",
    documentId: work?.id,
    label: active ? ({ writer: "Lanjutkan draf", reviewer: "Tinjau dokumen", approver: "Tinjau persetujuan", controller: "Tinjau penerbitan" }[role]) :
      work ? "Lihat status dokumen" : "Buka pustaka dokumen"
  };
}

function documentBadge(record) {
  return canSeeDraft(record) ? badge(documentStages[record.stage][0], "warning") : badge(`V${record.live.version}.0 · Terbit`, "success");
}

function libraryView() {
  const docs = visibleDocs();
  const content = docs.length ? docs.map(record => {
    const shown = canSeeDraft(record) ? record : record.live;
    return `<article class="audit-card document-item"><div><h3>${escapeHTML(shown.title)}</h3><p class="meta">${escapeHTML(shown.code)} · ${escapeHTML(shown.type)}</p>${documentBadge(record)}</div>
      ${actionLink("Buka dokumen", "doc-open", record.id, "small")}</article>`;
  }).join("") : '<div class="panel-body"><p>Belum ada dokumen dalam akses Anda.</p></div>';
  return `${header("Pustaka dokumen", "Buka dokumen berdasarkan status dan versi yang tersedia.", role === "writer" ? button("Buat draf", "doc-create", "primary") : role === "controller" ? button("Registrasikan dokumen", "doc-register", "primary") : "")}
    ${panel("Dokumen IMS", content)}`;
}

function visibleRecordContent(r) {
  const shown = canSeeDraft(r) ? r : r.live;
  return panel("Isi dokumen", `<div class="panel-body"><div class="document-copy">${escapeHTML(shown.body)}</div>
    ${shown.attachment ? `<p>Lampiran · ${escapeHTML(shown.attachment)}</p>` : ""}</div>`);
}

function documentRecordView() {
  const record = currentDocument();
  if (!record) return `${header("Detail dokumen", "Pilih dokumen dari pustaka.")}${button("Buka pustaka", "library")}`;
  const draft = canSeeDraft(record);
  const shown = draft ? record : record.live;
  const assigned = draft && documentStages[record.stage][1] === role;
  const action = {
    draft: ["Ajukan untuk review", "doc-submit"], review: ["Teruskan ke Approver", "doc-review"],
    approval: ["Setujui dokumen", "doc-approve"], publication: ["Publikasikan", "doc-publish"]
  }[record.stage];
  const secondary = !assigned ? "" : record.stage === "draft" ? actionLink("Ubah draf", "doc-edit", record.id, "") :
    ["review", "approval"].includes(record.stage) ? actionLink("Minta revisi", "doc-return", record.id, "") : "";
  const primary = assigned ? actionLink(action[0], action[1], record.id, "primary") :
    role === "writer" && record.stage === "published" ? actionLink("Buat revisi", "doc-revise", record.id, "primary") : "";
    const history = record.archive.length ? panel("Arsip versi terdahulu", `<div class="panel-body"><ul class="plain-list">${record.archive.map(item => `<li><strong>V${item.version}.0</strong><span>${escapeHTML(item.title)} · Digantikan versi lebih baru</span>${actionLink("Lihat versi", "doc-archive", `${record.id}/${item.version}`, "small")}</li>`).join("")}</ul></div>`) : "";
  const recipients = record.recipients?.map(key => roles[key]).join(", ") || (record.recipients ? "Tim pengelola dokumen" : "Tim pengelola, Auditee, dan SMT Unit");
  const live = canUsePublished(record) ? panel("Versi resmi", `<div class="panel-body"><div class="toolbar"><div>${facts([["Versi aktif", `V${record.live.version}.0`], ["Dipublikasikan oleh", escapeHTML(record.live.publishedBy)], ["Distribusi contoh", escapeHTML(recipients)]], "inline")}</div>
    <div class="actions">${actionLink("Unduh PDF salinan contoh", "doc-download", record.id, "small")}${canPrintPublished(record) ? actionLink("Cetak salinan contoh", "doc-print", record.id, "small") : ""}${role === "controller" ? actionLink("Atur distribusi", "doc-distribute", record.id, "small") : ""}</div></div></div>`) : "";
  const downloads = role === "controller" ? state.documentSystem.downloads.filter(item => item.document === record.id) : [];
  const distributionLog = downloads.length ? panel("Riwayat salinan", `<div class="panel-body"><ul class="plain-list">${downloads.map(item => `<li><strong>V${item.version}.0</strong><span>${item.action === "print" ? "Perintah cetak" : "Unduh PDF"} · ${escapeHTML(roles[item.by])}</span></li>`).join("")}</ul></div>`) : "";
  return `${header(escapeHTML(shown.title), `${escapeHTML(shown.code)} · ${escapeHTML(shown.type)}`, documentBadge(record))}
    <div class="stack">${draft && record.note ? note("Catatan revisi", escapeHTML(record.note), "warning") : ""}
    ${visibleRecordContent(record)}${live}${history}${distributionLog}</div>
    ${actions(assigned ? "Selesaikan tindakan untuk meneruskan dokumen ke peran berikutnya." : "Gunakan versi resmi untuk distribusi.",
      button("Kembali ke pustaka", "library") + secondary + primary)}`;
}

function eligibleForm() {
  return state.documentSystem.records.find(record => record.id === "DOC-002" && canUsePublished(record)) ||
    state.documentSystem.records.find(canUsePublished);
}

function digitalFormView() {
  const document = eligibleForm();
  const reports = state.documentSystem.submissions.filter(f => f.by === role || role === "controller");
  return `${header("Formulir digital", "Catat pemeriksaan dengan rujukan versi dokumen resmi.")}
    <div class="stack">${document ? panel("Pemeriksaan distribusi dokumen", `<article class="audit-card"><div><h3>${escapeHTML(document.live.title)}</h3><p class="meta">${escapeHTML(document.live.code)} · V${document.live.version}.0</p></div>${button("Isi formulir", "submit-digital", "primary")}</article>`) : note("Dokumen rujukan belum terbit", "Formulir tersedia setelah dokumen dipublikasikan.")}
    ${panel("Riwayat pengisian", reports.length ? reports.map(r => `<article class="dash-item"><div><h3>${escapeHTML(r.unit)}</h3><span class="meta">${escapeHTML(r.result)} · ${escapeHTML(r.reference)} · ${escapeHTML(r.name)}</span></div>${badge("Terkirim","success")}</article>`).join("")
      : '<div class="panel-body"><p>Belum ada pengisian formulir.</p></div>')}</div>`;
}

const documentPages = { library: libraryView, "document-record": documentRecordView, "digital-form": digitalFormView };

function documentForm(record) {
  const isNew = !record;
  const d = record || { title: "", code: "", type: "Prosedur", body: "Tujuan\n\nRuang lingkup\n\nLangkah kerja", attachment: "" };
  const types = ["Prosedur", "Instruksi Kerja", "Kebijakan"];
  openDialog(isNew ? "Buat draf dari template" : "Ubah draf dokumen", "Lengkapi metadata dan isi sebelum mengajukan dokumen.",
    `<div class="form-row">${textField("code", "Kode dokumen", d.code)}${field("type", "Jenis dokumen", `<select name="type" id="type">${types.map(t => `<option ${d.type === t ? "selected" : ""}>${t}</option>`).join("")}</select>`)}</div>` +
    textField("title", "Judul dokumen", d.title) +
    field("body", "Isi dokumen", `<textarea id="body" name="body" required maxlength="2500" rows="6">${escapeHTML(d.body)}</textarea>`) +
    field("attachment", "Lampiran PDF (opsional)", '<input id="attachment" name="attachment" type="file" accept=".pdf,application/pdf">', d.attachment ? `Lampiran saat ini · ${escapeHTML(d.attachment)}` : ""),
    "Simpan draf", data => {
      const code = data.get("code").trim();
      if (state.documentSystem.records.some(item => item.id !== d.id && item.code.toLowerCase() === code.toLowerCase()))
        return dialogError("Kode dokumen sudah dipakai.");
      const file = data.get("attachment");
      if (file?.name && (!/\.pdf$/i.test(file.name) || file.size > 10 * 1024 * 1024)) return dialogError("Pilih PDF maksimal 10 MB.");
      const patch = { title: data.get("title").trim(), code, type: data.get("type"), body: data.get("body").trim(), attachment: file?.name || d.attachment };
      if (isNew) {
        const id = `DOC-${String(++state.documentSystem.sequence).padStart(3, "0")}`;
        state.documentSystem.records.push({ id, ...patch, stage: "draft", note: "", live: null, archive: [] });
        selectedDocument = id;
      } else Object.assign(record, patch);
      screen = "document-record";
      commit("Draf dokumen tersimpan.");
    });
}

function downloadOfficial(record) {
  const d = record.live;
  downloadSamplePDF(`${d.code.replace(/[^a-z0-9-]/gi, "_")}-v${d.version}.pdf`, d.title, [
    `${d.code} / V${d.version}.0`, `Salinan untuk ${accounts[role].name} (${roles[role]})`, `Publikasi: ${d.publishedBy}`, "", ...d.body.split("\n")
  ]);
  state.documentSystem.downloads.unshift({ document: record.id, version: d.version, by: role });
  commit("Salinan versi resmi diunduh.");
}

function printPublishedCopy(record) {
  const d = record.live;
  const recipient = `${accounts[role].name} (${roles[role]})`;
  const markup = `<p class="print-watermark">SALINAN TERKENDALI · SIMULASI</p><h1>${escapeHTML(d.title)}</h1><p>${escapeHTML(d.code)} · V${d.version}.0</p><p>Diterbitkan oleh ${escapeHTML(d.publishedBy)}</p><p>Salinan untuk ${escapeHTML(recipient)}</p><div class="document-copy">${escapeHTML(d.body)}</div>`;
  openDialog("Pratinjau salinan cetak", "Identitas penerima dan versi tercantum pada salinan.", `<div class="print-preview">${markup}</div>`, "Buka dialog cetak", () => {
    if (!canPrintPublished(record) || record.live !== d) return dialogError("Hak cetak atau versi dokumen berubah. Buka lagi versi aktif.");
    const sheet = document.createElement("section");
    sheet.className = "print-copy";
    sheet.innerHTML = markup;
    document.body.append(sheet);
    document.body.classList.add("printing-copy");
    const cleanup = () => { sheet.remove(); document.body.classList.remove("printing-copy"); };
    window.addEventListener("afterprint", cleanup, { once: true });
    try { window.print(); }
    catch { window.removeEventListener("afterprint", cleanup); cleanup(); return dialogError("Dialog cetak belum dapat dibuka."); }
    state.documentSystem.downloads.unshift({ document: record.id, version: d.version, by: role, action: "print" });
    commit("Perintah cetak salinan dicatat.");
  });
}

function documentWorkflowAction(action, id) {
  if (action === "doc-archive" && canOpenDocuments("document-record")) {
    const [recordId, version] = id.split("/");
    const archived = visibleDocs().find(item => item.id === recordId)?.archive.find(item => String(item.version) === version);
    if (archived) openDialog(escapeHTML(archived.title), `${escapeHTML(archived.code)} · V${archived.version}.0 · Arsip`,
      `<div class="document-copy">${escapeHTML(archived.body)}</div>`, "", null);
    return;
  }
  if (action === "doc-create" && role === "writer") return documentForm(null);
  if (action === "doc-register" && role === "controller") {
    return openDialog("Registrasikan dokumen", "Skenario uji · masukkan metadata dokumen yang sudah disahkan.", textField("title", "Judul", "Instruksi Pemeriksaan Contoh") +
      textField("code", "Kode dokumen", "IMS-IK-03") + textField("type", "Jenis", "Instruksi Kerja") + textarea("body", "Ringkasan dokumen", "Cocokkan bukti dengan dokumen revisi aktif.") +
      localEvidence("attachment", "Lampiran PDF", "Instruksi-Pemeriksaan-Contoh.pdf"), "Validasi dan registrasikan", data => {
        const code = data.get("code").trim();
        if (state.documentSystem.records.some(item => item.code.toLowerCase() === code.toLowerCase())) return dialogError("Kode dokumen sudah terdaftar. Gunakan kode lain.");
        const attachment = evidenceName(data, "attachment", "Instruksi-Pemeriksaan-Contoh.pdf");
        if (!attachment) return dialogError("Pilih PDF maksimal 10 MB atau gunakan berkas contoh.");
        const asset = { title: data.get("title").trim(), code, type: data.get("type").trim(), body: data.get("body").trim(), attachment };
        const nextId = `DOC-${String(++state.documentSystem.sequence).padStart(3, "0")}`;
        state.documentSystem.records.push({ id: nextId, ...asset, stage: "published", archive: [], note: "", recipients: [],
          live: { ...asset, version: 1, publishedBy: accounts[role].name } });
        selectedDocument = nextId;
        screen = "document-record";
        commit("Dokumen diregistrasi. Atur distribusi untuk pengguna unit.");
      });
  }
  if (action === "submit-digital" && canOpenDocuments("digital-form")) {
    const document = eligibleForm();
    if (!document) return;
    const ref = `${document.live.code} · V${document.live.version}.0`;
    return openDialog("Isi formulir pemeriksaan", ref, textField("unit", "Area / unit kerja", "Unit Pembangkit A") +
      field("result", "Hasil pemeriksaan", '<select id="result" name="result"><option>Distribusi sesuai</option><option>Perlu perbaikan</option></select>') +
      textarea("note", "Catatan pemeriksaan", "Versi aktif tersedia di area yang diperiksa."), "Kirim formulir", data => {
      state.documentSystem.submissions.unshift({ unit: data.get("unit").trim(), result: data.get("result"),
        note: data.get("note").trim(), reference: ref, name: accounts[role].name, by: role });
      commit("Formulir tersimpan bersama referensi versi dokumen.");
    });
  }
  const record = visibleDocs().find(r => r.id === id);
  if (!record) return;
  if (action === "doc-open") { selectedDocument = id; return go("document-record"); }
  if (action === "doc-download" && canUsePublished(record)) return downloadOfficial(record);
  if (action === "doc-print" && canPrintPublished(record)) return printPublishedCopy(record);
  if (action === "doc-distribute" && role === "controller" && record.live) {
    const groups = ["auditee", "smt"];
    const active = record.recipients ?? groups;
    const permissions = (name, label, current) => `<fieldset class="field"><legend>${label}</legend>${groups.map(group => `<label class="check-option"><input type="checkbox" name="${name}" value="${group}" ${current.includes(group) ? "checked" : ""}> ${roles[group]}</label>`).join("")}</fieldset>`;
    return openDialog("Atur distribusi contoh", escapeHTML(record.live.title), permissions("recipient", "Boleh membuka dokumen", active) + permissions("print", "Boleh cetak salinan", record.printRecipients ?? active), "Simpan akses", data => {
      const recipients = data.getAll("recipient").filter(recipient => groups.includes(recipient));
      const printRecipients = data.getAll("print").filter(recipient => groups.includes(recipient));
      if (printRecipients.some(recipient => !recipients.includes(recipient))) return dialogError("Berikan akses dokumen kepada semua penerima yang boleh mencetak.");
      record.recipients = recipients;
      record.printRecipients = printRecipients;
      commit("Cakupan distribusi diperbarui.");
    });
  }
  if (action === "doc-revise" && role === "writer" && record.stage === "published") {
    record.stage = "draft"; record.note = "";
    return commit("Draf revisi dibuat. Versi resmi tetap tersedia.");
  }
  if (action === "doc-edit" && role === "writer" && record.stage === "draft") return documentForm(record);
  if (documentStages[record.stage][1] !== role) return;
  if (action === "doc-return" && ["review", "approval"].includes(record.stage))
    return openDialog("Minta revisi dokumen", "Catatan akan muncul di draf penyusun.", textarea("note", "Catatan revisi"), "Kembalikan ke penyusun", data => {
      record.stage = "draft"; record.note = data.get("note").trim();
      commit("Dokumen dikembalikan ke penyusun.");
    });
  const next = { "doc-submit": ["draft", "review", "Draf dikirim ke Reviewer."], "doc-review": ["review", "approval", "Dokumen diteruskan ke Approver."], "doc-approve": ["approval", "publication", "Dokumen disetujui dan siap dipublikasikan."] }[action];
  if (next && record.stage === next[0]) {
    record.stage = next[1];
    record.note = "";
    return commit(next[2]);
  }
  if (action === "doc-publish" && record.stage === "publication")
    return openDialog("Publikasikan versi resmi?", "Versi resmi terdahulu akan masuk arsip ketika versi ini terbit.", "", "Publikasikan dokumen", () => {
      const version = (record.live?.version ?? 0) + 1;
      if (record.live) record.archive.unshift(record.live);
      record.live = { version, title: record.title, code: record.code, type: record.type, body: record.body, attachment: record.attachment, publishedBy: accounts[role].name };
      record.stage = "published";
      commit(`Versi V${version}.0 dipublikasikan.`);
    });
}
