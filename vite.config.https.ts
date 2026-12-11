// Self-signed HTTPS for testing WebXR on your phone over Wi-Fi.
// WebXR only works on HTTPS (or localhost), so plain http://192.168.x.x will NOT work.
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  plugins: [basicSsl()],
});
