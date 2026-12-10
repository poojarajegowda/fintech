import { z } from "zod";

const optionalText = (max) => z.preprocess(
  (value) => value == null || (typeof value === "string" && value.trim() === "") ? null : value,
  z.string().trim().max(max).nullable(),
).optional();

const assessmentYear = z.string().trim().regex(/^[0-9]{4}-[0-9]{2}$/, "Use an assessment year such as 2025-26.")
  .refine((value) => Number(value.slice(5)) === (Number(value.slice(0, 4)) + 1) % 100, "Assessment year must span two consecutive years.");

const caseFields = {
  client_id: z.number().int().positive(),
  case_number: z.string().trim().min(1, "Case number is required.").max(100),
  case_title: z.string().trim().min(1, "Case title is required.").max(250),
  case_type: z.string().trim().min(1, "Case type is required.").max(100),
  assessment_year: assessmentYear,
  authority: z.string().trim().min(1, "Authority or forum is required.").max(200),
  authority_reference: optionalText(120),
  current_stage: z.string().trim().min(1, "Current stage is required.").max(100),
  assigned_to_user_id: z.number().int().positive(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  description: optionalText(5000),
};

export const createCaseSchema = z.object({
  ...caseFields,
  supporting_user_ids: z.array(z.number().int().positive()).max(100).default([]),
  status: z.enum(["ACTIVE", "ON_HOLD", "CLOSED"]).default("ACTIVE"),
}).strict().superRefine((value, context) => {
  if (value.supporting_user_ids.includes(value.assigned_to_user_id)) {
    context.addIssue({ code: "custom", path: ["supporting_user_ids"], message: "The primary employee cannot also be selected as a supporting employee." });
  }
  if (new Set(value.supporting_user_ids).size !== value.supporting_user_ids.length) {
    context.addIssue({ code: "custom", path: ["supporting_user_ids"], message: "An employee can only be assigned once." });
  }
});

export const updateCaseSchema = z.object({
  case_title: caseFields.case_title,
  case_type: caseFields.case_type,
  assessment_year: caseFields.assessment_year,
  authority: caseFields.authority,
  authority_reference: caseFields.authority_reference,
  current_stage: caseFields.current_stage,
  assigned_to_user_id: caseFields.assigned_to_user_id,
  priority: caseFields.priority,
  description: caseFields.description,
  supporting_user_ids: z.array(z.number().int().positive()).max(100).optional(),
}).strict().superRefine((value, context) => {
  if (value.supporting_user_ids?.includes(value.assigned_to_user_id)) {
    context.addIssue({ code: "custom", path: ["supporting_user_ids"], message: "The primary employee cannot also be selected as a supporting employee." });
  }
  if (value.supporting_user_ids && new Set(value.supporting_user_ids).size !== value.supporting_user_ids.length) {
    context.addIssue({ code: "custom", path: ["supporting_user_ids"], message: "An employee can only be assigned once." });
  }
});

export const parseCreateCase = (value) => createCaseSchema.safeParse(value);
export const parseUpdateCase = (value) => updateCaseSchema.safeParse(value);
