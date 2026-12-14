import cron from "node-cron";
import { processDueHearingReminders } from "../controllers/hearingController.js";

let job;

export const startHearingReminderWorker = () => {
  if (job) return job;
  job = cron.schedule("* * * * *", processDueHearingReminders, { noOverlap: true });
  console.info("Hearing reminder worker scheduled (every minute).");
  return job;
};
