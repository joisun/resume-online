import { useAdminSession } from "@/components/AdminGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { AlertDialog, Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Switch } from "@/components/ui/Switch";
import { TextField } from "@/components/ui/TextField";
import type { UserItem } from "@/types";
import {
  ApiError,
  createUser,
  deleteUser,
  fetchUsers,
  updateUser,
} from "@/utils/api";
import { RESUME_TEMPLATE } from "@/utils/markdown";
import dayjs from "dayjs";
import {
  Copy,
  ExternalLink,
  FileEdit,
  KeyRound,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

export function UsersPage() {
  const session = useAdminSession();

  if (session.role !== "super_admin") {
    return (
      <div className="flex h-[calc(100vh-53px)] flex-col items-center justify-center px-4 text-center">
        <p className="text-base font-semibold text-neutral-900">无访问权限</p>
        <p className="mt-1 text-sm text-neutral-500">
          仅超级管理员可以管理平台用户
        </p>
        <Link to="/admin" className="mt-4">
          <Button variant="secondary" size="md">
            返回我的简历编辑
          </Button>
        </Link>
      </div>
    );
  }

  return <UsersContent />;
}

function UsersContent() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [useTemplate, setUseTemplate] = useState(true);
  const [creating, setCreating] = useState(false);

  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingUser, setDeletingUser] = useState<UserItem | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const list = await fetchUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (error) {
      console.error("Failed to fetch users:", error);
      toast.error("加载用户列表失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      await createUser({
        username: newUsername.trim(),
        display_name: newDisplayName.trim() || newUsername.trim(),
        password: newPassword.trim(),
        initial_content: useTemplate ? RESUME_TEMPLATE : "",
      });
      toast.success("用户创建成功");
      setCreateOpen(false);
      setNewUsername("");
      setNewDisplayName("");
      setNewPassword("");
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "USERNAME_EXISTS") {
          toast.error("该用户名已存在");
        } else if (err.code === "INVALID_USERNAME") {
          toast.error("用户名格式不正确（仅支持 2-32 位字母、数字、_ 或 -，且不能使用系统保留词）");
        } else {
          toast.error("创建失败");
        }
      } else {
        toast.error("创建失败");
      }
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (user: UserItem) => {
    setEditingUser(user);
    setEditDisplayName(user.display_name || user.username);
    setEditPassword("");
    setEditActive(user.is_active === 1);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateUser(editingUser.username, {
        display_name: editDisplayName.trim(),
        is_active: editActive,
        ...(editPassword.trim() ? { password: editPassword.trim() } : {}),
      });
      toast.success("用户信息已更新");
      setEditingUser(null);
      await loadUsers();
    } catch {
      toast.error("更新失败");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    try {
      await deleteUser(deletingUser.username);
      toast.success(`已删除用户 ${deletingUser.username}`);
      setDeletingUser(null);
      await loadUsers();
    } catch {
      toast.error("删除失败");
    }
  };

  const copyResumeUrl = async (username: string) => {
    const path = username === "default" ? "/" : `/${username}`;
    const fullUrl = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success("已复制简历链接", { description: fullUrl });
    } catch {
      toast.error("复制失败");
    }
  };

  return (
    <>
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">用户管理</h1>
            <p className="mt-0.5 text-xs text-neutral-500">
              每个用户拥有独立的简历链接（如 /zhangsan）、访问密码与访客统计
            </p>
          </div>

          <Button
            variant="primary"
            size="md"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setCreateOpen(true)}
          >
            添加用户
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50/70 text-xs font-medium text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">用户</th>
                    <th className="px-4 py-3">简历链接</th>
                    <th className="px-4 py-3">状态</th>
                    <th className="px-4 py-3">访客数</th>
                    <th className="px-4 py-3">最近更新</th>
                    <th className="px-4 py-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {users.map((u) => {
                    const path = u.username === "default" ? "/" : `/${u.username}`;
                    return (
                      <tr
                        key={u.id}
                        className="transition-colors hover:bg-neutral-50/70"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-neutral-900">
                              {u.display_name || u.username}
                            </span>
                            {u.role === "super_admin" && (
                              <Badge tone="purple" size="sm">
                                超级管理员
                              </Badge>
                            )}
                          </div>
                          <div className="font-mono text-xs text-neutral-400">
                            @{u.username}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={path}
                              className="inline-flex items-center gap-1 font-mono text-xs text-neutral-700 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-950"
                            >
                              <span>{path}</span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                            <IconButton
                              icon={<Copy className="h-3 w-3" />}
                              label="复制链接"
                              size="sm"
                              onClick={() => void copyResumeUrl(u.username)}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            tone={u.is_active === 1 ? "success" : "danger"}
                            dot
                            size="md"
                          >
                            {u.is_active === 1 ? "启用" : "已禁用"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-neutral-600">
                          {u.visitor_count}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-neutral-500">
                          {u.last_resume_update
                            ? dayjs(u.last_resume_update).format(
                                "YYYY-MM-DD HH:mm"
                              )
                            : "尚未编写"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Link to={`/admin?username=${encodeURIComponent(u.username)}`}>
                              <IconButton
                                icon={<FileEdit className="h-3.5 w-3.5" />}
                                label="管理该用户简历"
                                size="md"
                              />
                            </Link>
                            <IconButton
                              icon={<KeyRound className="h-3.5 w-3.5" />}
                              label="编辑信息 / 重置密码"
                              size="md"
                              onClick={() => openEdit(u)}
                            />
                            {u.username !== "default" && (
                              <IconButton
                                icon={<Trash2 className="h-3.5 w-3.5 text-rose-600" />}
                                label="删除用户"
                                size="md"
                                onClick={() => setDeletingUser(u)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Create User Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="添加新用户"
        description="创建后，对方可使用用户名与密码登录 /admin 编辑自己的简历"
        size="sm"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <TextField
            label="用户名（用于访问路径）"
            size="lg"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            placeholder="例如 zhangsan"
            hint={`访问链接：/${newUsername.trim() || "username"}`}
            required
          />
          <TextField
            label="显示名称"
            optional
            size="lg"
            value={newDisplayName}
            onChange={(e) => setNewDisplayName(e.target.value)}
            placeholder="例如 张三"
          />
          <TextField
            label="初始登录密码"
            type="password"
            size="lg"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="设置 /admin 登录密码"
            required
          />
          <Switch
            placement="end"
            label="初始化一份示例简历模板"
            checked={useTemplate}
            onChange={(e) => setUseTemplate(e.target.checked)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </Button>
            <Button type="submit" size="md" loading={creating}>
              确认创建
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => !open && setEditingUser(null)}
        title={`编辑用户 @${editingUser?.username || ""}`}
        size="sm"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <TextField
            label="显示名称"
            size="lg"
            value={editDisplayName}
            onChange={(e) => setEditDisplayName(e.target.value)}
          />
          <TextField
            label="重置密码"
            optional
            type="password"
            size="lg"
            value={editPassword}
            onChange={(e) => setEditPassword(e.target.value)}
            placeholder="留空则保持原密码不变"
          />
          {editingUser?.username !== "default" && (
            <Switch
              placement="end"
              label="允许访问简历与登录后台"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setEditingUser(null)}
            >
              取消
            </Button>
            <Button type="submit" size="md" loading={savingEdit}>
              保存修改
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete User Confirmation */}
      <AlertDialog
        open={Boolean(deletingUser)}
        onOpenChange={(open) => !open && setDeletingUser(null)}
        title={`删除用户 @${deletingUser?.username || ""}？`}
        description="该用户的简历内容、系统设置和访客记录将被永久删除且无法恢复。"
        confirmLabel="确认删除"
        cancelLabel="取消"
        danger
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
