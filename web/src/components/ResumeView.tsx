import { QrBadge } from "@/components/QrBadge";
import type { FontFamily, FontWeight, ResumeTheme, TocItem } from "@/types";
import { renderResumeMarkdown } from "@/utils/markdown";
import { useMemo } from "react";

interface ResumeViewProps {
  content: string;
  fontFamily?: FontFamily;
  fontWeight?: FontWeight;
  theme?: ResumeTheme;
  showQr?: boolean;
  qrUrl?: string;
  qrPassword?: string;
  hideQrPassword?: boolean;
  animateReveal?: boolean;
  onTocChange?: (toc: TocItem[]) => void;
}

export function useRenderedResume(content: string) {
  return useMemo(() => renderResumeMarkdown(content), [content]);
}

export function ResumeView({
  content,
  fontFamily = "font-sans",
  fontWeight = "font-normal",
  theme = "default",
  showQr = true,
  qrUrl = typeof window !== "undefined" ? window.location.href : "",
  qrPassword = "",
  hideQrPassword = false,
  animateReveal = false,
}: ResumeViewProps) {
  const { html, metaHtml } = useRenderedResume(content);

  const themeClass =
    theme === "modern"
      ? "theme-modern"
      : theme === "compact"
        ? "theme-compact"
        : "theme-default";

  return (
    <article
      className={`relative bg-white ${fontFamily} ${fontWeight} ${
        animateReveal ? "animate-resume-reveal" : ""
      }`}
    >
      {showQr && qrUrl && (
        <div className="mb-4 hidden sm:block sm:float-right sm:ml-6 sm:mb-2 print:block print:float-right">
          <QrBadge
            url={qrUrl}
            password={qrPassword}
            hidePassword={hideQrPassword}
            size={62}
          />
        </div>
      )}

      <div className={`resume-prose ${themeClass}`}>
        {metaHtml && (
          <div dangerouslySetInnerHTML={{ __html: metaHtml }} />
        )}
        {html ? (
          <div dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <div className="py-16 text-center text-sm text-neutral-400">
            暂无简历内容，请前往 <code className="text-neutral-600">/admin</code> 编辑。
          </div>
        )}
      </div>

      {showQr && qrUrl && (
        <div className="mt-8 flex justify-center border-t border-neutral-100 pt-6 sm:hidden print:hidden">
          <QrBadge
            url={qrUrl}
            password={qrPassword}
            hidePassword={hideQrPassword}
            size={120}
          />
        </div>
      )}
    </article>
  );
}
