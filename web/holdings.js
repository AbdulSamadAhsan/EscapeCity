/**
 * holdings.js — Credits and holdings.
 * Tracks game economy and related assets.
 * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.
 */
// Property deeds refer to named stops on the shared road graph.
globalThis.Holdings = (() => {
  const lots = [
    ['Apartment', 'office', 80],
    ['House', 'heights', 130],
    ['Villa', 'hotel', 260],
    ['Garage', 'garage', 95],
    ['Office', 'station', 150],
    ['Warehouse', 'harbor', 200],
    ['Commercial unit', 'market', 180],
    ['Parking space', 'depot', 45],
  ].map(([name, place, price]) => ({ name, place, price }));
  function panel(c) {
    let html =
      '<small>Set a home GPS shortcut or rent out a property. Rent is collected once per successful shift of at least 30 seconds. Selling returns 75% of invested credits.</small>';
    for (const [i, l] of lots.entries()) {
      const deed = c.lots?.[i],
        stop = Career.place(l.place);
      html += Career.card(
        'lotgps-' + i,
        l.name + ' · ' + stop.name,
        'Set GPS' + (c.home === i ? ' · Home' : ''),
      );
      if (!deed)
        html += Career.card(
          'account-buy' + i,
          'Purchase · ' + l.price + ' cr',
          'Buy this property',
        );
      else {
        html +=
          '<div class="careerTabs">' +
          (c.home === i ? '' : '<button data-go="account-home' + i + '">Set home</button>') +
          '<button data-go="account-rent' +
          i +
          '">' +
          (deed.rented ? 'End lease' : 'Rent +' + deed.level + ' cr') +
          '</button>' +
          (deed.level < 3
            ? '<button data-go="account-improve' + i + '">Upgrade 30 cr</button>'
            : '') +
          '<button data-go="account-sell' +
          i +
          '">Sell ' +
          Math.floor(deed.cost * 0.75) +
          ' cr</button></div>';
      }
    }
    return html;
  }
  function trade(c, cmd) {
    const match = /^(buy|rent|home|improve|sell)([0-7])$/.exec(cmd);
    if (!match) return;
    const [, op, n] = match,
      i = Number(n),
      l = lots[i];
    c.lots ??= {};
    const deed = c.lots[i];
    if (op === 'buy' && !deed) {
      c.lots[i] = { cost: l.price, level: 1, rented: false };
      return ['Bought ' + l.name, -l.price];
    }
    if (!deed) return;
    if (op === 'sell') {
      if (c.home === i) delete c.home;
      delete c.lots[i];
      return ['Sold ' + l.name, Math.floor(deed.cost * 0.75)];
    }
    if (op === 'improve' && deed.level < 3) {
      deed.level++;
      deed.cost += 30;
      return ['Improved ' + l.name, -30];
    }
    if (op === 'rent') {
      if (c.home === i) delete c.home;
      deed.rented = !deed.rented;
      return ['', 0];
    }
    if (op === 'home') {
      deed.rented = false;
      c.home = i;
      return ['', 0];
    }
  }
  return { lots, panel, trade };
})();
