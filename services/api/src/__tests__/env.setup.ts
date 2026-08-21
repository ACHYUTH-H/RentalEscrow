process.env.DATABASE_URL ??=
  "postgresql://user:pass@localhost:5432/rentalescrow_test";
process.env.RAZORPAY_KEY_ID ??= "rzp_test_dummy";
process.env.RAZORPAY_KEY_SECRET ??= "dummysecret";
process.env.RAZORPAY_WEBHOOK_SECRET ??= "dummywebhooksecret";
process.env.SUPABASE_URL ??= "https://dummy.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY ??= "dummykey";
process.env.GEMINI_API_KEY ??= "dummygeminikey";
process.env.FRONTEND_URL ??= "http://localhost:3000";
