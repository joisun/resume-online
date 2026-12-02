import QRCode from "qrcode";
import { useEffect, useState } from "react";

interface QrBadgeProps {
  url: string;
  password?: string;
  hidePassword?: boolean;
  size?: number;
}

export function QrBadge({
  url,
  password = "",
  hidePassword = false,
  size = 64,
}: QrBadgeProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      color: {
        dark: "#171717",
        light: "#ffffff",
      },
    })
      .then((res) => {
        if (!cancelled) setDataUrl(res);
      })
      .catch((err) => {
        console.error("QR generation failed:", err);
      });
    return () => {
      cancelled = true;
    };
  }, [url, size]);

  if (!dataUrl) return null;

  const showPassword = !hidePassword && password.trim() !== "";

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div className="rounded-md border border-neutral-200 bg-white p-1 shadow-xs">
        <img
          src={dataUrl}
          alt="在线简历二维码"
          style={{ width: size, height: size }}
          className="block"
        />
      </div>
      <span className="text-[10px] font-medium tracking-wide text-neutral-500">
        扫码查看在线版
      </span>
      {showPassword && (
        <span className="text-[10px] text-neutral-400">
          访问密码：{password}
        </span>
      )}
    </div>
  );
}
