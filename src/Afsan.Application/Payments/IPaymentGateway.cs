namespace Afsan.Application.Payments;
public sealed record PaymentRequest(Guid SubscriptionId, decimal AmountToman, Uri CallbackUrl);
public sealed record PaymentSession(string Reference, Uri RedirectUrl);
public sealed record PaymentVerification(bool Paid, string? TransactionId);
public interface IPaymentGateway
{
    Task<PaymentSession> CreateAsync(PaymentRequest request, CancellationToken cancellationToken = default);
    Task<PaymentVerification> VerifyAsync(string reference, decimal expectedAmountToman, CancellationToken cancellationToken = default);
}
