/* run.js — LedgerLens 预跑/实跑入口
 * 流水线：forge（合成+标注）→ rules（确定性引擎）→ fuse（融合+RAG 引用+审计轨迹）→ eval（指标裁判）。
 * 用法：
 *   node run.js                 # MOCK 意见层（确定性，预跑）
 *   DEEPSEEK_API_KEY=xxx node run.js --live   # 真实 deepseek-v4-pro 意见层
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { forge } = require("./forge/forge_expenses.js");
const rules = require("./rules/rules.js");
const { fuse } = require("./judge/fuse.js");
const { evaluate, printReport } = require("./eval/evaluate.js");

async function main() {
  const live = process.argv.includes("--live");
  let provider = null;
  let llmTag = "MOCK";
  if (live) {
    const { createOpinionProvider } = require("./ops/llm_adapter.js");
    provider = createOpinionProvider(); // 缺 key 立即失败
    llmTag = "live";
  }

  const dataset = forge();
  const company = dataset.company;
  const claims = dataset.claims;

  /* 规则层计时（确定性内核的真实本地时延） */
  const t0 = process.hrtime.bigint();
  const ruleResults = rules.evaluate(dataset, company, dataset.approved_vendors);
  const t1 = process.hrtime.bigint();
  const rulesMs = Number(t1 - t0) / 1e6;

  /* 融合层：逐单出结构化意见 + 审计轨迹（--live 仅对问题单+抽样干净单调用真实 LLM，控成本） */
  const results = new Map();
  for (let i = 0; i < claims.length; i++) {
    const c = claims[i];
    const needLive = provider && (c.labels.problems.length > 0 || i % 10 === 0);
    results.set(c.claim_id, await fuse(c, ruleResults.get(c.claim_id), { opinionProvider: needLive ? provider : null }));
  }

  /* 指标裁判 */
  const report = evaluate(claims, results, rulesMs);
  printReport(report);

  /* 审计轨迹落盘（可回放） */
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outFile = path.join(__dirname, "runs", `run-${stamp}.json`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({
    meta: { seed: 20261214, n: claims.length, kernel: "rules-r1-r8@v0.1", llm: provider ? provider.describe() : llmTag },
    report,
    claims: claims.map(c => ({
      claim_id: c.claim_id, claim_type: c.claim_type, amount_total: c.amount_total,
      labels: c.labels,
      rule_hits: results.get(c.claim_id).rule_hits,
      rag_refs: results.get(c.claim_id).rag_refs,
      final: results.get(c.claim_id).final,
      llm: results.get(c.claim_id).llm_opinion,
    })),
  }, null, 2), "utf8");
  console.log("[审计轨迹] " + outFile);
}

main().catch(e => { console.error("运行失败:", e.message || e); process.exit(1); });
