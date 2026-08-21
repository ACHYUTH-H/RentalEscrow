import "dotenv/config";
import { createServer } from "node:http";
import { validateEnv } from "./lib/env.js";

// Runs before app.js (and everything it transitively imports —
// prisma.ts, razorpay.ts, supabase.ts, ai.service.ts all throw
// eagerly on their own missing var) is ever loaded, so a
// misconfigured deployment gets one consolidated report instead of
// crashing on whichever var happens to be checked first.
validateEnv();

const { default: app } = await import("./app.js");
const { initRealtime } = await import("./lib/realtime.js");

const PORT = Number(process.env.PORT) || 5000;

const httpServer = createServer(app);

initRealtime(httpServer);

httpServer.listen(PORT, () => {
  console.log(`RentalEscrow API running on port ${PORT}`);
});
