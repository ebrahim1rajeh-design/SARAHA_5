# Saraha Assignment 5 (Node.js + MongoDB)

Implements:
1. **Login Account Ban on Failed Attempts**:
   - 5 consecutive incorrect password attempts temporarily ban the account for **5 minutes**.
   - After 5 minutes, the user can log in again.
2. **2-Step Verification (2FA)**:
   - `POST /api/auth/2fa/enable` (Authenticated): Sends an OTP to the user's email.
   - `POST /api/auth/2fa/verify` (Authenticated): Verifies the OTP and enables 2-step verification.
   - `POST /api/auth/login`:
     - If 2FA is **disabled**: validates credentials and returns `accessToken` and `refreshToken` directly.
     - If 2FA is **enabled**: validates credentials and sends an OTP to the user's email.
   - `POST /api/auth/login-confirm`: Validates `{ email, otp }` and returns `accessToken` and `refreshToken`.

## Setup

```bash
npm install
cp .env.example .env
npm start
```

## Run Tests

```bash
npm test
```
