import { useAdminSession } from "@/components/AdminGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TextField } from "@/components/ui/TextField";
import type { VisitorRecord } from "@/types";
import { fetchVisitors } from "@/utils/api";
import dayjs from "dayjs";
import { ChevronDown, ChevronRight, RefreshCw, Search } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

type ViewMode = "grouped" | "detail";
type FilterKind = "all" | "engaged" | "cn" | "today";

interface IpGroup {
  ip: string;
  location: string;
  isp: string;
  visits: VisitorRecord[];
  latestTime: string;
  totalDurationSec: number;
  recordedCount: number;
  isLive: boolean;
}

function getDurationSec(r: VisitorRecord): number | null {
  if (!r.leave_time) return null;
  return Math.max(0, dayjs(r.leave_time).diff(r.created_time, "second"));
}

function isVisitLive(r: VisitorRecord): boolean {
  const now = dayjs();
  if (!r.leave_time) {
    return now.diff(r.created_time, "second") <= 120;
  }
  return now.diff(r.leave_time, "second") <= 35;
}

function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
  }
  return rem > 0 ? `${mins} 分 ${rem} 秒` : `${mins} 分钟`;
}

function formatLocation(r: VisitorRecord): string {
  const raw = [r.country, r.province, r.city]
    .map((s) => (s || "").trim())
    .filter((s) => s !== "" && s !== "0" && s !== "-");

  const deduped: string[] = [];
  for (const part of raw) {
    const normalized = part.replace(/(省|市)$/, "");
    const alreadyExists = deduped.some(
      (prev) => prev.replace(/(省|市)$/, "") === normalized
    );
    if (!alreadyExists) {
      deduped.push(part);
    }
  }
  return deduped.length > 0 ? deduped.join(" · ") : "未知地区";
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, dayjs().diff(iso, "second"));
  if (diffSec < 60) return "刚刚";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} 天前`;
  return dayjs(iso).format("MM-DD HH:mm");
}

function VisitStatusBadge({ record }: { record: VisitorRecord }) {
  const live = isVisitLive(record);
  const sec = getDurationSec(record);

  if (live) {
    return (
      <Badge tone="success" live size="md">
        {sec !== null && sec > 0 ? `正在访问 · ${formatSeconds(sec)}` : "正在访问"}
      </Badge>
    );
  }
  if (sec !== null) {
    return (
      <Badge tone={sec > 5 ? "info" : "neutral"} size="md">
        {formatSeconds(sec)}
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" size="md">
      未记录离开
    </Badge>
  );
}

export function VisitorsPage() {
  const [searchParams] = useSearchParams();
  const [records, setRecords] = useState<VisitorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("grouped");
  const [filterKind, setFilterKind] = useState<FilterKind>("all");
  const [expandedIps, setExpandedIps] = useState<Record<string, boolean>>({});

  const session = useAdminSession();
  const targetUser =
    session.role === "super_admin"
      ? searchParams.get("username") || session.username
      : session.username;

  const loadData = useCallback(
    async (isManual = false) => {
      if (!session || !targetUser) {
        setLoading(false);
        return;
      }
      if (isManual) setRefreshing(true);
      try {
        const data = await fetchVisitors(targetUser);
        setRecords(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch visitors:", error);
        toast.error("获取访客记录失败", { description: "请检查后端服务状态" });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetUser, Boolean(session)]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayStr = dayjs().format("YYYY-MM-DD");

    return records.filter((r) => {
      if (filterKind === "engaged") {
        const sec = getDurationSec(r);
        if ((sec === null || sec <= 5) && !isVisitLive(r)) return false;
      } else if (filterKind === "cn") {
        if (r.country !== "中国") return false;
      } else if (filterKind === "today") {
        if (dayjs(r.created_time).format("YYYY-MM-DD") !== todayStr) return false;
      }

      if (!q) return true;
      const text = [r.ip, r.country, r.province, r.city, r.isp]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return text.includes(q);
    });
  }, [records, query, filterKind]);

  const groupedIps = useMemo<IpGroup[]>(() => {
    const map = new Map<string, IpGroup>();
    for (const r of filteredRecords) {
      const ipKey = r.ip || "未知 IP";
      const existing = map.get(ipKey);
      const sec = getDurationSec(r);
      const live = isVisitLive(r);

      if (!existing) {
        map.set(ipKey, {
          ip: ipKey,
          location: formatLocation(r),
          isp: r.isp && r.isp !== "0" && r.isp !== "-" ? r.isp : "-",
          visits: [r],
          latestTime: r.created_time,
          totalDurationSec: sec ?? 0,
          recordedCount: sec !== null ? 1 : 0,
          isLive: live,
        });
      } else {
        existing.visits.push(r);
        if (dayjs(r.created_time).isAfter(existing.latestTime)) {
          existing.latestTime = r.created_time;
        }
        if (sec !== null) {
          existing.totalDurationSec += sec;
          existing.recordedCount += 1;
        }
        if (live) existing.isLive = true;
      }
    }
    return Array.from(map.values());
  }, [filteredRecords]);

  const stats = useMemo(() => {
    const uniqueIps = new Set(records.map((r) => r.ip).filter(Boolean)).size;
    const recorded = records
      .map((r) => getDurationSec(r))
      .filter((s): s is number => s !== null && s > 0);
    const avgSec =
      recorded.length > 0
        ? Math.round(recorded.reduce((a, b) => a + b, 0) / recorded.length)
        : 0;
    const engagedCount = records.filter((r) => {
      const s = getDurationSec(r);
      return s !== null && s > 5;
    }).length;
    const liveCount = records.filter((r) => isVisitLive(r)).length;

    return {
      total: records.length,
      uniqueIps,
      avgDuration: avgSec > 0 ? formatSeconds(avgSec) : "-",
      engagedCount,
      liveCount,
    };
  }, [records]);

  const toggleExpand = (ip: string) => {
    setExpandedIps((prev) => ({ ...prev, [ip]: !prev[ip] }));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl font-semibold text-neutral-900">访客记录</h1>

          <div className="flex items-center gap-2">
            <div className="flex-1 sm:w-64">
              <TextField
                size="md"
                clearable
                prefix={<Search className="h-3.5 w-3.5" />}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onClear={() => setQuery("")}
                placeholder="搜索 IP / 地区 / 运营商"
              />
            </div>

            <Button
              variant="secondary"
              size="md"
              loading={refreshing}
              icon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
              }
              onClick={() => void loadData(true)}
            >
              刷新
            </Button>
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">独立访客 (IP)</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-900">
              {stats.uniqueIps}
              <span className="ml-1.5 text-xs font-normal text-neutral-400">
                / {stats.total} 次访问
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">有效阅读 (&gt;5秒)</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-900">
              {stats.engagedCount}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">平均有效停留</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-900">
              {stats.avgDuration}
            </p>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs text-neutral-500">当前在线</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-semibold text-neutral-900">
              <span>{stats.liveCount}</span>
              {stats.liveCount > 0 && (
                <Badge tone="success" live size="sm">
                  活跃
                </Badge>
              )}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl<FilterKind>
            variant="buttons"
            size="sm"
            aria-label="筛选条件"
            value={filterKind}
            onChange={setFilterKind}
            options={[
              { value: "all", label: "全部" },
              { value: "engaged", label: "有效阅读 (>5秒)" },
              { value: "cn", label: "仅国内" },
              { value: "today", label: "今天" },
            ]}
          />
          <SegmentedControl<ViewMode>
            variant="tray"
            size="sm"
            aria-label="视图模式"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: "grouped", label: "按 IP 聚合" },
              { value: "detail", label: "全部明细" },
            ]}
          />
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="py-16 text-center text-sm text-neutral-400">
              暂无匹配的访客记录
            </div>
          ) : viewMode === "grouped" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="w-8 px-3 py-3" />
                    <th className="px-4 py-3">地区与运营商</th>
                    <th className="px-4 py-3">IP 地址</th>
                    <th className="px-4 py-3">次数</th>
                    <th className="px-4 py-3">最近访问</th>
                    <th className="px-4 py-3">累计有效停留</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {groupedIps.map((group) => {
                    const expanded = Boolean(expandedIps[group.ip]);
                    const hasMultiple = group.visits.length > 1;
                    return (
                      <Fragment key={group.ip}>
                        <tr
                          onClick={() => hasMultiple && toggleExpand(group.ip)}
                          className={`transition-colors hover:bg-neutral-50/70 ${
                            hasMultiple ? "cursor-pointer" : ""
                          }`}
                        >
                          <td className="px-3 py-3 text-neutral-400">
                            {hasMultiple &&
                              (expanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              ))}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-neutral-900">
                              {group.location}
                            </div>
                            {group.isp !== "-" && (
                              <div className="text-xs text-neutral-400">
                                {group.isp}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-neutral-600">
                            {group.ip}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Badge
                              tone={hasMultiple ? "purple" : "neutral"}
                              size="md"
                            >
                              {group.visits.length} 次
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="text-xs font-medium text-neutral-800">
                              {formatRelativeTime(group.latestTime)}
                            </div>
                            <div className="font-mono text-[11px] text-neutral-400">
                              {dayjs(group.latestTime).format(
                                "YYYY-MM-DD HH:mm:ss"
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {group.isLive ? (
                              <Badge tone="success" live size="md">
                                正在访问
                              </Badge>
                            ) : group.recordedCount > 0 ? (
                              <Badge
                                tone={
                                  group.totalDurationSec > 5
                                    ? "info"
                                    : "neutral"
                                }
                                size="md"
                              >
                                {formatSeconds(group.totalDurationSec)}
                              </Badge>
                            ) : (
                              <Badge tone="neutral" size="md">
                                未记录离开
                              </Badge>
                            )}
                          </td>
                        </tr>

                        {expanded &&
                          group.visits.map((v) => (
                            <tr
                              key={v.id}
                              className="bg-neutral-50/50 text-xs text-neutral-600"
                            >
                              <td />
                              <td colSpan={3} className="px-4 py-2 font-mono">
                                访问：{dayjs(v.created_time).format("YYYY-MM-DD HH:mm:ss")}
                                {v.leave_time &&
                                  ` → 离开：${dayjs(v.leave_time).format("HH:mm:ss")}`}
                              </td>
                              <td />
                              <td className="px-4 py-2">
                                <VisitStatusBadge record={v} />
                              </td>
                            </tr>
                          ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">访问时间</th>
                    <th className="px-4 py-3">地区与运营商</th>
                    <th className="px-4 py-3">IP 地址</th>
                    <th className="px-4 py-3">离开时间</th>
                    <th className="px-4 py-3">停留状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredRecords.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-neutral-50/70"
                    >
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="text-xs font-medium text-neutral-800">
                          {formatRelativeTime(item.created_time)}
                        </div>
                        <div className="font-mono text-[11px] text-neutral-400">
                          {dayjs(item.created_time).format("YYYY-MM-DD HH:mm:ss")}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-neutral-800">
                          {formatLocation(item)}
                        </div>
                        {item.isp && item.isp !== "0" && item.isp !== "-" && (
                          <div className="text-xs text-neutral-400">
                            {item.isp}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-neutral-600">
                        {item.ip || "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-neutral-500">
                        {item.leave_time
                          ? dayjs(item.leave_time).format("YYYY-MM-DD HH:mm:ss")
                          : "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <VisitStatusBadge record={item} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
  );
}
