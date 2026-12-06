import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Input, InputNumber, Popconfirm, Skeleton, Switch, Tag, Typography, Upload } from "antd";
import { CloudDownloadOutlined, CloudUploadOutlined, SaveOutlined, ThunderboltOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { api } from "../lib/api";
import type { BackupSetting } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

/** 导出文件的形状（只用到顶层结构） */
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

  // 首次拿到设置后灌进本地草稿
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

  /** 浏览器直接下载一份全量 JSON */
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

  /** 读本地文件并恢复（replace 会清空现有数据） */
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

  if (setting.isLoading) {
    return (
      <div>
        <PageHeader title="数据备份" description="本地优先，数据完全在你手里" />
        <div className="card-modern mt-4 p-6"><Skeleton active paragraph={{ rows: 6 }} /></div>
      </div>
    );
  }

  const s = setting.data;

  return (
    <div>
      <PageHeader title="数据备份" description="本地优先，数据完全在你手里 —— 导出一份就多一份安心" />

      {/* 手动导出 / 恢复 */}
      <section className="card-modern mt-4 p-5">
        <Typography.Text strong className="text-[15px]">手动备份</Typography.Text>
        <p className="mt-1 text-[13px] text-neutral-500">
          导出的是全量 JSON（含任务、习惯、记账、日记、笔记、目标、项目、线索、到期提醒、监控、健康、复盘），可直接回灌恢复。
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="primary" icon={<CloudDownloadOutlined />} onClick={() => void downloadExport()}>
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
            <Button icon={<CloudUploadOutlined />} loading={restore.isPending}>
              从文件恢复（合并）
            </Button>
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
            <Button danger icon={<CloudUploadOutlined />} loading={restore.isPending}>
              从文件恢复（替换）
            </Button>
          </Popconfirm>
        </div>
      </section>

      {/* 自动备份 */}
      <section className="card-modern mt-4 p-5">
        <div className="flex items-center justify-between">
          <Typography.Text strong className="text-[15px]">自动备份</Typography.Text>
          <Switch
            checked={s?.enabled ?? false}
            onChange={(checked) => save.mutate({ enabled: checked })}
            checkedChildren="已开启"
            unCheckedChildren="已关闭"
          />
        </div>
        <p className="mt-1 text-[13px] text-neutral-500">
          开启后每天自动写一份备份到你指定的目录（建议放 iCloud Drive 或 NAS 同步目录），只保留最近若干份。
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-[1fr_160px]">
          <div>
            <label className="mb-1 block text-xs text-neutral-500">备份目录（绝对路径）</label>
            <Input
              placeholder="/Users/你/LifeOS-backups"
              value={dirValue}
              onChange={(e) => setDir(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-neutral-500">保留份数</label>
            <InputNumber
              min={1}
              max={365}
              style={{ width: "100%" }}
              value={keepValue}
              onChange={(v) => setKeepCount(typeof v === "number" ? v : null)}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            icon={<SaveOutlined />}
            loading={save.isPending}
            onClick={() => save.mutate({ dir: dirValue.trim() || null, keepCount: keepValue })}
          >
            保存设置
          </Button>
          <Button
            icon={<ThunderboltOutlined />}
            loading={runNow.isPending}
            disabled={!dirValue.trim()}
            onClick={() => runNow.mutate()}
          >
            立即备份一次
          </Button>
        </div>

        {/* 状态回显 */}
        <div className="mt-4 border-t border-black/5 pt-3 text-[13px] dark:border-white/5">
          {!s?.dir ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有配置备份目录" />
          ) : (
            <div className="flex flex-col gap-1 text-neutral-500">
              <div>
                最近备份：
                {s.lastRunAt ? dayjs(s.lastRunAt).format("YYYY-MM-DD HH:mm") : "尚未执行"}
                {s.lastRunAt && <Tag className="!ml-2" color="green">已备份</Tag>}
              </div>
              {s.lastFilePath && <div className="truncate text-xs">文件：{s.lastFilePath}</div>}
              {s.lastError && (
                <div className="text-xs" style={{ color: "#dc2626" }}>
                  上次失败：{s.lastError}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
