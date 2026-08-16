$webhookSecret = $env:RAZORPAY_WEBHOOK_SECRET

if (-not $webhookSecret) {
    throw "RAZORPAY_WEBHOOK_SECRET is not loaded"
}

$eventId = "test-event-001"

$payload = @{
    entity = "event"
    account_id = "test_account"
    event = "payment.captured"
    contains = @("payment")
    payload = @{
        payment = @{
            entity = @{
                id = "pay_test_001"
                order_id = $paymentOrderResponse.orderId
                amount = 300000
                currency = "INR"
                status = "captured"
            }
        }
    }
} | ConvertTo-Json -Depth 10 -Compress

$bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($payload)

$hmac = [System.Security.Cryptography.HMACSHA256]::new(
    [System.Text.Encoding]::UTF8.GetBytes($webhookSecret)
)

$signatureBytes = $hmac.ComputeHash($bodyBytes)

$signature = (
    $signatureBytes |
    ForEach-Object { $_.ToString("x2") }
) -join ""

$payload | Set-Content `
    -Path ".\webhook-payload.json" `
    -Encoding UTF8 `
    -NoNewline

Write-Host "Event ID: $eventId"
Write-Host "Signature generated successfully"