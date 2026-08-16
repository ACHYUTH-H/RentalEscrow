export declare function processRazorpayWebhook(rawBody: Buffer, signature: string, eventId: string): Promise<{
    id: string;
    createdAt: Date;
    paymentId: string;
    eventType: string;
    payload: import("@prisma/client/runtime/client").JsonValue;
} | {
    alreadyProcessed: boolean;
    payment: {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.PaymentStatus;
        type: import("@prisma/client").$Enums.PaymentType;
        rentalId: string;
        provider: import("@prisma/client").$Enums.PaymentProvider;
        providerOrderId: string | null;
        providerPaymentId: string | null;
        amount: import("@prisma/client/runtime/client").Decimal;
        currency: string;
    };
} | {
    alreadyProcessed: boolean;
}>;
export declare function createRentalPaymentOrder(rentalId: string, renterId: string): Promise<{
    payment: {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.PaymentStatus;
        type: import("@prisma/client").$Enums.PaymentType;
        rentalId: string;
        provider: import("@prisma/client").$Enums.PaymentProvider;
        providerOrderId: string | null;
        providerPaymentId: string | null;
        amount: import("@prisma/client/runtime/client").Decimal;
        currency: string;
    };
    orderId: string | null;
    alreadyExists: boolean;
    amount?: never;
    currency?: never;
} | {
    payment: {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.PaymentStatus;
        type: import("@prisma/client").$Enums.PaymentType;
        rentalId: string;
        provider: import("@prisma/client").$Enums.PaymentProvider;
        providerOrderId: string | null;
        providerPaymentId: string | null;
        amount: import("@prisma/client/runtime/client").Decimal;
        currency: string;
    };
    orderId: string;
    amount: number;
    currency: string;
    alreadyExists: boolean;
}>;
export declare function verifyRentalPayment(rentalId: string, renterId: string, razorpayPaymentId: string, razorpayOrderId: string, razorpaySignature: string): Promise<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    status: import("@prisma/client").$Enums.PaymentStatus;
    type: import("@prisma/client").$Enums.PaymentType;
    rentalId: string;
    provider: import("@prisma/client").$Enums.PaymentProvider;
    providerOrderId: string | null;
    providerPaymentId: string | null;
    amount: import("@prisma/client/runtime/client").Decimal;
    currency: string;
}>;
//# sourceMappingURL=payment.service.d.ts.map