namespace hallOfGameApi.Exceptions;

public class DomainValidationException(string message) : Exception(message);

public class EntityNotFoundException(string message) : Exception(message);

public class DomainConflictException(string message) : Exception(message);
