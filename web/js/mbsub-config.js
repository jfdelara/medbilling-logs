/* Medibrisa MedBilling Logs "Remove ads" subscription (App Store / Google Play builds). Read by js/native-sub.js and js/native-ads.js.
   The app is free with one bottom banner ad; the subscription only removes the ads (Jose, 6 Dec 2026). Prices and product ids unchanged. */
window.MB_SUB = {
  app: 'mblogs',
  title: 'Remove ads',
  pitch: 'Medibrisa MedBilling Logs is free to use with one small ad at the bottom. Remove the ads with a subscription: 3 months free.',
  products: [
    { id: 'ca.jfdelara.mblogs.yearly', basePlan: 'yearly', label: 'Yearly', per: 'year', fallbackPrice: 'CA$129.99' },
    { id: 'ca.jfdelara.mblogs.monthly', basePlan: 'monthly', label: 'Monthly', per: 'month', fallbackPrice: 'CA$14.99' }
  ],
  terms: 'https://medibrisa.com/terms/',
  privacy: 'https://medibrisa.com/privacy/'
};
