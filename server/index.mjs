import { loadConfig } from "./config.mjs";
import { createApplication } from "./app.mjs";
import { logger } from "./logger.mjs";

const config = loadConfig();
const {app, db, mailer} = await createApplication({config});
const server = app.listen(config.port, config.host, () => {
  logger.info("server.started", {
    url: `http://${config.host}:${config.port}`,
    environment: config.nodeEnv,
    aiConfigured: Boolean(config.ai.enabled && config.ai.apiKey && config.ai.model),
    mailConfigured: mailer.configured
  });
});

function shutdown(signal) {
  logger.info("server.stopping", {signal});
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
