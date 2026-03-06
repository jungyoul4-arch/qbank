import Fastify from "fastify";
import { pdfRoutes } from "./routes/pdf.js";
import { closeBrowser } from "./renderer.js";

const app = Fastify({ logger: true, bodyLimit: 10 * 1024 * 1024 });

app.register(pdfRoutes);

app.get("/health", async () => ({ status: "ok" }));

const port = Number(process.env.PORT ?? 3001);

app.listen({ port, host: "0.0.0.0" }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  app.log.info(`PDF service running on port ${port}`);
});

// Graceful shutdown
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await closeBrowser();
    await app.close();
    process.exit(0);
  });
}
