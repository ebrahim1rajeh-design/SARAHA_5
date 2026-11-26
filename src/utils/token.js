import jwt from "jsonwebtoken";

/**
 * Generates access and refresh JWT tokens for a user.
 * @param {{ _id: string, email: string }} user
 */
export const generateTokens = (user) => {
  const payload = { id: user._id.toString(), email: user.email };

  const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "1h",
  });

  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  });

  return { accessToken, refreshToken };
};

/**
 * Verifies an access token and returns its decoded payload.
 * @param {string} token
 */
export const verifyAccessToken = (token) => {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET);
};
