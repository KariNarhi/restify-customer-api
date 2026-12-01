/**
 * @file User model.
 */

import mongoose from "mongoose";
import validator from "validator";

/** A user who can log in and modify customers. */
export interface User {
  /** Unique login name, stored trimmed and in lowercase */
  email: string;
  /** bcrypt hash of the password */
  password: string;
}

/** Schema of the "users" collection. */
const UserSchema = new mongoose.Schema<User>({
  email: {
    type: String,
    required: true,
    trim: true,
    // Normalized before saving, so that uniqueness ignores case
    lowercase: true,
    // Creates a unique index in the database (not a validator)
    unique: true,
    validate: {
      validator: (value: string) => validator.isEmail(value),
      message: "Invalid email address",
    },
  },
  // Only the hash is stored. The /register route hashes it before saving
  password: {
    type: String,
    required: true,
  },
});

/** User model. */
const User = mongoose.model<User>("User", UserSchema);

export default User;
