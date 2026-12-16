// Deployment configuration. Edit these, nothing else needs to change.
export const CONFIG = {
  // LIFF IDs of the three internal channels of the "Money Easy Planner" LINE MINI App
  // (provider Moneyeasypeasy). The endpoint URL of each internal channel carries ?ch=dev|review
  // so one deployment can serve all three; Published uses the plain URL.
  LIFF_IDS: {
    dev: '2013215052-f7hmvTCw',
    review: '2013215054-4AcJ8BrI',
    published: '2013215055-uePKmYcg',
  },

  // LINE Official Account that owns the rich menu (used for "talk to the team").
  OA_ID: '@958wogxa',

  // Where we want people to go after they see their plan.
  DESTINATION: {
    th: 'เปิดบัญชีออมและลงทุนกับ Moneyeasypeasy',
    en: 'Open a savings & investment account with Moneyeasypeasy',
    url: 'https://line.me/R/ti/p/@958wogxa',
  },

  // Shown in the footer (policy asks for provider name + a support contact).
  PROVIDER: 'Moneyeasypeasy',
  SUPPORT_EMAIL: 'krit.l@moneyeasypeasy.com',

  // Public URL of this app (used for share links when not inside LINE).
  PUBLIC_URL: 'https://kritlim.github.io/money-easy-planner/',
};
