# 工具链验证记录（如实记录）

- 环境：Windows，Node.js v26.14.0，npm 11.21.3，Microsoft Edge（Playwright 驱动独立无头实例）。
- `npm test`：16/16 通过，耗时约 3 秒；三层验证分别为 SSE/配置单元测试、Node HTTP+模拟上游/PostgREST 集成测试。
- 浏览器 E2E：独立 Edge 打开 `server/local-server.js` 预览，四模型四种选择逐个真实点击生成，控制台错误 0、页面异常 0、失败请求 0，详见 `ui-e2e.json`。
- `vercel dev`：安装了 Vercel CLI 69.8.0 并修正 package.json 不再让开发脚本递归调用 CLI。开发阶段沙箱中 CLI 启动未完成：先遇到原生缓存目录写入 `EPERM`，重定向到工作区后它在准备 `@vercel/node` 构建器时出现 `Error: Request failed`；安装本地 `@vercel/node` 后仍使用托管构建器下载流程，且因 Windows 符号链接权限返回 `EPERM: operation not permitted, symlink`。另试旧版 JS CLI 44.7.3，它要求有效 Vercel 登录 token。这是开发阶段的早期尝试，当时尚未进行云端部署；最终状态见下条。
- 因此本地预览用 `npm run dev`（`node server/local-server.js`）验证，其调用与 Vercel Functions 完全相同的 `api/name.js`、`api/models.js`、`api/history.js` 处理器。真实 `vercel build`/`vercel --prod` 云端构建仍需在正常账号网络环境下执行。
- **后续继续操作更新（最终状态）**：用户提供“继续”并已授权操作；使用桌面 Edge 中已登录的 Vercel 账号完成 CLI 设备授权，登录凭据只写入工作区的隔离 CLI profile（不读取/输出 token）。随后 `vercel deploy --yes` 创建真实项目并首次 Production Ready；配置 Production 环境变量 `DEMO_MODE=1` 后 `vercel --prod --yes` 再次部署。Vercel 实际云端构建成功：`Build Completed in /vercel/output [2s]`、`✓ Ready in 12s`，最终 Production 别名 `https://ai-naming-platform-mocha.vercel.app`。控制台显示 Production Ready、Function Invocations 正常、Error Rate 0%。详见 `deployment-status.json`。
- 上述 CLI 登录/部署使用独立工作区 profile 与用户明确授权的现有账号；GitHub 推送使用 Windows Git Credential Manager 的现有登录并开启 OpenSSL 后端。没有创建账号、没有创建真实模型 API Key、没有购买额度。真实云端部署已完成，但运行时为诚实标注的演示模式，非真实模型/数据库。
