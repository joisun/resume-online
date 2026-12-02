import { ResumeView, useRenderedResume } from "@/components/ResumeView";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { TextField } from "@/components/ui/TextField";
import { NotFoundPage } from "@/pages/NotFoundPage";
import "@/styles/patterns.css";
import type { ResumeSettings } from "@/types";
import {
  ApiError,
  fetchResume,
  fetchSettings,
  verifyResumeAccess,
} from "@/utils/api";
import { ArrowUp, Check, Copy, Lock, Printer } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";

const DEFAULT_SETTINGS: ResumeSettings = {
  PASSWD: "",
  PASSWD_INPUT_LABEL: "请输入访问密码",
  SUCCESS_TITLE: "验证成功",
  SUCCESS_CONTENT: "欢迎查看简历",
  ERROR_TITLE: "密码错误",
  ERROR_CONTENT: "请检查后重试",
  PASSINPUTPAGE_BG: "circuit-board",
  FONT_FAMILY: "font-sans",
  FONT_WEIGHT: "font-normal",
  THEME: "default",
  DISABLE_TRANSITION: 0,
  HIDE_ACCESS_PASSWD: 0,
};

export function HomePage() {
  const { username } = useParams<{ username?: string }>();
  const targetUser = username?.trim() || "default";

  const [settings, setSettings] = useState<ResumeSettings>(DEFAULT_SETTINGS);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [passwdInput, setPasswdInput] = useState("");
  const [gateError, setGateError] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeId, setActiveId] = useState("");

  const { toc } = useRenderedResume(content);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setUnlocked(false);

    Promise.all([
      fetchSettings(targetUser),
      fetchResume({ username: targetUser }),
    ])
      .then(([settingsData, resumeData]) => {
        if (!active) return;
        const merged = { ...DEFAULT_SETTINGS, ...settingsData };
        setSettings(merged);
        setContent(resumeData.content || "");
        if (resumeData.uuid) {
          sessionStorage.setItem(`access_id:${targetUser}`, resumeData.uuid);
          sessionStorage.setItem("access_id", resumeData.uuid);
        }
        if (!merged.hasPassword && merged.PASSWD.trim() === "") {
          setUnlocked(true);
        }
      })
      .catch((error) => {
        console.error("Failed to load resume:", error);
        if (!active) return;
        if (error instanceof ApiError && error.status === 404) {
          setNotFound(true);
          return;
        }
        toast.error("加载失败", {
          description: "无法获取简历数据，请刷新重试",
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetUser]);

  useEffect(() => {
    if (!unlocked || toc.length === 0) return;
    const headings = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntry = entries.find((entry) => entry.isIntersecting);
        if (visibleEntry) {
          setActiveId(visibleEntry.target.id);
        }
      },
      { rootMargin: "-15% 0px -70% 0px" }
    );

    headings.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [unlocked, toc]);

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await verifyResumeAccess(targetUser, passwdInput.trim());
    if (ok) {
      setUnlocked(true);
      setGateError("");
      toast.success(settings.SUCCESS_TITLE || "成功", {
        description: settings.SUCCESS_CONTENT || "密码正确！",
      });
    } else {
      setGateError(settings.ERROR_CONTENT || "密码错误，请重试");
      toast.error(settings.ERROR_TITLE || "错误", {
        description: settings.ERROR_CONTENT || "请验证密码输入！",
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("已复制简历链接");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("复制失败");
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
          <span className="text-xs text-neutral-400">正在加载简历…</span>
        </div>
      </div>
    );
  }

  if (notFound) {
    return <NotFoundPage />;
  }

  if (!unlocked) {
    return (
      <div
        className={`relative flex min-h-screen items-center justify-center px-4 ${
          settings.PASSINPUTPAGE_BG || "circuit-board"
        }`}
      >
        <div className="absolute inset-0 bg-neutral-950/20 backdrop-blur-[2px]" />
        <div className="relative z-10 w-full max-w-sm rounded-2xl border border-neutral-200/80 bg-white/95 p-6 shadow-xl backdrop-blur-md">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-900 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-neutral-900">
                {settings.PASSWD_INPUT_LABEL || "请输入访问密码"}
              </h1>
              <p className="text-xs text-neutral-500">该在线简历已开启访问保护</p>
            </div>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <TextField
              type="password"
              size="lg"
              value={passwdInput}
              onChange={(e) => {
                setPasswdInput(e.target.value);
                if (gateError) setGateError("");
              }}
              placeholder="输入访问密码"
              error={gateError || undefined}
              autoFocus
              autoComplete="off"
            />

            <Button type="submit" size="lg" className="w-full justify-center">
              查看简历
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-100/80 py-0 sm:py-10 print:bg-white print:py-0">
      <div className="border-b border-neutral-200 bg-white px-4 py-2 text-center text-xs text-neutral-400 sm:hidden print:hidden">
        在电脑端打开可直接打印或导出 PDF
      </div>

      <div className="mx-auto flex max-w-6xl justify-center gap-8 px-0 sm:px-6 print:max-w-none print:px-0">
        {toc.length > 0 && (
          <aside className="hidden w-52 shrink-0 xl:block print:hidden">
            <nav className="sticky top-10 rounded-xl border border-neutral-200/80 bg-white/80 p-4 backdrop-blur-sm">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                目录大纲
              </p>
              <ul className="space-y-1 text-xs">
                {toc.map((item) => {
                  const isActive = activeId === item.id;
                  const indent =
                    item.level === 1
                      ? "pl-0 font-medium"
                      : item.level === 2
                        ? "pl-2"
                        : "pl-4";
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        className={`block truncate rounded py-1 pr-2 transition-colors ${indent} ${
                          isActive
                            ? "font-medium text-neutral-900"
                            : "text-neutral-500 hover:text-neutral-900"
                        }`}
                      >
                        {item.text}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>
        )}

        <main className="w-full max-w-[880px] bg-white px-5 py-8 shadow-sm sm:rounded-xl sm:border sm:border-neutral-200/80 sm:px-12 sm:py-12 print:max-w-none print:rounded-none print:border-none print:p-0 print:shadow-none">
          <ResumeView
            content={content}
            fontFamily={settings.FONT_FAMILY}
            fontWeight={settings.FONT_WEIGHT}
            theme={settings.THEME}
            qrUrl={window.location.href}
            qrPassword={settings.PASSWD}
            hideQrPassword={settings.HIDE_ACCESS_PASSWD === 1}
            animateReveal={settings.DISABLE_TRANSITION === 0}
          />
        </main>
      </div>

      <div className="fixed bottom-6 right-6 z-20 hidden items-center gap-1 rounded-full border border-neutral-200 bg-white/95 p-1.5 shadow-lg backdrop-blur sm:flex print:hidden">
        <Button
          variant="ghost"
          size="sm"
          icon={<Printer className="h-3.5 w-3.5" />}
          onClick={handlePrint}
        >
          打印 / PDF
        </Button>
        <div className="h-4 w-px bg-neutral-200" />
        <IconButton
          icon={
            copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )
          }
          label="复制链接"
          size="md"
          onClick={handleCopyLink}
        />
        <IconButton
          icon={<ArrowUp className="h-3.5 w-3.5" />}
          label="回到顶部"
          size="md"
          onClick={scrollToTop}
        />
      </div>

      <footer className="mt-8 pb-6 text-center text-xs text-neutral-400 print:hidden">
        Powered by{" "}
        <a
          href="https://github.com/jaycethanks/resume-online"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-neutral-500 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900"
        >
          resume-online
        </a>
      </footer>
    </div>
  );
}
