/* deepseek_adapter.js — LedgerLens 真实 LLM 意见层适配器
 * 用法：DEEPSEEK_API_KEY=你的key node run.js --live
 * 安全约定：key 只放环境变量，绝不写入代码/仓库/聊天记录。
 * 模型：deepseek-v4-pro（已确认支持 JSON Output；OCR/Vision 为生产化路线图预留）。
 */
"use strict";

const BASE_URL = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-v4-pro";

function createOpinionProvider(opts) {
  opts = opts || {};
  const key = opts.apiKey || process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error("缺少 DEEPSEEK_API_KEY（环境变量）。key 只放环境变量，绝不入库、绝不进聊天记录。");

  return async function opinionProvider(claim, hits, clauses) {
    const t0 = Date.now();
    const sys = "你是企业开支审核 AI 助理（岗位=审核助理，最终结论由人工签批）。"
      + '只输出 JSON：{"verdict":"pass_suggest|reject_suggest","reasons":["..."],"cited":["条款号"]}。'
      + "reasons 必须引用给出的条款编号与原文要点，不得虚构条款；红线事项一律 reject_suggest。";
    const user = JSON.stringify({
      claim: { claim_id: claim.claim_id, claim_type: claim.claim_type, submit_date: claim.submit_date, amount_total: claim.amount_total, items: claim.items },
      rule_engine_hits: hits,
      policy_clauses: clauses.map(c => ({ id: c.id, title: c.title, text: c.text })),
    });
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(BASE_URL + "/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
          body: JSON.stringify({
            model: MODEL,
            messages: [{ role: "system", content: sys }, { role: "user", content: user }],
            response_format: { type: "json_object" },
            temperature: 0, stream: false,
          }),
        });
        if (!res.ok) throw new Error("HTTP " + res.status + " " + (await res.text()).slice(0, 160));
        const data = await res.json();
        const parsed = JSON.parse(data.choices[0].message.content);
        parsed.source = MODEL; parsed.latency_ms = Date.now() - t0;
        return parsed;
      } catch (e) {
        if (attempt === 2) throw e;
      }
    }
  };
}

module.exports = { createOpinionProvider, MODEL };
