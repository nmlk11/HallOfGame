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
    [Required(ErrorMessage = "Der Plattformname ist erforderlich.")]
    [MaxLength(100)]
    string Name,
    [MaxLength(100)]
    string? Manufacturer,
    [MaxLength(20)]
    string? Abbreviation);
