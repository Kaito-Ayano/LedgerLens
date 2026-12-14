/* rules_api.js — LedgerLens S1 规则引擎 HTTP 服务（零依赖，Node 内置 http 模块）
 * 契约 = 《LedgerLens 规格说明书》v0.1 §3/§4。
 * 用途：供千帆 AppBuilder 路线B自定义插件调用；生产部署需内网穿透 + 鉴权（本服务仅监听 127.0.0.1，无任何鉴权层）。
 *
 * 接口：
 *   GET  /health    → {"ok":true}
 *   POST /evaluate  → 请求体 = 单个报销单对象 / 报销单数组 / {"claims":[...]}（forge 输出 schema）
 *                     可选字段：company {name,tax_id}、approved_vendors [string]（缺省用 forge 种子数据默认值）
 *                     响应 = {"ok":true,"meta":{...},"results":[{claim_id,rule_hits,rag_refs,llm_opinion,final,audit_trail}]}
 *                     其中 rule_hits=规则命中，final=融合处置（human_special/human_review/auto_pass），llm_opinion 为确定性 MOCK 意见层。
 *
 * 注意：跨单规则（R4 重复报销 / R5 跨项目重复计费）仅在"同一次请求的批内"判定；跨请求的历史比对需对接方合并传入或后续接入轨迹库。
 * 错误：JSON 解析失败/缺少 claim_id 或 items → 400；路径不存在 → 404；方法不允许 → 405；体积超限 → 413；内部异常 → 500。
 * 用法：node ops/rules_api.js   （Ctrl+C 退出；自测见 ops/rules_api_selftest.js）
 */
"use strict";

const http = require("http");
const rules = require("../rules/rules.js");
const { fuse } = require("../judge/fuse.js");
const { forge } = require("../forge/forge_expenses.js");

const HOST = "127.0.0.1";
const PORT = 7777;
const MAX_BODY = 5 * 1024 * 1024; // 5MB 请求体上限

/* forge() 为确定性种子数据，仅取其公司登记与核准供应商清单作为缺省上下文 */
const DEFAULT_CTX = forge();
const DEFAULT_COMPANY = DEFAULT_CTX.company;
const DEFAULT_VENDORS = DEFAULT_CTX.approved_vendors;

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

/* 归一化请求体：单对象 / 数组 / {claims:[...]} → 报销单数组；不合法返回 null（由调用方回 400） */
function normalizeClaims(body) {
  let claims = null;
  if (Array.isArray(body)) claims = body;
  else if (body && Array.isArray(body.claims)) claims = body.claims;
  else if (body && typeof body === "object" && body.claim_id) claims = [body];
  if (!claims) return null;
  for (const c of claims)
    if (!c || typeof c !== "object" || !c.claim_id || !Array.isArray(c.items)) return null;
  return claims;
}

async function handleEvaluate(req, res) {
  const chunks = [];
  let size = 0;
  let aborted = false;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) { aborted = true; break; }
    chunks.push(chunk);
  }
  if (aborted) return json(res, 413, { ok: false, error: "请求体超过 5MB 上限" });

  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "null"); }
  catch (e) { return json(res, 400, { ok: false, error: "请求体不是合法 JSON：" + e.message }); }

  const claims = normalizeClaims(body);
  if (!claims) return json(res, 400, { ok: false, error: "请求体须为单个报销单对象、报销单数组或 {claims:[...]}，且每单含 claim_id 与 items 数组" });
  if (!claims.length) return json(res, 400, { ok: false, error: "claims 为空" });

  const company = (body && body.company) || DEFAULT_COMPANY;
  const approved = (body && body.approved_vendors) || DEFAULT_VENDORS;

  /* 确定性规则引擎 R1–R8（参数来自 policy_expense.js 条款包） */
  const ruleResults = rules.evaluate({ claims }, company, approved);

  /* 融合层：规则命中 + RAG 条款引用 + MOCK 意见 + 处置路由（红线→human_special） */
  const results = [];
  for (const c of claims) {
    try { results.push(await fuse(c, ruleResults.get(c.claim_id), {})); }
    catch (e) { return json(res, 500, { ok: false, error: "单据 " + c.claim_id + " 融合失败：" + (e.message || e) }); }
  }

  json(res, 200, {
    ok: true,
    meta: {
      kernel: "rules-r1-r8@v0.1",
      llm: "MOCK",
      n: claims.length,
      note: "跨单规则（R4/R5）仅在同请求批内判定；本服务为审核助理意见输出，最终结论以人工签批为准",
    },
    results,
  });
}

function createApp() {
  return http.createServer((req, res) => {
    const url = (req.url || "/").split("?")[0];
    try {
      if (url === "/health" && req.method === "GET") return json(res, 200, { ok: true });
      if (url === "/evaluate") {
        if (req.method !== "POST") {
          res.setHeader("Allow", "POST");
          return json(res, 405, { ok: false, error: "仅支持 POST /evaluate" });
        }
        return handleEvaluate(req, res).catch(e => json(res, 500, { ok: false, error: "内部异常：" + (e.message || e) }));
      }
      json(res, 404, { ok: false, error: "路径不存在，可用：GET /health、POST /evaluate" });
    } catch (e) {
      json(res, 500, { ok: false, error: "内部异常：" + (e.message || e) });
    }
  });
}

if (require.main === module) {
  const server = createApp();
  server.on("error", e => { console.error("[rules_api] 启动失败:", e.message || e); process.exit(1); });
  server.listen(PORT, HOST, () => {
    console.log(`[rules_api] LedgerLens 规则引擎 HTTP 服务已启动：http://${HOST}:${PORT}（GET /health | POST /evaluate）`);
    console.log("[rules_api] 供千帆 AppBuilder 路线B自定义插件调用；生产需内网穿透+鉴权。");
  });
  process.on("SIGINT", () => { server.close(() => process.exit(0)); });
}

/* Node / 测试双端导出 */
module.exports = { createApp, HOST, PORT };
