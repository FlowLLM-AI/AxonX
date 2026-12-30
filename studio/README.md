# AxonX Studio

AxonX 在同一端口提供页面和[四个查询 Job](../docs/zh/queries.md)。页面能查看执行进度与已经发布的结果。查询权限和额外工作区由服务控制。服务启动与浏览器登录见[安装与启动](../docs/zh/quickstart.md)。

## 构建与开发

使用 Node.js 22.13 或更新的兼容版本。在本目录执行以下命令。

```sh
npm ci
npm test
npm run build
```

`npm test` 验证筛选、深链接和展示名。`npm run build` 对源文件和测试一起做类型检查，再生成 `../axonx/static/`。生成完成后再打包 Python wheel。图标、字标的源文件在 [public](public/)，按需用 `npm run format` 格式化前端源码。

启动 AxonX 后，用 `npm run dev` 热更新或 `npm run preview` 预览上次构建。[开发代理](vite.config.js)只转发 `/jobs/`。默认后端是 `http://127.0.0.1:8081`。如需切换后端，在终端设置 `AXONX_URL` 再运行对应命令。首次查询需要先登录，使用与服务相同的浏览器凭据。

## 页面如何选择结果

[筛选逻辑](src/selection.ts)优先恢复链接中的视图，如 `#view=online`，再根据 [API](src/api.ts) 返回的可用结果选择页面。策略、批次和时点跨页共享。链接使用稳定的 `strategy`，页面优先显示 `strategy_label`，同名策略会附带标识。股票池、排序和 Top N 只展示当前版本提供的组合。`ema=0` 表示原始分数，缺少 `ema` 时隐藏该项。

- 离线研究展示账户收益、回撤和每日订单。并排曲线还需另一个策略，批次、时点、末日、筛选键和组合须匹配。参见[账户选择](../docs/zh/studio.md)。
- 在线预测与晚间对比共用交易日。晚间核对尚未发布时显示等待，缺少组合时保留原选择并提示用户。
- 即使尚无正式结果，也能查看[阶段报告](src/reports.tsx)。新增指标可以复用[展示协议](../docs/zh/task-protocol.md)中的指标、折线和表格。

[设计稿](../docs/studio-design.md)附带[离线原型](../docs/studio-preview.html)，使用模拟数据。它的 `model` 和 `view=research` 只用于原型。请从实际 Studio 复制带有 `strategy` 和 `view=backtest` 等参数的链接。
