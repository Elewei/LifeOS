# LifeOS · 个人生活工作台

单用户、免登录、本地优先的生活工作台。pnpm monorepo：

```
apps/
  api    NestJS + Prisma · SQLite 单文件库 · :8100（/api 前缀）
  web    React 18 + AntD 5 + Tailwind · Vite · :5174（/api 代理到 8100）
packages/
  shared 领域常量 / 日期与金额工具（前后端共用，编译为 dist 消费）
```

## 六大模块

| 模块 | 路由 | 说明 |
| --- | --- | --- |
| 今日仪表盘 | `/` | 待办 / 今日完成 / 本月支出 / 习惯进度一屏聚合 |
| 任务收集箱 | `/tasks` | 快速收集、优先级、标签、截止日，勾选即完成 |
| 习惯打卡 | `/habits` | 每日 / 每周节奏，连击数，近 28 天日历条（可补打卡） |
| 记账 | `/ledger` | 月度收入/支出/结余、分类占比、近 6 个月趋势 |
| 日记 | `/diary` | 心情 5 档、按月浏览、左列表右写作台 |
| 目标进度 | `/goals` | 进度条式目标，±N 推进，达成自动标记 |

## 设计取舍

- **SQLite 单文件库**（`apps/api/prisma/dev.db`），无 Docker / Redis 依赖
- **免登录**：单用户本地工具，无认证体系
- **日期即字符串**：所有"天"粒度业务字段存本地 `YYYY-MM-DD`，避免时区问题；`Date` 只用于系统时间戳
- **金额存分**：`cents` 整数存储，展示层再转元，避免浮点误差
- **主题**：翠绿 `#10b981` 主色，Linear × shadcn 风格卡片，亮 / 暗双主题

## 快速开始

```bash
pnpm install
pnpm db:migrate   # 初始化 SQLite（首次）
pnpm db:seed      # 写入示例数据（幂等，可重复执行）
pnpm dev          # API :8100 + Web :5174 同时启动
```

打开 http://localhost:5174

## 常用脚本

```bash
pnpm build        # 全量构建（shared → api → web）
pnpm db:studio    # Prisma 数据浏览器
pnpm db:seed      # 重置示例数据（会清空现有数据）
```
