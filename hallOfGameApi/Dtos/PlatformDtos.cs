using System.ComponentModel.DataAnnotations;

namespace hallOfGameApi.Dtos;

public record PlatformSummaryDto(
    int Id,
    string Name,
    string? Manufacturer,
    string? Abbreviation);

public record PlatformDto(
    int Id,
    string Name,
    string? Manufacturer,
    string? Abbreviation,
    int GameCount);

public record SavePlatformDto(
    [property: Required(ErrorMessage = "Der Plattformname ist erforderlich.")]
    [property: MaxLength(100)]
    string Name,
    [property: MaxLength(100)]
    string? Manufacturer,
    [property: MaxLength(20)]
    string? Abbreviation);
