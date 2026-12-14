/* fuse.js — LedgerLens S1 判定融合层
 * 契约 = 《LedgerLens 规格说明书》v0.1 §4。责任架构的代码化：
 *   红线命中        → human_special（人工专审，AI 意见仅作参考）
 *   无命中          → auto_pass（建议通过，人工可随时推翻）
 *   非红线命中      → human_review（人工复核，AI 附条款依据）
 *   规则与 LLM 冲突  → human_review + 冲突样本入库
 * LLM 意见层 v0 为确定性 MOCK（标注清楚），真实 deepseek-v4-pro 适配器由 ops/deepseek_adapter 接入。
 */
"use strict";

const rag = require("../rag.js");

let indexed = false;
function ensureIndex() {
  if (!indexed) { rag.index(require("../policy_expense.js").packs.expense); indexed = true; }
}

/* MOCK：确定性 LLM 意见——按命中条款生成结论建议与引用（无网络调用）。 */
function mockOpinion(hits) {
  if (!hits.length) return { verdict: "pass_suggest", reasons: [], cited: [], source: "MOCK" };
  return {
    verdict: "reject_suggest",
    reasons: hits.map(h => `${h.rule}: ${h.detail}（依据 ${h.clause_id}）`),
    cited: [...new Set(hits.map(h => h.clause_id))],
    source: "MOCK",
  };
}

async function fuse(claim, ruleResult, opts) {
  opts = opts || {};
  ensureIndex();
  const hits = ruleResult.hits;
  const redline = ruleResult.redline;

  // RAG 引用：命中规则（小写归一）+ 单据要素作为查询，Top-3 条款（通道B：原文供意见引用）
  const types = hits.map(h => h.rule === "R8" ? "redline" : h.rule.toLowerCase());
  const TYPE_ZH = { travel: "差旅 住宿 交通 标准", entertain: "业务招待 人均 名单", outsourcing: "外包 结算 供应商 单价", office: "办公 报销 科目" };
  let q = claim.claim_type + " " + hits.map(h => h.detail).join(" ");
  if (!hits.length) q = (TYPE_ZH[claim.claim_type] || "开支 报销 审核") + " " + claim.items.map(i => i.type).join(" "); // 干净单也接地：通过同样要有条款依据
  let ragHits = hits.length ? rag.retrieve(q, { types, k: 3 }) : [];
  if (!ragHits.length) ragHits = rag.retrieve(q, { k: 3 });  // 类型过滤落空 → 全库语义兜底
  const fallback = hits.length ? rag.citeForAccount(hits.map(h => h.rule.toLowerCase()), 2) : [];
  const merged = [...ragHits, ...fallback]
    .filter((h, i, arr) => arr.findIndex(x => x.clause.id === h.clause.id) === i);
  const citations = merged.slice(0, 3).map(h => h.clause.id);

  // LLM 意见层：默认确定性 MOCK；--live 时注入真实 provider（依赖注入，失败自动回退 MOCK）
  let op;
  if (opts.opinionProvider) {
    try {
      const clauses = rag.byIds(citations);
      op = await opts.opinionProvider(claim, hits, clauses);
    } catch (e) {
      op = mockOpinion(hits);
      op.source = "MOCK_FALLBACK(" + String(e.message || e).slice(0, 80) + ")";
    }
  } else {
    op = mockOpinion(hits);
  }
  let action, owner;
  if (redline) { action = "human_special"; owner = "强制人工专审"; }
  else if (!hits.length) { action = "auto_pass"; owner = "AI 建议 + 人工抽查"; }
  else { action = "human_review"; owner = "人工复核"; }
  // 冲突判定：LLM 意见与规则预期不一致 → human_review 并入库（MOCK 恒一致，接真实 LLM 后生效）
  const expected = hits.length ? "reject_suggest" : "pass_suggest";
  const conflict = op.verdict !== expected;

  return {
    claim_id: claim.claim_id,
    rule_hits: hits,
    rag_refs: citations,
    llm_opinion: op,
    final: { action, owner, conflict },
    audit_trail: { kernel: "rules-r1-r8@v0.1", rag: "policy_expense@2026-12-14", ts: new Date().toISOString() },
  };
}

module.exports = { fuse };
