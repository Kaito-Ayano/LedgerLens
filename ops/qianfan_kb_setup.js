/* qianfan_kb_setup.js — 千帆 AppBuilder 知识库自动化供给（LedgerLens）
 * 契约 = 百度官方 app-builder SDK REST 实现（go/appbuilder/knowledge_base*.go，master@2026-12）。
 * 用法：QIANFAN_API_KEY=你的key node ops/qianfan_kb_setup.js
 * 步骤：查重→建库→上传《制度条款库.md》→轮询解析→检索测试（对照本地 recall 结果）。
 * 安全约定：key 只从环境变量读取，绝不写入文件/仓库/聊天记录。
 */
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const BASE = process.env.QIANFAN_BASE_URL || "https://qianfan.baidubce.com/v2";
const KB_NAME = "LedgerLens 制度条款库";
const DOC_PATH = path.join(__dirname, "..", "docs", "制度条款库.md");
const uuid = () => crypto.randomUUID();

function client() {
  const key = process.env.QIANFAN_API_KEY;
  if (!key) {
    console.error("缺少 QIANFAN_API_KEY（环境变量）。获取方式：千帆控制台 → API Key 管理 → 创建。");
    console.error("key 只放环境变量，绝不写入文件/仓库/聊天记录。");
    process.exit(1);
  }
  return { Authorization: "Bearer " + key, "Content-Type": "application/json" };
}

async function call(headers, url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  let json = {};
  try { json = JSON.parse(text); } catch (e) { json = { raw: text.slice(0, 300) }; }
  if (!res.ok) throw new Error("HTTP " + res.status + " " + url + " :: " + JSON.stringify(json).slice(0, 300));
  return json;
}

async function listKB(headers) {
  const json = await call(headers, BASE + "/knowledgeBase?Action=DescribeKnowledgeBases", {
    method: "POST", headers, body: JSON.stringify({ maxKeys: 50 }),
  });
  return (json.data || []).find(k => k.name === KB_NAME) || null;
}

async function createKB(headers) {
  const url = BASE + "/knowledgeBase?Action=CreateKnowledgeBase&clientToken=" + uuid();
  const json = await call(headers, url, {
    method: "POST", headers,
    body: JSON.stringify({ name: KB_NAME, description: "开支审核 AI 引用条款库（LedgerLens 合成演示制度，23 条参数化条款）" }),
  });
  return json;
}

async function uploadDoc(headers, kbId, docPath) {
  const url = BASE + "/knowledgeBase?Action=UploadDocuments&clientToken=" + uuid();
  const buf = fs.readFileSync(docPath);
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: "text/markdown" }), path.basename(docPath));
  fd.append("payload", JSON.stringify({ id: kbId, contentFormat: "raw_text" }));
  const res = await fetch(url, { method: "POST", headers: { Authorization: headers.Authorization }, body: fd });
  const text = await res.text();
  let json = {}; try { json = JSON.parse(text); } catch (e) { json = { raw: text.slice(0, 300) }; }
  if (!res.ok) throw new Error("上传失败 HTTP " + res.status + " :: " + JSON.stringify(json).slice(0, 300));
  return json; // {requestId, documentId}
}

async function describeDocs(headers, kbId) {
  return call(headers, BASE + "/knowledgeBase?Action=DescribeDocuments", {
    method: "POST", headers, body: JSON.stringify({ knowledgeBaseId: kbId, maxKeys: 10 }),
  });
}

async function pollReady(headers, kbId, maxSec) {
  const deadline = Date.now() + (maxSec || 90) * 1000;
  while (Date.now() < deadline) {
    const r = await describeDocs(headers, kbId);
    const docs = r.data || [];
    if (docs.length) {
      const st = docs.map(d => d.status);
      console.log("  [轮询] 文档状态：" + st.join(","));
      if (st.every(s => /available|enabled/i.test(s))) return docs;
    }
    await new Promise(r => setTimeout(r, 6000));
  }
  throw new Error("轮询超时：文档解析未就绪（console 中可手动查看状态）");
}

async function queryTest(headers, kbId, query) {
  return call(headers, BASE + "/knowledgebases/query", {
    method: "POST", headers,
    body: JSON.stringify({ query, knowledgebase_ids: [kbId], top: 3, rank_score_threshold: 0.1 }),
  });
}

async function main() {
  const headers = client();
  console.log("=== 千帆知识库供给（LedgerLens） ===");

  console.log("[1/4] 查重/建库");
  let kb = await listKB(headers);
  if (kb) { console.log("  已存在，复用：" + kb.name + " id=" + kb.id); }
  else {
    kb = await createKB(headers);
    console.log("  已创建：id=" + kb.id);
  }
  if (!kb.id) throw new Error("未取得 knowledgeBaseId：" + JSON.stringify(kb).slice(0, 300));

  console.log("[2/4] 上传《制度条款库.md》");
  const up = await uploadDoc(headers, kb.id, DOC_PATH);
  console.log("  documentId=" + (up.documentId || "?"));

  console.log("[3/4] 轮询解析状态");
  await pollReady(headers, kb.id, 90);

  console.log("[4/4] 检索测试（两条，对照本地 recall@3=100%）");
  for (const q of ["差旅住宿费报销标准上限", "发票抬头与税号必须一致"]) {
    const r = await queryTest(headers, kb.id, q);
    const chunks = (r.chunks || []).slice(0, 3).map(c => (c.document_name || "") + "#" + (c.chunk_id || "").slice(0, 8) + " score=" + (c.rank_score ?? c.retrieval_score));
    console.log("  Q: " + q);
    console.log("  Top3: " + (chunks.length ? chunks.join(" ｜ ") : JSON.stringify(r).slice(0, 200)));
  }

  console.log("\n=== 完成 ===");
  console.log("knowledgeBaseId=" + kb.id + "（记录下来，控制台建应用时挂载这个知识库）");
  console.log("下一步：控制台 AppBuilder 建应用 → 挂载该知识库 → 粘贴 docs/qianfan_prompt.txt 的系统提示词 → 用 qianfan_checklist.md 的三条用例测试 → 发布。");
}

main().catch(e => { console.error("失败:", e.message || e); process.exit(1); });
