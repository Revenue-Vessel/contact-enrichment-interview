import { Router } from "express";
import { state, resetState } from "./state.js";
import { resetConfig } from "./config.js";

const router = Router();

router.get("/stats", (req, res) => {
  res.json(state.stats);
});

router.post("/reset", (req, res) => {
  resetState();
  resetConfig();
  res.json({ ok: true });
});

export default router;
