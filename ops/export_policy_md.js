/* export_policy_md.js — 把条款包导出为制度条款库 Markdown（千帆 AppBuilder 知识库上传件）
 * 用法：node ops/export_policy_md.js
 */
"use strict";

const fs = require("fs");
const path = require("path");
const pack = require("../policy_expense.js").packs.expense;

const lines = ["# LedgerLens 制度条款库（开支审核）", "",
  "> 供 AI 审核引用的条款原文与参数。版本 2026-12-14 ｜ 合成演示制度，非任何真实公司制度。", ""];
for (const c of pack) {
  lines.push(`## ${c.id} 《${c.title}》`);
  lines.push("");
  lines.push(c.text);
  lines.push("");
  lines.push(`- 适用规则：${(c.applies_to || []).join("、")}`);
  for (const [k, v] of Object.entries(c.param || {})) lines.push(`- 参数 ${k} = ${JSON.stringify(v)}`);
  lines.push("");
}
const out = path.join(__dirname, "..", "docs", "制度条款库.md");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join("\n"), "utf8");
console.log("[知识库上传件] " + out);
