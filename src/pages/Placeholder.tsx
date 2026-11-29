export default function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <div className="page">
      <header className="page-head">
        <h1>{title}</h1>
      </header>
      <div className="card">
        <p>{text}</p>
        <p className="muted small">Этот раздел в разработке, см. PLAN.md.</p>
      </div>
    </div>
  );
}
