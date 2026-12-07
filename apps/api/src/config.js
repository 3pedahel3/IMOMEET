const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 4000),
  apiPublicUrl: process.env.API_PUBLIC_URL || `http://localhost:${num(process.env.PORT, 4000)}`,
  webPublicUrl: process.env.WEB_PUBLIC_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-imomeet',
  dbFile: process.env.DB_FILE || './imomeet.db',
  payment: {
    provider: process.env.PAYMENT_PROVIDER || 'simulation',
    cinetpayApiKey: process.env.CINETPAY_APIKEY || '',
    cinetpaySiteId: process.env.CINETPAY_SITE_ID || '',
  },
  fees: {
    contact_listing: num(process.env.FEE_CONTACT_LISTING, 2000),
    contact_service: num(process.env.FEE_CONTACT_SERVICE, 1000),
    contact_product: num(process.env.FEE_CONTACT_PRODUCT, 500),
    virtual_tour_default: num(process.env.FEE_VIRTUAL_TOUR_DEFAULT, 1000),
    caution_commission_percent: num(process.env.CAUTION_COMMISSION_PERCENT, 5),
  },
};

if (process.env.NODE_ENV === 'production' && config.jwtSecret === 'dev-secret-imomeet') {
  throw new Error('JWT_SECRET doit être défini en production');
}
