# 启名 · AI 起名平台（练习三）

> 赠一名，愿一生有光。  
> 基于《练习三：AI 起名平台（豆包项目模式）》完成的课程实验项目：从单模型豆包版出发，重构成 `modelConfigMap` 驱动的四模型切换版，支持 SSE 流式输出、三种起名风格与 Supabase 历史记录。

![完成一次起名后的桌面端页面](./docs/screenshots/04-doubao-full.png)

> 截图来自本地离线演示：用 OpenAI 兼容的模拟上游和内存版 PostgREST 驱动真实 Edge 浏览器与真实前端代码，不代表真实平台已返回该内容。详细完成状态见文末“交付边界”。

## 1. 已实现的功能

| 要求 | 实现 |
| --- | --- |
| 单模型版先跑通 | Git 首个提交 `fb3eb8e`：只调用豆包的 `api/name.js` + 基础页面，使用 `text/plain` 流式响应 |
| `modelConfigMap` | `api/_config.js` 集中配置 `doubao`、`deepseek`、`qwen`、`kimi` 的 `label / baseURL / apiKey / model` |
| 一套共用调用代码 | `api/_openai.js` 只有一份 `fetch`、SSE 解析与错误处理，不含任何按供应商名称分支的代码 |
| 前端模型下拉框 | 页面从 `/api/models` 获取四个模型；已配置的模型可切换，没配密钥的会标为“尚未配置密钥” |
| 流式输出 | 上游 SSE → 服务端解析 `delta.content` → 标准 SSE 事件发给浏览器 → 页面逐字/逐词渲染，可点击“停止生成” |
| 恰好三组名字和寓意 | 系统提示词限定纯文本结构、三组不同名字及寓意/推荐理由 |
| Supabase 保存历史 | 生成完成后由服务端写入 `name_history`；`GET /api/history` 按时间倒序读取，页面“起名档案”可展开查看 |
| 密钥不写死 | 全部从 `process.env` 读取；`.env` 在 `.gitignore` 中；前端只看到模型名称与是否已配置 |
| 建表 SQL | [`supabase/schema.sql`](./supabase/schema.sql)：建表、索引、约束、开启 RLS 并只授予服务端角色 |
| 拔高拓展：三种风格 | `api/_config.js` 的 `STYLES`：国风、现代简约、英文名字；新增模型只改 `modelConfigMap` 配置，前端下拉自动读取 |

## 2. 项目结构

```text
ai-naming-platform/
├── api/
│   ├── _config.js        # modelConfigMap、STYLES（服务端配置）
│   ├── _prompt.js        # 起名系统提示词、风格模板
│   ├── _openai.js        # 唯一共用调用器：请求、SSE 解析、脱敏错误
│   ├── _http.js          # JSON / 请求体 / SSE / 错误工具
│   ├── _supabase.js      # 服务端 Supabase 客户端、历史写入
│   ├── name.js           # POST /api/name：流式生成 + 保存历史（Vercel Function）
│   ├── models.js         # GET /api/models：公开模型元数据，不含密钥
│   └── history.js        # GET /api/history：最近历史
├── server/local-server.js # 本地零配置预览，复用同一批 api 处理器
├── supabase/
│   ├── schema.sql        # 正式建表 + RLS 权限
│   ├── verify.sql        # 权限与数据验收查询
│   └── README.md         # Supabase 配置、调试与上线差异说明
├── tests/
│   ├── sse.test.js       # SSE 分片、中文多字节、CRLF、异常
│   ├── config.test.js    # modelConfigMap、公开信息脱敏、风格
│   ├── integration.test.js # 四模型切换、流式、入库、校验、脱敏
│   └── support/mocks.mjs # 只供测试/演示的本地模拟上游与 PostgREST
├── docs/
│   ├── screenshots/      # 实际浏览器渲染截图
│   └── evidence/         # 阶段1记录、浏览器 E2E、工具验证
├── index.html            # 单页前端（内联 CSS / 原生 JS，无构建步骤）
├── package.json
├── vercel.json           # Function 时长、安全响应头
└── .env.example          # 环境变量模板（无真实密钥）
```

## 3. 三步启动

要求：Node.js ≥ 22（开发时使用 Node 26.14.0、npm 11.21.3）。

```powershell
cd ai-naming-platform
npm install
Copy-Item .env.example .env
# 用编辑器打开 .env，填入自己的密钥；不要把 .env 发给别人或提交到 Git
npm run dev
```

浏览器打开终端显示的地址（默认 `http://127.0.0.1:3000`）。

### 没有密钥时预览界面（演示模式）

若暂时没有四家模型密钥，可临时设置 `DEMO_MODE=1` 再启动：页面顶部会明确显示“演示模式”，四个模型下拉可用，但返回的是 `api/_demo.js` 内置的示例文案，按小片段流式播放，供展示界面、SSE 交互和课程答辩演示使用；**它不是真实 AI 输出，也不会写 Supabase**，结果状态栏显示“演示完成 · 模拟输出 / 未写入数据库”。正式使用必须关闭 `DEMO_MODE`、配置真实密钥，届时自动走真实调用链。

```powershell
$env:DEMO_MODE='1'; npm run dev
# 退出演示模式：Remove-Item Env:DEMO_MODE
```

`npm run dev` 使用项目自带的轻量 Node 服务；它和 Vercel Function 调用的是同一份 `api/*.js` 处理器。作业文档中的 Vercel CLI 本地方式为：

```powershell
npx vercel dev --yes
# 或
npm run vercel:dev
```

> 本次自动化环境里 `vercel dev` 未跑通：CLI 在启动阶段需要从网络安装构建器并创建符号链接，沙箱权限/网络使其停在准备阶段，详见交付说明。项目代码的本地预览、API、SSE、数据库写入与页面交互均已用相同处理器和真实 Edge 浏览器验证；真实 Vercel 云端构建仍需在你的正常网络与账号环境中完成。

## 4. 环境变量

复制 [`.env.example`](./.env.example) 为 `.env`。真实密钥只放在本地 `.env` 或 Vercel 服务端环境变量中。

| 变量 | 说明 |
| --- | --- |
| `SUPABASE_URL` | Supabase 项目 URL，如 `https://xxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase anon / publishable key（仅调试兼容用，正式方案不依赖它直连） |
| `SUPABASE_SERVICE_ROLE_KEY` | **正式方案使用**，只在 Vercel 服务端/本机 `.env` 配置，禁止前端暴露 |
| `DOUBAO_API_KEY` | 火山方舟（豆包）API Key |
| `DOUBAO_MODEL` | 火山方舟控制台可用的模型 ID 或推理接入点 ID；示例默认值仅作参考 |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` | DeepSeek 密钥 / 模型，默认 `deepseek-chat` |
| `QWEN_API_KEY` / `QWEN_MODEL` | 阿里云百炼 DashScope 密钥 / 模型，默认 `qwen-plus`；也兼容 `DASHSCOPE_API_KEY` |
| `KIMI_API_KEY` / `KIMI_MODEL` | Kimi / Moonshot 密钥 / 模型，默认 `moonshot-v1-8k`；也兼容 `MOONSHOT_API_KEY` |

可选覆盖（一般不用填，自动化测试用）：`DOUBAO_BASE_URL`、`DEEPSEEK_BASE_URL`、`QWEN_BASE_URL`、`KIMI_BASE_URL`。请求地址会统一拼接为 `${baseURL}/chat/completions`。

默认接口地址依据 2026-12 查到的官方兼容文档核对：

| 模型 | 默认 baseURL | 来源 |
| --- | --- | --- |
| 豆包（火山方舟） | `https://ark.cn-beijing.volces.com/api/v3` | [火山方舟官方文档：其他工具配置的 OpenAI 兼容 Base URL](https://docs.volcengine.com/docs/ark/ai-tools-other-tools?lang=zh) |
| DeepSeek | `https://api.deepseek.com/v1` | [DeepSeek 首次调用 API](https://api-docs.deepseek.com/zh-cn/) |
| 通义千问（DashScope） | `https://dashscope.aliyuncs.com/compatible-mode/v1` | [阿里云百炼 OpenAI 兼容接口](https://www.alibabacloud.com/help/zh/model-studio/compatibility-of-openai-with-dashscope) |
| Kimi | `https://api.moonshot.cn/v1` | [Kimi API 文档](https://platform.kimi.com/docs/overview) |

注意：作业附录把豆包地址写为 `/api/v1`，实际官方 OpenAI 兼容 Chat Completions 当前为 `/api/v3/chat/completions`，本项目用官方地址；DeepSeek 的 `/v1` 与官方给出的无 `/v1` 基础地址均可指向兼容接口，这里按作业附录保留 `/v1`。模型 ID 会随平台上下线与账号开通情况变化，务必以你控制台的可用模型为准，通过对应 `*_MODEL` 覆盖默认值。

## 5. 数据库初始化

在 Supabase 的 SQL Editor 执行 [`supabase/schema.sql`](./supabase/schema.sql)，再运行 [`supabase/verify.sql`](./supabase/verify.sql) 验收。核心字段与参考 SQL 一致：

```sql
create table if not exists public.name_history (
  id bigint generated by default as identity primary key,
  user_requirement text not null,
  name_result text not null,
  model_name text not null,
  created_at timestamp with time zone not null default now()
);
```

完整的约束、索引和权限在 `schema.sql` 中。安全设计详见 [`supabase/README.md`](./supabase/README.md)：正式配置开启 RLS、对 anon/authenticated 收回全部表权限且不建公开策略，只给 Vercel 服务端使用的 `service_role` 授权。不要为了调试把 `disable row level security` 的结果带上线。

## 6. 接口说明

### `GET /api/models`
返回 `{ models: [{ key, label, model, configured }] }`，不包含 `apiKey`、`baseURL` 或环境变量。

### `POST /api/name`
请求：
```json
{ "requirement": "男孩、国风、简约，希望有书卷气", "model": "doubao", "style": "guofeng" }
```
- `requirement`：2–300 字；`model`：`doubao | deepseek | qwen | kimi`；`style`：`guofeng | modern | english`。
- 成功时返回 `text/event-stream`：

```text
event: start
data: {"model":"doubao","label":"豆包","style":"guofeng"}

event: delta
data: {"content":"1. "}

event: delta
data: {"content":"景行｜jǐng xíng\n"}

event: done
data: {"saved":true,"model":"doubao","label":"豆包","style":"guofeng","chars":311}
```

上游失败或超时在已开始流式响应后发送 `event: error`，只含用户可读提示；不把上游原始错误体或密钥发到浏览器。上游失败、客户端停止或超时都不会写入不完整结果。只有完整生成才调用 Supabase insert，`done.saved=false` 时页面会明确提示历史未保存。

### `GET /api/history?limit=8`
返回最近记录：`{ enabled: true, items: [{ id, user_requirement, name_result, model_name, created_at }] }`，`limit` 限制在 1–20，按 `created_at` 倒序。没有配置 Supabase 时返回 `{ enabled:false, items:[] }`，生成功能仍可用但提示历史未开启。

## 7. 从单模型到多模型的重构记录

同一仓库保留了两次提交，可直接 `git show --stat fb3eb8e` 与 `git diff fb3eb8e..HEAD` 查看：

1. **`fb3eb8e` `feat(stage1): 单模型豆包版流式起名并写入 Supabase`**  
   文件：`package.json`、`.gitignore`、`index.html`、`api/name.js`。豆包密钥、地址、请求/SSE解析直接写在一个处理器里；通过本地模拟上游验证了分片流式到达、完整保存与模型调用。证据：[`docs/evidence/stage1-mock-test.txt`](./docs/evidence/stage1-mock-test.txt)。
2. **阶段2 多模型重构**  
   把地址/密钥/模型抽到 `modelConfigMap`；把共用请求抽到 `api/_openai.js`；新增 `/api/models` 与 `/api/history`；前端改为从后端读取模型列表，增加停止生成、结果结构化呈现、复制、历史档案与三种风格。新增一个供应商只需在 `modelConfigMap` 加一项，调用主链不需要加 if/else。

## 8. 测试与可复现证据

```powershell
npm test
```

本项目在本地以 Node 内置测试运行器执行 **16 个测试全部通过**：

- `tests/sse.test.js`：逐字节切断中文、CRLF、多行 data、注释/心跳、`[DONE]` 之后忽略、错误/非法JSON/安全拦截映射、无供应商分支检查。
- `tests/config.test.js`：四模型配置、默认地址、密钥别名、未配置状态、公开列表脱敏、三风格。
- `tests/integration.test.js`：真实 Node HTTP 处理器 + 模拟 OpenAI SSE 上游 + 模拟 Supabase PostgREST，验证豆包流式多分片、停止在尾片之前到达、四模型凭据/地址/模型各走正确配置、三种风格、校验、错误脱敏、历史倒序/limit/字段一致性。

进一步用真实 **Edge + Playwright** 打开本地预览，前端四模型下拉和三种风格逐一点击生成，观测到：

- 流式中间态：只生成到第 1 组的一部分时，状态为“正在落笔 · 107 字”，结果区域已经有名字，提交按钮禁用、停止按钮出现、复制按钮尚未出现。
- 完成态：四模型分别生成 3 组名字并全部显示“已完成 · 已存入档案”，复制文字与生成原文一致（Windows 剪贴板把 `\n` 规范成 `\r\n`）。
- 数据库最后有 7 条：3 条演示预置 + 4 条真实点击生成；浏览器 Console/PageError/失败请求均为 0。
- 390×844 手机视口无横向溢出；可展开历史查看寓意。

证据文件：[`docs/evidence/ui-e2e.json`](./docs/evidence/ui-e2e.json)。所有截图见 [`docs/screenshots`](./docs/screenshots)。**截图/自动化中的数据来自模拟供应商与模拟数据库，只证明软件行为，不等于真实平台 API 已调用。**

## 9. 真正上线到 Vercel 的步骤（需要你的账号）

本次会话的 Edge 处于未登录 GitHub 的状态，环境也没有四家模型密钥、Supabase 项目或 Vercel 登录凭据；没有替你注册账号、购买额度或生成密钥。因此云端部署尚未执行。你登录后可按以下步骤完成最后一段：

1. **建库**：登录 [Supabase](https://supabase.com)，新建项目 → SQL Editor 执行 `supabase/schema.sql` → 运行 `supabase/verify.sql` 核对 RLS 与权限 → 在 Project Settings/API Keys 取得 URL、anon key、service_role key。
2. **本地真实联调**：在 `.env` 填四家模型密钥、各自可用模型 ID 和 Supabase 三个值；`npm run dev`；依次测试四个模型和三种风格，确认页面显示“已完成 · 已存入档案”，并在 Supabase Table Editor 看到 `name_history` 新行。
3. **推送 GitHub**：在 GitHub 新建空仓库（不要勾选 README/gitignore），然后在本项目目录执行：
   ```powershell
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
   `.env` 已被忽略，`.env.example` 只有占位符。推送前可用 `git status --ignored --short`、`git ls-files | Select-String env` 核对没有真实密钥被追踪。若历史上误提交过 key，要立刻在平台吊销并轮换，仅删文件不够。
4. **导入 Vercel**：登录 [Vercel](https://vercel.com)，Add New → Project → Import Git Repository → 选这个仓库。Framework Preset 选 Other；Build Command 留空、Output Directory 留默认、Install Command `npm install`；不要修改根目录。
5. **配置环境变量**：在导入页或 Project Settings → Environment Variables，对 Production/Preview/Development 填入与本地一致的四家模型 key/model、`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`（以及调试兼容的 anon key，如需要）。不能把 `.env` 提交代替环境变量。
6. **部署验证**：点击 Deploy，得到 `https://<项目>.vercel.app`；打开公开地址测试四模型、流式、历史保存；用浏览器开发者工具 Network 确认 `/api/models` 不返回 key、`/api/name` 是 `text/event-stream`。Vercel 部署后若超时/预算不足，检查函数 Region、`maxDuration` 与平台额度。
7. **部署后排错顺序**：模型列表里某项不可用 → 看对应 `*_API_KEY`/`*_MODEL` 与平台模型权限；名字生成但历史未保存 → 查是否存在 `SUPABASE_SERVICE_ROLE_KEY`、是否执行了 schema、键是否填成 anon 且 RLS 拒绝；报 401/403 看密钥；报 404 看模型 ID/地址；409/429 看额度与限流。

## 10. 交付边界（如实说明）

**已完成并验证**
- 阶段1单模型版及 Git 历史；
- 阶段2四模型配置化重构、三风格拓展、SSE 流式 UI 与历史档案；
- Supabase 正式 SQL、权限设计、本地模拟端到端测试、真实 Edge 交互与截图；
- 本实验报告。

**未在真实云账号中执行**
- 四家模型真实 API Key 调用：无密钥；所有模型输出截图均来自本地模拟上游。
- 真实 Supabase 云端建表/写入：无项目凭据；历史读写通过模拟 PostgREST 验证了与 `@supabase/supabase-js` 的请求形状。
- 真实 GitHub 推送、Vercel 云端部署与公网访问：Edge 未登录 GitHub，环境无 Vercel 账号凭据；另外本次沙箱内 `vercel dev` CLI 因构建器下载/Windows 符号链接权限未能启动，已使用同一批 API 处理器的本地 Node 服务完成验证。

报告中不会把模拟结果写成真实云端结果。拿到你的账号环境后，按第 9 节执行即可完成最后云端验收。
