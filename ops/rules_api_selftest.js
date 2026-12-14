/* rules_api_selftest.js — LedgerLens T1 规则引擎 HTTP 服务自测
 * 流程：fork 子进程启动 ops/rules_api.js → GET /health → POST CLM-0031（断言 R2 命中 EXP-TRV-01、处置 human_review）
 *       → POST CLM-0059（断言红线 R8 命中、处置 human_special）→ POST 非法 JSON（断言 400）→ 关闭子进程。
 * 退出码 0=全部通过；1=存在失败。全程不残留常驻进程。
 * 用法：node ops/rules_api_selftest.js
 */
"use strict";

const { spawn } = require("child_process");
const path = require("path");
const { forge } = require("../forge/forge_expenses.js");

const CHILD = path.join(__dirname, "rules_api.js");
const BASE = "http://127.0.0.1:7777";
let child = null;
let failed = 0;

const ok = (cond, label) => { console.log((cond ? "[通过] " : "[失败] ") + label); if (!cond) failed++; };

function waitHealth(tries) {
  return fetch(BASE + "/health").then(r => r.json()).catch(_ =>
    tries > 0 ? new Promise(r => setTimeout(r, 300)).then(() => waitHealth(tries - 1)) : Promise.reject(new Error("health 超时")));
}

(async () => {
  /* 沙箱环境不使用 IPC 管道：stdio:'ignore' 直接派生服务子进程，就绪与否由 /health 轮询判定 */
  child = spawn(process.execPath, [CHILD], { stdio: "ignore" });
  child.on("error", e => { console.error("[自测异常] 服务进程启动失败:", e.message || e); process.exit(1); });
  const health = (await waitHealth(30));
  ok(health.ok === true, "GET /health 返回 {ok:true}");

  const ds = forge();
  const post = (payload) => fetch(BASE + "/evaluate", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  }).then(r => Promise.all([r.status, r.json()]));

  /* 用例1：CLM-0031 超差旅标准 → 断言 R2 命中 + human_review */
  const c31 = ds.claims.find(c => c.claim_id === "CLM-0031");
  const [s1, j1] = await post(c31);
  const r1 = j1.results && j1.results[0];
  ok(s1 === 200, "POST /evaluate CLM-0031 返回 200");
  ok(!!(r1 && r1.rule_hits.some(h => h.rule === "R2" && h.clause_id === "EXP-TRV-01")), "CLM-0031 断言：命中 R2/EXP-TRV-01（住宿 641 元/晚 > 500 元/晚）");
  ok(!!(r1 && r1.final.action === "human_review"), "CLM-0031 断言：融合处置 = human_review");

  /* 用例2：CLM-0059 清单外新供应商红线 → 断言 R8 命中 + human_special */
  const c59 = ds.claims.find(c => c.claim_id === "CLM-0059");
  const [s2, j2] = await post(c59);
  const r2 = j2.results && j2.results[0];
  ok(s2 === 200 && !!(r2 && r2.rule_hits.some(h => h.rule === "R8" && h.clause_id === "EXP-LIM-03")), "CLM-0059 断言：命中红线 R8/EXP-LIM-03（清单外新供应商）");
  ok(!!(r2 && r2.final.action === "human_special"), "CLM-0059 断言：融合处置 = human_special（红线永不自动化）");

  /* 用例3：批量请求（CLM-0031 + CLM-0046 + CLM-0059）→ 200 且 3 条结果 */
  const [s3, j3] = await post({ claims: [c31, ds.claims.find(c => c.claim_id === "CLM-0046"), c59] });
  ok(s3 === 200 && j3.results.length === 3, "批量请求 3 张单据返回 3 条结果");

  /* 用例4：非法 JSON → 400；空 claims → 400 */
  const bad = await fetch(BASE + "/evaluate", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not-json" });
  ok(bad.status === 400, "非法 JSON 返回 400");
  const [s4] = await post({ claims: [] });
  ok(s4 === 400, "空 claims 返回 400");
})().then(() => {
  if (child) child.kill();
  console.log(failed ? `[自测结束] ${failed} 项失败` : "[自测结束] 全部通过");
  process.exit(failed ? 1 : 0);
}).catch(e => {
  if (child) child.kill();
  console.error("[自测异常]", e.message || e);
  process.exit(1);
});
