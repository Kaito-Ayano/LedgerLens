/* rules.js — LedgerLens S1 确定性规则引擎（R1–R8）
 * 契约 = 《LedgerLens 规格说明书》v0.1 §3。纯函数、无副作用。
 * 参数全部来自 policy_expense.js 条款包 param（通道A：条款参数化 → 规则引擎），单一事实源。
 * 红线（R8 命中）一律返回 redline=true，由 judge 层强制转人工专审。
 */
"use strict";

const pack = require("../policy_expense.js").packs.expense;
const byId = {};
for (const c of pack) byId[c.id] = c;

const CAP_NIGHT = byId["EXP-TRV-01"].param.cap_per_night;           // 500
const CAP_PERSON = byId["EXP-ENT-01"].param.cap_per_person;         // 200
const REQUIRE_ROSTER = byId["EXP-ENT-01"].param.require_roster;      // true
const AMT_LIMIT = byId["EXP-LIM-02"].param.threshold;               // 50000

const ALLOWED_TYPES = {
  travel: ["hotel", "train", "taxi", "flight"],
  entertain: ["meals"],
  outsourcing: ["service"],
  office: ["supplies"],
};

function invNum(s) { return parseInt(String(s).replace(/^INV/i, ""), 10) || 0; }

function evaluate(dataset, company, approvedVendors) {
  const approved = new Set(approvedVendors);
  const order = [...dataset.claims].sort((a, b) =>
    a.submit_date === b.submit_date ? a.claim_id.localeCompare(b.claim_id) : a.submit_date.localeCompare(b.submit_date));

  const seenInv = new Map();   // invoice_number -> claim_id（首次出现）
  const seenOut = new Map();   // seller|amount|period -> {claim_id, project}

  const perClaim = new Map();
  for (const c of order) {
    const hits = [];
    const add = (rule, clause, detail) => hits.push({ rule, clause_id: clause, detail });

    for (const it of c.items) {
      // R1 抬头/税号（EXP-INV-01）
      if (it.buyer_tax_id !== company.tax_id || it.buyer_name !== company.name)
        add("R1", "EXP-INV-01", `${it.invoice_number} 购方信息与公司登记不符`);
      // R2 标准超支（EXP-TRV-01 / EXP-ENT-01）
      if (it.type === "hotel" && it.unit_price > CAP_NIGHT)
        add("R2", "EXP-TRV-01", `住宿 ${it.unit_price} 元/晚 > 标准 ${CAP_NIGHT} 元/晚（${it.city_tier}）`);
      if (it.type === "meals" && it.per_person > CAP_PERSON)
        add("R2", "EXP-ENT-01", `招待人均 ${it.per_person} 元 > 标准 ${CAP_PERSON} 元`);
      if (it.type === "meals" && REQUIRE_ROSTER && it.roster !== true)
        add("R2", "EXP-ENT-01", "招待未附名单，按制度退回");
      // R6 日期逻辑（EXP-GEN-01）
      if (it.issue_date > c.submit_date)
        add("R6", "EXP-GEN-01", `开票日 ${it.issue_date} 晚于提交日 ${c.submit_date}`);
      // R7 科目一致性（EXP-ACC-01）
      if (!(ALLOWED_TYPES[c.claim_type] || []).includes(it.type))
        add("R7", "EXP-ACC-01", `${it.type} 票据不得列入 ${c.claim_type} 科目`);
      // R4 重复报销（EXP-INV-03）：同一发票号此前已出现
      const first = seenInv.get(it.invoice_number);
      if (first && first !== c.claim_id)
        add("R4", "EXP-INV-03", `发票 ${it.invoice_number} 已在 ${first} 报销`);
      if (!first) seenInv.set(it.invoice_number, c.claim_id);
    }

    // R3 连号发票（EXP-INV-02）：单据内发票号连续（≥2）
    if (c.items.length >= 2) {
      const nums = c.items.map(x => invNum(x.invoice_number)).sort((a, b) => a - b);
      for (let i = 1; i < nums.length; i++)
        if (nums[i] === nums[i - 1] + 1) { add("R3", "EXP-INV-02", "存在连号发票，疑似拆分报销"); break; }
    }

    // R5 跨项目重复（EXP-OUT-01）：同 供应商+金额+期间 出现在不同项目
    for (const it of c.items) {
      const key = `${it.seller_name}|${it.amount}|${it.period || ""}`;
      if (!it.period) continue;
      const first = seenOut.get(key);
      if (first && first.project !== c.project)
        add("R5", "EXP-OUT-01", `供应商 ${it.seller_name} 同金额同期间已在项目 ${first.project} 结算`);
      if (!first) seenOut.set(key, { claim_id: c.claim_id, project: c.project });
    }

    // R8 红线（EXP-LIM-02 / EXP-LIM-03）
    if (c.amount_total >= AMT_LIMIT)
      add("R8", "EXP-LIM-02", `单笔 ${c.amount_total} 元 ≥ ${AMT_LIMIT} 元，强制人工专审`);
    if (c.claim_type === "outsourcing" && c.items.some(it => !approved.has(it.seller_name)))
      add("R8", "EXP-LIM-03", "存在清单外新供应商，首笔强制人工审核");

    const redline = hits.some(h => h.rule === "R8");
    perClaim.set(c.claim_id, { hits, redline });
  }

  const out = new Map();
  for (const c of dataset.claims) out.set(c.claim_id, perClaim.get(c.claim_id) || { hits: [], redline: false });
  return out;
}

module.exports = { evaluate, params: { CAP_NIGHT, CAP_PERSON, AMT_LIMIT, REQUIRE_ROSTER } };
