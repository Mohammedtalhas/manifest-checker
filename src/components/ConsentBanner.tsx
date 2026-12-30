export function ConsentBanner({ onChoose }: { onChoose: (choice: 'granted' | 'denied') => void }) {
  return (
    <section className="consent" aria-label="Analytics consent">
      <p>
        Allow Google Analytics cookies to count visits and feature use? File names and contents are never sent.
      </p>
      <div className="row">
        <button type="button" className="btn" onClick={() => onChoose('denied')}>
          Decline
        </button>
        <button type="button" className="btn" onClick={() => onChoose('granted')}>
          Allow
        </button>
      </div>
    </section>
  );
}
