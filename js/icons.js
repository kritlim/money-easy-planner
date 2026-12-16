// Nong Term icon set: one 24px grid, rounded 1.8px outline in the current text colour (ttb blue by default), with a small orange accent.
// Classes inside an icon:  .a = orange fill, .as = orange stroke, .f = filled with the current colour.
// Usage: ic('home')  ->  inline <svg class="ic ic-home">  (size follows font-size; colour follows `color`).

const I = {
  // ---- steps -------------------------------------------------------------------------------------------------
  chat: '<path d="M5 4.5h14A2.5 2.5 0 0 1 21.5 7v8a2.5 2.5 0 0 1-2.5 2.5h-6.2L8.5 21v-3.5H5A2.5 2.5 0 0 1 2.5 15V7A2.5 2.5 0 0 1 5 4.5z"/><circle class="a" cx="8" cy="11" r="1.15"/><circle class="a" cx="12" cy="11" r="1.15"/><circle class="a" cx="16" cy="11" r="1.15"/>',
  plan: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.8"/><circle class="a" cx="12" cy="12" r="1.8"/>',
  calc: '<rect x="4.5" y="3" width="15" height="18" rx="3"/><path d="M8 7.5h8"/><circle class="f" cx="8.8" cy="12" r=".95"/><circle class="f" cx="12" cy="12" r=".95"/><circle class="f" cx="15.2" cy="12" r=".95"/><circle class="f" cx="8.8" cy="16.2" r=".95"/><circle class="f" cx="12" cy="16.2" r=".95"/><rect class="a" x="14" y="14.6" width="2.5" height="3.7" rx=".9"/>',
  route: '<circle cx="5" cy="18.5" r="2"/><path d="M7 18.5h6.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H17"/><circle class="a" cx="19" cy="6.5" r="2.4"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path class="as" d="M9.8 8.2h2.9a1.9 1.9 0 0 1 0 3.8H9.8m0 0h3.2a1.9 1.9 0 0 1 0 3.8H9.8V8.2M11.2 6.7v1.5m0 7.6v1.5"/>',
  // ---- interface ---------------------------------------------------------------------------------------------
  bulb: '<path d="M9 18.2h6M10.2 21h3.6M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2v.4h5v-.4c0-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/><path class="as" d="M9.7 9.6a2.5 2.5 0 0 1 2.1-1.8"/>',
  list: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><circle class="a" cx="8.2" cy="9" r="1.15"/><path d="M11.6 9h4.8"/><circle class="a" cx="8.2" cy="13" r="1.15"/><path d="M11.6 13h4.8"/><circle class="a" cx="8.2" cy="17" r="1.15"/><path d="M11.6 17h3"/>',
  arrowUp: '<path d="M12 19V5"/><path class="as" d="M6 11l6-6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path class="as" d="M13 6l6 6-6 6"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path class="as" d="M4 17h16"/>',
  plus: '<path d="M5 12h14"/><path class="as" d="M12 5v14"/>',
  check: '<path d="M5 12.8l4.6 4.5L19 7.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7"/><path class="as" d="M10.2 11v5M13.8 11v5"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path class="as" d="M12 10v4"/><circle class="a" cx="12" cy="17" r=".95"/>',
  info: '<circle cx="12" cy="12" r="9"/><path class="as" d="M12 11v5"/><circle class="a" cx="12" cy="8" r=".95"/>',
  download: '<path d="M4.5 19.5h15"/><path d="M12 4v10"/><path class="as" d="M7.5 10l4.5 4.5 4.5-4.5"/>',
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path class="as" d="M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z"/><circle class="a" cx="17" cy="6.5" r="1.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path class="as" d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>',
  pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/><path class="as" d="M14.5 6l3.5 3.5"/>',
  save: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/><path class="as" d="M12 8v4M10 10h4"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path class="as" d="M19.5 4.5v4h-4"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1L5 10.5l5.1-1.9z"/><circle class="a" cx="18.5" cy="17.5" r="1.5"/>',
  // ---- life events -------------------------------------------------------------------------------------------
  rings: '<circle cx="8.8" cy="14.5" r="5"/><circle class="as" cx="15.4" cy="14.5" r="5"/><path class="a" d="M12 2.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" stroke="none"/>',
  baby: '<circle cx="12" cy="12.8" r="8"/><circle class="f" cx="9" cy="12.4" r=".95"/><circle class="f" cx="15" cy="12.4" r=".95"/><path d="M9.6 15.8a3.3 3.3 0 0 0 4.8 0"/><path class="as" d="M11.2 4.8c-.4-1.6 2.3-1.8 2.3-.3 0 .9-1.1 1.1-1.2 2.1"/>',
  book: '<path d="M3.5 5.5c3-1 6-.6 8.5 1.5v13c-2.5-2-5.5-2.4-8.5-1.5z"/><path d="M20.5 5.5c-3-1-6-.6-8.5 1.5v13c2.5-2 5.5-2.4 8.5-1.5z"/><path class="as" d="M6.4 9.6c1.2-.2 2.4 0 3.4.6M6.4 13.2c1.2-.2 2.4 0 3.4.6"/>',
  home: '<path d="M3.5 11.5L12 4l8.5 7.5"/><path d="M5.5 10v9.5h13V10"/><rect class="a" x="10.2" y="14" width="3.6" height="5.5" rx="1.2"/>',
  brush: '<path d="M4 20c2.6 0 4.1-1 4.1-3.2 0-1-.8-1.8-1.8-1.8C4.2 15 4 17.3 4 20z"/><path class="as" d="M8.2 15.6L18.7 5a2 2 0 0 1 2.8 2.8L11 18.3"/>',
  car: '<path d="M3 16.5v-4l2.2-5.2A2 2 0 0 1 7 6h10a2 2 0 0 1 1.8 1.3L21 12.5v4z"/><path d="M5.5 12h13"/><circle class="a" cx="7.5" cy="17" r="2"/><circle class="a" cx="16.5" cy="17" r="2"/>',
  parentCare: '<path d="M12 20.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.5 2.8c0 5.6-7.5 10-7.5 10z"/><path class="as" d="M12 10.5v4M10 12.5h4"/>',
  cap: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11.2v4.3c0 1.2 2.5 2.5 5.5 2.5s5.5-1.3 5.5-2.5v-4.3"/><path class="as" d="M21.5 9v5.5"/>',
  plane: '<path d="M3 13.5l18-8-5.5 15-3.5-6.2z"/><path class="as" d="M12 14.3l9-8.8"/>',
  shop: '<path d="M4 9.5l1.4-5h13.2l1.4 5a2.4 2.4 0 0 1-4 1.8 2.4 2.4 0 0 1-3.6 0 2.4 2.4 0 0 1-3.6 0 2.4 2.4 0 0 1-4-1.8z"/><path d="M5.5 12v8h13v-8"/><rect class="a" x="10" y="15" width="4" height="5" rx="1"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="2"/><path d="M3.5 13h17"/><path class="as" d="M12 9v11.5"/><path d="M12 9c-1.5-4-5.5-3-4.5-.8C8 9 10 9 12 9zM12 9c1.5-4 5.5-3 4.5-.8C16 9 14 9 12 9z"/>',
  health: '<path d="M12 20.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.5 2.8c0 5.6-7.5 10-7.5 10z"/><path class="as" d="M6.6 12.6h3l1.4-2.5 2 4.5 1.4-2h3"/>',
  // ---- money and plans ---------------------------------------------------------------------------------------
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><circle class="a" cx="16.5" cy="14.6" r="1.4"/>',
  shield: '<path d="M12 3.5l7.5 2.8v5.4c0 4.4-3.1 7.6-7.5 9.3-4.4-1.7-7.5-4.9-7.5-9.3V6.3z"/><path class="as" d="M8.8 12.2l2.2 2.3 4.2-4.6"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10.5h18"/><path class="as" d="M7 15h4"/>',
  sprout: '<path d="M12 20.5v-9"/><path d="M12 11.5c0-4 2.8-6.3 7-6.3 0 4-2.7 6.3-7 6.3z"/><path class="as" d="M12 14.5c0-3.2-2.2-5-5.5-5 0 3.2 2.1 5 5.5 5z"/>',
  receipt: '<path d="M6 3.5h12v17l-2.4-1.6-1.9 1.6-1.7-1.6-1.7 1.6-1.9-1.6L6 20.5z"/><path class="as" d="M9.5 14.5l5-5.5"/><circle class="f" cx="10" cy="9.8" r=".9"/><circle class="f" cx="14" cy="14" r=".9"/>',
  piggy: '<path d="M5 12.5c0-3.3 3-6 7-6h1.5c1.2 0 2.2.5 3 .9l2.5-.9-.4 3.2c.7.8 1.1 1.8 1.1 2.8v2.2l-2.3 1V19h-3v-1.8h-4V19H7.5v-2.7C5.9 15.4 5 14.1 5 12.5z"/><circle class="f" cx="14.8" cy="10.8" r=".85"/><path class="as" d="M9.4 8.6h3.4"/>',
  umbrella: '<path d="M3 12.5A9 9 0 0 1 21 12.5z"/><path d="M12 12.5v6.2a2 2 0 0 1-4 0"/><path class="as" d="M12 3.5V5"/>',
  sunset: '<path d="M3 17.5h18M6 21h12"/><path d="M6.5 17.5a5.5 5.5 0 0 1 11 0"/><path class="as" d="M12 5.5V8M4.8 9.3l1.6 1.4M19.2 9.3l-1.6 1.4"/>',
  gauge: '<path d="M4 17a8.5 8.5 0 1 1 16 0"/><path class="as" d="M12 17l4-5"/><circle class="f" cx="12" cy="17" r="1.3"/>',
  motorbike: '<circle cx="6" cy="16.5" r="3"/><circle cx="18" cy="16.5" r="3"/><path d="M6 16.5l3.5-6.5H14l4 6.5M9.5 10L8 7.5H6"/><path class="as" d="M14 10l-1.7-2.5H11"/>',
  rocket: '<path d="M12 3c3.5 2 5 5.5 4.5 10l-2 2h-5l-2-2C7 8.5 8.5 5 12 3z"/><circle class="a" cx="12" cy="9.5" r="1.7"/><path d="M9.5 15L7.5 19.5l3-1.2M14.5 15l2 4.5-3-1.2"/>',
  leaf: '<path d="M5 19c0-8 4-13 14-14 0 9-4 14-12 14"/><path class="as" d="M5 19c3-4 6-6.5 10-8"/>',
  chartUp: '<path d="M4 4v16h16"/><path class="as" d="M7.5 15l3.5-4 3 2.5L19 8M15.5 8H19v3.5"/>',
  family: '<circle cx="8" cy="8.5" r="2.9"/><circle class="a" cx="16.6" cy="9.6" r="2.2"/><path d="M3.5 19.5a4.5 4.5 0 0 1 9 0M13 19.5a3.6 3.6 0 0 1 7.2 0"/>',
  hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11"/><path d="M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5"/><path class="as" d="M10 18.6h4"/>',
  flag: '<path d="M6 21V4"/><path class="as" d="M6 5.5c3-1.5 5 1.4 8 0s4-1 4-1v8s-1-.4-4 1-5-1.5-8 0z"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-5.6 5.6a1.5 1.5 0 0 1-2.1 0z"/><circle class="a" cx="8" cy="8" r="1.6"/>',
};

const NAMES = Object.keys(I);
export const iconNames = () => NAMES;
export const ic = (name, cls = '') => (I[name]
  ? `<svg class="ic ic-${name}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${I[name]}</svg>`
  : '');

// which icon belongs to a life-event template, a plan, a risk and a money scheme
export const EVENT_ICON = { wedding: 'rings', 'first-child': 'baby', 'child-education': 'book', 'home-down': 'home', home: 'home', 'home-reno': 'brush', car: 'car', 'parent-care': 'parentCare',
  study: 'cap', 'travel-yearly': 'plane', 'merit-yearly': 'sparkle', 'family-yearly': 'gift', 'hobby-monthly': 'brush', 'pet-monthly': 'sprout', travel: 'plane', business: 'shop', 'big-gift': 'gift', 'health-buffer': 'health' };
export const PLAN_ICON = { 'starter-safe': 'sprout', 'emergency-first': 'shield', 'debt-sprint': 'card', 'debt-balance': 'card', 'steady-builder': 'chartUp', 'tax-smart': 'receipt', 'pvd-booster': 'piggy', 'pvd-start': 'piggy',
  'family-shield': 'umbrella', 'kids-education': 'book', 'parent-care': 'parentCare', sandwich: 'family', 'home-path': 'home', 'car-path': 'car', 'couple-start': 'rings', 'growth-young': 'rocket',
  'balanced-core': 'plan', 'calm-saver': 'leaf', 'early-retire': 'hourglass', 'retire-catchup': 'gauge', 'pre-retire-safe': 'sunset', 'rider-shield': 'motorbike', 'health-first': 'health',
  'side-hustle': 'shop', 'life-balance': 'sun' };
export const RISK_ICON = { moto: 'motorbike', hypertension: 'health', diabetes: 'health', stroke: 'health', cancer: 'health' };
