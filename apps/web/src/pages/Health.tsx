import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Switch,
  Tag,
  Typography,
} from "antd";
import { CloudDownloadOutlined, MinusOutlined, PlusOutlined, SettingOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { EXERCISE_KINDS, HEALTH_GOALS } from "@lifeos/shared";
import { api } from "../lib/api";
import { todayStr } from "../lib/format";
import type { HealthLog, HealthSource } from "../lib/types";
import { LineChart } from "../components/LineChart";
import { PageHeader } from "../components/PageHeader";

const GREEN = "#10b981";

/** 今天这一行在本地先改、即时落库（单用户本地工具，冲突面为零） */
interface TodayDraft {
  weightKg?: number | null;
  exerciseMinutes?: number | null;
  exerciseKind?: string | null;
  sleepMinutes?: number | null;
  sleepWindow?: string | null;
  deepSleepPct?: number | null;
}

interface SourceFormValues {
  url?: string;
  weightPath?: string;
  exercisePath?: string;
  sleepPath?: string;
  deepSleepPath?: string;
  enabled?: boolean;
}

/** PUT /health/source 的请求体（字段与后端 SourceDto 对齐，可置 null 清空） */
interface SourceBody {
  url?: string | null;
  weightPath?: string | null;
  exercisePath?: string | null;
  sleepPath?: string | null;
  deepSleepPath?: string | null;
  enabled?: boolean;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** 简易条形组：每日一根柱，虚线为目标线（CSS 实现，跟 Linear 风格一致） */
function DayBars({
  values,
  labels,
  goal,
  unit,
  color = GREEN,
  goalLabel,
}: {
  values: (number | null)[];
  labels: string[];
  goal?: number | null;
  unit?: string;
  color?: string;
  goalLabel?: string;
}) {
  const shown = values.filter((v): v is number => v != null);
  const max = Math.max(...shown, goal ?? 0, 1) * 1.15;
  return (
    <div>
      <div className="relative flex h-28 items-end gap-1.5">
        {goal != null && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${(goal / max) * 100}%`, borderColor: "#f59e0b" }}
          >
            <span className="absolute -top-4 right-0 text-[10px]" style={{ color: "#f59e0b" }}>
              {goalLabel ?? `目标 ${goal}${unit ?? ""}`}
            </span>
          </div>
        )}
        {values.map((v, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end" title={labels[i]}>
            <div
              className="w-full rounded-t-md transition-all"
              style={{
                height: v == null ? 2 : `${Math.max(4, (v / max) * 100)}%`,
                background: v == null ? "rgba(16,24,40,0.08)" : color,
                opacity: v == null ? 1 : 0.85,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {labels.map((l, i) => (
          <div key={i} className="flex-1 text-center text-[10px] text-neutral-400">{l}</div>
        ))}
      </div>
    </div>
  );
}

export function HealthPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const today = todayStr();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceForm] = Form.useForm<SourceFormValues>();

  const logs = useQuery({ queryKey: ["health"], queryFn: () => api.get<HealthLog[]>("/health?days=120") });
  const source = useQuery({ queryKey: ["health-source"], queryFn: () => api.get<HealthSource>("/health/source") });

  const [draft, setDraft] = useState<TodayDraft>({});
  const todayRow = useMemo(() => (logs.data ?? []).find((l) => l.day === today), [logs.data, today]);
  useEffect(() => {
    if (!todayRow) return;
    setDraft({
      weightKg: todayRow.weightKg ?? null,
      exerciseMinutes: todayRow.exerciseMinutes ?? null,
      exerciseKind: todayRow.exerciseKind ?? null,
      sleepMinutes: todayRow.sleepMinutes ?? null,
      sleepWindow: todayRow.sleepWindow ?? null,
      deepSleepPct: todayRow.deepSleepPct ?? null,
    });
  }, [todayRow?.day, todayRow?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveToday = useMutation({
    mutationFn: (body: TodayDraft) => api.put<HealthLog>(`/health/${today}`, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["health"] });
      void qc.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const patchToday = (patch: TodayDraft) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveToday.mutate(next);
  };

  const saveSource = useMutation({
    mutationFn: (body: SourceBody) => api.put<HealthSource>("/health/source", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["health-source"] });
      void message.success("数据源已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });
  const fetchNow = useMutation({
    mutationFn: () => api.post<{ ok: boolean; written: number }>("/health/fetch"),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["health"] });
      void qc.invalidateQueries({ queryKey: ["health-source"] });
      void message.success(`同步完成，写入了 ${res.written} 个字段`);
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const openSourceEditor = () => {
    const s = source.data;
    sourceForm.setFieldsValue({
      url: s?.url ?? undefined,
      weightPath: s?.weightPath ?? undefined,
      exercisePath: s?.exercisePath ?? undefined,
      sleepPath: s?.sleepPath ?? undefined,
      deepSleepPath: s?.deepSleepPath ?? undefined,
      enabled: s?.enabled ?? false,
    });
    setSourceOpen(true);
  };

  const submitSource = async () => {
    const v = await sourceForm.validateFields();
    saveSource.mutate({
      url: v.url ?? null,
      weightPath: v.weightPath ?? null,
      exercisePath: v.exercisePath ?? null,
      sleepPath: v.sleepPath ?? null,
      deepSleepPath: v.deepSleepPath ?? null,
      enabled: v.enabled ?? false,
    });
    setSourceOpen(false);
  };

  // ---------- 图表数据 ----------
  const all = logs.data ?? [];
  const weightSeries = useMemo(
    () => all.filter((l) => l.weightKg != null).map((l) => ({ value: l.weightKg as number, takenAt: l.day })),
    [all],
  );
  const weightDelta = useMemo(() => {
    if (weightSeries.length < 2) return null;
    const first = weightSeries[Math.max(0, weightSeries.length - 15)]?.value ?? 0;
    const last = weightSeries[weightSeries.length - 1]?.value ?? 0;
    return round1(last - first);
  }, [weightSeries]);

  const last7 = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => dayjs(today).subtract(6 - i, "day").format("YYYY-MM-DD"));
    const byDay = new Map(all.map((l) => [l.day, l]));
    const WEEK = ["一", "二", "三", "四", "五", "六", "日"];
    return {
      labels: days.map((d) => WEEK[(dayjs(d).day() + 6) % 7] ?? ""),
      values: days.map((d) => byDay.get(d)?.exerciseMinutes ?? null),
    };
  }, [all, today]);
  const weekExercise = last7.values.reduce<number>((s, v) => s + (v ?? 0), 0);

  const last14Sleep = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => dayjs(today).subtract(13 - i, "day").format("YYYY-MM-DD"));
    const byDay = new Map(all.map((l) => [l.day, l]));
    const values = days.map((d) => {
      const m = byDay.get(d)?.sleepMinutes;
      return m == null ? null : round1(m / 60);
    });
    const shown = values.filter((v): v is number => v != null);
    const avg = shown.length ? round1(shown.reduce((s, v) => s + v, 0) / shown.length) : null;
    return {
      labels: days.map((d) => dayjs(d).format("M.D")),
      values,
      avg,
    };
  }, [all, today]);

  const sleepHours = draft.sleepMinutes != null ? round1(draft.sleepMinutes / 60) : null;
  const src = source.data;

  return (
    <div>
      <PageHeader
        title="健康记录"
        description="每天一行：体重、运动、睡眠。手动记，或者接手表的 JSON 接口自动采集"
        extra={
          <>
            {src?.enabled && (
              <Tag icon={<CloudDownloadOutlined />} color="success">自动采集中</Tag>
            )}
            {src?.lastError && (
              <Tag color="error" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }} title={src.lastError}>
                上次同步失败
              </Tag>
            )}
            <Button icon={<CloudDownloadOutlined />} loading={fetchNow.isPending} onClick={() => fetchNow.mutate()}>
              立即同步
            </Button>
            <Button icon={<SettingOutlined />} onClick={openSourceEditor}>数据源</Button>
          </>
        }
      />

      {logs.isLoading ? (
        <div className="py-16 text-center"><Skeleton active paragraph={{ rows: 6 }} /></div>
      ) : (
        <>
          {/* 今日三联 */}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* 体重 */}
            <section className="card-modern card-hover p-5">
              <Typography.Text type="secondary" className="text-xs">今日体重</Typography.Text>
              <div className="mt-1 flex items-end gap-1">
                <span className="tabular-nums text-[28px] font-semibold leading-none">
                  {draft.weightKg != null ? draft.weightKg.toFixed(1) : "—"}
                </span>
                <span className="text-sm text-neutral-400">kg</span>
                {weightDelta != null && weightDelta !== 0 && (
                  <span className={`ml-2 text-xs ${weightDelta < 0 ? "" : "text-neutral-500"}`} style={weightDelta < 0 ? { color: GREEN } : undefined}>
                    {weightDelta > 0 ? "+" : ""}{weightDelta} kg · 近两周
                  </span>
                )}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="small"
                  icon={<MinusOutlined />}
                  aria-label="体重减 0.1"
                  onClick={() => patchToday({ weightKg: round1((draft.weightKg ?? 70) - 0.1) })}
                />
                <InputNumber
                  value={draft.weightKg ?? undefined}
                  min={20}
                  max={400}
                  step={0.1}
                  style={{ width: 96 }}
                  onChange={(v) => setDraft((d) => ({ ...d, weightKg: v ?? null }))}
                  onBlur={() => draft.weightKg != null && patchToday({ weightKg: draft.weightKg })}
                  onPressEnter={() => draft.weightKg != null && patchToday({ weightKg: draft.weightKg })}
                />
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  aria-label="体重加 0.1"
                  onClick={() => patchToday({ weightKg: round1((draft.weightKg ?? 70) + 0.1) })}
                />
              </div>
            </section>

            {/* 运动 */}
            <section className="card-modern card-hover p-5">
              <Typography.Text type="secondary" className="text-xs">今日运动</Typography.Text>
              <div className="mt-1 flex items-end gap-1">
                <span className="tabular-nums text-[28px] font-semibold leading-none">{draft.exerciseMinutes ?? "—"}</span>
                <span className="text-sm text-neutral-400">分钟{draft.exerciseKind ? ` · ${draft.exerciseKind}` : ""}</span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="small"
                  icon={<MinusOutlined />}
                  aria-label="运动减 5 分钟"
                  onClick={() => patchToday({ exerciseMinutes: Math.max(0, (draft.exerciseMinutes ?? 0) - 5) })}
                />
                <InputNumber
                  value={draft.exerciseMinutes ?? undefined}
                  min={0}
                  max={1440}
                  step={5}
                  style={{ width: 96 }}
                  onChange={(v) => setDraft((d) => ({ ...d, exerciseMinutes: v ?? null }))}
                  onBlur={() => draft.exerciseMinutes != null && patchToday({ exerciseMinutes: draft.exerciseMinutes })}
                  onPressEnter={() => draft.exerciseMinutes != null && patchToday({ exerciseMinutes: draft.exerciseMinutes })}
                />
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  aria-label="运动加 5 分钟"
                  onClick={() => patchToday({ exerciseMinutes: (draft.exerciseMinutes ?? 0) + 5 })}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EXERCISE_KINDS.map((k) => (
                  <Tag.CheckableTag
                    key={k}
                    checked={draft.exerciseKind === k}
                    onChange={(checked) => patchToday({ exerciseKind: checked ? k : null })}
                  >
                    {k}
                  </Tag.CheckableTag>
                ))}
              </div>
            </section>

            {/* 睡眠 */}
            <section className="card-modern card-hover p-5">
              <Typography.Text type="secondary" className="text-xs">昨晚睡眠</Typography.Text>
              <div className="mt-1 flex items-end gap-1">
                <span className="tabular-nums text-[28px] font-semibold leading-none">{sleepHours ?? "—"}</span>
                <span className="text-sm text-neutral-400">小时</span>
                {draft.deepSleepPct != null && <span className="ml-2 text-xs text-neutral-500">深睡 {draft.deepSleepPct}%</span>}
              </div>
              <div className="mt-3 flex items-center gap-2">
                <InputNumber
                  value={sleepHours ?? undefined}
                  min={0}
                  max={24}
                  step={0.25}
                  style={{ width: 96 }}
                  onChange={(v) => setDraft((d) => ({ ...d, sleepMinutes: v == null ? null : Math.round(v * 60) }))}
                  onBlur={() => draft.sleepMinutes != null && patchToday({ sleepMinutes: draft.sleepMinutes })}
                  onPressEnter={() => draft.sleepMinutes != null && patchToday({ sleepMinutes: draft.sleepMinutes })}
                />
                <Input
                  placeholder="23:40–07:10"
                  value={draft.sleepWindow ?? undefined}
                  maxLength={40}
                  style={{ width: 130 }}
                  onChange={(e) => setDraft((d) => ({ ...d, sleepWindow: e.target.value || null }))}
                  onPressEnter={() => patchToday({ sleepWindow: draft.sleepWindow ?? null })}
                  onBlur={() => patchToday({ sleepWindow: draft.sleepWindow ?? null })}
                />
              </div>
              <Typography.Text type="secondary" className="mt-2 block text-[11px]">
                目标 {HEALTH_GOALS.sleepMinutes / 60} 小时 · 手表数据可自动同步
              </Typography.Text>
            </section>
          </div>

          {/* 图表区 */}
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
            <section className="card-modern p-5 xl:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <Typography.Text strong>体重 · 90 天</Typography.Text>
                {weightDelta != null && (
                  <Typography.Text type="secondary" className="text-xs">
                    {weightDelta <= 0 ? `${weightDelta} kg` : `+${weightDelta} kg`}（近两周）
                  </Typography.Text>
                )}
              </div>
              <LineChart points={weightSeries} height={200} formatValue={(v) => `${v.toFixed(1)} kg`} />
            </section>

            <section className="card-modern p-5">
              <div className="mb-3 flex items-center justify-between">
                <Typography.Text strong>运动 · 本周分钟</Typography.Text>
                <Typography.Text type="secondary" className="text-xs">
                  本周 {weekExercise} / {HEALTH_GOALS.weeklyExerciseMinutes} 分钟
                  {weekExercise >= HEALTH_GOALS.weeklyExerciseMinutes && " · 已达标 🎉"}
                </Typography.Text>
              </div>
              <DayBars
                values={last7.values}
                labels={last7.labels}
                goal={Math.round(HEALTH_GOALS.weeklyExerciseMinutes / 7)}
                unit="′"
                goalLabel={`日均 ${Math.round(HEALTH_GOALS.weeklyExerciseMinutes / 7)}′`}
              />
            </section>

            <section className="card-modern p-5 xl:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <Typography.Text strong>睡眠 · 近 14 天</Typography.Text>
                <Typography.Text type="secondary" className="text-xs">
                  {last14Sleep.avg != null ? `均值 ${last14Sleep.avg}h` : "暂无数据"}
                </Typography.Text>
              </div>
              <DayBars
                values={last14Sleep.values}
                labels={last14Sleep.labels}
                goal={HEALTH_GOALS.sleepMinutes / 60}
                unit="h"
                goalLabel={`目标 ${HEALTH_GOALS.sleepMinutes / 60}h`}
              />
            </section>
          </div>
        </>
      )}

      {/* 数据源配置 */}
      <Modal
        title="健康数据源 · JSON 接口"
        open={sourceOpen}
        onCancel={() => setSourceOpen(false)}
        onOk={() => void submitSource()}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
        confirmLoading={saveSource.isPending}
      >
        <Typography.Paragraph type="secondary" className="!mb-3 !text-xs">
          填一个返回 JSON 的 http(s) 地址（比如手表 App 的开放接口），再用点路径取值；每天会自动同步一次。
        </Typography.Paragraph>
        <Form form={sourceForm} layout="vertical" className="!pt-1">
          <Form.Item name="url" label="数据地址" rules={[{ required: true, message: "填一个返回 JSON 的 http(s) 地址" }]}>
            <Input placeholder="https://api.example.com/wearables/today" />
          </Form.Item>
          <div className="grid grid-cols-2 gap-x-3">
            <Form.Item name="weightPath" label="体重路径（kg）" initialValue="weightKg">
              <Input placeholder="weightKg" />
            </Form.Item>
            <Form.Item name="exercisePath" label="运动路径（分钟）" initialValue="exerciseMinutes">
              <Input placeholder="exerciseMinutes" />
            </Form.Item>
            <Form.Item name="sleepPath" label="睡眠路径（分钟）" initialValue="sleepMinutes">
              <Input placeholder="sleepMinutes" />
            </Form.Item>
            <Form.Item name="deepSleepPath" label="深睡占比路径（%）">
              <Input placeholder="deepSleepPct（可选）" />
            </Form.Item>
          </div>
          <Form.Item name="enabled" label="自动采集（每天一次）" valuePropName="checked">
            <Switch />
          </Form.Item>
          {src?.lastFetchedAt && (
            <Typography.Text type="secondary" className="text-xs">
              上次同步：{dayjs(src.lastFetchedAt).format("MM-DD HH:mm")}
              {src.lastError ? ` · 失败：${src.lastError}` : " · 成功"}
            </Typography.Text>
          )}
        </Form>
      </Modal>
    </div>
  );
}
