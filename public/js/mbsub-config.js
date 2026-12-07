/* Medibrisa MedBilling Logs subscription (App Store / Google Play builds). Read by js/native-sub.js. */
window.MB_SUB = {
  app: 'mblogs',
  title: 'Medibrisa MedBilling Logs subscription',
  pitch: 'Log billing encounters, notes and photos, encrypted on your device, and make reports. Start with 3 months free.',
  features: ['Unlimited encrypted entries, notes and photos', 'PDF, Word and CSV reports', 'Encrypted backups', 'Works offline; nothing is uploaded'],
  products: [
    { id: 'ca.jfdelara.mblogs.yearly', basePlan: 'yearly', label: 'Yearly', per: 'year', fallbackPrice: 'CA$129.99' },
    { id: 'ca.jfdelara.mblogs.monthly', basePlan: 'monthly', label: 'Monthly', per: 'month', fallbackPrice: 'CA$14.99' }
  ],
  terms: 'https://medibrisa.com/terms/',
  privacy: 'https://medibrisa.com/privacy/'
};
