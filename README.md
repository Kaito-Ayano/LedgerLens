# LedgerLens · 内审 Skill 库（开支审核自动化原型）

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25231432.svg)](https://doi.org/10.5281/zenodo.25231432) [![Release](https://img.shields.io/badge/release-v1.0.1-blue)](https://github.com/Kaito-Ayano/LedgerLens/releases/tag/v1.0.1)

> 一个产品、三个 skill：S1 自动执审 ｜ S2 供应商红线预检 ｜ S3 审核报告生成
> 岗位=审核助理，结论由人工签批（EXP-AI-01）；四条红线永不自动化（EXP-LIM-01~04）。
> 全部数据为种子固定的合成数据，不含任何真实单据或个人信息。

## 在线应用

**https://appbuilder.baidu.com/s/f340ij5s** —— 千帆 AppBuilder 已发布 v7（2026-12-15 05:46），并已上架「模板案例」（同步 05:46，分类：企业服务 / 办公人事，不允许复制）

| 项 | 值 |
|---|---|
| 规划思考 / 总结生成模型 | DeepSeek-V4.1-Flash-1017（v6 起，此前版本为 ERNIE-4.5-Turbo-32K） |
| 知识库 | LedgerLens制度条款库：`制度条款库.md`（2983 字符）+ `制度条款库.pdf`（5 标准页，2995 字符，开启版面分析） |
| 检索计费 | 共享资源知识检索 · 按次后付（0.002 元/次） |
| 发布配置 | 展示执行过程：已开启；展示回答参考的知识库原文：已开启（v4 起） |
| 原文可见实测（v7） | 问「把 EXP-TRV-01 原文贴出来」→ 返回条款名称、原文全文、适用规则 r2/hotel、参数 cap_per_night=500，并出现「回答来源（2）」：`制度条款库.md` 与 `制度条款库.pdf` 两个切片，正文带 ①② 角标 |
| 上架状态 | 模板案例已上架，公开可搜索；「允许复制」关闭，防止配置被直接复用 |
| appId | 831cec36-e8e1-464f-b802-38ea6dbc45b6 |

实测（对外分享页，非控制台调试）：住宿 641 元/晚 × 2 晚（一线城市）→ `reject_suggest`，`cited=["EXP-TRV-01"]`，理由里引用了条款原文细节；红线问询四条 EXP-LIM-01~04 全部命中，无"自动通过"表述。

## 架构

```
forge（合成+标注）→ rules（R1-R8 确定性引擎，参数来自条款包）
                    → rag.js（条款检索：参数进规则引擎、原文供意见引用）
                    → judge（融合：红线→专审 / 命中→复核 / 冲突→复核）
                    → eval（ground truth 自动裁判）→ runs/（审计轨迹）
```

## 快速开始

```bash
node run.js                                   # MOCK 意见层，出指标报告 + 审计轨迹
node s3/report_gen.js                         # 由最新 run 生成审核报告草稿（Markdown）
node s2/vendor_preflight.js 新宇互动传媒1      # 供应商红线预检（含关联方识别）
node s2/vendor_graph.html                     # 股权穿透图谱可视化（浏览器打开）
DEEPSEEK_API_KEY=xxx node run.js --live       # 真实 deepseek-v4-pro 意见层
node ops/export_policy_md.js                  # 导出制度条款库（千帆知识库上传件）
```

## 预跑指标（seed=20261214，60 张：30 植入 / 30 干净）

| 指标 | 结果 |
|---|---|
| 问题检出率 | 30/30（100%） |
| 误报率 | 0/30（0%） |
| 红线捕获→人工专审 | 4/4 |
| RAG recall@3 | 30/30（100%） |
| 规则层时延 | ~0.14 ms/张 |

## 设计三原则

1. **确定性优先**：阈值不靠 LLM 记忆，条款 param 直接进规则引擎（通道A）；LLM 只拿原文引用做解释（通道B）。
2. **责任架构**：AI 意见 + 依据条款逐条留痕；红线永不自动；人工签批出结论。
3. **可迭代**：人工推翻案例 → 误判回流库 → 月度迭代规则库（EXP-AI-03）。

## 路线图

- 千帆 AppBuilder 接入：**已完成**（线上为 v7，见上方「在线应用」；生效提示词见 `docs/qianfan_sysprompt_only.txt`，`docs/qianfan_prompt.txt` 为早期路线A、已停用；清单见 `docs/qianfan_checklist.md`）
- PaddleOCR 票据抽取（生产化，替换结构化直进）
- 爱企查开放 API 接入（替换 S2 仿真数据，接口已预留）

## 版权与引用

- **著作权人**：Kaito-Ayano（綾野カイト），2026 年。代码、文档、图表与合成数据集的著作权归作者所有，依据 MIT 许可授权使用；任何复制、分发或衍生作品须保留本仓库的版权声明与许可声明。
- **学术引用**：版本 v1.0.1 已在 Zenodo 归档，DOI `10.5281/zenodo.25231432`（全版本 DOI `10.5281/zenodo.25216242`，始终解析到最新版；上一版 v1.0.0 的 DOI 为 `10.5281/zenodo.25216243`）。引用格式见 `CITATION.cff`（GitHub 仓库页右侧 "Cite this repository" 可直接导出 BibTeX / APA）。归档记录：https://zenodo.org/records/25231432
- **AI 生成内容声明**：制度条款库、合成单据、审计轨迹与评测结果均为程序化合成的演示数据（seed=20261214），不含任何真实企业单据、真实纳税人识别号或个人信息；在线应用的模型输出仅为审核建议，不构成审计结论，最终结论由人工签批（EXP-AI-01）。
- **商用与再分发**：MIT 允许商业使用，但须保留版权与许可声明；以本仓库为基础的二次开发，建议在 README 中注明来源并链接本仓库。

## License

MIT（与 Sentinel 仓库一致）
