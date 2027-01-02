export default function Home() {
  return (
    <main className="shell">
      <section className="card">
        <span className="mark">PA</span>
        <p className="eyebrow">POWERS ASSETS · BACKEND SERVICES</p>
        <h1>Prospect Desk services are online.</h1>
        <p>This service provides the authenticated API layer for workspace accounts, cross-device prospect synchronisation, Gmail connectivity and Google Places discovery. Provider integrations remain disabled until their secrets and approvals are configured.</p>
        <div className="links">
          <a href="/api/v1/health">Health check</a>
          <a href="/api/v1/status">Integration status</a>
        </div>
        <p className="muted">This is the service endpoint, not the prospecting user interface.</p>
      </section>
    </main>
  );
}
