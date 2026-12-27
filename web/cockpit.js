/**
 * cockpit.js — Dashboard and cockpit.
 * Controls the cockpit and related driver feedback.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
globalThis.Cockpit = (() => {
  function draw(view, g) {
    const { w, h, c } = view;
    c.save();
    const r = Math.min(w * 0.25, h * 0.225),
      y = h * 0.82;
    if (g.settings.rain && g.environment !== 'tunnel' && !g.settings.reducedMotion) {
      const speed = g.weatherKind === 'Storm' ? 8 : g.weatherKind === 'Heavy rain' ? 6 : 3;
      const a = 0.09 + 1.04 * (1 - Math.cos(g.t * speed));
      c.lineCap = 'round';
      for (const origin of [0.4, 0.84]) {
        c.save();
        c.translate(w * origin, y);
        c.rotate(a);
        const d = Math.min(h * 0.55, w * 0.39);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(-d * 0.96, 0);
        c.strokeStyle = '#080d1b';
        c.lineWidth = 4;
        c.stroke();
        c.beginPath();
        c.moveTo(-d * 0.32, 0);
        c.lineTo(-d, 0);
        c.lineWidth = 7;
        c.stroke();
        c.lineWidth = 1;
        c.strokeStyle = '#657083';
        c.stroke();
        c.restore();
      }
    }
    const dash = c.createLinearGradient(0, y - h * 0.07, 0, h);
    dash.addColorStop(0, '#485066');
    dash.addColorStop(0.25, '#21253a');
    dash.addColorStop(1, '#080b1b');
    c.fillStyle = dash;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, y);
    c.quadraticCurveTo(w * 0.5, h * 0.69, w, y);
    c.lineTo(w, h);
    c.fill();
    c.fillStyle = '#0d1424';
    for (const side of [0, 1]) {
      c.save();
      c.translate(w * side, 0);
      c.scale(side ? -1 : 1, 1);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(w * 0.055, 0);
      c.lineTo(w * 0.014, y);
      c.lineTo(0, h);
      c.fill();
      c.fillStyle = '#65eee2';
      c.fillRect(0, y + 5, w * 0.28, 2);
      c.restore();
    }
    c.translate(w * 0.5, h * 0.985);
    c.fillStyle = '#080e20';
    c.beginPath();
    c.ellipse(0, 0, r * 0.87, r * 0.77, 0, 0, Math.PI * 2);
    c.fill();
    c.textAlign = 'center';
    c.fillStyle = '#c4ffff';
    c.font = 'bold ' + Math.round(r * 0.25) + 'px Barlow,sans-serif';
    c.fillText(Math.round(g.speed * 3.6) + ' km/h', 0, -r * 0.42);
    c.rotate(g.steer * 0.8);
    c.strokeStyle = '#070a15';
    c.lineWidth = r * 0.19;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#404863';
    c.lineWidth = r * 0.09;
    c.stroke();
    c.fillStyle = '#f5b739';
    c.fillRect(-r * 0.04, -r * 1.09, r * 0.08, r * 0.18);
    c.fillStyle = '#191e30';
    c.fillRect(-r, -r * 0.06, 2 * r, r * 0.16);
    c.beginPath();
    c.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  return { draw };
})();
