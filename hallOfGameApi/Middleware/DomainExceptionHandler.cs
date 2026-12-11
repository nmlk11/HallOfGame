using hallOfGameApi.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace hallOfGameApi.Middleware;

public class DomainExceptionHandler(ILogger<DomainExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (statusCode, title, detail) = exception switch
        {
            DomainValidationException validationEx => (
                StatusCodes.Status400BadRequest,
                "Ungültige Eingabedaten",
                validationEx.Message),

            EntityNotFoundException notFoundEx => (
                StatusCodes.Status404NotFound,
                "Eintrag nicht gefunden",
                notFoundEx.Message),

            DomainConflictException conflictEx => (
                StatusCodes.Status409Conflict,
                "Konflikt beim Speichern",
                conflictEx.Message),

            ExternalIntegrationException integrationEx => (
                integrationEx.StatusCode,
                "Externe Schnittstelle nicht verfügbar",
                integrationEx.Message),

            DbUpdateException { InnerException: PostgresException pgEx } when pgEx.SqlState == PostgresErrorCodes.UniqueViolation => (
                StatusCodes.Status409Conflict,
                "Eindeutigkeitskonflikt",
                "Ein Eintrag mit diesen eindeutigen Angaben existiert bereits."),

            DbUpdateException { InnerException: PostgresException pgEx } when pgEx.SqlState == PostgresErrorCodes.ForeignKeyViolation => (
                StatusCodes.Status409Conflict,
                "Referenzkonflikt",
                "Der Eintrag wird noch von mindestens einem Spiel verwendet und kann daher nicht gelöscht werden."),

            _ => (0, string.Empty, string.Empty)
        };

        if (statusCode == 0)
        {
            logger.LogError(exception, "Unbehandelte Ausnahme bei {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
            return false;
        }

        httpContext.Response.StatusCode = statusCode;

        var problemDetails = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = detail,
            Instance = httpContext.Request.Path
        };

        await httpContext.Response.WriteAsJsonAsync(problemDetails, cancellationToken);
        return true;
    }
}
