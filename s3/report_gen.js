/* report_gen.js — LedgerLens S3 审核报告自动撰写
 * 契约 = 《LedgerLens 规格说明书》v0.1 §7（JD 职责1c：审计报告撰写）。
 * 输入：runs/run-*.json（S1 审计轨迹）；输出：报告草稿 Markdown（人工定稿制，EXP-AI-01）。
 * 用法：node s3/report_gen.js [runs/run-xxx.json]
 */
"use strict";

const fs = require("fs");
const path = require("path");
const pack = require("../policy_expense.js").packs.expense;
const byId = {}; for (const c of pack) byId[c.id] = c;

function latestRun(dir) {
  const files = fs.readdirSync(dir).filter(f => f.startsWith("run-") && f.endsWith(".json")).sort();
  if (!files.length) throw new Error("runs/ 下没有 run-*.json，先执行 node run.js");
  return path.join(dir, files[files.length - 1]);
}

function generate(runFile) {
  const run = JSON.parse(fs.readFileSync(runFile, "utf8"));
  const claims = run.claims;
  const L = (s) => s.join("\n");
  const lines = [];

  const special = claims.filter(c => c.final.action === "human_special");
  const review = claims.filter(c => c.final.action === "human_review");
  const passed = claims.filter(c => c.final.action === "auto_pass");

  lines.push("# 开支审核专项报告（草稿）");
  lines.push("");
  lines.push(`> 生成：LedgerLens S3 ｜ 运行批次：${path.basename(runFile)} ｜ 内核：${run.meta.kernel} ｜ LLM 层：${run.meta.llm}`);
  lines.push(`> 性质声明：本报告为 AI 生成草稿，仅汇总规则命中与条款依据；**最终结论以人工审核岗签批为准**（依据 ${byId["EXP-AI-01"].id}）。`);
  lines.push("");
  lines.push("## 一、总体情况");
  lines.push("");
  lines.push(`| 处置 | 单据数 | 占比 |`);
  lines.push(`|---|---|---|`);
  lines.push(`| AI 建议通过（抽查池） | ${passed.length} | ${(100 * passed.length / claims.length).toFixed(1)}% |`);
  lines.push(`| 转人工复核 | ${review.length} | ${(100 * review.length / claims.length).toFixed(1)}% |`);
  lines.push(`| 红线→人工专审 | ${special.length} | ${(100 * special.length / claims.length).toFixed(1)}% |`);
  lines.push(`| 合计 | ${claims.length} | 100% |`);
  lines.push("");

  lines.push("## 二、发现汇总（按规则聚类）");
  lines.push("");
  lines.push("| 规则 | 制度依据 | 命中数 | 典型案例 |");
  lines.push("|---|---|---|---|");
  const byRule = new Map();
  for (const c of claims)
    for (const h of c.rule_hits) {
      const k = h.rule + "|" + h.clause_id;
      if (!byRule.has(k)) byRule.set(k, []);
      byRule.get(k).push(c.claim_id + " " + h.detail);
    }
  for (const [k, arr] of byRule) {
    const [rule, clause] = k.split("|");
    const title = byId[clause] ? byId[clause].title : "";
    lines.push(`| ${rule} | ${clause}《${title}》 | ${arr.length} | ${arr[0]} |`);
  }
  lines.push("");

  lines.push("## 三、红线事项（人工专审队列）");
  lines.push("");
  if (special.length) {
    lines.push("| 单据 | 命中 | AI 意见依据 |");
    lines.push("|---|---|---|");
    for (const c of special)
      lines.push(`| ${c.claim_id}（${c.amount_total} 元） | ${c.rule_hits.map(h => h.rule).join("+")} | ${(c.rag_refs || []).join("、")} |`);
  } else lines.push("本期无红线事项。");
  lines.push("");

  lines.push("## 四、人工复核队列");
  lines.push("");
  lines.push("| 单据 | 类型 | 金额 | 命中规则 | 条款依据 |");
  lines.push("|---|---|---|---|---|");
  for (const c of review)
    lines.push(`| ${c.claim_id} | ${c.claim_type} | ${c.amount_total} | ${c.rule_hits.map(h => h.rule).join("+")} | ${(c.rag_refs || []).join("、")} |`);
  lines.push("");

  lines.push("## 五、制度条款引用统计");
  lines.push("");
  const cited = new Map();
  for (const c of claims) for (const r of (c.rag_refs || [])) cited.set(r, (cited.get(r) || 0) + 1);
  for (const [id, n] of [...cited].sort((a, b) => b[1] - a[1]))
    lines.push(`- **${id}**《${byId[id] ? byId[id].title : ""}》—— 引用 ${n} 次；原文：${byId[id] ? byId[id].text : ""}`);
  lines.push("");

  lines.push("## 六、责任边界与留痕声明");
  lines.push("");
  lines.push(`- AI 岗位为审核助理：意见与依据条款逐条存档于审计轨迹（${path.basename(runFile)}），模型与规则版本随轨迹记录（${byId["EXP-AI-02"].id}）。`);
  lines.push(`- 四条红线（${byId["EXP-LIM-01"].id}~${byId["EXP-LIM-04"].id}）未进入任何自动通过通道。`);
  lines.push(`- 人工推翻 AI 意见的案例将进入误判回流库，按月度迭代规则库（${byId["EXP-AI-03"].id}）。`);
  lines.push("");

  return L(lines);
}

module.exports = { generate, latestRun };

if (require.main === module) {
  const runsDir = path.join(__dirname, "..", "runs");
  const runFile = process.argv[2] || latestRun(runsDir);
  const md = generate(runFile);
  const outFile = path.join(runsDir, "report-draft-" + path.basename(runFile).replace(/^run-|\.json$/g, "") + ".md");
  fs.writeFileSync(outFile, md, "utf8");
  console.log("[S3 报告草稿] " + outFile);
  console.log(md.split("\n").slice(0, 24).join("\n"));
}
