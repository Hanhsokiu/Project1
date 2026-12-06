"use strict";
// Tệp minh chứng nhỏ, thật (PDF bằng pdfkit + ZIP hợp lệ), đánh dấu rõ là dữ liệu tổng hợp.
const fs = require("node:fs"), path = require("node:path"), { crc32 } = require("node:zlib");
const c0 = require("./context.cjs");
function sourceZip(code, round) {
  const name = Buffer.from("src/README.txt"), bytes = Buffer.from(`SYNTHETIC WORKFLOW MATERIAL - DATN_2026\nStudent reference: ${code}\nRound: ${round}\nGenerated to exercise upload, versioning and download. Not a student's real implementation.\n`), crc = crc32(bytes);
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16); central.writeUInt32LE(bytes.length, 20); central.writeUInt32LE(bytes.length, 24); central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(local.length + name.length + bytes.length, 16);
  return Buffer.concat([local, name, bytes, central, name, end]);
}
async function reportPdf(code, round, title) {
  const dir = path.join(c0.outDir, "workflow-assets"); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${code}-${round}.pdf`);
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const heading = round === "final" ? "BÁO CÁO ĐỒ ÁN TỐT NGHIỆP — NỘI DUNG TỔNG HỢP" : "BÁO CÁO TIẾN ĐỘ TUẦN — NỘI DUNG TỔNG HỢP";
  const Doc = c0.req("pdfkit"), doc = new Doc({ size: "A4", margin: 50, info: { Title: heading, Author: "Đợt DATN_2026 (tổng hợp)" } }), parts = [];
  const done = new Promise((resolve, reject) => { doc.on("data", (b) => parts.push(b)); doc.on("end", () => resolve(Buffer.concat(parts))); doc.on("error", reject); });
  doc.font(path.join(c0.root, "backend/assets/fonts/NotoSerif-Regular.ttf")).fontSize(15).text(heading).moveDown().fontSize(11);
  doc.text(`Mã sinh viên: ${code}\nĐề tài: ${title || ""}\nLần nộp: ${round}\nNguồn: sinh tự động để kiểm tra quy trình; không phải báo cáo thật của sinh viên.`).moveDown();
  for (const [t, b] of [["Công việc được giao", "Phân tích yêu cầu, thiết kế dữ liệu và luồng nghiệp vụ."], ["Kết quả", "Mô tả các luồng chính, tình huống lỗi và tiêu chí kiểm chứng."], ["Kế hoạch tiếp theo", "Hoàn thiện chức năng, kiểm thử tích hợp, tổng hợp tài liệu."]]) doc.text(t).text(b).moveDown();
  doc.end(); const bytes = await done; fs.writeFileSync(file, bytes); return bytes;
}
module.exports = { sourceZip, reportPdf };
