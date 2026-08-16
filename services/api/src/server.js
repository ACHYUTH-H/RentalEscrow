import "dotenv/config";
import app from "./app.js";
const PORT = Number(process.env.PORT) || 5000;
app.listen(PORT, () => {
    console.log(`RentalEscrow API running on port ${PORT}`);
});
//# sourceMappingURL=server.js.map