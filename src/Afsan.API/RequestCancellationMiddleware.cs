namespace Afsan.API;

/// <summary>
/// SPA remounts and AbortController cancel in-flight GETs. EF surfaces that as
/// TaskCanceledException / OperationCanceledException — often with a non-cancelled token —
/// which must never become a 500 or Error log. Catch here (inside UseExceptionHandler)
/// so the framework never treats it as an unhandled fault.
/// </summary>
internal sealed class RequestCancellationMiddleware(RequestDelegate next)
{
    public async Task Invoke(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception exception) when (IsCancellation(exception) || context.RequestAborted.IsCancellationRequested)
        {
            if (context.Response.HasStarted) return;
            try { context.Response.StatusCode = StatusCodes.Status499ClientClosedRequest; }
            catch
            {
                // Client already dropped the connection.
            }
        }
    }

    internal static bool IsCancellation(Exception exception)
    {
        for (Exception? current = exception; current is not null; current = current.InnerException)
        {
            if (current is OperationCanceledException) return true;
            if (current is AggregateException aggregate &&
                aggregate.InnerExceptions.Any(IsCancellation))
                return true;
        }
        return false;
    }
}
