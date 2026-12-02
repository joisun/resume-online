import {
  useAdminHeaderActions,
  useAdminSession,
} from "@/components/AdminGuard";
import { ResumeView } from "@/components/ResumeView";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { AlertDialog } from "@/components/ui/Dialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ResumeSettings } from "@/types";
import {
  fetchResume,
  fetchSettings,
  saveResume,
} from "@/utils/api";
import { RESUME_TEMPLATE } from "@/utils/markdown";
import { Columns2, Eye, FileText, Save, Sparkles } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

type ViewMode = "split" | "edit" | "preview";

export function AdminPage() {
  const [searchParams] = useSearchParams();
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [settings, setSettings] = useState<Partial<ResumeSettings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const session = useAdminSession();
  const targetUser =
    session.role === "super_admin"
      ? searchParams.get("username") || session.username
      : session.username;

  const isDirty = content !== savedContent;

  useEffect(() => {
    if (!session || !targetUser) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      fetchResume({ username: targetUser, track: false }),
      fetchSettings(targetUser),
    ])
      .then(([resumeData, settingsData]) => {
        if (!active) return;
        const initial = resumeData.content || "";
        setContent(initial);
        setSavedContent(initial);
        setSettings(settingsData);
      })
      .catch((error) => {
        console.error("Failed to load editor data:", error);
        if (active) {
          toast.error("加载失败", { description: "无法获取简历内容" });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetUser, Boolean(session)]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveResume(content, targetUser);
      setSavedContent(content);
      toast.success("保存成功");
    } catch (error) {
      console.error("Save error:", error);
      toast.error("保存失败", { description: "请检查网络连接或后端服务" });
    } finally {
      setSaving(false);
    }
  }, [content, saving, targetUser]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = content.slice(0, start) + "  " + content.slice(end);
      setContent(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const applyTemplate = () => {
    setContent(RESUME_TEMPLATE);
    setConfirmOpen(false);
    toast.success("已插入示例模板");
  };

  const handleTemplateClick = () => {
    if (content.trim() !== "") {
      setConfirmOpen(true);
      return;
    }
    applyTemplate();
  };

  const actions = useMemo(
    () => (
      <div className="flex items-center gap-2">
        <div className="hidden md:block">
          <SegmentedControl<ViewMode>
            variant="tray"
            size="sm"
            aria-label="编辑器视图模式"
            value={viewMode}
            onChange={setViewMode}
            options={[
              {
                value: "edit",
                icon: <FileText className="h-3.5 w-3.5" />,
                ariaLabel: "仅编辑",
              },
              {
                value: "split",
                icon: <Columns2 className="h-3.5 w-3.5" />,
                ariaLabel: "分栏",
              },
              {
                value: "preview",
                icon: <Eye className="h-3.5 w-3.5" />,
                ariaLabel: "仅预览",
              },
            ]}
          />
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<Sparkles className="h-3.5 w-3.5" />}
          onClick={handleTemplateClick}
        >
          <span className="hidden sm:inline">示例模板</span>
        </Button>

        <Button
          variant="primary"
          size="sm"
          loading={saving}
          icon={<Save className="h-3.5 w-3.5" />}
          onClick={() => void handleSave()}
        >
          {saving ? "保存中…" : isDirty ? "保存" : "已保存"}
        </Button>
      </div>
    ),
    [viewMode, saving, isDirty, handleSave, handleTemplateClick]
  );

  useAdminHeaderActions(actions);

  return (
    <>
      <AlertDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="覆盖当前内容？"
        description="当前编辑器已有内容，插入示例模板将会替换当前全部文本。"
        confirmLabel="确认覆盖"
        cancelLabel="取消"
        danger
        onConfirm={applyTemplate}
      />

      {loading ? (
        <div className="flex h-[calc(100vh-53px)] items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
        </div>
      ) : (
        <div className="mx-auto grid h-[calc(100vh-53px)] max-w-7xl grid-cols-1 md:grid-cols-2">
          {viewMode !== "preview" && (
            <div
              className={`flex h-full flex-col border-r border-neutral-200 bg-white ${
                viewMode === "edit" ? "md:col-span-2" : ""
              }`}
            >
              <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-2 text-[11px] text-neutral-400">
                <div className="flex items-center gap-2">
                  <span>MARKDOWN + YAML FRONTMATTER</span>
                  {isDirty && (
                    <Badge tone="warning" dot size="sm">
                      未保存
                    </Badge>
                  )}
                </div>
                <span>Cmd / Ctrl + S 保存</span>
              </div>
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="在此编写 Markdown 简历内容，支持 YAML Frontmatter 元数据…"
                spellCheck={false}
                className="flex-1 resize-none bg-white p-5 font-mono text-[13px] leading-relaxed text-neutral-800 placeholder:text-neutral-300 focus:outline-none"
              />
            </div>
          )}

          {viewMode !== "edit" && (
            <div
              className={`h-full overflow-y-auto bg-neutral-100/70 p-4 sm:p-8 ${
                viewMode === "preview" ? "md:col-span-2" : ""
              }`}
            >
              <div className="mx-auto max-w-[820px] rounded-xl border border-neutral-200/80 bg-white p-6 shadow-sm sm:p-10">
                <ResumeView
                  content={content}
                  fontFamily={settings.FONT_FAMILY}
                  fontWeight={settings.FONT_WEIGHT}
                  theme={settings.THEME}
                  showQr={false}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
