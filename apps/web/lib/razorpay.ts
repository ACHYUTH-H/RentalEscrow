"use client";

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
    };
  }
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  prefill?: { name?: string; email?: string };
  theme?: { color?: string };
  handler: (response: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  }) => void;
  modal?: { ondismiss?: () => void };
}

let scriptPromise: Promise<void> | null = null;

function loadRazorpayScript(): Promise<void> {
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error("Unable to load Razorpay checkout"));
    document.body.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Opens Razorpay Checkout and resolves with the payment response once
 * the renter completes payment, or rejects if they close the modal.
 */
export async function openRazorpayCheckout(options: {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  itemTitle: string;
  renterName?: string;
  renterEmail?: string;
}): Promise<{
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}> {
  await loadRazorpayScript();

  return new Promise((resolve, reject) => {
    if (!window.Razorpay) {
      reject(new Error("Razorpay failed to load"));
      return;
    }

    const instance = new window.Razorpay({
      key: options.keyId,
      amount: options.amount,
      currency: options.currency,
      name: "RentalEscrow",
      description: options.itemTitle,
      order_id: options.orderId,
      prefill: {
        name: options.renterName,
        email: options.renterEmail,
      },
      theme: { color: "#e8541e" },
      handler: (response) => resolve(response),
      modal: {
        ondismiss: () =>
          reject(new Error("Payment window closed before completing")),
      },
    });

    instance.open();
  });
}
