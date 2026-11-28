import { Component } from "react";

// If a page crashes, show a way back instead of a blank screen.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("Page crashed:", error);
  }

  componentDidUpdate(prev) {
    // Moving to another page clears it.
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="card" style={{ maxWidth: 480, margin: "40px auto", textAlign: "center", padding: 28 }}>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Something went wrong on this page</div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 16, lineHeight: 1.5 }}>
          Your data is safe. Reload to try again, or open another page.
        </div>
        <button className="btn-primary" style={{ padding: "10px 20px" }} onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
