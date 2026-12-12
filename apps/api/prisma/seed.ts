/**
 * LifeOS 示例数据 —— 相对"今天"生成，保证仪表盘/连击/账单是活的。
 * 幂等：先清空再写入。可重复执行：pnpm db:seed
 */
import { PrismaClient } from "@prisma/client";
import { localDay, yuanToCents } from "@lifeos/shared";

const db = new PrismaClient();

/** 可复现的伪随机 */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261129);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
const between = (min: number, max: number) => Math.round(min + rand() * (max - min));

/** n 天前的本地日期字符串 */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDay(d);
}

/** n 天前的某个时刻（用于 doneAt） */
function daysAgoAt(n: number, hour: number, minute: number): Date {
  const d = new Date(`${daysAgo(n)}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`);
  return d;
}

async function main() {
  await db.habitCheck.deleteMany();
  await db.habit.deleteMany();
  await db.ledgerEntry.deleteMany();
  await db.diaryEntry.deleteMany();
  await db.goal.deleteMany();
  await db.task.deleteMany();
  await db.monitorSample.deleteMany();
  await db.monitorItem.deleteMany();

  /* ---------------- 任务 ---------------- */
  await db.task.createMany({
    data: [
      { title: "预约周四下午的体检", priority: "high", tag: "健康", dueDay: daysAgo(0) },
      { title: "给爸妈打电话", priority: "normal", tag: "生活" },
      { title: "看完《置身事内》第 5 章", priority: "normal", tag: "学习" },
      { title: "整理本季度开支，做下月预算", priority: "high", tag: "生活", dueDay: daysAgo(-2) },
      { title: "回复房东关于续租的事", priority: "high", tag: "生活", dueDay: daysAgo(1) },
      { title: "把工位第二块显示器支架装上", priority: "low", tag: "生活" },
      { title: "写周报", priority: "normal", tag: "工作", dueDay: daysAgo(-1) },
      { title: "整理衣柜，捐掉两袋旧衣服", priority: "low", tag: "生活" },
      { title: "研究一下 Index Funds 定投方案", priority: "normal", tag: "学习" },
      { title: "给公众号备 3 篇选题", priority: "low", tag: "工作" },
      // 已完成
      { title: "晨跑 5 公里", priority: "normal", tag: "健康", doneAt: daysAgoAt(0, 7, 40) },
      { title: "周会纪要归档", priority: "normal", tag: "工作", doneAt: daysAgoAt(0, 10, 12) },
      { title: "给绿萝换盆", priority: "low", tag: "生活", doneAt: daysAgoAt(0, 12, 5) },
      { title: "提交报销单", priority: "high", tag: "工作", doneAt: daysAgoAt(1, 15, 30) },
      { title: "取快递（两个包裹）", priority: "low", tag: "生活", doneAt: daysAgoAt(1, 19, 10) },
    ],
  });

  /* ---------------- 项目：里程碑 → 任务 → 子任务（层级示例） ---------------- */
  // 先解开其它表对项目的引用，才能重建项目
  await db.lead.updateMany({ where: { projectId: { not: null } }, data: { projectId: null } });
  await db.milestone.deleteMany();
  await db.project.deleteMany();

  const lifeos = await db.project.create({
    data: {
      name: "LifeOS 迭代",
      status: "active",
      nextAction: "把项目工作区页做完并提交",
      dueDay: daysAgo(-10),
      entryUrl: "http://localhost:5174/projects",
      note: "个人生活工作台：任务、习惯、记账、目标、监控",
    },
  });
  const [mPlan, mPerf, mShip] = await Promise.all([
    db.milestone.create({ data: { projectId: lifeos.id, title: "项目管理层级", dueDay: daysAgo(-7) } }),
    db.milestone.create({ data: { projectId: lifeos.id, title: "性能与加载体验", dueDay: daysAgo(3) } }),
    db.milestone.create({ data: { projectId: lifeos.id, title: "上线准备", dueDay: daysAgo(2), doneAt: daysAgoAt(2, 18, 0) } }),
  ]);

  /** 建一个任务并（可选）挂上子任务；子任务继承父任务的项目与里程碑 */
  async function seedTask(
    parent: { projectId: number; milestoneId: number },
    title: string,
    opts: { priority?: "high" | "normal" | "low"; dueDay?: string; doneAt?: Date; stage?: string; subs?: { title: string; done?: boolean }[] } = {},
  ) {
    const task = await db.task.create({
      data: {
        title,
        priority: opts.priority ?? "normal",
        dueDay: opts.dueDay,
        doneAt: opts.doneAt,
        stage: opts.stage ?? "todo",
        tag: "工作",
        projectId: parent.projectId,
        milestoneId: parent.milestoneId,
      },
    });
    if (opts.subs?.length) {
      await db.task.createMany({
        data: opts.subs.map((s, i) => ({
          title: s.title,
          parentId: task.id,
          projectId: parent.projectId,
          milestoneId: parent.milestoneId,
          doneAt: s.done ? daysAgoAt(1, 10 + i, 0) : null,
          tag: "工作",
        })),
      });
    }
  }

  await seedTask({ projectId: lifeos.id, milestoneId: mPlan.id }, "设计任务层级数据模型", {
    doneAt: daysAgoAt(6, 16, 0),
    subs: [{ title: "梳理项目 / 里程碑 / 任务 / 子任务的关系", done: true }, { title: "写迁移脚本并在副本库上演练", done: true }],
  });
  await seedTask({ projectId: lifeos.id, milestoneId: mPlan.id }, "实现里程碑与任务归属接口", {
    stage: "doing",
    subs: [{ title: "里程碑增删改查", done: true }, { title: "进度汇总（项目 / 里程碑 / 父任务）", done: true }, { title: "防环与继承校验", done: true }],
  });
  await seedTask({ projectId: lifeos.id, milestoneId: mPlan.id }, "项目工作区页面", {
    priority: "high",
    dueDay: daysAgo(-2),
    subs: [{ title: "任务树视图" }, { title: "看板视图" }, { title: "里程碑管理" }],
  });
  await seedTask({ projectId: lifeos.id, milestoneId: mPerf.id }, "首屏加载优化", {
    doneAt: daysAgoAt(1, 20, 30),
    subs: [{ title: "拆分组件库，改用生产构建", done: true }, { title: "骨架屏与加载进度条", done: true }],
  });
  await seedTask({ projectId: lifeos.id, milestoneId: mShip.id }, "写发布说明", { doneAt: daysAgoAt(2, 18, 10) });

  /* ---------------- 习惯 ---------------- */
  const [qiChuang, yueDu, heShui, yunDong, fuPan] = await Promise.all([
    db.habit.create({ data: { name: "早起 7:00", emoji: "🌅", accent: "#f59e0b", cadence: "daily" } }),
    db.habit.create({ data: { name: "阅读 30 分钟", emoji: "📖", accent: "#10b981", cadence: "daily" } }),
    db.habit.create({ data: { name: "喝水 8 杯", emoji: "💧", accent: "#3b82f6", cadence: "daily" } }),
    db.habit.create({ data: { name: "运动 30 分钟", emoji: "🏃", accent: "#ef4444", cadence: "daily" } }),
    db.habit.create({ data: { name: "每周复盘", emoji: "🗓️", accent: "#8b5cf6", cadence: "weekly", weeklyGoal: 1 } }),
  ]);

  const checkRows: { habitId: number; day: string }[] = [];
  // 早起：今天 + 近 9 天连续
  for (let i = 0; i <= 9; i++) checkRows.push({ habitId: qiChuang.id, day: daysAgo(i) });
  // 阅读：今天 + 连续 5 天（第 6 天前漏了两次）
  for (let i = 0; i <= 5; i++) checkRows.push({ habitId: yueDu.id, day: daysAgo(i) });
  for (const i of [7, 9, 12, 15]) checkRows.push({ habitId: yueDu.id, day: daysAgo(i) });
  // 喝水：今天还没打，昨天起连续 3 天
  for (let i = 1; i <= 3; i++) checkRows.push({ habitId: heShui.id, day: daysAgo(i) });
  // 运动：隔天打卡，今天没打
  for (let i = 1; i <= 21; i += 2) checkRows.push({ habitId: yunDong.id, day: daysAgo(i) });
  // 每周复盘：最近三周的今天 + 今天（凑本周一次）
  for (const i of [0, 7, 14, 21]) checkRows.push({ habitId: fuPan.id, day: daysAgo(i) });
  await db.habitCheck.createMany({ data: checkRows });

  /* ---------------- 记账（近 3 个月） ---------------- */
  const today = localDay();
  const todayDom = Number(today.slice(8, 10)); // 日
  const thisMonth = today.slice(0, 7);
  const ledgerRows: { kind: string; cents: number; category: string; memo?: string; spentOn: string }[] = [];

  const addExpense = (day: string, yuan: number, category: string, memo?: string) =>
    ledgerRows.push({ kind: "expense", cents: yuanToCents(yuan), category, memo, spentOn: day });

  // 过去 60 天的日常开销（不含今天，今天的固定写死）
  for (let i = 1; i <= 60; i++) {
    const day = daysAgo(i);
    // 餐饮 1~2 笔
    addExpense(day, between(15, 42), "餐饮", pick(["早餐", "午餐", "晚餐", "外卖"]));
    if (rand() > 0.55) addExpense(day, between(9, 25), "餐饮", pick(["早餐", "咖啡", "夜宵"]));
    // 交通
    if (rand() > 0.45) addExpense(day, between(3, 22), "交通", pick(["地铁", "打车", "公交"]));
    // 偶发大额
    if (rand() > 0.9) addExpense(day, between(60, 380), "购物", pick(["日用品", "衣服", "数码配件"]));
    if (rand() > 0.92) addExpense(day, between(35, 120), "娱乐", pick(["电影", "游戏", "演出票"]));
    if (rand() > 0.95) addExpense(day, between(25, 80), "学习", pick(["买书", "专栏订阅"]));
    if (rand() > 0.97) addExpense(day, between(40, 200), "医疗", pick(["药品", "挂号"]));
    if (rand() > 0.94) addExpense(day, between(30, 60), "宠物", pick(["猫粮", "猫砂"]));
  }
  // 今天的固定两笔
  addExpense(today, 12.5, "餐饮", "早餐");
  addExpense(today, 18, "餐饮", "咖啡");
  // 房租：近三个月每月 1 号
  for (let i = 0; i < 3; i++) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    addExpense(localDay(d), 3800, "居住", "房租");
  }
  // 工资：每月 10 号（当月未到 10 号则跳过）
  for (let i = 0; i < 3; i++) {
    const d = new Date();
    d.setDate(10);
    d.setMonth(d.getMonth() - i);
    const day = localDay(d);
    if (day > today) continue;
    ledgerRows.push({ kind: "income", cents: yuanToCents(12850), category: "工资", memo: "月薪", spentOn: day });
  }
  // 其他收入
  ledgerRows.push({ kind: "income", cents: yuanToCents(2400), category: "副业", memo: "接私活", spentOn: daysAgo(23) });
  ledgerRows.push({ kind: "income", cents: yuanToCents(866), category: "理财", memo: "基金赎回", spentOn: daysAgo(41) });
  ledgerRows.push({ kind: "income", cents: yuanToCents(1500), category: "奖金", memo: "季度绩效", spentOn: daysAgo(36) });

  await db.ledgerEntry.createMany({ data: ledgerRows });

  /* ---------------- 日记 ---------------- */
  const diaries = [
    { ago: 1, mood: "good", heading: "安静的一天", body: "下班后没有安排，煮了碗番茄鸡蛋面，翻了几十页书。原来不被消息轰炸的晚上可以这么长。明天想试试把手机放在客厅充电。\n\n小确幸：楼下的桂花开了。" },
    { ago: 2, mood: "great", heading: "项目顺利上线", body: "忙了两周的东西终于上线了，下午团队一起点了下午茶庆祝。虽然还有几个小问题要跟进，但今天允许自己只记住成就感。\n\n另外开始动笔写九月总结，发现比想象中顺利。" },
    { ago: 3, mood: "meh", heading: "有点累", body: "连着几天没睡好，下午开会差点走神。晚上十点就上床了，什么也没干。偶尔允许自己当一条咸鱼，也不错。" },
    { ago: 5, mood: "good", heading: "和朋友去了新开的面馆", body: "老板娘说汤底熬了八个小时，确实喝得出来。聊到很晚，从工作聊到养猫。回家路上风很舒服。\n\n消费：人均 45，值。" },
    { ago: 6, mood: "low", heading: "和爸妈通话时有点不耐烦", body: "他们又开始问相亲的事，我语气重了点，挂了电话就后悔。其实他们只是担心。周末回去看看他们吧，顺便把上次拍的照片洗出来。" },
    { ago: 8, mood: "good", heading: "开始记录生活", body: "决定认真记日记和账单。与其说自律，不如说是想给日子留下证据——证明时间没有白白流走。\n\n第一篇，写给三个月后的自己。" },
    { ago: 11, mood: "great", heading: "久违的citywalk", body: "沿着河边走了两个小时，拍了很多照片。路过一家旧书店淘到一本 1998 年的诗集，扉页还有前主人的签名。\n\n回来路上买了糖炒栗子，烫手但好吃。" },
  ];
  for (const d of diaries) {
    await db.diaryEntry.create({
      data: { day: daysAgo(d.ago), mood: d.mood, heading: d.heading, body: d.body, createdAt: daysAgoAt(d.ago, 21, 30), updatedAt: daysAgoAt(d.ago, 21, 30) },
    });
  }

  /* ---------------- 目标 ---------------- */
  await db.goal.createMany({
    data: [
      { title: "今年读完 12 本书", why: "把刷手机的时间换成纸页", targetValue: 12, progressValue: 7, unit: "本", deadline: `${thisMonth.slice(0, 4)}-12-31` },
      { title: "攒下 5 万元应急金", why: "安全感是自己给的", targetValue: 50000, progressValue: 32000, unit: "元", deadline: `${Number(thisMonth.slice(0, 4)) + 1}-06-30` },
      { title: "累计跑步 500 公里", why: "体检报告别再亮灯了", targetValue: 500, progressValue: 316, unit: "km", deadline: `${thisMonth.slice(0, 4)}-12-31` },
      { title: "搭好个人网站", why: "给兴趣一个落脚点", targetValue: 100, progressValue: 100, unit: "%", stage: "done", doneAt: daysAgoAt(6, 18, 20) },
      { title: "学完 Rust 入门课", why: "暂缓：优先级调整", targetValue: 100, progressValue: 30, unit: "%", stage: "archived" },
    ],
  });

  /* ---------------- 监控 ---------------- */
  const [disk, gold, fx] = await Promise.all([
    db.monitorItem.create({
      data: {
        name: "机械硬盘价格（4TB）", emoji: "🖴", unit: "元", rule: "below", targetValue: 700,
        source: "manual", note: "看到电商价就顺手记一笔；低于 700 元/TB 就出手",
      },
    }),
    db.monitorItem.create({
      data: {
        name: "黄金价格", emoji: "🪙", unit: "元/克", rule: "below", targetValue: 720,
        source: "manual", note: "等回调",
      },
    }),
    db.monitorItem.create({
      data: {
        name: "美元兑人民币汇率", emoji: "💱", unit: "CNY", rule: "below", targetValue: 7.0,
        source: "url", fetchUrl: "https://api.exchangerate.host/latest?base=USD&symbols=CNY",
        fetchPath: "rates.CNY", intervalMin: 360, status: "paused",
        note: "示例 JSON 源，填好后把状态改为 active 即可自动采集",
      },
    }),
  ]);

  const monitorRows: { itemId: number; value: number; takenAt: Date; source: string }[] = [];
  // 硬盘：60 天从 880 缓跌到 686，跌破目标价 → 建议买入
  for (let i = 60; i >= 0; i -= 2) {
    const base = 880 - ((60 - i) / 60) * 210;
    monitorRows.push({ itemId: disk.id, value: Math.round((base + (rand() - 0.5) * 24) * 10) / 10, takenAt: daysAgoAt(i, 10, 0), source: "manual" });
  }
  monitorRows.push({ itemId: disk.id, value: 686, takenAt: daysAgoAt(0, 9, 30), source: "manual" });
  // 黄金：60 天从 745 缓涨到 782，距目标 720 还差 → 偏高
  for (let i = 60; i >= 0; i -= 2) {
    const base = 745 + ((60 - i) / 60) * 32;
    monitorRows.push({ itemId: gold.id, value: Math.round((base + (rand() - 0.5) * 6) * 10) / 10, takenAt: daysAgoAt(i, 12, 0), source: "manual" });
  }
  monitorRows.push({ itemId: gold.id, value: 782.4, takenAt: daysAgoAt(0, 11, 0), source: "manual" });
  await db.monitorSample.createMany({ data: monitorRows });
  void fx;

  const counts = {
    tasks: await db.task.count(),
    habits: await db.habit.count(),
    checks: await db.habitCheck.count(),
    ledger: await db.ledgerEntry.count(),
    diary: await db.diaryEntry.count(),
    goals: await db.goal.count(),
    monitors: await db.monitorItem.count(),
    samples: await db.monitorSample.count(),
    projects: await db.project.count(),
    milestones: await db.milestone.count(),
  };
  // eslint-disable-next-line no-console
  console.log(`[seed] 完成 ✓  ${JSON.stringify(counts)}  (today=${today}, 本月=${thisMonth}, 当月已过 ${todayDom} 天)`);
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(() => void db.$disconnect());
