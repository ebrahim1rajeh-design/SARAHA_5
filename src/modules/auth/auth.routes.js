import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import {
  confirmLogin,
  login,
  register,
  requestEnable2FA,
  verifyEnable2FA,
} from "./auth.controller.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/login-confirm", confirmLogin);

// Protected 2-step verification endpoints
router.post("/2fa/enable", authenticate, requestEnable2FA);
router.post("/2fa/verify", authenticate, verifyEnable2FA);

export default router;
