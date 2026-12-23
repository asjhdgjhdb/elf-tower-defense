import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

// Boot splash stage (2026-12-22): the inline splash in index.html
// shows real download stages; reaching this line means the bundle
// downloaded and is executing, so advance it before React mounts
// and replaces the splash.
declare global {
  interface Window {
    __bootStage?: (pct: number, message: string) => void;
  }
}
window.__bootStage?.(92, "游戏文件下载完成，正在打开游戏…");

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// Crash fallback (2026-12-18, white-screen fix): without a boundary, any
// render-time throw (e.g. an unexpected save shape after an update)
// unmounts the whole tree and leaves a blank page. Show a recovery
// screen instead; clearing the local session only drops the login
// token on this device — the cloud save is untouched and re-login
// restores it.
class CrashFallback extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };

  static getDerivedStateFromError(): { crashed: boolean } {
    return { crashed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error("恶魔童话镇渲染崩溃", error);
  }

  override render(): ReactNode {
    if (!this.state.crashed) return this.props.children;
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: 24,
          textAlign: "center",
          background: "#2c2470",
          color: "#fff8e6",
          fontFamily:
            'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
        }}
      >
        <div style={{ fontSize: 24, fontWeight: 900 }}>恶魔童话镇</div>
        <div style={{ fontSize: 15, color: "#cfc6f5", maxWidth: 340, lineHeight: 1.6 }}>
          游戏打开时出了点问题。先重新加载试试；还不行就退出本机登录再重新登录，云端存档不会丢。
        </div>
        <button
          type="button"
          onClick={() => location.reload()}
          style={{
            minHeight: 44,
            padding: "10px 28px",
            fontSize: 16,
            fontWeight: 800,
            color: "#ffffff",
            background: "#ff5d8f",
            border: "3px solid #241133",
            borderRadius: 14,
            boxShadow: "0 4px 0 #241133",
            cursor: "pointer",
          }}
        >
          重新加载
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              localStorage.removeItem("elf-tower-session");
            } catch {
              /* ignore */
            }
            location.reload();
          }}
          style={{
            minHeight: 44,
            padding: "10px 28px",
            fontSize: 15,
            fontWeight: 700,
            color: "#fff8e6",
            background: "#4a3aa8",
            border: "3px solid #241133",
            borderRadius: 14,
            boxShadow: "0 4px 0 #241133",
            cursor: "pointer",
          }}
        >
          退出本机登录并重新加载
        </button>
      </div>
    );
  }
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={spaceQueryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        <CrashFallback>
          <App />
        </CrashFallback>
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
