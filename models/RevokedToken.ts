/**
 * @file Revoked token model: the tokens that have been logged out.
 */

import mongoose from "mongoose";

/** A token that must no longer be accepted. */
export interface RevokedToken {
  /** The token's id (its jti claim) */
  jti: string;
  /** When the token expires anyway, after which this entry isn't needed */
  expiresAt: Date;
}

/** Schema of the "revokedtokens" collection. */
const RevokedTokenSchema = new mongoose.Schema<RevokedToken>({
  jti: {
    type: String,
    required: true,
    unique: true,
  },
  expiresAt: {
    type: Date,
    required: true,
    // TTL index: MongoDB deletes the entry once this time has passed
    expires: 0,
  },
});

/** RevokedToken model. */
const RevokedToken = mongoose.model<RevokedToken>(
  "RevokedToken",
  RevokedTokenSchema
);

export default RevokedToken;
