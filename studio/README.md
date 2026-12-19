# AxonX Studio

页面只有在线预测、晚间预测对比和离线回测。Studio 连接一个研究服务，按 `result_catalog` 中的策略和批次展示结果。只有离线结果的策略只出现在回测筛选中。

切换页面会保留同一模型的时点、股票池、EMA、Top N 和交易日。在线名单显示信号价、得分、上期名次和同点收益。晚间对比区分同输入重放与盘后数据差异。回测可查看净值、回撤、持仓和订单。没有当日对照时会明确提示。

## 本地运行

先启动研究服务。使用 Node.js 22.13+，在本目录运行以下命令。默认目标为 `http://127.0.0.1:8081`。连接自定义应用时设置 `AXON_URL`。

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

在研究服务中配置只读角色。

```yaml
access:
  tokens:
    STUDIO_READER: reader
  roles:
    reader:
      jobs:
        result_catalog: {}
        online_result: {}
        comparison_result: {}
        backtest_result: {}
```

在研究服务的环境中设置 `STUDIO_READER`，在 Vite 进程中将同一值传给 `AXON_READ_TOKEN`。令牌只在服务端使用，不要写入 `VITE_*` 或前端源码。生产环境将 `dist/` 放在受访问控制的站点。按 `vite.config.js` 的白名单代理四个读取接口，转发时去掉 `/api` 并加上只读凭据。提交与管理任务的接口应保持私有。
