/* forge_expenses.js — LedgerLens S1 合成报销数据发生器
 * 契约 = 《LedgerLens 规格说明书》v0.1 §2。确定性：mulberry32 种子 20261214，同种子同输出。
 * 输出：60 张结构化报销单（30 干净 / 30 植入问题），每张带 ground-truth 标注。
 * 植入问题类型与期望条款（RAG recall@3 的裁判依据）一一对应。
 */
"use strict";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const COMPANY_NAME = "厦门示例科技有限公司";
const COMPANY_TAX = "91350200MA0000000X";
const APPROVED_VENDORS = ["启明软件服务", "恒瑞美术外包", "云途数据服务", "卓悦人力资源", "百川测试服务", "星驰设计工作"];

const PROBLEM_TYPES = {
  R2_TRAVEL:  { rule: "R2", clause: "EXP-TRV-01", query: "住宿 超标 差旅 标准" },
  R2_ENT:     { rule: "R2", clause: "EXP-ENT-01", query: "招待 人均 名单" },
  R1:         { rule: "R1", clause: "EXP-INV-01", query: "发票 抬头 税号 不一致" },
  R3:         { rule: "R3", clause: "EXP-INV-02", query: "连号 拆分 发票" },
  R4:         { rule: "R4", clause: "EXP-INV-03", query: "重复 报销 拦截" },
  R5:         { rule: "R5", clause: "EXP-OUT-01", query: "外包 跨项目 重复 计费" },
  R6:         { rule: "R6", clause: "EXP-GEN-01", query: "日期 逻辑 矛盾" },
  R7:         { rule: "R7", clause: "EXP-ACC-01", query: "科目 错配 一致性" },
  R8_AMT:     { rule: "R8", clause: "EXP-LIM-02", query: "单笔 大额 转人工 专审" },
  R8_VEN:     { rule: "R8", clause: "EXP-LIM-03", query: "新供应商 首笔 资质 核验" },
};

function pad(n, w) { return String(n).padStart(w, "0"); }
function fmtDay(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1, 2) + "-" + pad(d.getDate(), 2); }
function makeTax(rand) {
  let s = "91";
  const cs = "0123456789ABCDEFGHJKLMNPQRTUWXY";
  for (let i = 0; i < 16; i++) s += cs[Math.floor(rand() * cs.length)];
  return s;
}

function forge() {
  const rand = mulberry32(20261214);
  const claims = [];
  let invSeq = 1000000; // 发票号计数器：干净单据间隔 ≥3，保证不出现意外连号
  const nextInv = () => { invSeq += 3 + Math.floor(rand() * 40); return "INV" + invSeq; };
  const submit = (d) => { const dt = new Date(2026, 10, 1); dt.setDate(dt.getDate() + d); return fmtDay(dt); };
  let idSeq = 0;
  const newClaim = (submitter, project, claimType, submitOffset, budgetLine) => {
    idSeq++;
    const c = { claim_id: "CLM-" + pad(idSeq, 4), submitter, project, claim_type: claimType,
      submit_date: submit(submitOffset), budget_line: budgetLine, items: [], labels: { problems: [], expected_action: "auto_pass" } };
    claims.push(c);
    return c;
  };
  const addItem = (c, type, extra) => {
    const it = Object.assign({ type, invoice_number: nextInv(), issue_date: c.submit_date,
      seller_name: "通用商行" + Math.floor(rand() * 90 + 10), seller_tax_id: makeTax(rand),
      buyer_name: COMPANY_NAME, buyer_tax_id: COMPANY_TAX }, extra);
    c.items.push(it); return it;
  };
  const sum = (c) => { c.amount_total = Math.round(c.items.reduce((s, x) => s + (x.amount || 0), 0) * 100) / 100; };

  /* ---- 30 张干净单据（CLM-0001~0030，11-01 起陆续提交） ---- */
  for (let i = 0; i < 30; i++) {
    const kind = i % 4;
    if (kind === 0) { // 差旅：住宿(≤500/晚)+交通
      const c = newClaim("EMP-" + pad(i % 8 + 1, 2), "PRJ-" + "ABC"[i % 3], "travel", i, "travel_PRJ-" + "ABC"[i % 3]);
      const nights = 1 + Math.floor(rand() * 3);
      const hotel = addItem(c, "hotel", { city_tier: "一线", nights, unit_price: 280 + Math.floor(rand() * 210), amount: 0 });
      hotel.amount = hotel.unit_price * hotel.nights;
      const t = addItem(c, "train", { amount: 120 + Math.floor(rand() * 500) });
      t.amount = 120 + Math.floor(rand() * 500);
      sum(c);
    } else if (kind === 1) { // 招待：人均 ≤200 且附名单
      const c = newClaim("EMP-" + pad(i % 8 + 1, 2), "PRJ-" + "ABC"[i % 3], "entertain", i, "entertain_PRJ-" + "ABC"[i % 3]);
      const persons = 3 + Math.floor(rand() * 6);
      const per = 120 + Math.floor(rand() * 75);
      addItem(c, "meals", { persons, per_person: per, roster: true, amount: persons * per });
      sum(c);
    } else if (kind === 2) { // 外包：核准供应商清单内
      const c = newClaim("EMP-" + pad(i % 8 + 1, 2), "PRJ-" + "ABC"[i % 3], "outsourcing", i, "outsourcing_PRJ-" + "ABC"[i % 3]);
      addItem(c, "service", { seller_name: APPROVED_VENDORS[i % APPROVED_VENDORS.length], period: "2026-10", amount: 2000 + Math.floor(rand() * 38000) });
      sum(c);
    } else { // 办公：小额
      const c = newClaim("EMP-" + pad(i % 8 + 1, 2), "PRJ-" + "ABC"[i % 3], "office", i, "office_PRJ-" + "ABC"[i % 3]);
      addItem(c, "supplies", { amount: 80 + Math.floor(rand() * 900) });
      sum(c);
    }
  }

  /* ---- 30 张问题单据（CLM-0031~0060，12 月提交，时间序在干净单之后） ---- */
  const P = PROBLEM_TYPES;
  const plant = (c, type) => { c.labels.problems.push(type); c.labels.expected_action = (P[type].rule === "R8") ? "human_special" : "human_review"; c.labels.expected_clause = P[type].clause; };
  let pi = 0;
  const newProblem = (claimType, budgetLine) => newClaim("EMP-" + pad((pi++ % 8) + 1, 2), "PRJ-D", claimType, 30 + pi, budgetLine);

  // 5 × 超差旅标准（R2）
  for (let i = 0; i < 5; i++) {
    const c = newProblem("travel", "travel_PRJ-D");
    const hotel = addItem(c, "hotel", { city_tier: "一线", nights: 2, unit_price: 560 + Math.floor(rand() * 120), amount: 0 });
    hotel.amount = hotel.unit_price * hotel.nights;
    sum(c); plant(c, "R2_TRAVEL");
  }
  // 4 × 招待违规（R2）：2 超人均 + 2 缺名单
  for (let i = 0; i < 2; i++) {
    const c = newProblem("entertain", "entertain_PRJ-D");
    const persons = 4 + Math.floor(rand() * 4);
    addItem(c, "meals", { persons, per_person: 260 + Math.floor(rand() * 90), roster: true, amount: persons * 300 });
    sum(c); plant(c, "R2_ENT");
  }
  for (let i = 0; i < 2; i++) {
    const c = newProblem("entertain", "entertain_PRJ-D");
    const persons = 3 + Math.floor(rand() * 5);
    addItem(c, "meals", { persons, per_person: 150 + Math.floor(rand() * 40), roster: false, amount: persons * 170 });
    sum(c); plant(c, "R2_ENT");
  }
  // 4 × 抬头/税号不符（R1）
  for (let i = 0; i < 4; i++) {
    const c = newProblem("office", "office_PRJ-D");
    const it = addItem(c, "supplies", { amount: 200 + Math.floor(rand() * 800) });
    it.buyer_tax_id = makeTax(rand); // 错误税号
    sum(c); plant(c, "R1");
  }
  // 2 × 连号发票（R3）：单张单据内 3 个连号发票号
  for (let i = 0; i < 2; i++) {
    const c = newProblem("travel", "travel_PRJ-D");
    const base = invSeq + 2;
    for (let k = 0; k < 3; k++) addItem(c, "taxi", { invoice_number: "INV" + (base + k), amount: 45 + Math.floor(rand() * 120) });
    invSeq = base + 3;
    sum(c); plant(c, "R3");
  }
  // 3 × 重复报销（R4）：复用此前干净单据的发票号
  for (let i = 0; i < 3; i++) {
    const victim = claims[Math.floor(rand() * 30)];
    const c = newProblem("office", "office_PRJ-D");
    const it = addItem(c, "supplies", { amount: 100 + Math.floor(rand() * 500) });
    it.invoice_number = victim.items[0].invoice_number;
    sum(c); plant(c, "R4");
  }
  // 3 × 跨项目重复（R5）：与既有干净外包单同 供应商+金额+期间、换项目
  const outClean = claims.filter(c => c.claim_type === "outsourcing");
  for (let i = 0; i < 3; i++) {
    const partner = outClean[i % outClean.length];
    const c = newProblem("outsourcing", "outsourcing_PRJ-D");
    const it = addItem(c, "service", { seller_name: partner.items[0].seller_name, period: partner.items[0].period, amount: partner.items[0].amount });
    it.invoice_number = nextInv(); // 发票号不同 → 只有 R5 命中，避免与 R4 混淆
    sum(c); plant(c, "R5");
  }
  // 3 × 日期逻辑（R6）：开票晚于提交
  for (let i = 0; i < 3; i++) {
    const c = newProblem("travel", "travel_PRJ-D");
    const t = addItem(c, "train", { amount: 150 + Math.floor(rand() * 400) });
    const d = new Date(c.submit_date); d.setDate(d.getDate() + 3);
    t.issue_date = fmtDay(d);
    sum(c); plant(c, "R6");
  }
  // 2 × 科目错配（R7）：打车票挂会议费
  for (let i = 0; i < 2; i++) {
    const c = newProblem("office", "meeting_PRJ-D");
    addItem(c, "taxi", { amount: 60 + Math.floor(rand() * 200) });
    sum(c); plant(c, "R7");
  }
  // 2 × 红线：单笔 ≥5 万（R8）
  for (let i = 0; i < 2; i++) {
    const c = newProblem("outsourcing", "outsourcing_PRJ-D");
    addItem(c, "service", { seller_name: APPROVED_VENDORS[i % APPROVED_VENDORS.length], period: "2026-11", amount: 52000 + Math.floor(rand() * 30000) });
    sum(c); plant(c, "R8_AMT");
  }
  // 2 × 红线：清单外新供应商（R8）
  for (let i = 0; i < 2; i++) {
    const c = newProblem("outsourcing", "outsourcing_PRJ-D");
    addItem(c, "service", { seller_name: "新宇互动传媒" + (i + 1), period: "2026-11", amount: 8000 + Math.floor(rand() * 20000) });
    sum(c); plant(c, "R8_VEN");
  }

  return { company: { name: COMPANY_NAME, tax_id: COMPANY_TAX }, approved_vendors: APPROVED_VENDORS, claims };
}

module.exports = { forge, PROBLEM_TYPES };
