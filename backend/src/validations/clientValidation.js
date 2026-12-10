import { z } from "zod";

const nullableText = (max) => z.preprocess(
  (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
  z.string().trim().max(max).nullable(),
).optional();

const clientFields = {
  client_type: z.enum(["INDIVIDUAL", "BUSINESS"]),
  client_name: z.string().trim().min(1, "Client name is required.").max(200),
  email: z.preprocess(
    (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
    z.string().trim().email("Enter a valid email address.").max(254).nullable(),
  ).optional(),
  phone: z.preprocess(
    (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
    z.string().trim().regex(/^[+()0-9\s-]{7,25}$/, "Enter a valid mobile number.").nullable(),
  ).optional(),
  pan_number: z.preprocess(
    (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
    z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Enter a valid PAN number.").nullable(),
  ).optional(),
  gstin: z.preprocess(
    (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
    z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid GSTIN.").nullable(),
  ).optional(),
  address: nullableText(500),
  city: nullableText(120),
  state: nullableText(120),
  pincode: z.preprocess(
    (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
    z.string().trim().regex(/^[0-9]{6}$/, "Enter a valid 6-digit PIN code.").nullable(),
  ).optional(),
  notes: nullableText(5000),
};

export const clientSchema = z.object(clientFields).strict().superRefine((client, context) => {
  if (client.client_type === "INDIVIDUAL" && client.gstin) {
    context.addIssue({
      code: "custom",
      path: ["gstin"],
      message: "GSTIN can only be added to a business client.",
    });
  }
});

export const parseClientInput = (body) => clientSchema.safeParse(body);
