import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User } from "../../DB/models/user.model.js";
import { sendOtpEmail } from "../../utils/email.js";
import { generateTokens } from "../../utils/token.js";

const MAX_FAILED_ATTEMPTS = 5;
const BAN_DURATION_MS = 5 * 60 * 1000; // 5 minutes
const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Generates a 6-digit OTP, hashes and stores it on the user, and sends it via email.
 */
const issueAndSendOtp = async (user, purpose, subject) => {
  const otp = crypto.randomInt(100000, 1000000).toString();
  user.otpCode = await bcrypt.hash(otp, 10);
  user.otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
  user.otpPurpose = purpose;
  await user.save();

  await sendOtpEmail({ to: user.email, subject, otp });
};

/**
 * Validates a user's OTP for a given purpose and clears it if valid.
 */
const verifyAndClearOtp = async (user, otp, expectedPurpose) => {
  if (
    !user.otpCode ||
    user.otpPurpose !== expectedPurpose ||
    !user.otpExpiresAt ||
    user.otpExpiresAt <= new Date()
  ) {
    return false;
  }

  const isMatch = await bcrypt.compare(String(otp), user.otpCode);
  if (!isMatch) {
    return false;
  }

  user.otpCode = null;
  user.otpExpiresAt = null;
  user.otpPurpose = null;
  return true;
};

/**
 * POST /api/auth/register
 */
export const register = async (req, res, next) => {
  try {
    const { userName, email, password } = req.body;
    if (!userName || !email || !password) {
      return res
        .status(400)
        .json({ message: "userName, email, and password are required" });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      userName,
      email,
      password: hashedPassword,
    });

    return res.status(201).json({
      message: "User registered successfully",
      user: {
        id: user._id,
        userName: user.userName,
        email: user.email,
        is2FAEnabled: user.is2FAEnabled,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 * - Blocks login for 5 minutes after 5 consecutive incorrect password attempts.
 * - If 2-step verification is disabled: returns accessToken and refreshToken directly.
 * - If 2-step verification is enabled: sends OTP to user's email and requires confirmation.
 */
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const now = new Date();
    if (user.banUntil) {
      if (user.banUntil > now) {
        const remainingSeconds = Math.ceil((user.banUntil - now) / 1000);
        return res.status(429).json({
          message: `Account is temporarily banned due to too many failed login attempts. Try again in ${remainingSeconds} seconds.`,
          banUntil: user.banUntil,
        });
      }
      // Ban period expired: reset ban state
      user.banUntil = null;
      user.failedLoginAttempts = 0;
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      user.failedLoginAttempts += 1;

      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.banUntil = new Date(Date.now() + BAN_DURATION_MS);
        user.failedLoginAttempts = 0;
        await user.save();

        return res.status(429).json({
          message:
            "Too many failed login attempts. Your account is temporarily banned for 5 minutes.",
          banUntil: user.banUntil,
        });
      }

      await user.save();
      return res.status(401).json({
        message: "Invalid email or password",
        remainingAttempts: MAX_FAILED_ATTEMPTS - user.failedLoginAttempts,
      });
    }

    // Successful password check resets failed attempt counter
    user.failedLoginAttempts = 0;
    user.banUntil = null;

    if (!user.is2FAEnabled) {
      await user.save();
      const tokens = generateTokens(user);
      return res.status(200).json({
        message: "Login successful",
        ...tokens,
      });
    }

    await issueAndSendOtp(user, "login_2fa", "Login Verification Code (OTP)");
    return res.status(200).json({
      message: "OTP sent to your email. Please confirm your login.",
      requires2FA: true,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login-confirm
 * Validates the login OTP and returns access and refresh tokens.
 */
export const confirmLogin = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      return res.status(400).json({ message: "email and otp are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isValid = await verifyAndClearOtp(user, otp, "login_2fa");
    if (!isValid) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    await user.save();
    const tokens = generateTokens(user);
    return res.status(200).json({
      message: "Login confirmed successfully",
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/2fa/enable
 * Protected endpoint: sends an OTP to the logged-in user's email to enable 2-step verification.
 */
export const requestEnable2FA = async (req, res, next) => {
  try {
    const user = req.user;
    if (user.is2FAEnabled) {
      return res
        .status(400)
        .json({ message: "2-step verification is already enabled" });
    }

    await issueAndSendOtp(
      user,
      "enable_2fa",
      "Enable 2-Step Verification (OTP)"
    );

    return res.status(200).json({
      message:
        "OTP sent to your email. Verify it to enable 2-step verification.",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/2fa/verify
 * Protected endpoint: verifies the OTP and enables 2-step verification on the account.
 */
export const verifyEnable2FA = async (req, res, next) => {
  try {
    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ message: "otp is required" });
    }

    const user = req.user;
    const isValid = await verifyAndClearOtp(user, otp, "enable_2fa");
    if (!isValid) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    user.is2FAEnabled = true;
    await user.save();

    return res.status(200).json({
      message: "2-step verification enabled successfully",
      is2FAEnabled: true,
    });
  } catch (error) {
    next(error);
  }
};
