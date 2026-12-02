import { useAdminSession } from "@/components/AdminGuard";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import "@/styles/patterns.css";
import type {
  BgPattern,
  FontFamily,
  FontWeight,
  ResumeTheme,
  RootSettingsForm,
} from "@/types";
import {
  ApiError,
  changeAccountPassword,
  fetchRootSettings,
  updateRootSettings,
} from "@/utils/api";
import { KeyRound, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";

const BG_PATTERNS: { value: BgPattern; label: string }[] = [
  { value: "circuit-board", label: "电路板" },
  { value: "wave", label: "海浪" },
  { value: "foliage", label: "枝叶" },
  { value: "food", label: "趣食" },
  { value: "square", label: "像素方格" },
];

const THEMES: { value: ResumeTheme; label: string }[] = [
  { value: "default", label: "经典简约 (Default)" },
  { value: "modern", label: "现代蓝调 (Modern)" },
  { value: "compact", label: "紧凑单页 (Compact)" },
];

const FONT_FAMILIES: { value: FontFamily; label: string }[] = [
  { value: "font-sans", label: "无衬线 (Sans)" },
  { value: "font-serif", label: "衬线体 (Serif)" },
  { value: "font-mono", label: "等宽体 (Mono)" },
];

const FONT_WEIGHTS: { value: FontWeight; label: string }[] = [
  { value: "font-thin", label: "极细 (Thin)" },
  { value: "font-normal", label: "常规 (Normal)" },
  { value: "font-medium", label: "中等 (Medium)" },
  { value: "font-semibold", label: "半粗 (Semibold)" },
  { value: "font-bold", label: "粗体 (Bold)" },
];

const INITIAL_FORM: RootSettingsForm = {
  PASSWD: "",
  PASSINPUTPAGE_BG: "circuit-board",
  PASSWD_INPUT_LABEL: "请输入密码",
  SUCCESS_TITLE: "成功",
  SUCCESS_CONTENT: "密码正确！",
  ERROR_TITLE: "错误！",
  ERROR_CONTENT: "请验证密码输入！",
  FONT_FAMILY: "font-sans",
  FONT_WEIGHT: "font-normal",
  THEME: "default",
  DISABLE_TRANSITION: false,
  HIDE_ACCESS_PASSWD: false,
};

export function SuperPage() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState<RootSettingsForm>(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPwd, setChangingPwd] = useState(false);

  const session = useAdminSession();
  const targetUser =
    session.role === "super_admin"
      ? searchParams.get("username") || session.username
      : session.username;

  useEffect(() => {
    if (!session || !targetUser) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchRootSettings(targetUser)
      .then((data) => {
        if (!active) return;
        setForm((prev) => ({ ...prev, ...data }));
      })
      .catch((error) => {
        console.error("Failed to fetch root settings:", error);
        if (active) {
          toast.error("加载设置失败", { description: "无法获取系统配置" });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetUser, Boolean(session)]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updateRootSettings(form, targetUser);
      toast.success("设置已更新");
    } catch (error) {
      console.error("Update settings failed:", error);
      toast.error("更新失败", { description: "请检查输入后重试" });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (changingPwd) return;
    if (newPassword.trim().length < 4) {
      toast.error("新密码至少需要 4 位");
      return;
    }
    setChangingPwd(true);
    try {
      await changeAccountPassword(
        {
          currentPassword: currentPassword.trim(),
          newPassword: newPassword.trim(),
        },
        targetUser
      );
      setCurrentPassword("");
      setNewPassword("");
      toast.success("登录密码已更新");
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CURRENT_PASSWORD") {
        toast.error("当前密码不正确");
      } else {
        toast.error("修改密码失败");
      }
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <>
      {loading ? (
        <div className="flex h-[calc(100vh-53px)] items-center justify-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
        </div>
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-neutral-900">系统设置</h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-8">
            <section className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-neutral-900">
                访问与安全
              </h2>
              <div className="grid grid-cols-1 gap-4">
                <TextField
                  id="accessPasswd"
                  label="简历访问密码"
                  optional
                  type="password"
                  size="lg"
                  value={form.PASSWD}
                  onChange={(e) =>
                    setForm({ ...form, PASSWD: e.target.value })
                  }
                  placeholder="留空则公开访问"
                />
              </div>

              <div className="mt-5 flex flex-col gap-3 border-t border-neutral-100 pt-4">
                <Switch
                  id="hideAccessPasswd"
                  placement="end"
                  label="不在二维码下方显示访问密码"
                  checked={form.HIDE_ACCESS_PASSWD}
                  onChange={(e) =>
                    setForm({ ...form, HIDE_ACCESS_PASSWD: e.target.checked })
                  }
                />

                <Switch
                  id="disableTransition"
                  placement="end"
                  label="禁用进入简历时的渐入动效"
                  checked={form.DISABLE_TRANSITION}
                  onChange={(e) =>
                    setForm({ ...form, DISABLE_TRANSITION: e.target.checked })
                  }
                />
              </div>
            </section>

            <section className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-neutral-900">
                排版与主题
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  id="themeSelect"
                  label="简历主题"
                  size="lg"
                  value={form.THEME}
                  onChange={(val) =>
                    setForm({ ...form, THEME: val as ResumeTheme })
                  }
                  options={THEMES}
                />

                <Select
                  id="fontFamilySelect"
                  label="字体家族"
                  size="lg"
                  value={form.FONT_FAMILY}
                  onChange={(val) =>
                    setForm({ ...form, FONT_FAMILY: val as FontFamily })
                  }
                  options={FONT_FAMILIES}
                />

                <Select
                  id="fontWeightSelect"
                  label="正文字重"
                  size="lg"
                  value={form.FONT_WEIGHT}
                  onChange={(val) =>
                    setForm({ ...form, FONT_WEIGHT: val as FontWeight })
                  }
                  options={FONT_WEIGHTS}
                />
              </div>
            </section>

            <section className="rounded-xl border border-neutral-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold text-neutral-900">
                密码验证页外观与文案
              </h2>

              <div className="mb-4">
                <span className="mb-2 block text-xs font-medium text-neutral-600">
                  背景纹理
                </span>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {BG_PATTERNS.map((pattern) => {
                    const selected = form.PASSINPUTPAGE_BG === pattern.value;
                    return (
                      <button
                        key={pattern.value}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, PASSINPUTPAGE_BG: pattern.value })
                        }
                        className={`overflow-hidden rounded-lg border text-left transition-all ${
                          selected
                            ? "border-neutral-900 ring-2 ring-neutral-900/15"
                            : "border-neutral-200 hover:border-neutral-300"
                        }`}
                      >
                        <div className={`h-12 w-full ${pattern.value}`} />
                        <div className="bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700">
                          {pattern.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <TextField
                    id="passwdInputLabel"
                    label="密码框标题"
                    size="lg"
                    value={form.PASSWD_INPUT_LABEL}
                    onChange={(e) =>
                      setForm({ ...form, PASSWD_INPUT_LABEL: e.target.value })
                    }
                  />
                </div>

                <TextField
                  id="successTitle"
                  label="验证成功标题"
                  size="lg"
                  value={form.SUCCESS_TITLE}
                  onChange={(e) =>
                    setForm({ ...form, SUCCESS_TITLE: e.target.value })
                  }
                />

                <TextField
                  id="successContent"
                  label="验证成功内容"
                  size="lg"
                  value={form.SUCCESS_CONTENT}
                  onChange={(e) =>
                    setForm({ ...form, SUCCESS_CONTENT: e.target.value })
                  }
                />

                <TextField
                  id="errorTitle"
                  label="验证失败标题"
                  size="lg"
                  value={form.ERROR_TITLE}
                  onChange={(e) =>
                    setForm({ ...form, ERROR_TITLE: e.target.value })
                  }
                />

                <TextField
                  id="errorContent"
                  label="验证失败内容"
                  size="lg"
                  value={form.ERROR_CONTENT}
                  onChange={(e) =>
                    setForm({ ...form, ERROR_CONTENT: e.target.value })
                  }
                />
              </div>
            </section>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="lg"
                loading={saving}
                icon={<Save className="h-4 w-4" />}
              >
                {saving ? "保存中…" : "保存设置"}
              </Button>
            </div>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="mt-8 rounded-xl border border-neutral-200 bg-white p-5"
          >
            <h2 className="mb-4 text-sm font-semibold text-neutral-900">
              修改后台登录密码
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(!session ||
                session.role !== "super_admin" ||
                targetUser === session.username) && (
                <TextField
                  label="当前登录密码"
                  type="password"
                  size="lg"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              )}
              <TextField
                label="新登录密码"
                type="password"
                size="lg"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="至少 4 位"
                required
              />
            </div>
            <div className="mt-4 flex justify-end">
              <Button
                type="submit"
                variant="secondary"
                size="md"
                loading={changingPwd}
                icon={<KeyRound className="h-4 w-4" />}
              >
                更新登录密码
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
