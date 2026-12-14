import cron from "node-cron";
import { processDueTaskReminders } from "../controllers/taskController.js";

let job;
export const startTaskReminderWorker = () => {
  if (job) return job;
  job = cron.schedule("* * * * *", processDueTaskReminders, { noOverlap: true });
  console.info("Task reminder worker scheduled (every minute).");
  return job;
};
