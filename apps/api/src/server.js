import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();
app.listen(config.port, '0.0.0.0', () => {
  console.log(`IMOMEET API démarrée sur http://localhost:${config.port} (paiement : ${config.payment.provider})`);
});
