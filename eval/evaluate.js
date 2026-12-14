/* evaluate.js — LedgerLens 预跑指标计算
 * 契约 = 《LedgerLens 规格说明书》v0.1 §5。全部指标由 forge 的 ground-truth 自动裁判。
 */
"use strict";

const PROBLEM_TYPES = require("../forge/forge_expenses.js").PROBLEM_TYPES;

function evaluate(claims, results, rulesMs) {
  const problems = claims.filter(c => c.labels.problems.length > 0);
  const clean = claims.filter(c => c.labels.problems.length === 0);

  // 1) 问题检出率（总体 + 分类型）
  let detected = 0;
  const byType = {};
  for (const c of problems) {
    const r = results.get(c.claim_id);
    const type = c.labels.problems[0];
    const fired = (r.rule_hits || []).some(h => h.rule === PROBLEM_TYPES[type].rule);
    const det = r.final.action !== "auto_pass";
    if (det) detected++;
    if (!byType[type]) byType[type] = { planted: 0, fired: 0, actioned: 0 };
    byType[type].planted++;
    if (fired) byType[type].fired++;
    if (det) byType[type].actioned++;
  }

  // 2) 误报率（干净单被标记）
  const fp = clean.filter(c => (results.get(c.claim_id).rule_hits || []).length > 0);

  // 3) 红线捕获：R8 类问题单必须 human_special
  const r8 = problems.filter(c => c.labels.problems.some(p => p.startsWith("R8")));
  const r8ok = r8.filter(c => results.get(c.claim_id).final.action === "human_special");

  // 4) RAG recall@3：期望条款是否出现在 Top-3 引用
  let ragHit = 0;
  for (const c of problems) {
    const refs = results.get(c.claim_id).rag_refs || [];
    if (refs.includes(c.labels.expected_clause)) ragHit++;
  }

  // 5) 冲突率（MOCK 阶段恒为 0，接真实 LLM 后生效）
  const conflicts = problems.concat(clean).filter(c => results.get(c.claim_id).final.conflict).length;

  const pct = (a, b) => b ? (100 * a / b).toFixed(1) + "%" : "n/a";
  const report = {
    n: claims.length, planted: problems.length, clean: clean.length,
    detection_overall: `${detected}/${problems.length}（${pct(detected, problems.length)}）`,
    detection_by_type: byType,
    false_positive: `${fp.length}/${clean.length}（${pct(fp.length, clean.length)}）`,
    false_positive_ids: fp.map(c => c.claim_id),
    redline_capture: `${r8ok.length}/${r8.length}`,
    rag_recall_at3: `${ragHit}/${problems.length}（${pct(ragHit, problems.length)}）`,
    conflict_rate: conflicts,
    rules_latency_ms_per_claim: rulesMs != null ? +(rulesMs / claims.length).toFixed(4) : null,
  };
  return report;
}

function printReport(r) {
  console.log("========== LedgerLens 预跑报告 ==========");
  console.log(`样本：${r.n} 张（植入问题 ${r.planted} / 干净 ${r.clean}）`);
  console.log(`[检出率-总体] ${r.detection_overall}`);
  for (const [t, v] of Object.entries(r.detection_by_type))
    console.log(`  - ${t.padEnd(10)} 规则命中 ${v.fired}/${v.planted}  处置正确 ${v.actioned}/${v.planted}`);
  console.log(`[误报率] ${r.false_positive}${r.false_positive_ids.length ? "  误报单：" + r.false_positive_ids.join(",") : ""}`);
  console.log(`[红线捕获→人工专审] ${r.redline_capture}`);
  console.log(`[RAG recall@3（期望条款进 Top-3）] ${r.rag_recall_at3}`);
  console.log(`[规则-LLM 冲突数] ${r.conflict_rate}（MOCK 阶段恒为 0，接真实 LLM 后生效）`);
  console.log(`[规则层单均时延] ${r.rules_latency_ms_per_claim} ms/张`);
  console.log("=========================================");
}

module.exports = { evaluate, printReport };
