import { useEffect, useState } from "react";
import { read } from "./api";
import type { Translate } from "./format";

type Timer = {
  name: string;
  job: string;
  state: string;
  timezone: string;
  next_run_at?: string;
  last_run?: {
    at: string;
    error?: string;
    skipped?: string;
    task_ids: string[];
  };
};

export function Schedules({ revision, t }: { revision: number; t: Translate }) {
  const [timers, setTimers] = useState<Timer[] | null>([]);
  useEffect(() => {
    const controller = new AbortController();
    read<Timer[]>("list_schedules", {}, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setTimers(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTimers(null);
      });
    return () => controller.abort();
  }, [revision]);
  if (!timers)
    return (
      <p className="meta">
        {t("暂时无法读取定时任务", "Could not load schedules")}
      </p>
    );
  if (!timers.length) return null;

  const state: Record<string, string> = {
    active: t("运行中", "Active"),
    failed: t("失败", "Failed"),
    paused: t("已暂停", "Paused"),
    disabled: t("未启用", "Disabled"),
    stopped: t("已停止", "Stopped"),
    completed: t("已完成", "Completed"),
  };
  return (
    <details className="panel details">
      <summary>
        {t("本机定时任务", "Local schedules")} · {timers.length}
      </summary>
      {timers.map(
        ({ name, state: status, job, next_run_at, timezone, last_run }) => {
          const format = (value: string) =>
            new Date(value).toLocaleString(t("zh-CN", "en-GB"), {
              timeZone: timezone,
              hour12: false,
            });
          return (
            <section className="timer" key={name}>
              <div className="meta">
                <b>
                  {name} · {job}
                </b>
                <span className="pill">{state[status] || status}</span>
                {next_run_at && (
                  <span>
                    {t("下次检查", "Next check")} {format(next_run_at)} ·{" "}
                    {timezone}
                  </span>
                )}
              </div>
              {last_run && (
                <div className="meta">
                  <span>
                    {t("上次检查", "Last check")} {format(last_run.at)}
                  </span>
                  <span>
                    {last_run.error ||
                      last_run.skipped ||
                      (last_run.task_ids.length
                        ? last_run.task_ids.join(", ")
                        : t("未提交新任务", "No new tasks"))}
                  </span>
                </div>
              )}
            </section>
          );
        },
      )}
    </details>
  );
}
