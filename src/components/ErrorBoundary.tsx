import React from "react";

interface State {
  error: Error | null;
  componentStack: string | null;
  copied: boolean;
}

interface Props {
  children: React.ReactNode;
  // Provide a label for localized boundaries so error reports identify the failing module
  module?: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null, componentStack: null, copied: false };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, copied: false };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const stack = info.componentStack ?? "";
    this.setState({ componentStack: stack });
    console.error(`[Nexo Unity${this.props.module ? ` / ${this.props.module}` : ""}] Unhandled error:`, error.message, stack);
  }

  handleRetry = () => this.setState({ error: null, componentStack: null, copied: false });

  handleCopy = () => {
    const { error, componentStack } = this.state;
    const text = [
      `Nexo Unity — Runtime Error`,
      `Module: ${this.props.module ?? "root"}`,
      ``,
      `Error: ${error?.message ?? "unknown"}`,
      ``,
      `Stack:`,
      error?.stack ?? "",
      ``,
      `Component stack:`,
      componentStack ?? "",
    ].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    });
  };

  render() {
    const { error, componentStack, copied } = this.state;
    if (!error) return this.props.children;

    const firstStack = error.stack?.split("\n")[1]?.trim() ?? "";

    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "#000000",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          padding: 32,
          fontFamily: "'Space Grotesk', system-ui, sans-serif",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            border: "1.5px solid rgba(255,255,255,0.12)",
            borderRadius: 6,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            color: "rgba(255,255,255,0.35)",
          }}
        >
          ✕
        </div>

        <div style={{ textAlign: "center", maxWidth: 520 }}>
          <h1
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "rgba(255,255,255,0.5)",
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              marginBottom: 10,
              fontFamily: "'IBM Plex Mono', monospace",
            }}
          >
            {this.props.module ? `${this.props.module} — ` : ""}Runtime Error
          </h1>
          <p style={{ fontSize: 13, color: "#C7C7C7", lineHeight: 1.5, marginBottom: 8 }}>
            {error.message}
          </p>
          {firstStack && (
            <p style={{ fontSize: 10, color: "#3A3A3A", fontFamily: "'IBM Plex Mono', monospace", marginBottom: 4 }}>
              {firstStack}
            </p>
          )}
          {componentStack && (
            <details style={{ marginTop: 8, textAlign: "left" }}>
              <summary style={{ fontSize: 10, color: "#3A3A3A", fontFamily: "'IBM Plex Mono', monospace", cursor: "pointer", userSelect: "none" }}>
                component stack
              </summary>
              <pre style={{ fontSize: 9, color: "#2A2A2A", fontFamily: "'IBM Plex Mono', monospace", marginTop: 6, whiteSpace: "pre-wrap", wordBreak: "break-all", maxHeight: 120, overflow: "auto" }}>
                {componentStack}
              </pre>
            </details>
          )}
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={this.handleRetry}
            style={btnStyle("primary")}
          >
            Retry
          </button>
          <button
            onClick={this.handleCopy}
            style={btnStyle("secondary")}
          >
            {copied ? "Copied" : "Copy Diagnostics"}
          </button>
          <button
            onClick={() => window.location.reload()}
            style={btnStyle("ghost")}
          >
            Restart
          </button>
        </div>
      </div>
    );
  }
}

function btnStyle(variant: "primary" | "secondary" | "ghost"): React.CSSProperties {
  const base: React.CSSProperties = {
    height: 30,
    padding: "0 14px",
    borderRadius: 5,
    fontSize: 11,
    cursor: "pointer",
    fontFamily: "'IBM Plex Mono', monospace",
    letterSpacing: "0.06em",
  };
  if (variant === "primary") return { ...base, border: "1px solid rgba(255,255,255,0.14)", background: "rgba(255,255,255,0.07)", color: "#C7C7C7" };
  if (variant === "secondary") return { ...base, border: "1px solid rgba(255,255,255,0.08)", background: "transparent", color: "#6B6B6B" };
  return { ...base, border: "1px solid rgba(255,255,255,0.05)", background: "transparent", color: "#3A3A3A" };
}
