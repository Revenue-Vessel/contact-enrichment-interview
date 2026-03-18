import express from "express";
import providerARouter from "./providers/provider-a.js";
import providerBRouter from "./providers/provider-b.js";
import providerCRouter from "./providers/provider-c.js";
import providerDRouter from "./providers/provider-d.js";
import statsRouter from "./stats.js";

export function createApp(): express.Express {
  const app = express();
  app.use(express.json());
  app.use("/providers/a", providerARouter);
  app.use("/providers/b", providerBRouter);
  app.use("/providers/c", providerCRouter);
  app.use("/providers/d", providerDRouter);
  app.use("/", statsRouter);
  return app;
}
