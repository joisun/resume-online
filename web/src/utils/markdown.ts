import type { TocItem } from "@/types";
import hljs from "highlight.js";
import yaml from "js-yaml";
import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import frontMatter from "markdown-it-front-matter";

export type MetaLayout = "center" | "left" | "split" | "card";

const VALID_LAYOUTS = new Set<MetaLayout>(["center", "left", "split", "card"]);

const ICON_MAP: Record<string, string> = {
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  mail:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
  email:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
  github:
    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2"/></svg>',
  globe:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>',
  link:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  location:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>',
  briefcase:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>',
  linkedin:
    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>',
};

interface ProfileItem {
  label?: string;
  value?: string | number;
}

interface ProfileMeta {
  type: "profile";
  title?: string;
  subtitle?: ProfileItem[];
}

interface ListItem {
  label?: string;
  value?: string;
  icon?: string;
  isLink?: boolean;
  iconInside?: boolean;
  hideValue?: boolean;
}

interface ListMeta {
  type: "list";
  set?: ListItem[];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveIcon(icon?: string): string {
  if (!icon || typeof icon !== "string") return "";
  const trimmed = icon.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("<svg")) return trimmed;
  return ICON_MAP[trimmed.toLowerCase()] || "";
}

function renderProfile(value: ProfileMeta): string {
  const title = value.title ? `<h2>${escapeHtml(String(value.title))}</h2>` : "";
  const items = Array.isArray(value.subtitle) ? value.subtitle : [];
  const listHtml = items
    .map((item) => {
      const label = item.label
        ? `<strong>${escapeHtml(String(item.label))}:</strong> `
        : "";
      const val =
        item.value !== undefined && item.value !== null
          ? String(item.value)
          : "";
      return `<li class="meta-profile-item">${label}${val}</li>`;
    })
    .join("");

  return `<div class="meta-profile">${title}<ul class="meta-profile-list">${listHtml}</ul></div>`;
}

function renderList(value: ListMeta): string {
  const items = Array.isArray(value.set) ? value.set : [];
  const listHtml = items
    .map((item) => {
      const icon = resolveIcon(item.icon);
      const label = item.label
        ? `<strong>${escapeHtml(String(item.label))}:</strong> `
        : "";
      const rawValue =
        item.value !== undefined && item.value !== null
          ? String(item.value)
          : "";

      const content = item.isLink
        ? `<a href="${escapeHtml(rawValue)}" target="_blank" rel="noopener noreferrer">${
            item.iconInside && icon ? icon : ""
          }${item.hideValue ? "" : `<span>${escapeHtml(rawValue)}</span>`}</a>`
        : `<span>${rawValue}</span>`;

      const outerIcon = !item.iconInside && icon ? icon : "";
      return `<li class="meta-list-item">${outerIcon}${label}${content}</li>`;
    })
    .join("");

  return `<ul class="meta-list">${listHtml}</ul>`;
}

function renderMetaObject(obj: Record<string, unknown>): {
  layout: MetaLayout;
  html: string;
} {
  const rawLayout =
    typeof obj.layout === "string" ? obj.layout.trim().toLowerCase() : "center";
  const layout: MetaLayout = VALID_LAYOUTS.has(rawLayout as MetaLayout)
    ? (rawLayout as MetaLayout)
    : "center";

  const profiles: string[] = [];
  const lists: string[] = [];

  for (const value of Object.values(obj)) {
    if (!value || typeof value !== "object") continue;
    const typed = value as { type?: string };
    if (typed.type === "profile") {
      profiles.push(renderProfile(value as ProfileMeta));
    } else if (typed.type === "list") {
      lists.push(renderList(value as ListMeta));
    }
  }

  if (layout === "split") {
    return {
      layout,
      html: `<div class="meta-split-primary">${profiles.join("")}</div><div class="meta-split-secondary">${lists.join("")}</div>`,
    };
  }

  return {
    layout,
    html: `${profiles.join("")}${lists.join("")}`,
  };
}

function slugifyHeading(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[\s]+/g, "-")
      .replace(/[^\w\u4e00-\u9fa5-]/g, "") || "section"
  );
}

export interface RenderedResume {
  html: string;
  toc: TocItem[];
  metaHtml: string;
}

export function renderResumeMarkdown(source: string): RenderedResume {
  if (!source) {
    return { html: "", toc: [], metaHtml: "" };
  }

  let parsedMetaHtml = "";
  let parsedLayout: MetaLayout = "center";
  const toc: TocItem[] = [];

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight(code, lang) {
      if (lang && hljs.getLanguage(lang)) {
        try {
          return hljs.highlight(code, { language: lang }).value;
        } catch {
          // fallback to auto escape
        }
      }
      return "";
    },
  });

  md.use(anchor, {
    slugify: slugifyHeading,
    callback(token, info) {
      const level = Number(token.tag.slice(1));
      if (level >= 1 && level <= 3) {
        toc.push({
          id: info.slug,
          text: info.title,
          level,
        });
      }
    },
  });

  md.use(frontMatter, (fm: string) => {
    try {
      const loaded = yaml.load(fm);
      if (loaded && typeof loaded === "object") {
        const rendered = renderMetaObject(loaded as Record<string, unknown>);
        parsedLayout = rendered.layout;
        parsedMetaHtml = rendered.html;
      }
    } catch (error) {
      console.error("Failed to parse YAML frontmatter:", error);
    }
  });

  const bodyHtml = md.render(source);
  const metaHtml = parsedMetaHtml
    ? `<div class="meta-info meta-layout-${parsedLayout}">${parsedMetaHtml}</div>`
    : "";

  return {
    html: bodyHtml,
    metaHtml,
    toc,
  };
}

export const RESUME_TEMPLATE = `---
# 头部布局预设: center(经典居中) | left(极简左对齐) | split(左右分栏) | card(名片卡片)
layout: split

main:
  type: profile
  title: 张三
  subtitle:
    - label: ""
      value: 男
    - label: ""
      value: 28岁
    - label: ""
      value: 5年工作经验
    - label: ""
      value: 本科 · 计算机科学与技术

contact:
  type: list
  set:
    # icon 支持内置简写 (phone / mail / github / globe / location / linkedin / briefcase / calendar / link)
    # 也支持直接粘贴自定义 <svg>...</svg> 字符串
    - label: ""
      icon: phone
      value: 138-0000-0000
    - label: ""
      icon: mail
      value: zhangsan@example.com
    - label: ""
      icon: location
      value: 杭州
    - label: GitHub
      icon: github
      isLink: true          # 渲染为可点击链接
      iconInside: true      # true 时图标放在链接内部
      hideValue: false      # true 时隐藏链接文本仅保留 label + 图标
      value: https://github.com/zhangsan
    - label: 个人主页
      isLink: true
      iconInside: true
      # 自定义 <svg>...</svg> 字符串示例（可直接替换任意 SVG 图标）
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>'
      value: https://zhangsan.dev
---

## 个人简介

拥有 5 年全栈开发经验，专注于 React、TypeScript 与 Node.js 工程化实践，注重代码质量、用户体验与系统可维护性。

## 工作经历

### 高级前端工程师 · 某科技有限公司
*2022.03 - 至今*

- 主导核心 SaaS 平台从 Vue 2 向 React + TypeScript 的架构重构，首屏加载时间降低 42%。
- 设计并落地组件库与 Design Token 体系，统一 15+ 业务模块的视觉与交互规范。

### 前端工程师 · 某互联网公司
*2020.07 - 2022.02*

- 负责数据可视化看板与低代码表单引擎研发，支持日均 10w+ 访问。

## 核心技能

- **前端框架**：React, TypeScript, Next.js, Tailwind CSS
- **工程化**：Vite, pnpm Monorepo, Docker, GitHub Actions
- **服务端**：Node.js, Express, MySQL, Redis
`;
