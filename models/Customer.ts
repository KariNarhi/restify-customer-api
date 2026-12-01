/**
 * @file Customer model.
 */

import mongoose from "mongoose";
import validator from "validator";

/** A customer record managed through the API. */
export interface Customer {
  /** Customer's name */
  name: string;
  /** Contact email (not required to be unique) */
  email: string;
  /** Account balance, 0 by default */
  balance: number;
  /** Set by Mongoose when the record is created */
  createdAt: Date;
  /** Set by Mongoose on every change */
  updatedAt: Date;
}

/** Schema of the "customers" collection. */
const CustomerSchema = new mongoose.Schema<Customer>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: (value: string) => validator.isEmail(value),
        message: "Invalid email address",
      },
    },
    balance: {
      type: Number,
      default: 0,
    },
  },
  // Maintains createdAt and updatedAt automatically
  { timestamps: true }
);

/** Customer model. */
const Customer = mongoose.model<Customer>("Customer", CustomerSchema);

export default Customer;
