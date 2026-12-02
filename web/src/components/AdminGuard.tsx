import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import {
  SegmentedControl,
  type SegmentOption,
} from "@/components/ui/SegmentedControl";
import { TextField } from "@/components/ui/TextField";
import type { AuthSession } from "@/types";
import {
  ApiError,
  clearAuthSession,
  getAuthSession,
  loginAdmin,
  setAuthSession,
} from "@/utils/api";
import {
  ArrowLeft,
  Eye,
  FileEdit,
  Lock,
  LogOut,
  Settings,
  UserCog,
  Users,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";

type AdminTab = "/admin" | "/super" | "/visitors" | "/users";

interface AdminLayoutContextValue {
  session: AuthSession;
  setHeaderActions: (actions: ReactNode) => void;
}

const AdminLayoutContext = createContext<AdminLayoutContextValue | null>(null);

export function useAdminSession(): AuthSession {
  const ctx = useContext(AdminLayoutContext);
  if (!ctx) {
    throw new Error("useAdminSession must be used inside AdminLayout");
  }
  return ctx.session;
}

export function useAdminHeaderActions(actions: ReactNode): void {
  const ctx = useContext(AdminLayoutContext);
  useEffect(() => {
    if (!ctx) return;
    ctx.setHeaderActions(actions);
    return () => {
      ctx.setHeaderActions(null);
    };
  }, [ctx, actions]);
}

export function AdminLayout() {
  const [session, setSession] = useState<AuthSession | null>(() =>
    getAuthSession()
  );
  const [headerActions, setHeaderActions] = useState<ReactNode>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const pwd = passwordInput.trim();
    if (!pwd) {
      setError("请输入密码");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const auth = await loginAdmin(usernameInput, pwd);
      setAuthSession(auth);
      setSession(auth);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "USER_DISABLED") {
          setError("该账号已被禁用，请联系管理员");
        } else {
          setError("用户名或密码不正确");
        }
      } else {
        setError("无法连接到服务端，请稍后重试");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLock = () => {
    clearAuthSession();
    setSession(null);
    setPasswordInput("");
  };

  const contextValue = useMemo(
    () => (session ? { session, setHeaderActions } : null),
    [session]
  );

  if (!session || !contextValue) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4">
        <div className="w-full max-w-sm rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-900 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-neutral-900">
                管理后台登录
              </h1>
              <p className="text-xs text-neutral-500">
                普通用户输入用户名与密码，默认管理员可留空用户名
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <TextField
              label="用户名"
              optional
              size="lg"
              value={usernameInput}
              onChange={(e) => {
                setUsernameInput(e.target.value);
                if (error) setError("");
              }}
              placeholder="default"
              autoFocus
              autoComplete="username"
            />

            <TextField
              label="密码"
              type="password"
              size="lg"
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                if (error) setError("");
              }}
              placeholder="输入登录密码"
              error={error || undefined}
              autoComplete="current-password"
            />

            <Button
              type="submit"
              size="lg"
              loading={submitting}
              className="w-full justify-center"
            >
              登录进入
            </Button>
          </form>

          <div className="mt-4 border-t border-neutral-100 pt-3 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900"
            >
              <ArrowLeft className="h-3 w-3" />
              返回简历首页
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const targetQueryUser =
    session.role === "super_admin" ? searchParams.get("username") : null;
  const activeUsername = targetQueryUser || session.username;
  const previewPath =
    activeUsername === "default" ? "/" : `/${activeUsername}`;
  const querySuffix = targetQueryUser
    ? `?username=${encodeURIComponent(targetQueryUser)}`
    : "";

  const currentTab: AdminTab = location.pathname.startsWith("/super")
    ? "/super"
    : location.pathname.startsWith("/visitors")
      ? "/visitors"
      : location.pathname.startsWith("/users")
        ? "/users"
        : "/admin";

  const tabOptions: SegmentOption<AdminTab>[] = [
    {
      value: "/admin",
      label: "简历编辑",
      icon: <FileEdit className="h-3.5 w-3.5" />,
    },
    {
      value: "/super",
      label: "系统设置",
      icon: <Settings className="h-3.5 w-3.5" />,
    },
    {
      value: "/visitors",
      label: "访客记录",
      icon: <Users className="h-3.5 w-3.5" />,
    },
    ...(session.role === "super_admin"
      ? [
          {
            value: "/users" as const,
            label: "用户管理",
            icon: <UserCog className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];

  const handleTabChange = (nextTab: AdminTab) => {
    if (nextTab === "/users") {
      navigate("/users");
      return;
    }
    navigate(`${nextTab}${querySuffix}`);
  };

  return (
    <AdminLayoutContext.Provider value={contextValue}>
      <div className="flex min-h-screen flex-col bg-neutral-50">
        <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4">
            <div className="flex h-full items-end min-w-0">
              <SegmentedControl<AdminTab>
                variant="underline"
                kind="tabs"
                size="md"
                aria-label="后台导航"
                value={currentTab}
                onChange={handleTabChange}
                options={tabOptions}
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Badge
                tone={session.role === "super_admin" ? "purple" : "neutral"}
                size="md"
                className="hidden lg:inline-flex"
              >
                {targetQueryUser
                  ? `管理: ${targetQueryUser}`
                  : session.display_name || session.username}
              </Badge>
              {headerActions}
              <Link to={previewPath}>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Eye className="h-3.5 w-3.5" />}
                >
                  <span className="hidden sm:inline">查看简历</span>
                </Button>
              </Link>
              <IconButton
                icon={<LogOut className="h-3.5 w-3.5" />}
                label="退出登录"
                variant="ghost"
                size="md"
                onClick={handleLock}
              />
            </div>
          </div>
        </header>
        <div className="flex-1">
          <Outlet />
        </div>
      </div>
    </AdminLayoutContext.Provider>
  );
}
