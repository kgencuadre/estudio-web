import { Component, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('App render failed:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', padding: 24, background: '#09090b', color: '#f4f4f5', fontFamily: 'system-ui, sans-serif' }}>
          <section style={{ width: 'min(100%, 420px)', padding: 24, border: '1px solid #3f3f46', borderRadius: 20, background: '#18181b' }}>
            <h1 style={{ margin: 0, fontSize: 20 }}>No se pudo abrir la app</h1>
            <p style={{ color: '#a1a1aa', lineHeight: 1.5 }}>Ocurrió un error al cargar esta pantalla. Recarga para intentarlo de nuevo.</p>
            <pre style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', color: '#fca5a5', fontSize: 12 }}>{this.state.error.message}</pre>
            <button type="button" onClick={() => window.location.reload()} style={{ width: '100%', padding: '12px 16px', border: 0, borderRadius: 12, background: '#fbbf24', color: '#09090b', fontWeight: 700 }}>
              Recargar app
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
