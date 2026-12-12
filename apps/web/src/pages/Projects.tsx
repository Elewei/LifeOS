import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Popconfirm } from "antd";
import { DeleteOutlined, EditOutlined, ExportOutlined } from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";
import { money } from "../lib/format";
import type { Project, ProjectDetail, ProjectStatus } from "../lib/types";
import { Bar, Button, Chip, EmptyState, Panel, Segmented, SkeletonCards } from "../components/ui";
import { useStagger } from "../components/motion/Reveal";
import { PageHead } from "../components/layout/PageHead";
import { ProjectFormModal, STATUS_META } from "../components/project/ProjectFormModal";
import { prefetchPageCode } from "./routes";

export function ProjectsPage() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<"all" | ProjectStatus>("all");
  const [modal, setModal] = useState<{ open: boolean; editing: Project | null }>({ open: false, editing: null });
  const grid = useStagger<HTMLDivElement>();

  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.get<Project[]>("/projects") });

  const invalidate = () => {
    for (const key of ["projects", "project-detail", "overview", "tasks"]) void qc.invalidateQueries({ queryKey: [key] });
  };

  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/projects/${id}`),
    onSuccess: () => {
      invalidate();
      void message.success("已删除（任务与账单保留，仅解除关联）");
    },
    onError: (e: Error) => void message.error(e.message),
  });

  const openDetail = (id: number) => navigate(`/projects/${id}`);
  /** 悬停卡片时把工作区页的代码和数据提前备好，点进去即出 */
  const warmDetail = (id: number) => {
    prefetchPageCode("/projects/:id");
    void qc.prefetchQuery({
      queryKey: ["project-detail", id],
      queryFn: () => api.get<ProjectDetail>(`/projects/${id}`),
      staleTime: 15_000,
    });
  };

  const [searchParams] = useSearchParams();
  const nameQuery = (searchParams.get("q") ?? "").trim();
  const rows = (projects.data ?? []).filter((p) => (filter === "all" || p.status === filter) && (!nameQuery || p.name.includes(nameQuery)));

  return (
    <div>
      <PageHead
        eyebrow="PROJECTS"
        title="项目"
        desc="项目 → 里程碑 → 任务 → 子任务，点进去拆解和推进"
        actions={
          <Button variant="primary" onClick={() => setModal({ open: true, editing: null })}>
            新建项目
          </Button>
        }
      />

      <div className="filter-bar">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { label: "全部", value: "all" },
            ...(Object.keys(STATUS_META) as ProjectStatus[]).map((s) => ({ label: STATUS_META[s].label, value: s })),
          ]}
        />
        <span className="mono" style={{ marginLeft: "auto", fontSize: "var(--fs-xs)", color: "var(--text-3)" }}>
          {projects.isLoading ? "…" : `${rows.length} 个`}
        </span>
      </div>

      {projects.isLoading ? (
        <SkeletonCards count={3} />
      ) : rows.length === 0 ? (
        <section className="panel" style={{ marginTop: 14 }}>
          <EmptyState code={projects.data?.length ? "NO MATCH" : "NO PROJECTS"}>
            {nameQuery ? `没有名称包含「${nameQuery}」的项目` : projects.data?.length ? "这个状态下没有项目" : "还没有项目，把正在推进的事登记进来，再拆成里程碑和任务"}
          </EmptyState>
          {projects.data?.length === 0 && (
            <div style={{ display: "flex", justifyContent: "center", paddingBottom: 18 }}>
              <Button variant="primary" onClick={() => setModal({ open: true, editing: null })}>
                新建第一个项目
              </Button>
            </div>
          )}
        </section>
      ) : (
        <div ref={grid.ref} className={`card-grid ${grid.className}`}>
          {rows.map((p) => {
            const meta = STATUS_META[p.status];
            return (
              <article
                className="card is-link"
                key={p.id}
                role="link"
                tabIndex={0}
                aria-label={`打开项目 ${p.name}`}
                onClick={() => openDetail(p.id)}
                onMouseEnter={() => warmDetail(p.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") openDetail(p.id);
                }}
              >
                <div className="card-head">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h3 className="card-title">{p.name}</h3>
                      <Chip tone={meta.tone === "default" ? "default" : meta.tone}>{meta.label}</Chip>
                    </div>
                    <div className="card-meta">
                      <span>{p.nextAction ? `下一步：${p.nextAction}` : "还没写下一步"}</span>
                      {p.dueDay && <span>截止 {p.dueDay}</span>}
                    </div>
                  </div>
                  {/* 卡片整张可点，操作区不再冒泡 */}
                  <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                    {p.entryUrl && (
                      <Button
                        variant="icon"
                        ariaLabel="打开入口"
                        title="打开入口"
                        onClick={() => window.open(p.entryUrl!, "_blank", "noopener")}
                        icon={<ExportOutlined />}
                      />
                    )}
                    <Button
                      variant="icon"
                      ariaLabel="编辑"
                      title="编辑"
                      onClick={() => setModal({ open: true, editing: p })}
                      icon={<EditOutlined />}
                    />
                    <Popconfirm
                      title="删除项目？"
                      description="关联的任务与账单会保留，只是解除关联。"
                      okText="删除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => remove.mutate(p.id)}
                    >
                      <Button variant="icon" ariaLabel="删除" title="删除" className="is-danger" icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </div>
                </div>

                <div className="card-prog">
                  <Bar value={p.progress / 100} />
                  <b>{p.progress}%</b>
                </div>

                <div className="card-foot">
                  <span>
                    任务 <b>{p.taskDone}</b>/{p.taskTotal}
                  </span>
                  {p.doingCount > 0 && (
                    <span>
                      进行中 <b>{p.doingCount}</b>
                    </span>
                  )}
                  <span>
                    里程碑 <b>{p.milestoneDone}</b>/{p.milestoneTotal}
                  </span>
                  <span style={{ marginLeft: "auto" }}>
                    净额{" "}
                    <b style={{ color: p.profitYuan > 0 ? "var(--green)" : p.profitYuan < 0 ? "var(--red)" : undefined }}>
                      {money(Math.round(p.profitYuan * 100), { sign: p.profitYuan > 0 })}
                    </b>
                  </span>
                </div>

                {p.note && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: "var(--fs-xs)",
                      color: "var(--text-3)",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {p.note}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ProjectFormModal
        open={modal.open}
        editing={modal.editing}
        onClose={() => setModal({ open: false, editing: null })}
        onSaved={(saved, created) => {
          invalidate();
          setModal({ open: false, editing: null });
          // 新建完直接进工作区：接着拆里程碑和任务
          if (created) navigate(`/projects/${saved.id}`);
        }}
      />
    </div>
  );
}
