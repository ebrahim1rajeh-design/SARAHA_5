import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    userName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    // Login ban tracking (5 consecutive failed attempts -> 5-minute ban)
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    banUntil: {
      type: Date,
      default: null,
    },
    // 2-Step Verification fields
    is2FAEnabled: {
      type: Boolean,
      default: false,
    },
    otpCode: {
      type: String,
      default: null,
    },
    otpExpiresAt: {
      type: Date,
      default: null,
    },
    otpPurpose: {
      type: String,
      enum: ["enable_2fa", "login_2fa", null],
      default: null,
    },
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);
