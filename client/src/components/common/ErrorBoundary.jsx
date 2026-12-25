import { Component } from "react";

export default class ErrorBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <main className="container">
                <h1>Something went wrong</h1>
                <p>
                    <a href="/app/">Reload Wanderlust</a>
                </p>
            </main>
        );
    }
}
