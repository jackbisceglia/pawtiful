/* Fake data for the prototype, shaped like the domain in docs/plan.md:
 *   User, Guest, Location, Event (implicit, 15-minute start slots), Visit.
 * `?data=worst` swaps in a worst-case fixture at this boundary (break-ui):
 * long names, a missing photo, a crowded slot, and counts of exactly 1. */
(function () {
  'use strict';

  const users = {
    u_me: { id: 'u_me', displayName: 'You' },
    u_maya: { id: 'u_maya', displayName: 'Maya' },
    u_jonah: { id: 'u_jonah', displayName: 'Jonah' },
    u_priya: { id: 'u_priya', displayName: 'Priya' },
    u_sam: { id: 'u_sam', displayName: 'Sam' },
    u_elena: { id: 'u_elena', displayName: 'Elena' },
    u_theo: { id: 'u_theo', displayName: 'Theo' },
    u_nora: { id: 'u_nora', displayName: 'Nora' },
    u_dev: { id: 'u_dev', displayName: 'Dev' },
    u_ama: { id: 'u_ama', displayName: 'Ama' },
    u_ruth: { id: 'u_ruth', displayName: 'Ruth' },
    u_kai: { id: 'u_kai', displayName: 'Kai' },
    u_lena: { id: 'u_lena', displayName: 'Lena' },
    u_marco: { id: 'u_marco', displayName: 'Marco' },
  };

  const guests = {
    g_william: { id: 'g_william', userId: 'u_me', name: 'William', coat: 'black', ears: 'flop' },
    g_pepper: { id: 'g_pepper', userId: 'u_me', name: 'Pepper', coat: 'spotted', ears: 'perk' },
    g_birdie: { id: 'g_birdie', userId: 'u_maya', name: 'Birdie', coat: 'golden', ears: 'flop' },
    g_mochi: { id: 'g_mochi', userId: 'u_jonah', name: 'Mochi', coat: 'cream', ears: 'fold' },
    g_tofu: { id: 'g_tofu', userId: 'u_jonah', name: 'Tofu', coat: 'cream', ears: 'perk' },
    g_biscuit: { id: 'g_biscuit', userId: 'u_priya', name: 'Biscuit', coat: 'red', ears: 'flop' },
    g_olive: { id: 'g_olive', userId: 'u_sam', name: 'Olive', coat: 'grey', ears: 'perk' },
    g_rufus: { id: 'g_rufus', userId: 'u_elena', name: 'Rufus', coat: 'chocolate', ears: 'flop' },
    g_maple: { id: 'g_maple', userId: 'u_elena', name: 'Maple', coat: 'chocolate', ears: 'fold' },
    g_ziggy: { id: 'g_ziggy', userId: 'u_theo', name: 'Ziggy', coat: 'brindle', ears: 'perk' },
    g_hazel: { id: 'g_hazel', userId: 'u_nora', name: 'Hazel', coat: 'golden', ears: 'fold' },
    g_bruno: { id: 'g_bruno', userId: 'u_dev', name: 'Bruno', coat: 'black', ears: 'perk' },
    g_clementine: { id: 'g_clementine', userId: 'u_ama', name: 'Clementine', coat: 'red', ears: 'fold' },
    g_winston: { id: 'g_winston', userId: 'u_ruth', name: 'Winston', coat: 'brindle', ears: 'flop' },
    g_juniper: { id: 'g_juniper', userId: 'u_kai', name: 'Juniper', coat: 'grey', ears: 'flop' },
    g_otis: { id: 'g_otis', userId: 'u_lena', name: 'Otis', coat: 'golden', ears: 'perk' },
    g_pickles: { id: 'g_pickles', userId: 'u_marco', name: 'Pickles', coat: 'spotted', ears: 'flop' },
  };

  const locations = [
    {
      id: 'loc_griggs', title: 'Griggs Park', postalCode: '02446',
      address: 'Griggs Rd & Clark Rd, Brookline, MA 02446',
      latitude: 42.3436, longitude: -71.1303, busyness: 1, heroSeed: 3,
      blurb: 'A neighbourhood green off Beacon Street with a pond, big shade trees, and a regular crew of morning and after-work dogs.',
      teaser: 'Fenced off-leash area · busiest 5\u2060–\u20607\u00a0PM',
      highlights: [
        { icon: 'fence', title: 'Fenced off-leash area', desc: 'A fully enclosed lawn, so recall-in-progress pups can run without a leash.' },
        { icon: 'droplet', title: 'Water fountain', desc: 'Dog-height bowl by the main gate. Turned off from November to April.' },
        { icon: 'busy', title: 'Busiest 5–7 PM', desc: 'The after-work crowd peaks around 6. Mornings before 8 are calmer.' },
        { icon: 'tree', title: 'Shade all afternoon', desc: 'Mature trees along the pond side keep the grass cool in summer.' },
        { icon: 'bench', title: 'Benches by the pond', desc: 'Plenty of seating for people while the dogs do laps.' },
      ],
    },
    {
      id: 'loc_larkspur', title: 'Larkspur Commons', postalCode: '02445',
      address: '18 Larkspur Ln, Brookline, MA 02445',
      latitude: 42.3361, longitude: -71.1268, busyness: 0.7, heroSeed: 11,
      blurb: 'A long open meadow with a gravel loop. Popular with runners and their dogs at sunrise.',
      teaser: 'Open meadow · early risers',
      highlights: [
        { icon: 'sunrise', title: 'Sunrise regulars', desc: 'Most Visits here start before 8 AM. Evenings are usually quiet.' },
        { icon: 'leash', title: 'On-leash loop', desc: 'The gravel path is shared with runners, so leashes stay on there.' },
        { icon: 'droplet', title: 'No water on site', desc: 'Bring a bottle and a bowl. The nearest fountain is across the street.' },
      ],
    },
    {
      id: 'loc_hollis', title: 'Hollis Meadow', postalCode: '02446',
      address: '240 Hollis Ave, Brookline, MA 02446',
      latitude: 42.3412, longitude: -71.1201, busyness: 0.45, heroSeed: 23,
      blurb: 'A small fenced corner lot. Great for small or shy dogs who prefer a quieter crowd.',
      teaser: 'Small, fenced, quiet',
      highlights: [
        { icon: 'fence', title: 'Small fenced run', desc: 'About the size of a tennis court, with a double gate.' },
        { icon: 'paw', title: 'Small-dog friendly', desc: 'Neighbours keep weekday mornings for dogs under 25 lb.' },
        { icon: 'bench', title: 'One shady bench', desc: 'Under the big maple by the gate.' },
      ],
    },
  ];

  /* ── Worst-case fixture (break-ui): same shapes, harsher values ─────────── */
  const worst = new URLSearchParams(location.search).get('data') === 'worst';
  if (worst) {
    users.u_me.displayName = 'Aleksandra Wiśniewska-Kowalczyk';
    guests.g_william.name = 'Sir Reginald Barksworth-Fitzgerald III';
    guests.g_birdie.name = 'Bo';
    guests.g_mochi.name = 'Zoë-Mae';
    guests.g_mochi.photo = null; // missing photo → initials fallback
    guests.g_olive.name = 'Señor Wigglesworth von Pupperton';
    users.u_sam.displayName = 'Bartholomew Fitzgerald-Montgomery';
    locations[0] = Object.assign({}, locations[0], {
      title: 'Larz Anderson Park Off-Leash Recreation Area (North Meadow)',
      address: 'Larz Anderson Park, 23 Avon St, Goddard Ave entrance by the skating rink, Brookline, MA 02445',
    });
    // add many guests so one slot overflows the stack
    for (let i = 0; i < 18; i++) {
      users['u_x' + i] = { id: 'u_x' + i, displayName: 'Neighbour ' + (i + 1) };
      guests['g_x' + i] = { id: 'g_x' + i, userId: 'u_x' + i, name: ['Ace', 'Lulu', 'Kiki', 'Moose', 'Pip', 'Dot'][i % 6] + ' ' + (i + 1), coat: Object.keys({ golden: 1, black: 1, cream: 1, grey: 1, red: 1, brindle: 1 })[i % 6], ears: ['flop', 'perk', 'fold'][i % 3] };
    }
  }

  window.PawData = { users, guests, locations, worst, me: 'u_me' };
})();
