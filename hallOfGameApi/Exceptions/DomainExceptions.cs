namespace hallOfGameApi.Exceptions;

public class DomainValidationException(string message) : Exception(message);

public class EntityNotFoundException(string message) : Exception(message);

public class DomainConflictException(string message) : Exception(message);

public class ExternalIntegrationException(string message, int statusCode = 502) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}
