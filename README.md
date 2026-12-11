# 试卷审校编辑台

编辑试卷题目，标注审校意见与修改痕迹，保存后可按版本对比审校过程。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 题目编辑 | `question` | 题目编辑 | 题目标题、题目正文、试卷编号 |
| 选项编排 | `option` | 选项编排 | 题目编号、选项编号、选项内容 |
| 答案设置 | `answer` | 答案设置 | 题目编号、正确答案、评分规则 |
| 审校意见 | `correction` | 审校意见 | 题目编号、意见类型、意见内容 |
| 知识点标注 | `knowledge` | 知识点标注 | 题目编号、知识点名称、认知层次 |
| 难度等级 | `difficulty` | 难度等级 | 题目编号、预估难度、区分度指标 |
| 试卷组合 | `paper` | 试卷组合 | 试卷编号、组卷方案、总分值 |
| 修改痕迹 | `trace` | 修改痕迹 | 题目编号、修改前文本、修改后文本 |
| 题目来源 | `origin` | 题目来源 | 题目编号、来源年份、原始出处 |
| 复核记录 | `review` | 复核记录 | 题目编号、复核结论、复核日期 |
| 题型分类 | `type` | 题型分类 | 分类名称、答题方式、计分规则 |
| 版面排布 | `layout` | 版面排布 | 试卷编号、题目顺序、页面对应 |
| 密封信息 | `seal` | 密封信息 | 试卷编号、密级标签、启用时间 |
| 印制登记 | `print` | 印制登记 | 试卷编号、印刷数量、领用单位 |
| 回收记录 | `recall` | 回收记录 | 试卷编号、回收数量、销毁日期 |
| 审校交接 | `handover` | 审校交接 | 试卷编号、交出审校员、接手审校员 |
| 统计报表 | `report` | 统计报表 | 试卷编号、审校通过率、平均难度 |
| 质量稽核 | `audit` | 质量稽核 | 试卷编号、稽核结论、稽核日期 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `exam-proof-desk:entries` 这一项，或调用 `resetModule(模块)`。

## 印制校样与构建交付

在「印制校样」登记试卷号、题号、正文和用途。校样预览保留段落、强调和列表，按题准印或退回。选择签发试卷后，下载的考生校样只包含该卷用途为考生且已准印的题目，内部备注保留在本地工作台。

维护人员在 `frontend` 目录执行 `INTERNAL_DEBUG=1 npm run build`，然后执行 `npm run publish-proof -- EDITION-01` 生成一次印次交付。部署只使用 `proof-releases/EDITION-01/public`。同一印次的 `private` 保存构建调试资料和签发回执，应留在维护端。已签发印次目录不会被同名指令覆盖。维护人员可以执行 `npm run locate-proof -- proof-releases/EDITION-01 assets/<脚本名>.js <行号> <列号>`，按签发回执核对脚本和调试资料并定位源码。

## 题源署名校对与学校取件

新增「题源署名校对」视图（路由 `/source-attribution`，导航同名入口）与「学校取件」入口（路由 `/school-pickup`）。两者与既有「印制校样」下载入口共用 `src/proof/attribution/` 下的同一份署名记录（localStorage key `exam-proof-desk:source-attribution-v1`）。

业务规则：

- 每条题源许可按「题号 + 段（原题/扩展段）+ 书名」独立登记，状态为 `待批 / 已批准 / 已撤回`。来源时效性沿用近 5 年口径只作展示（`PASS/FAIL`），**时效 PASS 不能替代来源批准**；签发只收录「考生用途 + 校样已准印 + 本段自身来源已批准」的段。
- 一个学校补印申请对应且仅对应一条签发记录（`IssuanceRecord`，凭据号形如 `QSG-2026-GAQ01-001`）。首次签发收录原题；扩展段取得自身许可并准印后，以追加批次进入同一条记录，原题条目保留首次正文与署名快照。重复签发幂等，同一原题不会再开一份。
- 首次开工凭据只登记一条 `seq=1` 开工台账；学校凭凭据在取件入口办理两种结果：①「同次补领」取回同次签发的原题校样与署名快照（来源事后撤回对新印次的许可不影响已签发快照）；②出具「旧印次已开工、校样待复核」回执，印制照旧登记、现场不提供补发件。两种办理的新开工次数均为 0。
- 只记题号、没有来源版次的早期校样回执，必须先补认到一条「已批准」的书名和年份并复核，才能继续原回执上的补印，不另开申请。
- 考生预览 DOM 与下载 HTML 只投影获准书名和来源年（`DeliveryCard` 与 `buildDeliveryHTML`）；校内旧稿名称、内部名称与评审注记只保留在签发台状态中，不进入公开件。校样正文经白名单清洗（仅 `p/br/em/strong/ol/ul/li`）。
- 「印制校样」页在选到已有署名记录的题号时，下载与桥接按钮直接领取同一份 `署名交付件`；该下载只读记录、不登记签发或开工。

合成核对场景由 `src/proof/attribution/fixtures.ts` 提供，视图顶部可一键载入：`① 仅有获准原书`、`② 原题已开印·撤回许可`、`③④ 早期回执·扩展段·隐私`。四条验收路径的领域级断言在 `src/proof/attribution/attribution.test.ts`（`npm test`），覆盖签发一次、撤回后两种凭据结果（新开工均为 0）、早期回执补认复核与扩展段自身引用、公开 DOM/HTML 不泄露旧稿名称与评审注记。
