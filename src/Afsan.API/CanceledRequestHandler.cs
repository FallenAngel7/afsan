using Microsoft.AspNetCore.Diagnostics;

namespace Afsan.API;

/// <summary>
/// Backup for cancellations that still reach <see cref="IExceptionHandler"/>.
/// Always claim OperationCanceledException — never require RequestAborted to be set
/// (EF often throws TaskCanceledException with CancellationToken.None after disconnect).
/// </summary>
internal sealed class CanceledRequestHandler : IExceptionHandler
{
    public ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        if (!RequestCancellationMiddleware.IsCancellation(exception) &&
            !context.RequestAborted.IsCancellationRequested)
            return ValueTask.FromResult(false);

        try
        {
            if (!context.Response.HasStarted)
                context.Response.StatusCode = StatusCodes.Status499ClientClosedRequest;
        }
        catch
        {
            // Connection may already be gone.
        }

        return ValueTask.FromResult(true);
    }
}
