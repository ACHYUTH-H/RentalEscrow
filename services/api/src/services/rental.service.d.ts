interface CreateRentalInput {
    itemId: string;
    renterId: string;
    startDate: Date;
    endDate: Date;
}
export declare function createRental(input: CreateRentalInput): Promise<{
    id: string;
    itemId: string;
    createdAt: Date;
    updatedAt: Date;
    status: import("@prisma/client").$Enums.RentalStatus;
    ownerId: string;
    renterId: string;
    startDate: Date;
    endDate: Date;
    pickupLocation: string | null;
    returnLocation: string | null;
}>;
export declare function acceptRental(rentalId: string, ownerId: string): Promise<{
    id: string;
    itemId: string;
    createdAt: Date;
    updatedAt: Date;
    status: import("@prisma/client").$Enums.RentalStatus;
    ownerId: string;
    renterId: string;
    startDate: Date;
    endDate: Date;
    pickupLocation: string | null;
    returnLocation: string | null;
}>;
export {};
//# sourceMappingURL=rental.service.d.ts.map