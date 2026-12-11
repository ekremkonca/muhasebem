import React from 'react';
import HomePage from './HomePage.jsx';

// Placeholder for the fifth bottom-bar page; its content is still to be decided.
export default function ComingSoon() {
  return (
    <HomePage contentClassName="home-content-area coming-soon-area">
      <section className="coming-soon-card" aria-labelledby="coming-soon-title">
        <span className="coming-soon-icon" aria-hidden="true">✨</span>
        <span className="eyebrow">YENİ SAYFA</span>
        <h1 id="coming-soon-title">Bu sayfa hazırlanıyor</h1>
        <p>Buraya ne geleceğine karar verdiğinde birkaç dakikada eklenecek. Şimdilik diğer sayfaları alttaki menüden kullanabilirsin.</p>
      </section>
    </HomePage>
  );
}
