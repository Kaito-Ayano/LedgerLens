# 千帆 AppBuilder 接入清单（15–30 分钟，需你的百度智能云账号）

> 目标：把本地已跑通的 LedgerLens 三段式，长到百度自家的 Agent 平台上（知识库托管 RAG + 插件编排）。
> 路线 A 零代码 15 分钟出效果；路线 B 插件化 30 分钟，把本地规则引擎接进去。

## 准备（5 分钟）
- [ ] 注册/登录 [百度智能云](https://cloud.baidu.com) → 实名认证
- [ ] 进入 千帆大模型平台 → **AppBuilder**（新用户有免费体验额度）
- [ ] 先在本地执行 `node ops/export_policy_md.js`，得到 `docs/制度条款库.md`（上传件）

## 路线 A：知识库 + 编排（约 15 分钟，零代码）
- [ ] AppBuilder → 创建应用「LedgerLens 开支审核助理」
- [ ] 挂载**知识库**：上传 `docs/制度条款库.md`（向量检索自动生成 = 平台托管 RAG）
- [ ] 编排提示词（角色=审核助理；输出 JSON：verdict/reasons/cited；**必须引用条款编号**；红线事项一律建议转人工）
- [ ] 测试集：把 `runs/run-*.json` 里 3 张问题单的 items 粘贴给 Agent，验证它引用了正确条款（对照 run 文件里的 rag_refs）
- [ ] 发布（公开链接或私有），截图/录屏

## 路线 B：自定义插件挂本地规则引擎（约 30 分钟）
- [ ] 本地起服务：`node ops/rules_api.js`（待实现：把 rules.evaluate 包成 HTTP POST /evaluate）
- [ ] 内网穿透（cpolar/ngrok 等）获得公网 URL
- [ ] AppBuilder → 组件/插件 → 新建自定义插件，指向公网 URL，描述输入输出 schema
- [ ] 编排：用户输入 → 插件（规则命中）→ 知识库（条款原文）→ LLM 意见 → 输出 JSON + 人工复核提示
- [ ] 回归验证：同一批测试单，比对千帆版输出与本地 run 结果的一致性

## 验收标准
- [ ] 知识库检索能返回正确条款（对标本地 RAG recall@3 = 100%）
- [ ] 红线单（CLM-0057/0058/0059/0060）在千帆版中同样建议转人工
- [ ] 录屏 90 秒：输入单据 → 条款引用 → 红线转人工（与 Sentinel media/demo-90s.mp4 同规格）
