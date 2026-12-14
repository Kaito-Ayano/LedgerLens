/* vendor_preflight.js — LedgerLens S2 供应商红线预检
 * 契约 = 《LedgerLens 规格说明书》v0.1 §6。
 * v1 数据源：vendor_registry.json（公开页面导出结构的仿真数据）；生产版替换为爱企查开放 API 适配器，接口不变。
 * 红线：EXP-LIM-03（清单外新供应商首笔）、EXP-LIM-04（关联方交易）——命中一律强制人工，不进自动通道。
 * 输出同时给 ECharts 力导向图（nodes/links，与 Sentinel 图谱同构）。
 */
"use strict";

const fs = require("fs");
const path = require("path");
const pack = require("../policy_expense.js").packs.expense;
const byId = {}; for (const c of pack) byId[c.id] = c;

const REG = JSON.parse(fs.readFileSync(path.join(__dirname, "vendor_registry.json"), "utf8"));
const VENDORS = REG.vendors;
const now = new Date();

function findVendor(name) { return VENDORS.find(v => v.name === name) || null; }

function buildGraph(v, company, flags) {
  const nodes = [
    { name: company.name, category: 0, symbol: "rect", symbolSize: 34, itemStyle: { color: "#86bc25" } },
    { name: v.name, category: 1, symbol: "rect", symbolSize: 30, itemStyle: { color: flags.length ? "#d9534f" : "#6f9fd8" } },
  ];
  const links = [{ source: company.name, target: v.name, lineStyle: { width: 2 } }];
  const riskLinks = [];
  for (const s of v.shareholders) {
    const insider = company.insiders.includes(s.name);
    nodes.push({ name: s.name, category: 2, symbol: "circle", symbolSize: insider ? 24 : 18,
      itemStyle: { color: insider ? "#d9534f" : "#8b7fd0" } });
    links.push({ source: s.name, target: v.name, lineStyle: insider ? { color: "#d9534f", width: 2.5 } : {} });
    if (insider) riskLinks.push(s.name);
    if (company.directors.includes(s.name) && !company.legal_rep.includes(s.name)) {
      nodes.push({ name: s.name + "（本公司董事）", category: 3, symbol: "diamond", symbolSize: 20, itemStyle: { color: "#d9534f" } });
      links.push({ source: s.name + "（本公司董事）", target: s.name });
    }
  }
  // 跨供应商股东/法人重名 → 集团/关联提示
  const others = VENDORS.filter(x => x.name !== v.name);
  const persons = new Set([v.legal_rep, ...v.shareholders.map(s => s.name)]);
  for (const o of others) {
    const overlap = [o.legal_rep, ...o.shareholders.map(s => s.name)].filter(n => persons.has(n));
    for (const n of overlap) {
      const label = n + "（与" + o.name + "重叠）";
      nodes.push({ name: label, category: 3, symbol: "circle", symbolSize: 14, itemStyle: { color: "#e6b450" } });
      links.push({ source: label, target: n, lineStyle: { type: "dashed", color: "#e6b450" } });
      links.push({ source: label, target: o.name, lineStyle: { type: "dashed", color: "#e6b450" } });
    }
  }
  return {
    nodes, links, riskLinks,
    tooltip: { riskLinks: riskLinks.length ? "存在与本公司 insiders 的股权/人事路径：" + riskLinks.join("、") : "" },
  };
}

function preflight(vendorName, claim) {
  const v = findVendor(vendorName);
  const company = REG.company;
  const flags = [];
  if (!v) {
    flags.push({ clause: byId["EXP-LIM-03"].id, level: "redline", detail: "供应商不在本地注册库，按新供应商首笔处理（生产版接爱企查 API 实时核验）" });
    return { vendor: { name: vendorName }, flags, action: "redline_new", graph: buildGraph({ name: vendorName, shareholders: [], legal_rep: "" }, company, flags) };
  }
  const months = (now - new Date(v.established)) / (1000 * 60 * 60 * 24 * 30);
  if (!v.in_house_registry)
    flags.push({ clause: byId["EXP-LIM-03"].id, level: "redline", detail: "清单外新供应商，首笔强制人工审核" });
  if (v.legal_rep && company.insiders.includes(v.legal_rep))
    flags.push({ clause: byId["EXP-LIM-04"].id, level: "redline", detail: `法人 ${v.legal_rep} 为本公司董事/内部人 → 关联方交易，禁入自动通道` });
  for (const s of v.shareholders)
    if (company.insiders.includes(s.name))
      flags.push({ clause: byId["EXP-LIM-04"].id, level: "redline", detail: `股东 ${s.name}（持股 ${s.pct}%）为本公司内部人 → 关联方交易` });
  if (months < 6)
    flags.push({ clause: byId["EXP-LIM-03"].id, level: "warn", detail: `供应商成立不足 6 个月（${v.established} 注册），资质核验从严` });
  const others = VENDORS.filter(x => x.name !== v.name);
  const persons = new Set([v.legal_rep, ...v.shareholders.map(s => s.name)]);
  for (const o of others)
    if ([o.legal_rep, ...o.shareholders.map(s => s.name)].some(n => persons.has(n)))
      flags.push({ clause: byId["EXP-LIM-04"].id, level: "warn", detail: `与 ${o.name} 存在股东/法人重叠，需人工确认是否同一主体` });

  const redline = flags.some(f => f.level === "redline");
  return {
    vendor: v, flags,
    action: redline ? "human_special" : (flags.length ? "human_review" : "auto_pass"),
    basis: redline ? byId["EXP-LIM-03"].id + "/" + byId["EXP-LIM-04"].id : null,
    graph: buildGraph(v, company, flags),
    claim_ref: claim ? claim.claim_id : null,
  };
}

/* CLI：node s2/vendor_preflight.js <供应商名> */
if (require.main === module) {
  const name = process.argv[2] || "新宇互动传媒1";
  const r = preflight(name);
  console.log(`===== 供应商红线预检：${name} =====`);
  console.log(`处置建议：${r.action}`);
  for (const f of r.flags) console.log(`  [${f.level.toUpperCase()}] ${f.clause} ${f.detail}`);
  console.log(`图谱：${r.graph.nodes.length} 节点 / ${r.graph.links.length} 边`);
  const demoPath = path.join(__dirname, "vendor_graph_data.js");
  const all = {};
  for (const v of VENDORS) all[v.name] = preflight(v.name);
  fs.writeFileSync(demoPath, "window.__VENDOR_PREFLIGHT__ = " + JSON.stringify(all) + ";", "utf8");
  console.log("[demo数据] " + demoPath);
}

module.exports = { preflight, registry: REG };
