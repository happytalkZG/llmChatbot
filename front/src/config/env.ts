// Environment configuration
export const config = {
  // API Base URL
  API_HOST: import.meta.env.VITE_API_HOST || 'http://localhost:3000',
  
  // WebSocket URL - derive from API_HOST
  get WS_URL() {
    const apiUrl = new URL(this.API_HOST);
    const wsProtocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${apiUrl.host}/ws`;
  },
  
  // Other environment variables can be added here
  isDevelopment: import.meta.env.DEV,
  isProduction: import.meta.env.PROD,
} as const;

// Log configuration in development
if (config.isDevelopment) {
  console.log('Environment Configuration:', {
    API_HOST: config.API_HOST,
    WS_URL: config.WS_URL,
  });
}