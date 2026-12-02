import { ArrowLeft } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

export function NotFoundPage() {
  const { pathname } = useLocation();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 px-4 text-center">
      <p className="font-mono text-sm font-medium text-neutral-400">404</p>
      <h1 className="mt-2 text-2xl font-semibold text-neutral-900">
        页面不存在
      </h1>
      <p className="mt-1.5 text-sm text-neutral-500">
        未找到路径 <code className="rounded bg-neutral-200/60 px-1.5 py-0.5 text-xs">{pathname}</code>
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-800"
      >
        <ArrowLeft className="h-4 w-4" />
        返回简历首页
      </Link>
    </div>
  );
}
