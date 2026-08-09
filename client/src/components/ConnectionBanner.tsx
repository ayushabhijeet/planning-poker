export default function ConnectionBanner() {
  return (
    <div className="connection-banner" role="status">
      <span className="connection-spinner" aria-hidden="true" />
      Reconnecting…
    </div>
  );
}
