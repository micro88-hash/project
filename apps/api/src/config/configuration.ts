export default () => ({
  nodeEnv: process.env.NODE_ENV || "development",
  api: {
    port: Number(process.env.API_PORT || 3001),
    prefix: process.env.API_PREFIX || "api/v1",
  },
  mongodb: { uri: process.env.MONGODB_URI || "mongodb://127.0.0.1:3000/lolaDB" },
  redis: { host: process.env.REDIS_HOST || "127.0.0.1", port: Number(process.env.REDIS_PORT || 6379) },
  storageRoot: process.env.STORAGE_ROOT || "../../storage",
});
