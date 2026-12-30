# 工具链验证记录（如实记录）

- 环境：Windows，Node.js v26.14.0，npm 11.21.3，Microsoft Edge（Playwright 驱动独立无头实例）。
- `npm test`：16/16 通过，耗时约 3 秒；三层验证分别为 SSE/配置单元测试、Node HTTP+模拟上游/PostgREST 集成测试。
- 浏览器 E2E：独立 Edge 打开 `server/local-server.js` 预览，四模型四种选择逐个真实点击生成，控制台错误 0、页面异常 0、失败请求 0，详见 `ui-e2e.json`。
- `vercel dev`：安装了 Vercel CLI 69.8.0 并修正 package.json 不再让开发脚本递归调用 CLI。本会话沙箱中 CLI 启动未完成：先遇到原生缓存目录写入 `EPERM`，重定向到工作区后它在准备 `@vercel/node` 构建器时出现 `Error: Request failed`；安装本地 `@vercel/node` 后仍使用托管构建器下载流程，且因 Windows 符号链接权限返回 `EPERM: operation not permitted, symlink`。另试旧版 JS CLI 44.7.3，它要求有效 Vercel 登录 token。以上均未绕过身份验证、未使用真实账号，也没有产生云端部署。
- 因此本地预览用 `npm run dev`（`node server/local-server.js`）验证，其调用与 Vercel Functions 完全相同的 `api/name.js`、`api/models.js`、`api/history.js` 处理器。真实 `vercel build`/`vercel --prod` 云端构建仍需在正常账号网络环境下执行。
