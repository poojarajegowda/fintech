import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must contain an uppercase letter")
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[0-9]/, "Password must contain a number")
  .regex(/[^A-Za-z0-9]/, "Password must contain a special character")
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
    message: "Password must be no more than 72 bytes",
  });

export const signupSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(1, "First name is required")
    .regex(/^[A-Za-z]+$/, "First name should contain only letters"),

  last_name: z
    .string()
    .trim()
    .regex(/^[A-Za-z]+$/, "Last name should contain only letters"),

  email: z
    .string()
    .trim()
    .email("Please enter a valid email")
    .refine(
      (email) => email.toLowerCase().endsWith("@gmail.com"),
      "Only Gmail addresses are allowed"
    ),

  password: passwordSchema,
});

export const passwordResetSchema = z
  .object({
    token: z.string().min(1, "Reset token is required").max(128),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });
