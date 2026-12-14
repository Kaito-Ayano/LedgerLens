/* llm_adapter.js — LedgerLens 意见层统一适配器
 * 契约 = 《LedgerLens 规格说明书》v0.1 §4.4。
 * 提供方自动选择：QIANFAN_API_KEY（千帆 v2，OpenAI 兼容）优先，其次 DEEPSEEK_API_KEY。
 * 安全约定：key 只从环境变量 / ledgerlens/.env 读取，绝不写入文件/仓库/聊天记录。
 */
"use strict";

const fs = require("fs");
const path = require("path");

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.+)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

const SYS = "你是企业开支审核 AI 助理（岗位=审核助理，最终结论由人工签批）。"
  + '只输出 JSON：{"verdict":"pass_suggest|reject_suggest","reasons":["..."],"cited":["条款号"]}。'
  + "reasons 必须引用给出的条款编号与原文要点，不得虚构条款；红线事项一律 reject_suggest。";

function buildUser(claim, hits, clauses) {
  return JSON.stringify({
    claim: { claim_id: claim.claim_id, claim_type: claim.claim_type, submit_date: claim.submit_date, amount_total: claim.amount_total, items: claim.items },
    rule_engine_hits: hits,
    policy_clauses: clauses.map(c => ({ id: c.id, title: c.title, text: c.text })),
  });
}

function createOpinionProvider() {
  loadEnv();
  let key = process.env.QIANFAN_API_KEY;
  let providerName = "qianfan";
  let base = "https://qianfan.baidubce.com/v2";
  let models = ["ernie-5.5-flash-preview", "deepseek-v4-pro"];
  if (!key && process.env.DEEPSEEK_API_KEY) {
    key = process.env.DEEPSEEK_API_KEY;
    providerName = "deepseek";
    base = "https://api.deepseek.com";
    models = ["deepseek-v4-pro"];
  }
  if (!key) throw new Error("缺少 QIANFAN_API_KEY 或 DEEPSEEK_API_KEY（环境变量 / ledgerlens/.env）。");

  let resolved = null, lastErr = null;

  async function callModel(model, user) {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: SYS }, { role: "user", content: user }],
        max_tokens: 1500,
        temperature: 0, stream: false,
      }),
    });
    if (!res.ok) throw new Error("HTTP " + res.status + " " + (await res.text()).slice(0, 160));
    const data = await res.json();
    let content = (data.choices[0].message.content || "").trim();
    content = content.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    return JSON.parse(content);
  }

  async function opinion(claim, hits, clauses) {
    const t0 = Date.now();
    const user = buildUser(claim, hits, clauses);
    let parsed = null;
    if (resolved) {
      parsed = await callModel(resolved, user);
    } else {
      for (const model of models) {
        try { parsed = await callModel(model, user); resolved = model; break; }
        catch (e) { lastErr = e; }
      }
      if (!parsed) throw (lastErr || new Error("所有模型均调用失败"));
    }
    parsed.source = providerName + ":" + (resolved || models[0]);
    parsed.latency_ms = Date.now() - t0;
    return parsed;
  }

  function describe() {
    return providerName + (resolved ? ":" + resolved : ":pending");
  }

  const fn = opinion;
  fn.describe = describe;
  return fn;
}

module.exports = { createOpinionProvider, loadEnv };
