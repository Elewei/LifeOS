import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Input, InputNumber, Popconfirm, Switch, Upload } from "antd";
import { CloudDownloadOutlined, CloudUploadOutlined, SaveOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api } from "../lib/api";
import type { BackupSetting } from "../lib/types";
import { Button, Chip, EmptyState, KV, Loading, Panel } from "../components/ui";
import { PageHead } from "../components/layout/PageHead";

interface BackupFile {
  schemaVersion?: number;
  exportedAt?: string;
  data?: Record<string, unknown[]>;
}

export function BackupPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [dir, setDir] = useState<string | null>(null);
  const [keepCount, setKeepCount] = useState<number | null>(null);

  const setting = useQuery({ queryKey: ["backup-setting"], queryFn: () => api.get<BackupSetting>("/backup/setting") });

  const loaded = setting.data;
  const dirValue = dir ?? loaded?.dir ?? "";
  const keepValue = keepCount ?? loaded?.keepCount ?? 14;

  const save = useMutation({
    mutationFn: (body: Partial<BackupSetting>) => api.post<BackupSetting>("/backup/setting", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["backup-setting"] });
      void message.success("备份设置已保存");
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const runNow = useMutation({
    mutationFn: () => api.post<{ ok: boolean; filePath?: string; error?: string }>("/backup/run"),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["backup-setting"] });
      if (r.ok) void message.success(`已备份到 ${r.filePath}`);
      else void message.error(r.error ?? "备份失败");
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const restore = useMutation({
    mutationFn: (body: { mode: "replace" | "merge"; data: unknown }) =>
      api.post<{ inserted: number }>("/backup/restore", body),
    onSuccess: (r) => {
      void qc.invalidateQueries();
      void message.success(`已恢复 ${r.inserted} 条记录`);
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const downloadExport = async () => {
    try {
      const payload = await api.get<BackupFile>("/backup/export");
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lifeos-backup-${dayjs().format("YYYYMMDD-HHmmss")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      void message.success("已导出下载");
    } catch (e) {
      void message.error(e instanceof Error ? e.message : "导出失败");
    }
  };

  const handleRestoreFile = (file: File, mode: "replace" | "merge") => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BackupFile;
        if (!parsed.data) {
          void message.error("这个文件不是 LifeOS 备份（缺 data 字段）");
          return;
        }
        restore.mutate({ mode, data: parsed.data });
      } catch {
        void message.error("备份文件解析失败，确认是 JSON 格式");
      }
    };
    reader.readAsText(file);
  };

  if (setting.isLoading) return <Loading label="LOADING SETTINGS" />;
  const s = setting.data;

  return (
    <div>
      <PageHead eyebrow="BACKUP" title="数据备份" desc="本地优先，数据完全在你手里 —— 导出一份就多一份安心" />

      <div className="cols" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 18 }}>
        <Panel no="01" title="手动备份">
          <div className="panel-body-pad">
            <p style={{ fontSize: "var(--fs-base)", color: "var(--text-2)", margin: 0, lineHeight: 1.7 }}>
              导出的是全量 JSON（含任务、习惯、记账、日记、笔记、目标、项目、线索、到期提醒、监控、健康、复盘、联系人），可直接回灌恢复。
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
              <Button variant="primary" onClick={() => void downloadExport()} icon={<CloudDownloadOutlined />}>
                导出并下载
              </Button>
              <Upload
                showUploadList={false}
                accept="application/json,.json"
                beforeUpload={(file) => {
                  handleRestoreFile(file as unknown as File, "merge");
                  return false;
                }}
              >
                <Button variant="ghost" icon={<CloudUploadOutlined />}>从文件恢复（合并）</Button>
              </Upload>
              <Popconfirm
                title="用备份完全替换现有数据？"
                description="当前库里的全部记录会被清空后写入备份内容，此操作不可撤销。"
                okText="确认替换"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = "application/json,.json";
                  input.onchange = () => {
                    const f = input.files?.[0];
                    if (f) handleRestoreFile(f, "replace");
                  };
                  input.click();
                }}
              >
                <Button variant="danger" icon={<CloudUploadOutlined />}>从文件恢复（替换）</Button>
              </Popconfirm>
            </div>
          </div>
        </Panel>

        <Panel no="02" title="自动备份">
          <div className="panel-body-pad">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontSize: "var(--fs-base)", color: "var(--text-2)" }}>每天自动写一份到指定目录</span>
              <Switch
                checked={s?.enabled ?? false}
                onChange={(checked) => save.mutate({ enabled: checked })}
                checkedChildren="已开启"
                unCheckedChildren="已关闭"
              />
            </div>
            <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-3)", margin: "8px 0 0", lineHeight: 1.7 }}>
              建议放 iCloud Drive 或 NAS 同步目录，只保留最近若干份。
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 10, marginTop: 14 }}>
              <div>
                <label className="field-k" style={{ display: "block", marginBottom: 5 }}>
                  备份目录（绝对路径）
                </label>
                <Input placeholder="/Users/你/LifeOS-backups" value={dirValue} onChange={(e) => setDir(e.target.value)} />
              </div>
              <div>
                <label className="field-k" style={{ display: "block", marginBottom: 5 }}>
                  保留份数
                </label>
                <InputNumber
                  min={1}
                  max={365}
                  style={{ width: "100%" }}
                  value={keepValue}
                  onChange={(v) => setKeepCount(typeof v === "number" ? v : null)}
                />
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
              <Button
                variant="ghost"
                onClick={() => save.mutate({ dir: dirValue.trim() || null, keepCount: keepValue })}
                disabled={save.isPending}
                icon={<SaveOutlined />}
              >
                保存设置
              </Button>
              <Button
                variant="ghost"
                onClick={() => runNow.mutate()}
                disabled={!dirValue.trim() || runNow.isPending}
                icon={<ThunderboltOutlined />}
              >
                立即备份一次
              </Button>
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
              {!s?.dir ? (
                <EmptyState code="NOT CONFIGURED">还没有配置备份目录</EmptyState>
              ) : (
                <>
                  <KV k="最近备份">
                    <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {s.lastRunAt ? dayjs(s.lastRunAt).format("YYYY-MM-DD HH:mm") : "尚未执行"}
                      {s.lastRunAt && <Chip tone="green">已备份</Chip>}
                    </span>
                  </KV>
                  {s.lastFilePath && <KV k="文件">{s.lastFilePath}</KV>}
                  {s.lastError && (
                    <KV k="上次失败">
                      <span style={{ color: "var(--red)" }}>{s.lastError}</span>
                    </KV>
                  )}
                </>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
