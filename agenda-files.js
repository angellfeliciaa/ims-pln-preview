"use strict";

const sheetText = new TextEncoder();
const sheetDecoder = new TextDecoder();
const xml = value => escapeHTML(String(value ?? "")).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

function zipSheet(files) {
  const local = [];
  const catalog = [];
  let offset = 0;
  for (const [path, contents] of Object.entries(files)) {
    const name = sheetText.encode(path);
    const bytes = sheetText.encode(contents);
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc ^= 0xffffffff;
    const header = new Uint8Array(30);
    const h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, bytes.length, true);
    h.setUint32(22, bytes.length, true);
    h.setUint16(26, name.length, true);
    const entry = new Uint8Array(46);
    const e = new DataView(entry.buffer);
    e.setUint32(0, 0x02014b50, true);
    e.setUint16(4, 20, true);
    entry.set(header.subarray(4, 30), 6);
    e.setUint32(42, offset, true);
    local.push(header, name, bytes);
    catalog.push(entry, name);
    offset += header.length + name.length + bytes.length;
  }
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, catalog.length / 2, true);
  view.setUint16(10, catalog.length / 2, true);
  view.setUint32(12, catalog.reduce((sum, part) => sum + part.length, 0), true);
  view.setUint32(16, offset, true);
  return new Blob([...local, ...catalog, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function downloadXlsx(name, rows) {
  const types = "http://schemas.openxmlformats.org/package/2006/content-types";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const columns = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const data = rows.map((row, i) => '<row r="' + (i + 1) + '">' + row.map((value, c) =>
    '<c r="' + columns[c] + (i + 1) + '" t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>').join("") + '</row>').join("");
  downloadPreviewBlob(name + ".xlsx", zipSheet({
    "[Content_Types].xml": '<Types xmlns="' + types + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="' + pkg + '"><Relationship Id="rId1" Type="' + rel + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships xmlns="' + pkg + '"><Relationship Id="rId1" Type="' + rel + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="' + main + '"><sheetData>' + data + '</sheetData></worksheet>'
  }));
}

function worksheetXml(contents) {
  const parsed = new DOMParser().parseFromString(contents, "application/xml");
  if (parsed.querySelector("parsererror")) throw Error("Isi workbook tidak dapat dibaca.");
  return parsed;
}

async function readFirstSheet(file) {
  const buffer = await file.arrayBuffer();
  const data = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && data.getUint32(end, true) !== 0x06054b50) end--;
  if (end < Math.max(0, bytes.length - 65557)) throw Error("Berkas bukan workbook XLSX.");
  const count = data.getUint16(end + 10, true);
  let at = data.getUint32(end + 16, true);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (data.getUint32(at, true) !== 0x02014b50) throw Error("Workbook tidak valid.");
    const size = data.getUint32(at + 20, true);
    const expanded = data.getUint32(at + 24, true);
    const nameLength = data.getUint16(at + 28, true);
    const name = sheetDecoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, { size, expanded, method: data.getUint16(at + 10, true), offset: data.getUint32(at + 42, true) });
    at += 46 + nameLength + data.getUint16(at + 30, true) + data.getUint16(at + 32, true);
  }
  async function part(name) {
    const record = entries.get(name);
    if (!record) return null;
    const offset = record.offset;
    if (record.expanded > 4 * 1024 * 1024) throw Error("Isi lembar agenda terlalu besar.");
    const first = offset + 30 + data.getUint16(offset + 26, true) + data.getUint16(offset + 28, true);
    const content = bytes.subarray(first, first + record.size);
    if (record.method === 0) return worksheetXml(sheetDecoder.decode(content));
    if (record.method !== 8) throw Error("Kompresi workbook tidak didukung.");
    const reader = new Blob([content]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const chunks = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4 * 1024 * 1024) { await reader.cancel(); throw Error("Isi lembar agenda terlalu besar."); }
      chunks.push(value);
    }
    return worksheetXml(await new Blob(chunks).text());
  }
  const shared = await part("xl/sharedStrings.xml");
  const strings = shared ? [...shared.querySelectorAll("si")].map(si => [...si.querySelectorAll("t")].map(t => t.textContent).join("")) : [];
  const workbook = await part("xl/workbook.xml");
  const sheetId = workbook?.querySelector("sheet")?.getAttribute("r:id");
  const relations = await part("xl/_rels/workbook.xml.rels");
  const target = [...(relations?.querySelectorAll("Relationship") || [])].find(item => item.getAttribute("Id") === sheetId)?.getAttribute("Target");
  const sheet = await part(target ? new URL(target, "https://workbook.invalid/xl/").pathname.slice(1) : "xl/worksheets/sheet1.xml");
  if (!sheet) throw Error("Sheet pertama tidak tersedia.");
  return [...sheet.querySelectorAll("sheetData > row")].map(row => {
    const cells = [];
    for (const cell of row.querySelectorAll("c")) {
      const letters = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0] || "A";
      const column = [...letters].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1;
      const value = cell.querySelector("v")?.textContent || "";
      cells[column] = cell.getAttribute("t") === "s" ? strings[Number(value)] || "" :
        cell.getAttribute("t") === "inlineStr" ? [...cell.querySelectorAll("t")].map(t => t.textContent).join("") : value;
    }
    return cells;
  });
}

