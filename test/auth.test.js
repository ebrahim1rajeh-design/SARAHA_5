import "dotenv/config";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../src/app.js";
import { User } from "../src/DB/models/user.model.js";
import { getLastSentOtp } from "../src/utils/email.js";

const TEST_MONGO_URI =
  process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/saraha_5_test";

let server;
let baseUrl;

const postJson = async (path, body, token) => {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data };
};

describe("Saraha 5 Auth - Account Ban & 2-Step Verification", () => {
  const testUser = {
    userName: "Ebrahim",
    email: "ebrahim.test@example.com",
    password: "StrongPassword123!",
  };

  let accessToken;

  before(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await User.deleteMany({});
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await User.deleteMany({});
    await mongoose.disconnect();
    await new Promise((resolve) => server.close(resolve));
  });

  it("1. Registers a new user", async () => {
    const res = await postJson("/api/auth/register", testUser);
    assert.equal(res.status, 201);
    assert.equal(res.data.user.email, testUser.email);
    assert.equal(res.data.user.is2FAEnabled, false);
  });

  it("2. Logs in directly with tokens when 2-step verification is disabled", async () => {
    const res = await postJson("/api/auth/login", {
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(res.status, 200);
    assert.ok(res.data.accessToken);
    assert.ok(res.data.refreshToken);
    accessToken = res.data.accessToken;
  });

  it("3. Bans account for 5 minutes after 5 consecutive failed password attempts, then allows login after 5 minutes", async () => {
    for (let i = 1; i <= 4; i++) {
      const res = await postJson("/api/auth/login", {
        email: testUser.email,
        password: "WrongPassword!",
      });
      assert.equal(res.status, 401);
      assert.equal(res.data.remainingAttempts, 5 - i);
    }

    // 5th consecutive failed attempt triggers 5-minute ban
    const banRes = await postJson("/api/auth/login", {
      email: testUser.email,
      password: "WrongPassword!",
    });
    assert.equal(banRes.status, 429);
    assert.ok(banRes.data.banUntil);

    // Even with correct password, login is blocked while banned
    const blockedRes = await postJson("/api/auth/login", {
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(blockedRes.status, 429);

    // Simulate 5 minutes passing by setting banUntil in the past
    await User.updateOne(
      { email: testUser.email },
      { $set: { banUntil: new Date(Date.now() - 1000) } }
    );

    const afterBanRes = await postJson("/api/auth/login", {
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(afterBanRes.status, 200);
    assert.ok(afterBanRes.data.accessToken);
    accessToken = afterBanRes.data.accessToken;
  });

  it("4. Enables 2-step verification via OTP while logged in", async () => {
    const reqRes = await postJson("/api/auth/2fa/enable", {}, accessToken);
    assert.equal(reqRes.status, 200);

    const sent = getLastSentOtp();
    assert.ok(sent?.otp);

    const verifyRes = await postJson(
      "/api/auth/2fa/verify",
      { otp: sent.otp },
      accessToken
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.is2FAEnabled, true);
  });

  it("5. Requires OTP confirmation on login when 2-step verification is enabled", async () => {
    const loginRes = await postJson("/api/auth/login", {
      email: testUser.email,
      password: testUser.password,
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.requires2FA, true);
    assert.equal(loginRes.data.accessToken, undefined);

    const sent = getLastSentOtp();
    assert.ok(sent?.otp);

    const confirmRes = await postJson("/api/auth/login-confirm", {
      email: testUser.email,
      otp: sent.otp,
    });
    assert.equal(confirmRes.status, 200);
    assert.ok(confirmRes.data.accessToken);
    assert.ok(confirmRes.data.refreshToken);
  });
});
